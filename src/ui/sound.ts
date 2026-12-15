/** All sound is synthesised, so there is nothing to license and nothing to download. */
export class Sound {
  private ctx?: AudioContext;
  private out!: GainNode;
  private engine?: { osc: OscillatorNode; sub: OscillatorNode; gain: GainNode; filter: BiquadFilterNode };
  private siren?: { osc: OscillatorNode; gain: GainNode };
  private skid?: GainNode;
  private rain?: GainNode;
  private beat = 0;
  private timer = 0;
  muted = false;

  /** Browsers only allow sound after a click, so this is called from the start button. */
  start(threeWheeler: boolean) {
    if (this.ctx) return;
    const c = (this.ctx = new AudioContext());
    // A shared link can start without a click; sound then joins in at the first touch.
    for (const e of ["pointerdown", "keydown"]) addEventListener(e, () => void (this.ctx?.state === "suspended" && this.ctx.resume()));
    this.out = c.createGain();
    this.out.gain.value = 0.5;
    const limit = c.createDynamicsCompressor();
    this.out.connect(limit).connect(c.destination);

    const osc = c.createOscillator();
    const sub = c.createOscillator();
    osc.type = threeWheeler ? "square" : "sawtooth";
    sub.type = "triangle";
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 400;
    const gain = c.createGain();
    gain.gain.value = 0;
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain).connect(this.out);
    osc.start();
    sub.start();
    this.engine = { osc, sub, gain, filter };

    const s = c.createOscillator();
    s.type = "triangle";
    const sg = c.createGain();
    sg.gain.value = 0;
    s.connect(sg).connect(this.out);
    s.start();
    this.siren = { osc: s, gain: sg };

    const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const bed = (type: BiquadFilterType, freq: number) => {
      const src = c.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const g = c.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.out);
      src.start();
      return g;
    };
    this.skid = bed("bandpass", 1700);
    this.rain = bed("highpass", 2600);
    this.timer = window.setInterval(() => this.music(), 120);
  }

  mute(on = !this.muted) {
    this.muted = on;
    if (this.ctx) this.out.gain.setTargetAtTime(on ? 0 : 0.5, this.ctx.currentTime, 0.05);
  }

  frame(s: { driving: boolean; speed: number; top: number; slip: number; chase: number; rain: boolean; t: number }) {
    if (!this.ctx || !this.engine) return;
    const now = this.ctx.currentTime;
    const k = Math.min(1, s.speed / s.top);
    const gear = (k * 3.2) % 1;
    const f = 46 + k * 46 + gear * 34;
    this.engine.osc.frequency.setTargetAtTime(f, now, 0.05);
    this.engine.sub.frequency.setTargetAtTime(f / 2, now, 0.05);
    this.engine.filter.frequency.setTargetAtTime(260 + k * 900, now, 0.08);
    this.engine.gain.gain.setTargetAtTime(s.driving ? 0.05 + k * 0.05 : 0, now, 0.1);
    this.siren!.osc.frequency.setTargetAtTime(620 + Math.sign(Math.sin(s.t * 7)) * 130, now, 0.03);
    this.siren!.gain.gain.setTargetAtTime(s.chase * 0.07, now, 0.1);
    this.skid!.gain.setTargetAtTime(s.driving ? Math.min(0.14, Math.max(0, s.slip - 2.4) * 0.035) : 0, now, 0.05);
    this.rain!.gain.setTargetAtTime(s.rain ? 0.05 : 0, now, 0.4);
    this.chase = s.chase;
  }
  private chase = 0;

  private note(freq: number, len: number, vol: number, type: OscillatorType = "triangle", delay = 0, slide = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + len + 0.02);
  }

  horn() {
    for (const f of [430, 542]) this.note(f, 0.28, 0.16, "square");
  }
  farHorn(d: number) {
    const v = Math.max(0, 0.09 * (1 - d / 70));
    if (v) for (const f of [370, 466]) this.note(f, 0.22, v, "square");
  }
  pick() {
    this.note(660, 0.1, 0.16);
    this.note(990, 0.16, 0.16, "triangle", 0.07);
  }
  buzz() {
    for (const d of [0, 0.22, 0.44]) this.note(92, 0.16, 0.22, "square", d);
  }
  star() {
    this.note(1320, 0.3, 0.12, "triangle", 0, 0.6);
    this.note(220, 0.35, 0.18, "sawtooth", 0.02, 0.6);
  }
  thud(force: number) {
    this.note(90, 0.22, Math.min(0.4, force * 0.04), "sine", 0, 0.35);
  }
  dump() {
    for (let i = 0; i < 34; i++) this.note(130 + Math.random() * 130, 0.1, 0.12, "sine", 0.45 + i * 0.055 + Math.random() * 0.04, 0.5);
  }
  win() {
    [523, 659, 784, 1047].forEach((f, i) => this.note(f, 0.34, 0.15, "triangle", i * 0.11));
  }
  lose() {
    [392, 330, 262, 196].forEach((f, i) => this.note(f, 0.36, 0.16, "sawtooth", i * 0.15));
  }

  /** A little street groove that gets busier during a chase. */
  private music() {
    if (!this.ctx || this.muted || document.hidden) return;
    const i = this.beat++ % 32;
    const hot = this.chase > 0;
    const root = [55, 55, 65.4, 49][Math.floor(i / 8)];
    if (i % 8 === 0 || i % 8 === 5 || (hot && i % 4 === 2)) this.note(i % 8 === 5 ? root * 1.5 : root, 0.26, 0.13, "triangle");
    if (i % 8 === 0 || i % 8 === 3 || i % 8 === 6) this.note(170, 0.12, 0.1, "sine", 0, 0.3);
    if (i % 4 === 2) this.note(2400, 0.03, 0.018, "square");
    if (hot && i % 2 === 1) this.note(3800, 0.02, 0.014, "square");
    const tune = [0, 0, 7, 0, 10, 0, 12, 0, 0, 10, 0, 7, 0, 5, 0, 3, 0, 0, 7, 0, 12, 0, 15, 0, 14, 0, 12, 0, 10, 0, 7, 0][i];
    if (tune) this.note(root * 4 * 2 ** (tune / 12), 0.2, 0.026, "sawtooth", 0, 0.995);
  }

  stop() {
    clearInterval(this.timer);
    void this.ctx?.close();
    this.ctx = undefined;
  }
}
