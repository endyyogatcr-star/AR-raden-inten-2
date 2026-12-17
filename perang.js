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
 * Scene 3 juga diisi PASUKAN yang bergerak (lihat prajurit() di bawah):
 * pejuang Lampung bertahan di depan gerbang Ketimbang (tombak + perisai,
 * komandan, awak meriam, pembawa bendera) menghadapi pasukan Belanda
 * bersenapan yang berbaris maju dari sisi depan diorama. Figurnya
 * miniatur low-poly berartikulasi (kaki/lengan berayun), bukan model
 * realistis, agar ringan di ponsel dan selaras gaya diorama.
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
  // Adegan 3 yang sedang tampil, agar kamera.js bisa memicu runtuhnya
  // benteng saat narasi selesai (Perang.rubuhkan) dan mengembalikannya
  // saat narasi diulang (Perang.bangunLagi).
  let adegan3 = null;

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const t = now * 0.001, dt = Math.min(0.05, t - (last || t)); last = t;
    animated.forEach(entry => {
      if (entry.group.parent) entry.seen = true;
      else if (entry.seen) { animated.delete(entry); return; }
      entry.update(t, dt);
    });
    if (!animated.size && raf) { cancelAnimationFrame(raf); raf = null; last = 0; }
  }
  function register(group, update) {
    animated.add({ group, update, seen: false });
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
    // pasukan: pejuang (baju tanah + ikat kepala merah) vs Belanda (seragam biru)
    M.kulit = [0x8a5a3b, 0x9c6b45, 0xb08155].map(c => mat(T, c));
    M.bajuPejuang = [0x7a3b2a, 0x6b4a2f, 0x5d5a33, 0x74452e].map(c => mat(T, c));
    M.kainPinggang = mat(T, 0x8a6d3f); M.celanaPejuang = mat(T, 0x3f3428);
    M.seragamBelanda = mat(T, 0x27395e); M.celanaBelanda = mat(T, 0xd8d2c4);
    M.topiBelanda = mat(T, 0x1d1d22); M.taliSilang = mat(T, 0xe8e2d2);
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

  // ---------- PASUKAN : figur miniatur berartikulasi ----------
  // Tinggi figur ±0,38 satuan (sebelum diskala ±0,88 saat ditempatkan),
  // sebanding figur Raden Inten II di scene 4/5 dan tinggi pagar benteng.
  // Kaki & lengan adalah grup pivot di pinggul/bahu, jadi bisa berayun:
  // rotation.x negatif = anggota badan bergerak ke depan (+Z lokal).
  // Bagian-bagian yang bergerak bersama digabung jadi satu mesh berwarna
  // verteks, sehingga satu prajurit hanya 6 mesh (ringan untuk AR ponsel).
  const GEO = {};
  function geo(T, kunci, buat) { return GEO[kunci] || (GEO[kunci] = buat()); }

  // gabung(T, [{geo, bahan, x,y,z, rx,ry,rz, sx,sy,sz}, ...]) -> satu Mesh
  function gabung(T, bagian) {
    palette(T);
    if (!M.pasukan) M.pasukan = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.04, flatShading: true });
    let total = 0; const potongan = bagian.map(b => {
      let g = b.geo.clone(); if (g.index) g = g.toNonIndexed();
      const m = new T.Matrix4().compose(
        new T.Vector3(b.x || 0, b.y || 0, b.z || 0),
        new T.Quaternion().setFromEuler(new T.Euler(b.rx || 0, b.ry || 0, b.rz || 0)),
        new T.Vector3(b.sx ?? 1, b.sy ?? 1, b.sz ?? 1));
      g.applyMatrix4(m); total += g.attributes.position.count;
      return { g, warna: b.bahan.color };
    });
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    let o = 0;
    potongan.forEach(({ g, warna }) => {
      pos.set(g.attributes.position.array, o * 3);
      nor.set(g.attributes.normal.array, o * 3);
      for (let i = 0; i < g.attributes.position.count; i++) {
        col[(o + i) * 3] = warna.r; col[(o + i) * 3 + 1] = warna.g; col[(o + i) * 3 + 2] = warna.b;
      }
      o += g.attributes.position.count; g.dispose();
    });
    const hasil = new T.BufferGeometry();
    hasil.setAttribute('position', new T.BufferAttribute(pos, 3));
    hasil.setAttribute('normal', new T.BufferAttribute(nor, 3));
    hasil.setAttribute('color', new T.BufferAttribute(col, 3));
    return new T.Mesh(hasil, M.pasukan);
  }

  function prajurit(T, pihak, varian = 0, senjata = null) {
    palette(T);
    const pejuang = pihak === 'pejuang';
    const kulit = M.kulit[varian % M.kulit.length];
    const baju = pejuang ? M.bajuPejuang[varian % M.bajuPejuang.length] : M.seragamBelanda;
    const celana = pejuang ? M.celanaPejuang : M.celanaBelanda;
    const g = new T.Group(); const badan = new T.Group(); g.add(badan);
    const G = {
      kaki: geo(T, 'kaki', () => new T.CylinderGeometry(0.021, 0.016, 0.19, 7)),
      alas: geo(T, 'alas', () => new T.BoxGeometry(0.035, 0.018, 0.07)),
      lengan: geo(T, 'lengan', () => new T.CylinderGeometry(0.018, 0.014, 0.135, 7)),
      tangan: geo(T, 'tangan', () => new T.SphereGeometry(0.017, 7, 6)),
    };
    const buatKaki = x => {
      const pivot = new T.Group(); pivot.position.set(x, 0.19, 0);
      pivot.add(gabung(T, [
        { geo: G.kaki, bahan: celana, y: -0.095 },
        { geo: G.alas, bahan: pejuang ? kulit : M.topiBelanda, y: -0.185, z: 0.014 },
      ]));
      return pivot;
    };
    const kakiKiri = buatKaki(-0.032), kakiKanan = buatKaki(0.032);
    g.add(kakiKiri, kakiKanan);

    const bagianBadan = [
      { geo: geo(T, 'torso', () => new T.CylinderGeometry(0.047, 0.058, 0.145, 8)), bahan: baju, y: 0.262, sz: 0.74 },
    ];
    if (pejuang) { // kain pinggang + selempang merah
      bagianBadan.push(
        { geo: geo(T, 'kainPinggang', () => new T.CylinderGeometry(0.056, 0.076, 0.085, 8)), bahan: M.kainPinggang, y: 0.185 },
        { geo: geo(T, 'selempang', () => new T.BoxGeometry(0.028, 0.17, 0.012)), bahan: M.merah, y: 0.27, z: 0.04, rz: 0.65 });
    } else { // tali silang putih + sabuk
      bagianBadan.push(
        { geo: geo(T, 'selempang', () => new T.BoxGeometry(0.028, 0.17, 0.012)), bahan: M.taliSilang, y: 0.27, z: 0.04, rz: -0.65 },
        { geo: geo(T, 'sabuk', () => new T.CylinderGeometry(0.06, 0.06, 0.028, 8)), bahan: M.topiBelanda, y: 0.2 });
    }
    badan.add(gabung(T, bagianBadan));

    const kepala = new T.Group(); kepala.position.y = 0.335; badan.add(kepala);
    const bagianKepala = [
      { geo: geo(T, 'kepala', () => new T.SphereGeometry(0.039, 10, 8)), bahan: kulit, y: 0.028 },
    ];
    if (pejuang) { // ikat kepala merah + simpul di samping
      bagianKepala.push(
        { geo: geo(T, 'ikat', () => new T.CylinderGeometry(0.042, 0.043, 0.032, 10)), bahan: M.merah, y: 0.052 },
        { geo: geo(T, 'simpul', () => new T.ConeGeometry(0.016, 0.05, 6)), bahan: M.merah, x: 0.045, y: 0.06, rz: -0.7 });
    } else { // topi seragam bertepi
      bagianKepala.push(
        { geo: geo(T, 'topi', () => new T.CylinderGeometry(0.04, 0.043, 0.045, 10)), bahan: M.topiBelanda, y: 0.062 },
        { geo: geo(T, 'tepiTopi', () => new T.CylinderGeometry(0.056, 0.056, 0.008, 12)), bahan: M.topiBelanda, y: 0.042 });
    }
    kepala.add(gabung(T, bagianKepala));

    // Lengan + senjata digabung per lengan agar ikut ayunan pivot-nya.
    const bagianKiri = [
      { geo: G.lengan, bahan: baju, y: -0.0675 },
      { geo: G.tangan, bahan: kulit, y: -0.14 },
    ];
    const bagianKanan = [
      { geo: G.lengan, bahan: baju, y: -0.0675 },
      { geo: G.tangan, bahan: kulit, y: -0.14 },
    ];
    if (senjata === 'tombak') {
      bagianKanan.push(
        { geo: geo(T, 'gagangTombak', () => new T.CylinderGeometry(0.006, 0.007, 0.48, 6)), bahan: M.kayu, y: -0.03, z: 0.01 },
        { geo: geo(T, 'mataTombak', () => new T.ConeGeometry(0.014, 0.07, 6)), bahan: M.besi, y: 0.245, z: 0.01 });
      bagianKiri.push( // perisai bundar di lengan kiri
        { geo: geo(T, 'perisai', () => new T.CylinderGeometry(0.078, 0.078, 0.014, 14)), bahan: M.kayu, x: -0.015, y: -0.13, z: 0.035, rx: Math.PI / 2 },
        { geo: geo(T, 'pusatPerisai', () => new T.SphereGeometry(0.024, 8, 6)), bahan: M.kuningan, x: -0.015, y: -0.13, z: 0.047 });
    } else if (senjata === 'senapan') {
      bagianKanan.push(
        { geo: geo(T, 'larasSenapan', () => new T.CylinderGeometry(0.007, 0.007, 0.36, 6)), bahan: M.besi, y: -0.17, z: 0.12, rx: Math.PI / 2 - 0.5 },
        { geo: geo(T, 'popor', () => new T.BoxGeometry(0.026, 0.045, 0.2)), bahan: M.kayuGelap, y: -0.1, z: 0.0, rx: -0.5 },
        { geo: geo(T, 'bayonet', () => new T.ConeGeometry(0.008, 0.07, 5)), bahan: M.besi, y: -0.26, z: 0.3, rx: Math.PI / 2 - 0.5 });
    } else if (senjata === 'keris') {
      bagianKanan.push(
        { geo: geo(T, 'keris', () => new T.ConeGeometry(0.013, 0.17, 5)), bahan: M.kuningan, y: -0.2, z: 0.01, rx: Math.PI, sz: 0.35 });
    } else if (senjata === 'sodok') { // tongkat penyodok meriam
      bagianKanan.push(
        { geo: geo(T, 'sodok', () => new T.CylinderGeometry(0.007, 0.007, 0.42, 6)), bahan: M.kayu, y: -0.13, z: 0.16, rx: Math.PI / 2 - 0.15 });
    }
    const lenganKiri = new T.Group(); lenganKiri.position.set(-0.062, 0.315, 0);
    lenganKiri.add(gabung(T, bagianKiri));
    const lenganKanan = new T.Group(); lenganKanan.position.set(0.062, 0.315, 0);
    lenganKanan.add(gabung(T, bagianKanan));
    badan.add(lenganKiri, lenganKanan);

    g.userData.parts = { badan, kepala, kakiKiri, kakiKanan, lenganKiri, lenganKanan };
    return g;
  }

  /*
   * Gerakan tiap peran. `dasar` = posisi/rotasi awal saat ditempatkan;
   * gerakan dihitung dari waktu t + fase agar pasukan tidak serempak kaku.
   */
  function gerakkanPasukan(daftar, t) {
    daftar.forEach(({ g, peran, fase, dasar }) => {
      const { badan, kepala, kakiKiri, kakiKanan, lenganKiri, lenganKanan } = g.userData.parts;
      const s = Math.sin(t * 2.2 + fase);
      g.position.x = dasar.x; g.position.z = dasar.z; g.rotation.y = dasar.rotY;
      if (peran === 'bertahan') { // kuda-kuda, tombak menusuk berkala, perisai terangkat
        kakiKiri.rotation.x = -0.52 + s * 0.07; kakiKanan.rotation.x = 0.42 - s * 0.07;
        badan.rotation.x = 0.14 + s * 0.04; badan.position.y = Math.abs(Math.sin(t * 2.2 + fase)) * 0.008;
        lenganKanan.rotation.x = -0.92 + s * 0.3; lenganKanan.rotation.z = -0.12;
        lenganKiri.rotation.x = -0.78 + Math.cos(t * 2.2 + fase) * 0.08; lenganKiri.rotation.z = 0.3;
        kepala.rotation.y = Math.sin(t * 0.9 + fase) * 0.22;
        g.position.z = dasar.z + s * 0.016; // maju-mundur seirama tusukan
      } else if (peran === 'komandan') { // keris terangkat, memberi aba-aba
        kakiKiri.rotation.x = -0.34; kakiKanan.rotation.x = 0.3;
        badan.rotation.x = 0.06; badan.rotation.y = Math.sin(t * 0.8 + fase) * 0.14;
        badan.position.y = Math.max(0, Math.sin(t * 1.7 + fase)) * 0.012;
        lenganKanan.rotation.x = -2.45 + Math.sin(t * 1.7 + fase) * 0.28; lenganKanan.rotation.z = -0.25;
        lenganKiri.rotation.x = -1.3 + Math.cos(t * 1.7 + fase) * 0.15; lenganKiri.rotation.z = 0.35;
        kepala.rotation.y = Math.sin(t * 0.8 + fase) * 0.3;
      } else if (peran === 'bendera') { // satu tangan memegang tiang, satu melambai
        kakiKiri.rotation.x = -0.2; kakiKanan.rotation.x = 0.18;
        badan.rotation.z = Math.sin(t * 1.4 + fase) * 0.05;
        lenganKiri.rotation.x = -1.15; lenganKiri.rotation.z = 0.15;
        lenganKanan.rotation.x = -2.6; lenganKanan.rotation.z = -0.5 + Math.sin(t * 3.4 + fase) * 0.4;
        kepala.rotation.x = -0.18; // menengadah ke bendera
      } else if (peran === 'maju') { // berbaris maju, senapan di tangan kanan
        const langkah = Math.sin(t * 5.4 + fase);
        kakiKiri.rotation.x = langkah * 0.68; kakiKanan.rotation.x = -langkah * 0.68;
        lenganKiri.rotation.x = -langkah * 0.55; lenganKiri.rotation.z = 0.12;
        lenganKanan.rotation.x = -0.62 + langkah * 0.07; lenganKanan.rotation.z = -0.1;
        badan.rotation.x = 0.1; badan.rotation.y = langkah * 0.07;
        badan.position.y = Math.abs(Math.cos(t * 5.4 + fase)) * 0.014;
        kepala.rotation.y = Math.sin(t * 0.7 + fase) * 0.12;
        // maju perlahan ke arah benteng lalu kembali (pingpong halus, tanpa lompat)
        const maju = (Math.sin(t * 0.42 + fase * 0.35) * 0.5 + 0.5) * 0.05;
        g.position.x = dasar.x + Math.sin(dasar.rotY) * maju;
        g.position.z = dasar.z + Math.cos(dasar.rotY) * maju;
      } else if (peran === 'mundur') { // berlari menarik diri, senjata diturunkan
        const langkah = Math.sin(t * 7 + fase);
        kakiKiri.rotation.x = langkah * 0.8; kakiKanan.rotation.x = -langkah * 0.8;
        lenganKiri.rotation.x = -langkah * 0.7; lenganKiri.rotation.z = 0.15;
        lenganKanan.rotation.x = langkah * 0.7 - 0.3; lenganKanan.rotation.z = -0.15;
        badan.rotation.x = 0.22; badan.position.y = Math.abs(Math.cos(t * 7 + fase)) * 0.018;
        kepala.rotation.y = Math.sin(t * 1.3 + fase) * 0.35; // menoleh ke belakang
      } else if (peran === 'jaga') { // berdiri menguasai benteng, senapan diturunkan
        kakiKiri.rotation.x = -0.14; kakiKanan.rotation.x = 0.14;
        badan.rotation.x = 0.03; badan.position.y = Math.sin(t * 1.6 + fase) * 0.004;
        lenganKanan.rotation.x = -0.28 + Math.sin(t * 0.9 + fase) * 0.05; lenganKanan.rotation.z = -0.08;
        lenganKiri.rotation.x = -0.12; lenganKiri.rotation.z = 0.12;
        kepala.rotation.y = Math.sin(t * 0.55 + fase) * 0.55; // mengawasi sekeliling
      } else if (peran === 'meriam') { // awak meriam: mendorong / menyodok bergantian
        const dorong = Math.sin(t * 1.9 + fase);
        kakiKiri.rotation.x = -0.65 + dorong * 0.1; kakiKanan.rotation.x = 0.5 - dorong * 0.1;
        badan.rotation.x = 0.38 + dorong * 0.09; badan.position.y = -0.015 + Math.abs(dorong) * 0.006;
        lenganKanan.rotation.x = -1.05 + dorong * 0.26; lenganKanan.rotation.z = -0.08;
        lenganKiri.rotation.x = -0.95 + dorong * 0.26; lenganKiri.rotation.z = 0.14;
        kepala.rotation.x = 0.15;
        g.position.x = dasar.x + Math.sin(dasar.rotY) * dorong * 0.018;
        g.position.z = dasar.z + Math.cos(dasar.rotY) * dorong * 0.018;
      }
    });
  }

  // ---------- SCENE 3 : pertempuran aktif di Benteng Ketimbang ----------
  // Permukaan tanah diorama berada di y≈0,125 (di atas alas pameran),
  // jadi pasukan & props yang "di dalam" adegan berdiri di ketinggian itu.
  const TANAH = 0.125;

  function kilatanMeriam(T) { // kilat + kepulan asap singkat di moncong
    palette(T); const g = new T.Group();
    const kilat = mesh(T, new T.ConeGeometry(0.07, 0.24, 8),
      mat(T, 0xffc93c, { emissive: 0xffa200, emissiveIntensity: 3, transparent: true, opacity: 0 }), 0, 0, 0.1);
    kilat.rotation.x = Math.PI / 2; g.add(kilat);
    const asap = mesh(T, new T.SphereGeometry(0.09, 8, 6), M.asap.clone(), 0, 0.03, 0.22);
    asap.material.opacity = 0; g.add(asap);
    g.userData.update = (fase) => { // fase 0..1 dalam satu siklus tembakan
      const ledak = Math.max(0, 1 - fase * 6);          // kilat sangat singkat
      kilat.material.opacity = ledak * 0.95;
      kilat.scale.setScalar(0.6 + (1 - ledak) * 0.9);
      const kepul = Math.min(1, fase * 1.6);            // asap membesar & memudar
      asap.scale.setScalar(0.5 + kepul * 1.7);
      asap.position.z = 0.22 + kepul * 0.22;
      asap.position.y = 0.03 + kepul * 0.1;
      asap.material.opacity = 0.34 * Math.sin(Math.min(1, fase * 1.15) * Math.PI);
    };
    return g;
  }

  function scene3(T) {
    palette(T); const g = new T.Group(); const dinamis = []; const pasukan = [];
    g.add(tanahGosong(T, 1.02));

    const c1 = meriam(T); c1.position.set(-0.82, TANAH, 0.44); c1.rotation.y = 0.55; g.add(c1);
    const c2 = meriam(T); c2.position.set(0.82, TANAH, 0.42); c2.rotation.y = -0.65; c2.scale.setScalar(0.9); g.add(c2);
    const kilat1 = kilatanMeriam(T); kilat1.position.set(0, 0.17, 0.26); c1.add(kilat1);
    const kilat2 = kilatanMeriam(T); kilat2.position.set(0, 0.17, 0.26); c2.add(kilat2);

    const s1 = karungPasir(T, 4); s1.position.set(-0.68, TANAH, 0.54); s1.rotation.y = 0.16; g.add(s1);
    const s2 = karungPasir(T, 3); s2.position.set(0.68, TANAH, 0.54); s2.rotation.y = -0.16; g.add(s2);

    const p1 = pagarPatah(T); p1.position.set(0, 0, -0.82); g.add(p1);
    const p2 = pagarPatah(T); p2.position.set(-0.88, 0, -0.3); p2.rotation.y = 1.1; p2.scale.setScalar(0.85); g.add(p2);

    const t1 = tombak(T, 0.3); t1.position.set(-0.36, TANAH, 0.5); t1.scale.setScalar(0.62); g.add(t1);
    const t2 = tombak(T, -0.2); t2.position.set(0.38, TANAH, 0.5); t2.scale.setScalar(0.62); g.add(t2);
    const perisai = mesh(T, new T.CylinderGeometry(0.11, 0.11, 0.02, 14), M.kayu, -0.2, TANAH + 0.04, 0.56);
    perisai.rotation.set(1.25, 0, 0.4); g.add(perisai);

    const b = bendera(T, M.merah); b.position.set(-0.72, TANAH, 0.3); b.scale.setScalar(0.68); g.add(b); dinamis.push(b);

    const a1 = apiDanAsap(T, 1.15, 8); a1.position.set(0.68, TANAH, -0.42); g.add(a1); dinamis.push(a1);
    const a2 = apiDanAsap(T, 0.7, 6); a2.position.set(-0.7, TANAH, -0.48); g.add(a2); dinamis.push(a2);

    g.add(puing(T, 8, 0.75));
    // cahaya perang: jingga dari api + langit lebih kelam terasa lewat lampu redup kemerahan
    const glow = new T.PointLight(0xff8a3a, 8, 4, 1.6); glow.position.set(0.5, 0.7, -0.4); g.add(glow);

    // Palisade prosedural tepat di depan pagar model (garis z≈0,27):
    // tiang-tiang inilah yang rubuh satu per satu di akhir narasi.
    const tiangPagar = [];
    for (let i = 0; i <= 30; i++) {
      const x = -0.87 + i * 0.058;
      if (Math.abs(x) < 0.14) continue; // celah gerbang di tengah
      const pivot = new T.Group();
      pivot.position.set(x, TANAH, 0.27 + Math.sin(i * 2.7) * 0.006);
      const h = 0.3 + ((i * 37) % 10) / 10 * 0.07;
      const tiang = mesh(T, new T.CylinderGeometry(0.02, 0.026, h, 7),
        i % 4 === 0 ? M.gosong : M.kayu, 0, h / 2, 0);
      const ujung = mesh(T, new T.ConeGeometry(0.02, 0.06, 7),
        i % 4 === 0 ? M.gosong : M.kayu, 0, h + 0.03, 0);
      pivot.add(tiang, ujung);
      pivot.userData = { urutan: Math.abs(x) / 0.87, arah: i % 3 === 0 ? -1 : 1, miring: Math.sin(i * 5.1) * 0.35 };
      g.add(pivot); tiangPagar.push(pivot);
    }

    // ----- PASUKAN -----
    // Pejuang bertahan menghadap ke depan (+Z, ke arah penyerang & kamera);
    // pasukan Belanda berbaris maju dari tepi depan menghadap gerbang (-Z).
    let varian = 0;
    const tempatkan = (pihak, peran, x, z, rotY, skala, senjata) => {
      const p = prajurit(T, pihak, varian++, senjata);
      p.position.set(x, TANAH, z); p.rotation.y = rotY; p.scale.setScalar(skala);
      g.add(p);
      pasukan.push({ g: p, pihak, peran, fase: pasukan.length * 1.37, skala, dasar: { x, z, rotY }, asal: { x, z, rotY } });
      return p;
    };
    // Barisan pejuang di depan gerbang + komandan di tengah jalan masuk
    tempatkan('pejuang', 'bertahan', -0.52, 0.4, 0.15, 0.88, 'tombak');
    tempatkan('pejuang', 'bertahan', -0.26, 0.38, -0.1, 0.88, 'tombak');
    tempatkan('pejuang', 'komandan', 0, 0.46, 0, 0.96, 'keris');
    tempatkan('pejuang', 'bertahan', 0.26, 0.38, 0.1, 0.88, 'tombak');
    tempatkan('pejuang', 'bertahan', 0.52, 0.4, -0.15, 0.88, 'tombak');
    // Awak meriam di kedua sayap + pembawa bendera
    tempatkan('pejuang', 'meriam', -0.68, 0.36, 0.55, 0.88, 'sodok');
    tempatkan('pejuang', 'meriam', 0.68, 0.34, -0.65, 0.88, null);
    tempatkan('pejuang', 'bendera', -0.62, 0.34, 0.25, 0.88, null);
    // Pasukan Belanda berbaris maju bersenapan
    tempatkan('belanda', 'maju', -0.44, 0.57, Math.PI - 0.12, 0.88, 'senapan');
    tempatkan('belanda', 'maju', -0.15, 0.61, Math.PI + 0.06, 0.88, 'senapan');
    tempatkan('belanda', 'maju', 0.15, 0.61, Math.PI - 0.06, 0.88, 'senapan');
    tempatkan('belanda', 'maju', 0.44, 0.57, Math.PI + 0.12, 0.88, 'senapan');
    gerakkanPasukan(pasukan, 0); // pose awal (juga untuk renderer kanvas cadangan)

    const tenang = typeof matchMedia === 'function' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    const halus = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
    const keadaan = { mulai: null };
    adegan3 = {
      rubuhkan() { if (keadaan.mulai === null) keadaan.mulai = -1; },
      bangunLagi() {
        keadaan.mulai = null;
        pasukan.forEach(p => {
          p.dasar = { ...p.asal }; p.peranAktif = null;
          p.g.scale.setScalar(p.skala); p.g.visible = true;
        });
        tiangPagar.forEach(pv => { pv.rotation.set(0, 0, 0); pv.position.y = TANAH; });
        b.rotation.z = 0; b.position.y = TANAH;
        a1.scale.setScalar(1); a2.scale.setScalar(1);
      },
    };
    // Urutan runtuh (±7 detik) setelah narasi selesai:
    // meriam membombardir -> palisade rubuh dari gerbang ke sayap ->
    // bendera jatuh, pejuang menarik diri & menghilang ke hutan ->
    // pasukan Belanda masuk dan berjaga, hanya mereka yang tersisa.
    function urutanRubuh(t) {
      if (keadaan.mulai === -1) keadaan.mulai = t;
      const p = tenang ? 1 : Math.min(1, (t - keadaan.mulai) / 7);
      tiangPagar.forEach(pv => {
        const lokal = halus((p - 0.08 - pv.userData.urutan * 0.3) / 0.25);
        pv.rotation.x = pv.userData.arah * lokal * 1.42;
        pv.rotation.z = pv.userData.miring * lokal;
        pv.position.y = TANAH - lokal * 0.02;
      });
      const benderaJatuh = halus((p - 0.3) / 0.3);
      b.rotation.z = -benderaJatuh * 1.35;
      pasukan.forEach((ps, i) => {
        if (ps.pihak === 'pejuang') {
          const tunda = ps.peran === 'komandan' ? 0.42 : 0.3 + (i % 4) * 0.04;
          const q = halus((p - tunda) / 0.45);
          const tanda = ps.asal.x < 0 ? -1 : 1;
          ps.peranAktif = q > 0.02 && q < 0.98 ? 'mundur' : ps.peran;
          ps.dasar.x = ps.asal.x + tanda * q * 0.62;
          ps.dasar.z = ps.asal.z - q * 0.3;
          ps.dasar.rotY = ps.asal.rotY + q * (tanda * 2.2);
          const hilang = halus((q - 0.62) / 0.38);
          ps.g.scale.setScalar(Math.max(0.001, ps.skala * (1 - hilang)));
          ps.g.visible = hilang < 1;
        } else {
          const q = halus((p - 0.35) / 0.5);
          ps.peranAktif = q >= 0.98 ? 'jaga' : 'maju';
          ps.dasar.x = ps.asal.x * (1 - q * 0.3);
          ps.dasar.z = ps.asal.z - q * 0.42;
          ps.dasar.rotY = ps.asal.rotY * (1 - q) + Math.PI * q;
        }
      });
      const apiBesar = 1 + Math.sin(Math.min(1, p * 1.4) * Math.PI) * 0.55;
      a1.scale.setScalar(apiBesar); a2.scale.setScalar(apiBesar);
      return p;
    }
    register(g, (t) => {
      dinamis.forEach(d => d.userData.update && d.userData.update(t));
      const pRubuh = keadaan.mulai === null ? null : urutanRubuh(t);
      if (!tenang) gerakkanPasukan(pasukan.map(ps =>
        ps.peranAktif ? { ...ps, peran: ps.peranAktif } : ps), t);
      else if (pRubuh !== null) gerakkanPasukan(pasukan.map(ps =>
        ps.peranAktif ? { ...ps, peran: ps.peranAktif } : ps), 0);
      if (b.userData.kain) { // kibaran bendera
        b.userData.kain.rotation.y = Math.sin(t * 3.2) * 0.28;
        b.userData.kain.scale.x = 1 + Math.sin(t * 4.1) * 0.05;
      }
      // Meriam menembak bergantian: kilat di moncong + getaran halus dentum.
      if (tenang) return;
      const bombardir = pRubuh !== null && pRubuh < 0.22;
      const siklus = (t * (bombardir ? 0.85 : 0.14)) % 1; // bombardir cepat saat benteng rubuh
      kilat1.userData.update(siklus < 0.5 ? siklus * 2 : 1);
      kilat2.userData.update(siklus < 0.5 ? 1 : (siklus - 0.5) * 2);
      const dentum = Math.max(0, 1 - Math.min(siklus, Math.abs(siklus - 0.5)) * 14);
      g.position.y = dentum * (bombardir ? 0.02 : 0.008);
      c1.position.z = 0.44 - (siklus < 0.5 ? dentum * 0.02 : 0); // hentakan mundur
      c2.position.z = 0.42 - (siklus < 0.5 ? 0 : dentum * 0.02);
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
  return {
    buat,
    rubuhkan() { if (adegan3) adegan3.rubuhkan(); },
    bangunLagi() { if (adegan3) adegan3.bangunLagi(); },
  };
})();
