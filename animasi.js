'use strict';
/*
 * animasi.js — Animasi bergerak untuk semua diorama Jejak Rajabasa.
 *
 * File .glb saat ini tidak membawa klip animasi / skin (hasil export statis),
 * jadi gerakannya dibuat prosedural di sini, tanpa mengubah .glb:
 *
 *   1. Animasi masuk  : model naik + membesar halus saat kartu terbaca /
 *                       adegan berganti, bukan muncul mendadak.
 *   2. Gerak idle     : diorama melayang sangat halus; figur Raden Inten II
 *                       (node terpisah di .glb) bernapas dan menoleh pelan.
 *   3. Kehidupan scene: burung berputar di atas Rajabasa / taman warisan,
 *                       daun melayang di hutan, partikel cahaya emas di
 *                       sekitar figur. Scene perang dibiarkan diurus
 *                       perang.js (api, asap, pasukan) agar tidak ramai.
 *
 * Kalau suatu saat .glb diexport ulang DENGAN klip animasi (mis. dari
 * Blender), klip itu otomatis diputar lewat AnimationMixer di bawah —
 * tidak perlu mengubah kode lagi.
 *
 * Loop berhenti sendiri saat model dibuang (ganti adegan / keluar mode),
 * sama seperti perang.js. Pengguna yang mengaktifkan "kurangi gerakan"
 * (prefers-reduced-motion) tidak diberi gerakan melayang/berputar.
 */
window.Animasi = (() => {
  const animated = new Set();
  let raf = null, last = 0;
  const kurangiGerakan = () =>
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches;

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const t = now * 0.001, dt = Math.min(0.05, t - (last || t)); last = t;
    animated.forEach(entry => {
      if (entry.group.parent) entry.seen = true;
      else if (entry.seen) { animated.delete(entry); return; }
      // entry yang belum terpasang ke panggung (baru selesai dimuat)
      // diberi kesempatan sampai benar-benar ditambahkan kamera.js.
      entry.update(t, dt);
    });
    if (!animated.size && raf) { cancelAnimationFrame(raf); raf = null; last = 0; }
  }
  function register(group, update) {
    animated.add({ group, update, seen: false });
    if (!raf) raf = requestAnimationFrame(tick);
  }

  const easeOutBack = x => { const c = 1.70158, u = x - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
  const clamp01 = x => Math.max(0, Math.min(1, x));

  // ---------- burung: badan kerucut + dua sayap mengepak, berputar mengelilingi diorama ----------
  function burung(T, warna) {
    const g = new T.Group();
    const bahan = new T.MeshStandardMaterial({ color: warna, roughness: 0.9, flatShading: true, side: T.DoubleSide });
    const badan = new T.Mesh(new T.ConeGeometry(0.022, 0.11, 7), bahan);
    badan.rotation.x = Math.PI / 2; g.add(badan); // ujung kerucut menghadap +Z (arah terbang)
    const sayapGeo = new T.PlaneGeometry(0.13, 0.045);
    sayapGeo.translate(0.065, 0, 0); // engsel di pangkal sayap
    const kiri = new T.Mesh(sayapGeo, bahan);
    const kanan = new T.Mesh(sayapGeo, bahan); kanan.scale.x = -1;
    g.add(kiri, kanan);
    g.userData.kepak = (t, fase) => {
      const a = Math.sin(t * 9 + fase) * 0.75;
      kiri.rotation.z = a; kanan.rotation.z = -a;
    };
    return g;
  }

  // ---------- partikel melayang: daun hijau / cahaya emas ----------
  function partikel(T, { warna, jumlah, mode, tinggi }) {
    const g = new T.Group(); const butir = [];
    const bahan = mode === 'cahaya'
      ? new T.MeshBasicMaterial({ color: warna, transparent: true, opacity: 0.85 })
      : new T.MeshStandardMaterial({ color: warna, roughness: 0.95, flatShading: true, side: T.DoubleSide, transparent: true, opacity: 0.92 });
    const geo = mode === 'cahaya'
      ? new T.SphereGeometry(0.011, 6, 5)
      : new T.PlaneGeometry(0.035, 0.022);
    for (let i = 0; i < jumlah; i++) {
      const p = new T.Mesh(geo, bahan);
      // sebaran deterministik (tanpa Math.random) agar tampilan konsisten
      p.userData = {
        x: Math.sin(i * 12.9898) * 0.88,
        z: Math.cos(i * 7.233) * 0.5,
        fase: (i * 0.618) % 1,
        putar: 0.6 + ((i * 37) % 10) / 9,
      };
      butir.push(p); g.add(p);
    }
    g.userData.update = t => {
      butir.forEach(p => {
        const u = p.userData;
        if (mode === 'cahaya') { // naik perlahan lalu mengulang dari bawah
          const naik = (u.fase + t * 0.045) % 1;
          p.position.set(
            u.x + Math.sin(t * 0.7 + u.fase * 9) * 0.06,
            0.18 + naik * Math.max(0.4, tinggi - 0.1),
            u.z + Math.cos(t * 0.5 + u.fase * 7) * 0.05);
          const k = 0.7 + Math.sin(t * 2.4 + u.fase * 12) * 0.35; // berkelip
          p.scale.setScalar(Math.max(0.25, k));
        } else { // daun jatuh berputar, terbawa angin menyamping
          const jatuh = (u.fase + t * 0.055) % 1;
          p.position.set(
            u.x + Math.sin(t * 0.9 + u.fase * 11) * 0.09,
            0.16 + (1 - jatuh) * Math.max(0.35, tinggi - 0.05),
            u.z + Math.cos(t * 0.6 + u.fase * 5) * 0.06);
          p.rotation.set(t * u.putar + u.fase * 6, t * u.putar * 0.7, u.fase * 3);
        }
      });
    };
    return g;
  }

  /*
   * pasang(T, outer, scene, index, clips)
   *   outer : grup terluar diorama (yang ditambahkan ke panggung)
   *   scene : gltf.scene di dalamnya
   *   clips : gltf.animations (boleh kosong)
   */
  function pasang(T, outer, scene, index, clips) {
    const tinggi = outer.userData.height || 0.8;
    const tenang = kurangiGerakan();

    // Klip animasi bawaan .glb (jika ada) selalu diputar.
    let mixer = null;
    if (clips && clips.length) {
      mixer = new T.AnimationMixer(scene);
      clips.forEach(clip => mixer.clipAction(clip).play());
    }
    if (tenang && !mixer) return; // hormati prefers-reduced-motion

    // Figur Raden Inten II adalah node terpisah di scene 2, 4, dan 5.
    let figur = null;
    scene.traverse(o => { if (!figur && /^Figur[ _]Raden[ _]Inten/.test(o.name || '')) figur = o; });
    const dasarFigur = figur && {
      y: figur.position.y, rotY: figur.rotation.y,
      skala: figur.scale.clone(),
    };

    // Kehidupan tambahan per adegan (scene 3 perang diurus perang.js).
    const hidup = new T.Group(); const burungList = []; let butir = null;
    const tambahBurung = (jumlah, warna, radius, ketinggian, kecepatan) => {
      for (let i = 0; i < jumlah; i++) {
        const b = burung(T, warna);
        b.userData.orbit = { radius: radius + i * 0.09, ketinggian: ketinggian + i * 0.07, kecepatan, fase: i * 2.15 };
        burungList.push(b); hidup.add(b);
      }
    };
    if (!tenang) {
      if (index === 0) {          // Rajabasa: burung + daun
        tambahBurung(3, 0x3d4a42, 0.78, tinggi + 0.22, 0.32);
        butir = partikel(T, { warna: 0x6d8a4f, jumlah: 12, mode: 'daun', tinggi });
      } else if (index === 1) {   // Figur besar: cahaya emas naik
        butir = partikel(T, { warna: 0xffd98a, jumlah: 16, mode: 'cahaya', tinggi });
      } else if (index === 3) {   // Gerilya: daun hutan
        tambahBurung(2, 0x46523f, 0.82, tinggi + 0.18, 0.26);
        butir = partikel(T, { warna: 0x7a8a4a, jumlah: 12, mode: 'daun', tinggi });
      } else if (index === 4) {   // Warisan: burung + cahaya emas
        tambahBurung(3, 0x54483a, 0.8, tinggi + 0.24, 0.3);
        butir = partikel(T, { warna: 0xffe2a3, jumlah: 14, mode: 'cahaya', tinggi });
      }
      if (butir) hidup.add(butir);
      if (hidup.children.length) outer.add(hidup);
    }

    const mulai = performance.now() * 0.001;
    if (!tenang) { // pose awal animasi masuk, agar frame pertama tidak melompat
      outer.scale.setScalar(0.86); outer.position.y = -0.07; outer.rotation.y = -0.22;
    }
    register(outer, (t, dt) => {
      if (mixer) mixer.update(dt);
      if (tenang) return;
      const umur = t - mulai;

      // 1) Animasi masuk (±0,95 detik): naik, membesar, berputar menetap.
      const masuk = clamp01(umur / 0.95);
      const e = easeOutBack(masuk);
      const skalaMasuk = 0.86 + 0.14 * e;

      // 2) Idle: melayang sangat halus (scene perang lebih tenang,
      //    getaran dentumnya sudah diurus perang.js).
      const goyang = index === 2 ? 0.35 : 1;
      outer.scale.setScalar(skalaMasuk);
      outer.position.y = (1 - masuk) * -0.07 + Math.sin(t * 1.15 + index * 1.7) * 0.011 * goyang * masuk;
      outer.rotation.y = (1 - e) * -0.22;
      outer.rotation.z = Math.sin(t * 0.8 + index) * 0.006 * goyang * masuk;

      // Figur bernapas + menoleh pelan (pivot node ada di kaki figur).
      if (figur && dasarFigur) {
        const napas = Math.sin(t * 1.6);
        figur.position.y = dasarFigur.y + Math.max(0, napas) * 0.004;
        figur.rotation.y = dasarFigur.rotY + Math.sin(t * 0.5) * (index === 1 ? 0.07 : 0.045);
        figur.scale.set(
          dasarFigur.skala.x * (1 + napas * 0.004),
          dasarFigur.skala.y * (1 + napas * 0.007),
          dasarFigur.skala.z * (1 + napas * 0.004));
      }

      // Burung mengelilingi diorama sambil mengepak.
      burungList.forEach(b => {
        const o = b.userData.orbit, a = t * o.kecepatan + o.fase;
        b.position.set(Math.cos(a) * o.radius, o.ketinggian + Math.sin(t * 1.3 + o.fase) * 0.035, Math.sin(a) * o.radius * 0.72);
        b.rotation.y = -a; // menghadap arah gerak singgung orbit
        b.rotation.z = 0.18; // sedikit miring saat membelok
        b.userData.kepak(t, o.fase * 3);
      });
      if (butir) butir.userData.update(t);
    });
  }

  return { pasang };
})();
