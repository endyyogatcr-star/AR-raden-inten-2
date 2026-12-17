'use strict';
// Satu jam audio untuk tiga trek. Offset dipertahankan saat kartu hilang atau tab disembunyikan.
class TataSuara {
  constructor(notify = () => {}) {
    this.notify = notify;
    this.cache = new Map();
    this.nodes = [];
    this.scene = -1;
    this.serial = 0;
    this.muted = false;
    this.wanted = false;
    this.offset = 0;
    this.started = null;
  }
  unlock() {
    try {
      const AudioEngine = window.AudioContext || window.webkitAudioContext;
      if (!this.context) {
        this.context = new AudioEngine();
        this.volume = this.context.createGain();
        this.volume.gain.value = this.muted ? 0 : 1;
        this.volume.connect(this.context.destination);
        this.context.onstatechange = () => {
          if (this.context.state === 'running') { this.notify('ready'); this.sync(); }
          else if (this.wanted && !document.hidden) this.notify('blocked');
        };
      }
      // Resume must be requested synchronously inside the user's tap.
      const resumed = this.context.resume();
      resumed.then(() => { this.notify('ready'); this.sync(); }).catch(() => this.notify('blocked'));
      return resumed;
    } catch (_) { this.notify('blocked'); return Promise.resolve(); }
  }
  async buffer(path) {
    if (!this.cache.has(path)) {
      const pending = fetch(path).then(response => {
        if (!response.ok) throw new Error(path);
        return response.arrayBuffer();
      }).then(bytes => this.context.decodeAudioData(bytes));
      this.cache.set(path, pending);
      pending.catch(() => this.cache.delete(path));
    }
    return this.cache.get(path);
  }
  select(n) {
    this.hold();
    this.scene = n;
    this.offset = 0;
    // Bound decoded PCM on memory-constrained phones.
    for (const key of this.cache.keys()) if (!key.endsWith('-' + (n + 1) + '.mp3')) this.cache.delete(key);
  }
  hold() {
    this.wanted = false;
    this.serial++;
    if (this.started !== null) this.offset += Math.max(0, this.context.currentTime - this.started);
    this.started = null;
    this.nodes.forEach(node => { try { node.stop(); } catch (_) {} node.disconnect(); });
    this.nodes = [];
    if (this.mix) { this.mix.forEach(g => g.disconnect()); this.mix = null; }
  }
  play() {
    this.wanted = true;
    if (!this.context || this.context.state !== 'running') this.notify('blocked');
    else this.sync();
  }
  replay() { this.hold(); this.offset = 0; this.play(); }
  setMuted(value) {
    this.muted = value;
    if (this.volume) this.volume.gain.setTargetAtTime(value ? 0 : 1, this.context.currentTime, .025);
  }
  async sync() {
    if (!this.wanted || this.scene < 0 || this.started !== null || this.context?.state !== 'running') return;
    const token = ++this.serial;
    const n = this.scene + 1;
    const paths = ['assets/narasi-' + n, 'assets/suara/latar-' + n, 'assets/suara/sfx-' + n];
    const decoded = await Promise.allSettled(paths.map(path => this.buffer(path + '.mp3')));
    if (!this.wanted || token !== this.serial || this.context.state !== 'running') return;
    const buffers = decoded.map(x => x.status === 'fulfilled' ? x.value : null);
    if (!buffers[0]) { this.notify('unavailable'); return; }
    const ctx = this.context, start = ctx.currentTime + .045;
    this.started = start;
    this.mix = [];
    const narrationDelay = .35;
    buffers.forEach((buffer, i) => {
      if (!buffer) return;
      const loop = i === 1, delay = i === 0 ? narrationDelay : 0;
      const elapsed = Math.max(0, this.offset - delay);
      if (!loop && elapsed >= buffer.duration) {
        if (i === 0) this.notify('narration-ended');
        return;
      }
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      if (i === 0) source.onended = () => {
        // hold() menaikkan serial & mematikan wanted sebelum stop(),
        // jadi onended dari penghentian manual tidak lolos penjaga ini.
        if (this.wanted && token === this.serial) this.notify('narration-ended');
      };
      gain.gain.value = [1, .27, .40][i];
      source.buffer = buffer; source.loop = loop;
      source.connect(gain); gain.connect(this.volume);
      const when = start + Math.max(0, delay - this.offset);
      source.start(when, loop ? elapsed % buffer.duration : elapsed);
      this.nodes.push(source); this.mix.push(gain);
      if (loop) {
        const lift = Math.max(0, buffers[0].duration + narrationDelay - this.offset);
        gain.gain.setValueAtTime(.27, start + lift);
        gain.gain.linearRampToValueAtTime(.47, start + lift + 1.1);
      }
    });
    this.notify('playing');
  }
}
window.TataSuara = TataSuara;
