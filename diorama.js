'use strict';
window.Pameran = (() => {
  const files = ['01-rajabasa', '02-raden-inten', '03-ketimbang', '04-perjalanan', '05-warisan'];
  // Perkiraan ukuran .glb terkompresi (KB) untuk indikator progres muat.
  const approxKB = [271, 471, 254, 658, 512];
  const initialYaw = [-.16, .06, -.20, -.16, .12];
  // Cache byte model: adegan berikutnya di-preload saat narasi berjalan,
  // jadi menekan Lanjut tidak lagi menunggu unduhan. Maksimal 2 model
  // agar memori ponsel kelas bawah tidak terbebani.
  const byteCache = new Map();
  function urlModel(index) { return new URL('assets/model/' + files[index] + '.glb', location.href); }
  function preload(index) {
    if (byteCache.has(index)) return;
    const pending = fetch(urlModel(index)).then(r => {
      if (!r.ok) throw new Error('Gagal memuat ' + files[index]);
      return r.arrayBuffer();
    });
    pending.catch(() => byteCache.delete(index));
    byteCache.set(index, pending);
    while (byteCache.size > 2) byteCache.delete(byteCache.keys().next().value);
  }
  async function fetchBytes(index, signal, onProgress) {
    if (byteCache.has(index)) { const bytes = await byteCache.get(index); onProgress?.(100); return bytes; }
    const response = await fetch(urlModel(index), {signal});
    if (!response.ok) throw new Error('Gagal memuat ' + files[index]);
    if (!response.body?.getReader || !onProgress) return response.arrayBuffer();
    const total = Number(response.headers.get('content-length')) || approxKB[index] * 1024;
    const reader = response.body.getReader(), chunks = []; let received = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      chunks.push(value); received += value.length;
      onProgress(Math.min(99, Math.round(received / total * 100)));
    }
    const bytes = new Uint8Array(received); let offset = 0;
    chunks.forEach(c => { bytes.set(c, offset); offset += c.length; });
    onProgress(100);
    return bytes.buffer;
  }
  function dispose(group) {
    if (!group) return;
    const geometry = new Set(), materials = new Set(), textures = new Set();
    group.traverse(o => {
      if (o.geometry) geometry.add(o.geometry);
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => materials.add(m));
    });
    materials.forEach(m => { Object.values(m).forEach(v => { if (v?.isTexture) textures.add(v); }); m.dispose(); });
    textures.forEach(t => { t.dispose(); t.source?.data?.close?.(); });
    geometry.forEach(g => g.dispose());
  }
  async function load(T, index, signal, onProgress) {
    const url = urlModel(index);
    const bytes = await fetchBytes(index, signal, onProgress);
    if (signal.aborted) throw new DOMException('Dibatalkan','AbortError');
    const loader = new T.GLTFLoader();
    // Model dikompresi Meshopt (9,6 MB -> 2,1 MB); decoder-nya di vendor/.
    if (window.MeshoptDecoder) {
      await window.MeshoptDecoder.ready;
      loader.setMeshoptDecoder(window.MeshoptDecoder);
    }
    const gltf = await loader.parseAsync(bytes, new URL('.',url).href);
    if (signal.aborted) { dispose(gltf.scene); throw new DOMException('Dibatalkan','AbortError'); }
    const box = new T.Box3().setFromObject(gltf.scene);
    const size = box.getSize(new T.Vector3()), middle = box.getCenter(new T.Vector3());
    const outer = new T.Group();
    const factor = Math.min(2.15 / Math.max(size.x, size.z), 1.96 / size.y);
    gltf.scene.scale.multiplyScalar(factor);
    gltf.scene.position.sub(new T.Vector3(middle.x, box.min.y, middle.z).multiplyScalar(factor));
    outer.add(gltf.scene);
    outer.userData.height = size.y * factor;
    outer.userData.radius = size.multiplyScalar(factor).length() / 2;
    // Animasi bergerak (animasi.js): animasi masuk, idle figur, burung/daun/
    // cahaya, dan klip bawaan .glb bila suatu saat model memilikinya.
    if (window.Animasi) {
      try { window.Animasi.pasang(T, outer, gltf.scene, index, gltf.animations); }
      catch (_) { /* model utama tetap tampil walau animasi gagal */ }
    }
    // Lapisan suasana perang (perang.js) — hanya Scene 3 & 4.
    // Props dibangun prosedural mengelilingi model asli, tanpa mengubah .glb.
    if (window.Perang) {
      try {
        const perang = window.Perang.buat(T, index);
        if (perang) outer.add(perang);
      } catch (_) { /* model utama tetap tampil walau lapisan perang gagal */ }
    }
    return outer;
  }
  function lighting(T, parent) {
    // Kontras sedikit dinaikkan agar model tidak pucat di atas kartu/ruangan.
    const hemisphere = new T.HemisphereLight(0xfff4d9, 0x8f9a8c, 1.45);
    const key = new T.DirectionalLight(0xffeed3, 2.35);
    key.position.set(-3, 5, 4);
    const rim = new T.DirectionalLight(0xf8dab0,1.1);
    rim.position.set(4, 3, -3);
    parent.add(hemisphere, key, rim, key.target, rim.target);
  }
  function pedestalShadow(T) {
    const c=document.createElement('canvas');c.width=c.height=128;
    const g=c.getContext('2d'),r=g.createRadialGradient(64,64,7,64,64,62);
    r.addColorStop(0,'rgba(0,0,0,.53)');r.addColorStop(.55,'rgba(0,0,0,.32)');r.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=r;g.fillRect(0,0,128,128);
    const plane=new T.Mesh(new T.PlaneGeometry(3.05,2.1),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false}));
    plane.rotation.x=-Math.PI/2;plane.position.y=-.012;return plane;
  }
  return {load,preload,dispose,lighting,pedestalShadow,initialYaw};
})();
