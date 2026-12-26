// Every sound is synthesised, so there are no audio files to host.
export class Sfx {
  constructor() { this.on = true; this.quiet = false; }
  start() {
    if (this.c) { this.c.resume?.(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c = new A();
    this.out = c.createGain(); this.out.gain.value = this.on ? .7 : 0; const k = c.createDynamicsCompressor(); this.out.connect(k); k.connect(c.destination);
    const n = this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 1.6, c.sampleRate); for (let h = 0; h < 2; h++) { const q = ir.getChannelData(h); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 3.4; }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .3; this.rev.connect(rg); rg.connect(this.out);
    const f = c.createBufferSource(); f.buffer = n; f.loop = true; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 190; const g = c.createGain(); g.gain.value = .07; f.connect(lp); lp.connect(g); g.connect(this.out); f.start();
    const crack = () => { if (this.on && document.visibilityState === 'visible') this.noise(.02 + Math.random() * .03, 1800 + Math.random() * 3500, 3, .035 * Math.random(), 'bandpass', 0, .4); setTimeout(crack, 90 + Math.random() * 700); }; crack();
  }
  toggle(v) { this.on = v; if (this.out) this.out.gain.setTargetAtTime(v ? .7 : 0, this.c.currentTime, .05); }
  env(g, a, v, d) { const t = this.c.currentTime; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
  noise(d, f, q, v, type = 'bandpass', to = 0, wet = 1, a = .004) { if (!this.c || this.quiet) return; const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; b.type = type; b.Q.value = q; b.frequency.value = f; if (to) b.frequency.exponentialRampToValueAtTime(to, c.currentTime + d); this.env(g, a, v, d); s.connect(b); b.connect(g); g.connect(this.out); if (wet) g.connect(this.rev); s.start(0, Math.random()); s.stop(c.currentTime + a + d + .05); }
  tone(f, d, v, type = 'sine', to = 0, a = .002) { if (!this.c || this.quiet) return; const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + d); this.env(g, a, v, d); o.connect(g); g.connect(this.out); g.connect(this.rev); o.start(); o.stop(c.currentTime + a + d + .05); }
  clash(v = 1, low = 0) { const b = (low ? 420 : 900) * (.85 + Math.random() * .35); [1, 1.51, 2.27, 2.93, 4.07, 5.43].forEach((r, i) => this.tone(b * r, (low ? .7 : .45) / (1 + i * .3), .1 * v / (1 + i * .45), 'triangle')); this.noise(.06, 5200, .8, .35 * v, 'highpass'); }
  thud(v = 1) { this.tone(150, .22, .55 * v, 'sine', 45); this.noise(.12, 500, .7, .45 * v, 'lowpass', 120); }
  hit(v = 1) { this.thud(v); this.clash(v * .45, 1); this.noise(.1, 1500, 1, .25 * v); }
  swish(v = 1, heavy = 0) { this.noise(heavy ? .3 : .19, heavy ? 420 : 900, 1.6, .22 * v, 'bandpass', heavy ? 1100 : 3000, .4, .05); }
  step(v = .5) { this.noise(.05, 700 + Math.random() * 300, 1.2, .13 * v, 'lowpass', 200); this.tone(1900 + Math.random() * 700, .04, .012 * v, 'triangle'); }
  steam(v = 1) { this.noise(.7, 5200, .5, .22 * v, 'highpass', 2500, .6, .03); }
  holy(v = 1) { [523, 659, 784, 1046].forEach(f => this.tone(f, 1.1, .055 * v, 'sine', 0, .05)); }
  bang(v = 1) { this.noise(.05, 3000, .5, .8 * v, 'highpass'); this.noise(.45, 900, .5, .8 * v, 'lowpass', 90); this.tone(120, .3, .7 * v, 'sine', 32); }
  wind(v = 1) { this.noise(.9, 500, 1.4, .3 * v, 'bandpass', 1500, .7, .15); }
  chime(v = 1) { [1240, 1865, 2480, 3110].forEach((f, i) => this.tone(f * (.97 + Math.random() * .06), .8, .045 * v / (1 + i * .3), 'sine', 0, .01)); }
  crumble(v = 1) { for (let i = 0; i < 9; i++) setTimeout(() => { this.noise(.06, 500 + Math.random() * 2500, 2, .2 * v); this.tone(500 + Math.random() * 1700, .14, .035 * v, 'triangle'); }, i * 45 + Math.random() * 50); }
  place() { this.tone(210, .09, .3, 'sine', 110); this.noise(.05, 1100, 1, .18, 'lowpass'); }
  tick() { this.noise(.02, 3200, 4, .16); }
  bell() { [196, 392, 466, 588, 784].forEach((f, i) => this.tone(f, 2.6 / (1 + i * .3), .14 / (1 + i * .4))); }
}
