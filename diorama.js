'use strict';
window.Pameran = (() => {
  const files = ['01-rajabasa', '02-raden-inten', '03-ketimbang', '04-perjalanan', '05-warisan'];
  const initialYaw = [-.16, .06, -.20, -.16, .12];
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
  async function load(T, index, signal) {
    const url = new URL('assets/model/' + files[index] + '.glb', location.href);
    const response = await fetch(url, {signal});
    if (!response.ok) throw new Error('Gagal memuat ' + files[index]);
    const bytes = await response.arrayBuffer();
    if (signal.aborted) throw new DOMException('Dibatalkan','AbortError');
    const gltf = await new T.GLTFLoader().parseAsync(bytes, new URL('.',url).href);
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
    const hemisphere = new T.HemisphereLight(0xfff4d9, 0xa4aea2, 1.7);
    const key = new T.DirectionalLight(0xffeed3, 2.1);
    key.position.set(-3, 5, 4);
    const rim = new T.DirectionalLight(0xf8dab0,.95);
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
  return {load,dispose,lighting,pedestalShadow,initialYaw};
})();
