// Fully synthesized sound effects + a looping metal riff, via WebAudio.

export type SoundName =
  | "pistol"
  | "shotgun"
  | "chaingun"
  | "pump"
  | "dryfire"
  | "door"
  | "doorclose"
  | "switch"
  | "noway"
  | "pickup"
  | "weapon"
  | "key"
  | "fireball"
  | "boom"
  | "sightZombie"
  | "sightImp"
  | "sightDemon"
  | "sightCaco"
  | "painMob"
  | "painPlayer"
  | "dieZombie"
  | "dieImp"
  | "dieDemon"
  | "dieCaco"
  | "diePlayer"
  | "claw"
  | "bite"
  | "menu"
  | "select"
  | "hit"
  | "slime";

interface NoiseOpt {
  f0: number;
  f1?: number;
  type?: BiquadFilterType;
  q?: number;
  vol: number;
  attack?: number;
  delay?: number;
}
interface ToneOpt {
  type?: OscillatorType;
  f0: number;
  f1?: number;
  dur: number;
  vol: number;
  attack?: number;
  vib?: number;
  delay?: number;
  lp?: number;
}

const MIDI = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxGain!: GainNode;
  private musicGain!: GainNode;
  private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private lx = 0;
  private ly = 0;
  private la = 0;
  musicOn = true;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private theme = 0;

  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const c = new AC();
      this.ctx = c;
      this.master = c.createGain();
      this.master.gain.value = 0.8;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      this.master.connect(comp);
      comp.connect(c.destination);
      this.sfxGain = c.createGain();
      this.sfxGain.gain.value = 0.9;
      this.sfxGain.connect(this.master);
      this.musicGain = c.createGain();
      this.musicGain.gain.value = this.musicOn ? 0.2 : 0;
      this.musicGain.connect(this.master);
      // distorted guitar-ish bus
      this.musicBus = c.createGain();
      const shaper = c.createWaveShaper();
      const curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) {
        const x = (i / 1023) * 2 - 1;
        curve[i] = Math.tanh(x * 5);
      }
      shaper.curve = curve;
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 1500;
      this.musicBus.connect(shaper);
      shaper.connect(lp);
      lp.connect(this.musicGain);
      // noise
      const len = c.sampleRate;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  }

  setListener(x: number, y: number, a: number) {
    this.lx = x;
    this.ly = y;
    this.la = a;
  }

  setMusic(on: boolean) {
    this.musicOn = on;
    if (this.ctx) this.musicGain.gain.setTargetAtTime(on ? 0.2 : 0, this.ctx.currentTime, 0.05);
  }

  // ---- building blocks ----------------------------------------------------
  private bus(sx?: number, sy?: number): AudioNode | null {
    const c = this.ctx;
    if (!c) return null;
    const g = c.createGain();
    let vol = 1;
    let pan = 0;
    if (sx !== undefined && sy !== undefined) {
      const dx = sx - this.lx,
        dy = sy - this.ly;
      const d = Math.hypot(dx, dy);
      vol = Math.max(0, 1 - d / 22);
      vol = vol * vol;
      pan = Math.sin(Math.atan2(dy, dx) - this.la) * Math.min(1, d / 3);
    }
    g.gain.value = vol;
    if (vol < 0.01) return null;
    if (c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      p.connect(this.sfxGain);
    } else g.connect(this.sfxGain);
    return g;
  }

  private noise(out: AudioNode, t: number, dur: number, o: NoiseOpt) {
    const c = this.ctx!;
    const t0 = t + (o.delay ?? 0);
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = o.type ?? "lowpass";
    f.frequency.setValueAtTime(o.f0, t0);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + dur);
    f.Q.value = o.q ?? 0.7;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(o.vol, t0 + (o.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(out);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.05);
  }

  private tone(out: AudioNode, t: number, o: ToneOpt) {
    const c = this.ctx!;
    const t0 = t + (o.delay ?? 0);
    const osc = c.createOscillator();
    osc.type = o.type ?? "square";
    osc.frequency.setValueAtTime(o.f0, t0);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + o.dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(o.vol, t0 + (o.attack ?? 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    let node: AudioNode = osc;
    if (o.lp) {
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = o.lp;
      osc.connect(f);
      node = f;
    }
    if (o.vib) {
      const lfo = c.createOscillator();
      lfo.frequency.value = 22;
      const lg = c.createGain();
      lg.gain.value = o.vib;
      lfo.connect(lg);
      lg.connect(osc.frequency);
      lfo.start(t0);
      lfo.stop(t0 + o.dur + 0.05);
    }
    node.connect(g);
    g.connect(out);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.05);
  }

  // ---- sound effects ------------------------------------------------------
  play(name: SoundName, x?: number, y?: number) {
    const c = this.ctx;
    if (!c) return;
    const out = this.bus(x, y);
    if (!out) return;
    const t = c.currentTime;
    const n = (d: number, o: NoiseOpt) => this.noise(out, t, d, o);
    const o = (o2: ToneOpt) => this.tone(out, t, o2);
    switch (name) {
      case "pistol":
        n(0.16, { f0: 5200, f1: 700, vol: 0.9, type: "lowpass" });
        n(0.08, { f0: 2600, vol: 0.5, type: "highpass" });
        o({ type: "sine", f0: 190, f1: 50, dur: 0.14, vol: 0.9 });
        break;
      case "chaingun":
        n(0.12, { f0: 4800, f1: 600, vol: 0.8 });
        o({ type: "sine", f0: 170, f1: 55, dur: 0.1, vol: 0.8 });
        break;
      case "shotgun":
        n(0.55, { f0: 3800, f1: 260, vol: 1.2 });
        n(0.2, { f0: 1800, vol: 0.5, type: "bandpass", q: 0.8 });
        o({ type: "sine", f0: 140, f1: 32, dur: 0.4, vol: 1.1 });
        break;
      case "pump":
        n(0.05, { f0: 1800, vol: 0.5, type: "bandpass", q: 3 });
        n(0.06, { f0: 1100, vol: 0.55, type: "bandpass", q: 3, delay: 0.22 });
        o({ type: "square", f0: 220, f1: 90, dur: 0.04, vol: 0.2, delay: 0.22 });
        break;
      case "dryfire":
        n(0.03, { f0: 2400, vol: 0.4, type: "bandpass", q: 4 });
        break;
      case "door":
        n(0.7, { f0: 300, f1: 1400, vol: 0.35, type: "bandpass", q: 1.2 });
        o({ type: "sawtooth", f0: 60, f1: 95, dur: 0.6, vol: 0.18, lp: 400 });
        break;
      case "doorclose":
        n(0.7, { f0: 1400, f1: 260, vol: 0.35, type: "bandpass", q: 1.2 });
        o({ type: "sawtooth", f0: 95, f1: 55, dur: 0.6, vol: 0.18, lp: 400 });
        n(0.1, { f0: 400, vol: 0.5, delay: 0.62 });
        break;
      case "switch":
        n(0.04, { f0: 3000, vol: 0.6, type: "bandpass", q: 4 });
        o({ type: "square", f0: 120, f1: 60, dur: 0.12, vol: 0.3, delay: 0.05 });
        break;
      case "noway":
        o({ type: "sawtooth", f0: 120, f1: 90, dur: 0.22, vol: 0.4, lp: 600 });
        break;
      case "pickup":
        o({ type: "square", f0: 660, dur: 0.07, vol: 0.2 });
        o({ type: "square", f0: 990, dur: 0.1, vol: 0.2, delay: 0.07 });
        break;
      case "weapon":
        o({ type: "square", f0: 440, dur: 0.08, vol: 0.22 });
        o({ type: "square", f0: 554, dur: 0.08, vol: 0.22, delay: 0.08 });
        o({ type: "square", f0: 659, dur: 0.08, vol: 0.22, delay: 0.16 });
        o({ type: "square", f0: 880, dur: 0.18, vol: 0.22, delay: 0.24 });
        break;
      case "key":
        for (let i = 0; i < 5; i++) o({ type: "triangle", f0: 523 * Math.pow(1.26, i), dur: 0.1, vol: 0.3, delay: i * 0.07 });
        break;
      case "fireball":
        n(0.45, { f0: 600, f1: 2400, vol: 0.5, type: "bandpass", q: 1 });
        o({ type: "sawtooth", f0: 420, f1: 120, dur: 0.35, vol: 0.28, lp: 1800 });
        break;
      case "boom":
        n(1.1, { f0: 1800, f1: 70, vol: 1.5 });
        o({ type: "sine", f0: 90, f1: 24, dur: 0.9, vol: 1.3 });
        break;
      case "hit":
        n(0.18, { f0: 900, f1: 200, vol: 0.7 });
        o({ type: "sine", f0: 120, f1: 50, dur: 0.14, vol: 0.5 });
        break;
      case "sightZombie":
        o({ type: "sawtooth", f0: 150, f1: 110, dur: 0.35, vol: 0.3, vib: 14, lp: 900 });
        n(0.25, { f0: 700, vol: 0.18, type: "bandpass", q: 2 });
        break;
      case "sightImp":
        o({ type: "sawtooth", f0: 260, f1: 70, dur: 0.6, vol: 0.34, vib: 30, lp: 1200 });
        n(0.5, { f0: 1500, f1: 400, vol: 0.2, type: "bandpass", q: 1.5 });
        break;
      case "sightDemon":
        o({ type: "sawtooth", f0: 110, f1: 55, dur: 0.8, vol: 0.45, vib: 18, lp: 700 });
        n(0.7, { f0: 600, f1: 200, vol: 0.3, type: "bandpass", q: 1 });
        break;
      case "sightCaco":
        o({ type: "sawtooth", f0: 80, f1: 160, dur: 0.9, vol: 0.45, vib: 10, lp: 600 });
        o({ type: "sawtooth", f0: 83, f1: 150, dur: 0.9, vol: 0.35, vib: 8, lp: 600 });
        break;
      case "painMob":
        o({ type: "sawtooth", f0: 300, f1: 140, dur: 0.2, vol: 0.32, lp: 1500 });
        n(0.12, { f0: 1200, vol: 0.2, type: "bandpass", q: 2 });
        break;
      case "painPlayer":
        o({ type: "square", f0: 230, f1: 110, dur: 0.18, vol: 0.32, lp: 1200 });
        n(0.1, { f0: 800, vol: 0.2 });
        break;
      case "dieZombie":
        o({ type: "sawtooth", f0: 240, f1: 60, dur: 0.6, vol: 0.34, vib: 12, lp: 900 });
        n(0.4, { f0: 900, f1: 200, vol: 0.2 });
        break;
      case "dieImp":
        o({ type: "sawtooth", f0: 330, f1: 40, dur: 0.85, vol: 0.38, vib: 25, lp: 1400 });
        n(0.6, { f0: 1800, f1: 200, vol: 0.28, type: "bandpass", q: 1 });
        break;
      case "dieDemon":
        o({ type: "sawtooth", f0: 140, f1: 30, dur: 1.0, vol: 0.5, vib: 16, lp: 700 });
        n(0.8, { f0: 700, f1: 120, vol: 0.35, type: "bandpass", q: 1 });
        break;
      case "dieCaco":
        o({ type: "sawtooth", f0: 200, f1: 30, dur: 1.4, vol: 0.5, vib: 6, lp: 800 });
        o({ type: "sawtooth", f0: 204, f1: 28, dur: 1.4, vol: 0.4, vib: 9, lp: 800 });
        n(1.0, { f0: 900, f1: 100, vol: 0.35 });
        break;
      case "diePlayer":
        o({ type: "square", f0: 260, f1: 40, dur: 0.9, vol: 0.4, lp: 1000, vib: 8 });
        n(0.5, { f0: 800, f1: 100, vol: 0.3 });
        break;
      case "claw":
        n(0.2, { f0: 2800, f1: 600, vol: 0.5, type: "bandpass", q: 1.5 });
        break;
      case "bite":
        n(0.18, { f0: 1500, f1: 300, vol: 0.55, type: "bandpass", q: 2 });
        o({ type: "square", f0: 160, f1: 70, dur: 0.12, vol: 0.3, lp: 800 });
        break;
      case "menu":
        o({ type: "square", f0: 330, dur: 0.05, vol: 0.16 });
        break;
      case "select":
        o({ type: "square", f0: 220, f1: 440, dur: 0.18, vol: 0.2 });
        n(0.1, { f0: 2000, vol: 0.3, type: "highpass" });
        break;
      case "slime":
        o({ type: "square", f0: 180, f1: 90, dur: 0.1, vol: 0.2, lp: 700 });
        break;
    }
  }

  // ---- music --------------------------------------------------------------
  startMusic(theme: number) {
    const c = this.ctx;
    if (!c) return;
    this.stopMusic();
    this.theme = theme;
    this.step = 0;
    this.nextTime = c.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }

  stopMusic() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private schedule() {
    const c = this.ctx;
    if (!c) return;
    const bpm = [158, 150, 136][this.theme] ?? 150;
    const dur = 60 / bpm / 4;
    if (this.nextTime < c.currentTime - 0.2) this.nextTime = c.currentTime + 0.05;
    while (this.nextTime < c.currentTime + 0.25) {
      this.playStep(this.step, this.nextTime, dur);
      this.nextTime += dur;
      this.step++;
    }
  }

  private playStep(step: number, t: number, dur: number) {
    const c = this.ctx!;
    const s16 = step % 16;
    const bar = Math.floor(step / 16) % 4;
    const roots = [40, 38, 36]; // E2, D2, C2
    const root = roots[this.theme] ?? 40;
    const P1 = [0, 0, 12, 0, 0, 15, 0, 0, 13, 0, 0, 12, 0, 10, 0, 0];
    const P2 = [0, 0, 12, 0, 0, 10, 0, 0, 8, 0, 0, 7, 8, 7, 6, 0];
    const P3 = [3, 3, 15, 3, 3, 12, 3, 3, 10, 3, 3, 8, 3, 3, 7, 5];
    const pat = [P1, P1, P2, P3][bar];
    const note = root + pat[s16];
    const f = MIDI(note);
    const accent = pat[s16] !== 0 && pat[s16] !== 3;
    // guitar chug
    for (const [type, mult, vol] of [
      ["sawtooth", 1, 0.5],
      ["square", 1.004, 0.25],
    ] as [OscillatorType, number, number][]) {
      const osc = c.createOscillator();
      osc.type = type;
      osc.frequency.value = f * mult;
      const g = c.createGain();
      const len = accent ? dur * 1.5 : dur * 0.75;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.004);
      g.gain.setValueAtTime(vol, t + len * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(g);
      g.connect(this.musicBus);
      osc.start(t);
      osc.stop(t + len + 0.02);
    }
    // drums
    const out = this.musicGain;
    if (s16 === 0 || s16 === 6 || s16 === 10 || (bar === 3 && s16 === 14)) {
      const o = c.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      const g = c.createGain();
      g.gain.setValueAtTime(0.9, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + 0.2);
    }
    if (s16 === 4 || s16 === 12) this.drumNoise(t, 0.14, 1800, "bandpass", 0.55);
    if (s16 % 2 === 0) this.drumNoise(t, 0.04, 7000, "highpass", 0.18);
    if (s16 === 0 && bar === 0) this.drumNoise(t, 0.6, 6000, "highpass", 0.2);
  }

  private drumNoise(t: number, dur: number, freq: number, type: BiquadFilterType, vol: number) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.musicGain);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }
}

export const audio = new AudioEngine();
