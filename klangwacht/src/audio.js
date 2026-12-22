// Klang wird vollstaendig zur Laufzeit erzeugt, es gibt keine Audiodateien.
export const TONES = [293.66, 349.23, 440, 523.25];
const SCALE = [146.83, 174.61, 220, 261.63, 293.66, 349.23, 440];

export class Sound {
  constructor() { this.muted = false; this.next = 0; this.hush = 0; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(c.destination);
    // Umgebung laeuft durch einen Tiefpass: In stillen Gebieten klingt alles dumpf.
    this.filter = c.createBiquadFilter();
    this.filter.type = 'lowpass'; this.filter.frequency.value = 3000;
    this.filter.connect(this.master);
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    const wind = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    wind.buffer = buf; wind.loop = true;
    f.type = 'bandpass'; f.frequency.value = 350; f.Q.value = 0.6; g.gain.value = 0.05;
    wind.connect(f).connect(g).connect(this.filter); wind.start();
  }
  toggle() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.value = this.muted ? 0 : 0.5;
  }
  tone(freq, dur = 0.6, vol = 0.2, type = 'sine', slide = 1, out = this.master) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  bell(f, vol = 0.2) { [1, 2.01, 2.76, 5.4].forEach((m, i) => this.tone(f * m, 1.8 / (i + 1), vol / (i + 1))); }
  hiss(dur = 0.15, freq = 1200, vol = 0.2) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + dur);
  }
  update(dt, hush) {
    if (!this.ctx) return;
    this.hush += (hush - this.hush) * Math.min(1, dt * 2);
    this.filter.frequency.value = 3000 - this.hush * 2750;
    this.next -= dt;
    if (this.next <= 0) {
      this.next = 1.2 + Math.random() * 2.4 + this.hush * 3;
      const f = SCALE[Math.floor(Math.random() * SCALE.length)];
      this.tone(f, 3.5, 0.06, 'triangle', 1, this.filter);
      if (Math.random() < 0.4) this.tone(f * 1.5, 3, 0.03, 'sine', 1, this.filter);
    }
  }
}
