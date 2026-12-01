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
  const field = document.createElement('fieldset');
  field.className = 'quiz';
  field.append(item('legend', 'Apa yang terjadi setelah Benteng Ketimbang jatuh?'));
  const feedback = item('p', '');
  feedback.setAttribute('aria-live', 'polite');
  const answers = ['Raden Inten II langsung gugur di benteng.', 'Raden Inten II dan pengikutnya melanjutkan perlawanan secara gerilya.', 'Raden Inten II baru dinobatkan sebagai penguasa.'];
  answers.forEach((answer, n) => {
    const button = item('button', answer);
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    button.onclick = () => {
      field.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
      feedback.textContent = ['Coba ingat adegan keempat. Ia berhasil keluar dari Ketimbang. Silakan pilih lagi.', 'Tepat. Setelah Ketimbang jatuh, perjuangan berlanjut secara gerilya.', 'Penobatan berlangsung pada 1850, sebelum peristiwa di Ketimbang. Silakan pilih lagi.'][n];
    };
    field.append(button);
  });
  field.append(feedback);
  box.append(field);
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
  $('audio').pause();
  $('audio').src = 'assets/narasi-' + (index + 1) + '.mp3';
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
