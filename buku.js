'use strict';
const $ = id => document.getElementById(id);
const isAR = document.body.classList.contains('ar-body');
const params = new URLSearchParams(location.search);
let active = Math.max(0, Math.min(4, (parseInt(params.get('adegan'), 10) || 1) - 1));
function item(tag, text) {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
}
function updateQuiz() {
  const box = $('kuis');
  box.replaceChildren();
  if (active !== 4) return;
  // Tiga pertanyaan kuis, jawabannya tersebar di adegan 1, 2, dan 4.
  const soal = [
    {
      tanya: 'Di mana Benteng Ketimbang dibangun untuk menjaga tanah Lampung?',
      pilihan: ['Di kaki Gunung Rajabasa.', 'Di tengah Kota Bandar Lampung.', 'Di seberang Selat Sunda.'],
      benar: 0,
      umpan: ['Tepat. Ketimbang berdiri di kaki Rajabasa, di ujung selatan Sumatra.',
              'Belum tepat. Ingat adegan pertama: benteng itu berada di kaki gunung. Silakan pilih lagi.',
              'Belum tepat. Benteng itu masih di tanah Lampung. Silakan pilih lagi.'],
    },
    {
      tanya: 'Berapa usia Raden Inten II ketika mulai memimpin perlawanan?',
      pilihan: ['Dua belas tahun.', 'Enam belas tahun.', 'Dua puluh satu tahun.'],
      benar: 1,
      umpan: ['Belum tepat. Ia memang sangat muda, tetapi sedikit lebih tua dari itu. Silakan pilih lagi.',
              'Tepat. Ia memimpin pada usia enam belas tahun.',
              'Belum tepat. Ia mulai memimpin jauh lebih muda. Silakan pilih lagi.'],
    },
    {
      tanya: 'Apa yang terjadi setelah Benteng Ketimbang jatuh?',
      pilihan: ['Raden Inten II langsung gugur di benteng.',
                'Raden Inten II dan pengikutnya melanjutkan perlawanan secara gerilya.',
                'Raden Inten II baru dinobatkan sebagai penguasa.'],
      benar: 1,
      umpan: ['Coba ingat adegan keempat. Ia berhasil keluar dari Ketimbang. Silakan pilih lagi.',
              'Tepat. Setelah Ketimbang jatuh, perjuangan berlanjut secara gerilya.',
              'Penobatan berlangsung pada 1850, sebelum peristiwa di Ketimbang. Silakan pilih lagi.'],
    },
  ];
  const judul = item('h3', 'Kuis — tiga pertanyaan');
  judul.className = 'quiz-title';
  box.append(judul);
  const selesai = item('p', '');
  selesai.className = 'quiz-done';
  selesai.setAttribute('aria-live', 'polite');
  const terjawabBenar = new Set();
  soal.forEach((s, nomor) => {
    const field = document.createElement('fieldset');
    field.className = 'quiz';
    field.append(item('legend', (nomor + 1) + '. ' + s.tanya));
    const feedback = item('p', '');
    feedback.setAttribute('aria-live', 'polite');
    s.pilihan.forEach((pilihan, n) => {
      const button = item('button', pilihan);
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      button.onclick = () => {
        field.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
        feedback.textContent = s.umpan[n];
        if (n === s.benar) terjawabBenar.add(nomor); else terjawabBenar.delete(nomor);
        selesai.textContent = terjawabBenar.size === soal.length
          ? 'Semua pertanyaan terjawab benar. Kamu sudah mengikuti jejak Rajabasa sampai akhir.'
          : '';
      };
      field.append(button);
    });
    field.append(feedback);
    box.append(field);
  });
  box.append(selesai);
}
// Mode baca juga bisa dipakai langsung dari ZIP setelah diekstrak, tanpa server.
const latarBaca = isAR ? null : new Audio();
const efekBaca = isAR ? null : new Audio();
function mulaiAudioBaca() {
  $('audio').play().catch(() => {});
}
if (!isAR) {
  const suara = $('audio');
  latarBaca.loop = true; latarBaca.volume = .22; efekBaca.volume = .30;
  let lastSfx = '';
  suara.addEventListener('play', () => {
    const key = String(active + 1);
    if (latarBaca.dataset.scene !== key) {
      latarBaca.dataset.scene = key;
      latarBaca.src = 'assets/suara/latar-' + key + '.mp3';
      efekBaca.src = 'assets/suara/sfx-' + key + '.mp3';
      lastSfx = '';
    }
    latarBaca.play().catch(() => {});
    if (lastSfx !== key || suara.currentTime < .20) {
      lastSfx = key; efekBaca.currentTime = 0; efekBaca.play().catch(() => {});
    }
  });
  suara.addEventListener('pause', () => { latarBaca.pause(); efekBaca.pause(); });
  suara.addEventListener('volumechange', () => {
    latarBaca.muted = efekBaca.muted = suara.muted;
    latarBaca.volume = .22 * suara.volume; efekBaca.volume = .30 * suara.volume;
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) suara.pause(); });
  window.addEventListener('pagehide', () => { suara.pause(); latarBaca.pause(); efekBaca.pause(); });
}
function setPage(index, focus = false) {
  active = index;
  const s = KISAH[index];
  $('judul').textContent = s.title;
  $('bagian').textContent = 'Adegan ' + (index + 1) + ' / 5 · ' + s.part;
  $('periode').textContent = s.period;
  $('narasi').textContent = s.narration;
  $('aksi').textContent = s.action;
  $('isi-rincian').textContent = s.detail;
  $('rincian').open = false;
  if (!isAR) {
    $('audio').pause();
    $('audio').src = 'assets/narasi-' + (index + 1) + '.mp3';
    if (focus) mulaiAudioBaca();
  }
  $('mundur').disabled = index === 0;
  $('maju').textContent = index === 4 ? 'Ulangi cerita' : 'Lanjut';
  const progress = document.querySelector('.progress');
  progress.replaceChildren(...KISAH.map((_, n) => {
    const dot = document.createElement('span');
    if (n <= index) dot.className = 'done';
    return dot;
  }));
  updateQuiz();
  if (isAR) {
    $('alih-baca').href = 'index.html?adegan=' + (index + 1);
    $('cadangan').href = $('alih-baca').href;
    document.dispatchEvent(new CustomEvent('ganti-adegan', {detail:index}));
  } else {
    $('sampul').hidden = $('daftar').hidden = true;
    $('pembaca').hidden = false;
    $('gambar').src = 'assets/' + s.image;
    $('gambar').alt = s.alt;
    $('alih-ar').href = 'ar.html?adegan=' + (index + 1);
    $('alih-studio').href = 'ar.html?mode=studio&adegan=' + (index + 1);
  }
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.set('adegan', String(index + 1));
    url.hash = '';
    history.replaceState(null, '', url);
  }
  if (focus && !isAR) {
    $('judul').focus({preventScroll:true});
    $('pembaca').scrollIntoView({block:'start',behavior:'instant'});
  }
}
$('mundur').onclick = () => setPage(Math.max(0, active - 1), true);
$('maju').onclick = () => setPage((active + 1) % KISAH.length, true);
if (isAR) {
  setPage(active);
} else {
  KISAH.forEach((s, n) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = '?adegan=' + (n + 1);
    a.append(item('small', String(n + 1).padStart(2,'0') + ' · ' + s.part), item('strong',s.title));
    a.onclick = ev => { ev.preventDefault(); setPage(n, true); };
    li.append(a); $('toc').append(li);
  });
  SUMBER.forEach(s => {
    const li = document.createElement('li');
    const a = item('a', s.title);
    a.href = s.url; a.target = '_blank'; a.rel = 'noopener';
    li.append(a, item('p',s.note)); $('bibliografi').append(li);
  });
  $('mulai').onclick = () => setPage(0, true);
  if (params.has('adegan')) setPage(active);
}
