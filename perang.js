'use strict';
/*
 * perang.js — Lapisan suasana perang prosedural untuk Jejak Rajabasa.
 *
 * Kenapa prosedural (bukan edit .glb)?
 * File .glb asli tidak perlu diutak-atik / di-export ulang dari Blender.
 * File ini membangun props perang dari primitif Three.js (meriam, karung
 * pasir, pagar patah, tombak, puing, api, asap, bara, kabut gerilya)
 * lalu menempelkannya mengelilingi diorama yang sudah ada.
 *
 * Scene 3 (indeks 2) "Saat Ketimbang jatuh"  -> pertempuran aktif
 * Scene 4 (indeks 3) "Seusai jatuhnya benteng" -> gerilya / pasca-tempur
 *
 * Animasi berjalan dengan loop-nya sendiri, jadi tetap hidup di Mode AR
 * (MindAR/A-Frame) maupun Mode 3D (studio) tanpa mengubah kamera.js.
 * Loop berhenti otomatis saat model dibuang (Pameran.dispose dipanggil).
 */
window.Perang = (() => {
  const animated = new Set();
  let raf = null, last = 0;

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const t = now * 0.001, dt = Math.min(0.05, t - (last || t)); last = t;
    animated.forEach(entry => {
      if (!entry.group.parent) { animated.delete(entry); return; }
      entry.update(t, dt);
    });
    if (!animated.size && raf) { cancelAnimationFrame(raf); raf = null; last = 0; }
  }
  function register(group, update) {
    animated.add({ group, update });
    if (!raf) raf = requestAnimationFrame(tick);
  }

  // ---------- helper material & bentuk ----------
  function mat(T, color, opt = {}) {
    return new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.92, metalness: 0.04, flatShading: true }, opt));
  }
  function mesh(T, geo, material, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geo, material); m.position.set(x, y, z); return m;
  }
  const M = {};
  function palette(T) {
    if (M.t) return M;
    M.t = true;
    M.kayu = mat(T, 0x6b4a2f); M.kayuGelap = mat(T, 0x3d2a1a); M.gosong = mat(T, 0x1f1a16, { roughness: 1 });
    M.besi = mat(T, 0x2e2e33, { roughness: 0.55, metalness: 0.65 }); M.kuningan = mat(T, 0x8a6d2f, { roughness: 0.45, metalness: 0.6 });
    M.pasir = mat(T, 0x9a8560); M.batu = mat(T, 0x6f6a61); M.tanahGosong = mat(T, 0x241c15, { roughness: 1 });
    M.merah = mat(T, 0x8e2323, { side: T.DoubleSide }); M.kain = mat(T, 0x74644a, { side: T.DoubleSide });
    M.daunKering = mat(T, 0x5a5a33);
    M.apiLuar = mat(T, 0xff6a1a, { emissive: 0xff5a00, emissiveIntensity: 2.2, transparent: true, opacity: 0.92 });
    M.apiDalam = mat(T, 0xffc93c, { emissive: 0xffb300, emissiveIntensity: 2.6, transparent: true, opacity: 0.95 });
    M.asap = mat(T, 0x55504c, { transparent: true, opacity: 0.34, depthWrite: false });
    M.kabut = mat(T, 0xb9b3a4, { transparent: true, opacity: 0.13, depthWrite: false });
    return M;
  }

  function meriam(T) { // meriam kecil: laras + 2 roda + ganjal
    palette(T); const g = new T.Group();
    const laras = mesh(T, new T.CylinderGeometry(0.035, 0.05, 0.34, 10), M.besi, 0, 0.13, 0);
    laras.rotation.x = Math.PI / 2 - 0.18; laras.position.z = 0.05; g.add(laras);
    const moncong = mesh(T, new T.CylinderGeometry(0.052, 0.052, 0.05, 10), M.kuningan, 0, 0.165, 0.21); moncong.rotation.x = Math.PI / 2 - 0.18; g.add(moncong);
    [-0.11, 0.11].forEach(x => {
      const roda = mesh(T, new T.CylinderGeometry(0.095, 0.095, 0.03, 14), M.kayuGelap, x, 0.095, -0.03);
      roda.rotation.z = Math.PI / 2; g.add(roda);
      const hub = mesh(T, new T.CylinderGeometry(0.028, 0.028, 0.04, 8), M.kuningan, x, 0.095, -0.03); hub.rotation.z = Math.PI / 2; g.add(hub);
    });
    const ekor = mesh(T, new T.BoxGeometry(0.07, 0.05, 0.3), M.kayu, 0, 0.05, -0.2); ekor.rotation.x = 0.12; g.add(ekor);
    // tumpukan peluru di samping
    [[0.2, 0.045, 0.08], [0.29, 0.045, 0.02], [0.24, 0.045, -0.06], [0.24, 0.12, 0.01]].forEach(p =>
      g.add(mesh(T, new T.SphereGeometry(0.045, 10, 8), M.besi, p[0], p[1], p[2])));
    return g;
  }

  function karungPasir(T, lebar = 3) {
    palette(T); const g = new T.Group();
    for (let lapis = 0; lapis < 2; lapis++) for (let i = 0; i < lebar; i++) {
      const s = mesh(T, new T.SphereGeometry(0.085, 9, 7), M.pasir, (i - (lebar - 1) / 2) * 0.15 + (lapis ? 0.07 : 0), 0.05 + lapis * 0.085, 0);
      s.scale.set(1.15, 0.62, 0.8); s.rotation.y = (i % 2 ? 0.25 : -0.2); g.add(s);
    }
    return g;
  }

  function tombak(T, miring = 0.25) {
    palette(T); const g = new T.Group();
    const gagang = mesh(T, new T.CylinderGeometry(0.012, 0.014, 0.62, 7), M.kayu, 0, 0.31, 0); g.add(gagang);
    const ujung = mesh(T, new T.ConeGeometry(0.028, 0.11, 7), M.besi, 0, 0.67, 0); g.add(ujung);
    g.rotation.z = miring; return g;
  }

  function bendera(T, warnaMat, tinggi = 0.78) {
    palette(T); const g = new T.Group();
    g.add(mesh(T, new T.CylinderGeometry(0.014, 0.018, tinggi, 7), M.kayuGelap, 0, tinggi / 2, 0));
    const kain = mesh(T, new T.PlaneGeometry(0.34, 0.2, 6, 1), warnaMat, 0.18, tinggi - 0.13, 0);
    g.add(kain); g.userData.kain = kain; return g;
  }

  function puing(T, banyak = 6, sebar = 0.3) {
    palette(T); const g = new T.Group();
    for (let i = 0; i < banyak; i++) {
      const a = i * 2.39, r = sebar * (0.4 + ((i * 37) % 10) / 14);
      const p = mesh(T, new T.BoxGeometry(0.16 + (i % 3) * 0.06, 0.045, 0.07), i % 3 ? M.kayu : M.batu, Math.cos(a) * r, 0.03, Math.sin(a) * r);
      p.rotation.set(0.15 * (i % 2), a, 0.3 * ((i % 3) - 1)); g.add(p);
    }
    return g;
  }

  function tanahGosong(T, r = 0.42) {
    palette(T);
    const m = mesh(T, new T.CircleGeometry(r, 20), M.tanahGosong, 0, 0.006, 0);
    m.rotation.x = -Math.PI / 2; return m;
  }

  // Api + asap + bara dalam satu grup, dianimasikan bersama
  function apiDanAsap(T, skala = 1, asapBanyak = 7) {
    palette(T); const g = new T.Group();
    const luar = mesh(T, new T.ConeGeometry(0.09 * skala, 0.3 * skala, 8), M.apiLuar, 0, 0.15 * skala, 0);
    const dalam = mesh(T, new T.ConeGeometry(0.05 * skala, 0.2 * skala, 8), M.apiDalam, 0, 0.11 * skala, 0);
    const cahaya = new T.PointLight(0xff7a26, 14 * skala, 2.6, 1.8); cahaya.position.set(0, 0.28 * skala, 0);
    g.add(luar, dalam, cahaya);
    const asap = [];
    for (let i = 0; i < asapBanyak; i++) {
      const s = mesh(T, new T.SphereGeometry(0.09 * skala, 8, 6), M.asap.clone(), 0, 0.3 * skala, 0);
      s.userData.fase = i / asapBanyak; asap.push(s); g.add(s);
    }
    const bara = [];
    const baraGeo = new T.SphereGeometry(0.012 * skala, 6, 5);
    for (let i = 0; i < 10; i++) {
      const b = mesh(T, baraGeo, M.apiDalam, (Math.sin(i * 7) * 0.06) * skala, 0.1, (Math.cos(i * 5) * 0.06) * skala);
      b.userData.fase = (i % 10) / 10; bara.push(b); g.add(b);
    }
    g.userData.update = (t) => {
      const kedip = 0.9 + Math.sin(t * 11) * 0.08 + Math.sin(t * 23 + 1.7) * 0.06;
      luar.scale.set(kedip, 0.92 + Math.sin(t * 9 + 1) * 0.14, kedip);
      dalam.scale.set(1 / kedip, 0.9 + Math.cos(t * 13) * 0.16, 1 / kedip);
      cahaya.intensity = 14 * skala * (0.82 + Math.sin(t * 12 + 0.5) * 0.18);
      asap.forEach(s => {
        const p = (s.userData.fase + t * 0.09) % 1; // naik perlahan, berulang
        s.position.set(Math.sin(p * 5 + s.userData.fase * 9) * 0.09 * skala, (0.3 + p * 0.85) * skala, Math.cos(p * 4) * 0.05 * skala);
        const k = (0.55 + p * 1.5) * skala; s.scale.set(k, k, k);
        s.material.opacity = 0.36 * Math.sin(p * Math.PI);
      });
      bara.forEach(b => {
        const p = (b.userData.fase + t * 0.22) % 1;
        b.position.y = (0.08 + p * 0.55) * skala; b.material && (b.visible = p < 0.9);
      });
    };
    return g;
  }

  function pagarPatah(T) {
    palette(T); const g = new T.Group();
    [-0.24, -0.12, 0, 0.12, 0.24].forEach((x, i) => {
      const h = [0.34, 0.5, 0.22, 0.46, 0.3][i];
      const tiang = mesh(T, new T.CylinderGeometry(0.026, 0.032, h, 7), i === 2 ? M.gosong : M.kayu, x, h / 2, 0);
      tiang.rotation.z = [0.06, -0.04, 0.38, 0.03, -0.1][i]; g.add(tiang);
      g.add(mesh(T, new T.ConeGeometry(0.026, 0.07, 7), i === 2 ? M.gosong : M.kayu, x + Math.sin(tiang.rotation.z) * -h / 2, h + 0.02, 0));
    });
    const palang = mesh(T, new T.CylinderGeometry(0.02, 0.02, 0.56, 7), M.kayuGelap, 0.02, 0.3, 0.01);
    palang.rotation.z = Math.PI / 2 - 0.22; palang.rotation.y = 0.1; g.add(palang);
    return g;
  }

  // ---------- SCENE 3 : pertempuran aktif di Benteng Ketimbang ----------
  function scene3(T) {
    palette(T); const g = new T.Group(); const dinamis = [];
    g.add(tanahGosong(T, 1.02));

    const c1 = meriam(T); c1.position.set(-0.78, 0, 0.52); c1.rotation.y = 0.7; g.add(c1);
    const c2 = meriam(T); c2.position.set(0.82, 0, 0.42); c2.rotation.y = -0.9; c2.scale.setScalar(0.9); g.add(c2);

    const s1 = karungPasir(T, 4); s1.position.set(-0.55, 0, 0.78); s1.rotation.y = 0.35; g.add(s1);
    const s2 = karungPasir(T, 3); s2.position.set(0.6, 0, 0.74); s2.rotation.y = -0.3; g.add(s2);

    const p1 = pagarPatah(T); p1.position.set(0, 0, -0.82); g.add(p1);
    const p2 = pagarPatah(T); p2.position.set(-0.88, 0, -0.3); p2.rotation.y = 1.1; p2.scale.setScalar(0.85); g.add(p2);

    const t1 = tombak(T, 0.3); t1.position.set(0.34, 0, 0.62); g.add(t1);
    const t2 = tombak(T, -0.2); t2.position.set(0.42, 0, 0.58); g.add(t2);
    const perisai = mesh(T, new T.CylinderGeometry(0.11, 0.11, 0.02, 14), M.kayu, -0.3, 0.05, 0.66);
    perisai.rotation.set(1.25, 0, 0.4); g.add(perisai);

    const b = bendera(T, M.merah); b.position.set(-0.18, 0, -0.62); g.add(b); dinamis.push(b);

    const a1 = apiDanAsap(T, 1.15, 8); a1.position.set(0.68, 0, -0.55); g.add(a1); dinamis.push(a1);
    const a2 = apiDanAsap(T, 0.7, 6); a2.position.set(-0.72, 0, -0.62); g.add(a2); dinamis.push(a2);

    g.add(puing(T, 8, 0.75));
    // cahaya perang: jingga dari api + langit lebih kelam terasa lewat lampu redup kemerahan
    const glow = new T.PointLight(0xff8a3a, 8, 4, 1.6); glow.position.set(0.5, 0.7, -0.4); g.add(glow);

    register(g, (t) => {
      dinamis.forEach(d => d.userData.update && d.userData.update(t));
      if (b.userData.kain) { // kibaran bendera
        b.userData.kain.rotation.y = Math.sin(t * 3.2) * 0.28;
        b.userData.kain.scale.x = 1 + Math.sin(t * 4.1) * 0.05;
      }
      // dentum meriam: getaran halus berkala pada grup props (bukan model utama)
      const dentum = Math.max(0, Math.sin(t * 0.9)) ** 12;
      g.position.y = dentum * 0.008;
    });
    return g;
  }

  // ---------- SCENE 4 : pasca-tempur, gerilya di hutan ----------
  function scene4(T) {
    palette(T); const g = new T.Group(); const dinamis = [];
    g.add(tanahGosong(T, 0.55)); g.children[g.children.length - 1].position.set(0.45, 0.006, 0.3);

    // pohon tumbang gosong melintang di jalur
    const batang = mesh(T, new T.CylinderGeometry(0.05, 0.075, 1.05, 8), M.gosong, -0.42, 0.09, -0.35);
    batang.rotation.set(0, 0.5, Math.PI / 2 - 0.07); g.add(batang);
    const tunggul = mesh(T, new T.CylinderGeometry(0.07, 0.09, 0.28, 8), M.gosong, -0.92, 0.14, -0.62); g.add(tunggul);

    // tenda gerilya sederhana
    const tenda = new T.Group();
    const atap1 = mesh(T, new T.PlaneGeometry(0.52, 0.44), M.kain, -0.12, 0.16, 0); atap1.rotation.z = 0.85; atap1.rotation.y = Math.PI / 2;
    const atap2 = mesh(T, new T.PlaneGeometry(0.52, 0.44), M.kain, 0.12, 0.16, 0); atap2.rotation.z = -0.85; atap2.rotation.y = Math.PI / 2;
    tenda.add(atap1, atap2); tenda.position.set(-0.68, 0, 0.42); tenda.rotation.y = 0.5; g.add(tenda);

    // api unggun perkemahan + asap tipis
    const api = apiDanAsap(T, 0.55, 5); api.position.set(0.45, 0, 0.3); g.add(api); dinamis.push(api);
    for (let i = 0; i < 5; i++) { // kayu bakar mengelilingi api
      const k = mesh(T, new T.CylinderGeometry(0.018, 0.018, 0.24, 6), M.kayuGelap, 0.45 + Math.cos(i * 1.26) * 0.1, 0.025, 0.3 + Math.sin(i * 1.26) * 0.1);
      k.rotation.set(Math.PI / 2.4, 0, i * 1.26); g.add(k);
    }

    // senjata bersandar + peti perbekalan + ransel
    const t1 = tombak(T, 0.32); t1.position.set(-0.5, 0, 0.55); g.add(t1);
    const t2 = tombak(T, 0.42); t2.position.set(-0.44, 0, 0.6); g.add(t2);
    const peti = mesh(T, new T.BoxGeometry(0.3, 0.18, 0.2), M.kayu, 0.72, 0.09, 0.55); peti.rotation.y = -0.3; g.add(peti);
    g.add(mesh(T, new T.BoxGeometry(0.32, 0.03, 0.22), M.kayuGelap, 0.72, 0.19, 0.55)).children;
    g.children[g.children.length - 1].rotation.y = -0.3;
    const ransel = mesh(T, new T.SphereGeometry(0.09, 9, 7), M.daunKering, 0.6, 0.06, 0.68); ransel.scale.set(1, 0.85, 0.8); g.add(ransel);

    // sisa puing benteng di belakang + bendera kecil penanda jalur
    g.add(puing(T, 7, 0.5)).children; const puingGrp = g.children[g.children.length - 1]; puingGrp.position.set(0.15, 0, -0.78);
    const b = bendera(T, M.merah, 0.55); b.position.set(0.88, 0, -0.25); b.scale.setScalar(0.8); g.add(b); dinamis.push(b);

    // kabut gerilya: 3 gumpalan besar sangat transparan, melayang pelan
    const kabut = [];
    for (let i = 0; i < 3; i++) {
      const k = mesh(T, new T.SphereGeometry(0.55, 10, 7), M.kabut, -0.5 + i * 0.5, 0.22 + (i % 2) * 0.12, -0.45 + (i % 2) * 0.35);
      k.scale.set(1.5, 0.42, 0.8); k.userData.fase = i * 2.1; kabut.push(k); g.add(k);
    }

    register(g, (t) => {
      dinamis.forEach(d => d.userData.update && d.userData.update(t));
      if (b.userData.kain) b.userData.kain.rotation.y = Math.sin(t * 2.1) * 0.2;
      kabut.forEach(k => { k.position.x += Math.sin(t * 0.25 + k.userData.fase) * 0.0006; k.material.opacity = 0.11 + Math.sin(t * 0.4 + k.userData.fase) * 0.03; });
    });
    return g;
  }

  function buat(T, index) {
    if (index === 2) return scene3(T);
    if (index === 3) return scene4(T);
    return null;
  }
  return { buat };
})();
