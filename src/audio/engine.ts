// Every sound on the site is synthesised live with the Web Audio API:
// balloon pops, lock ticks, rocket whistles, booms (delayed after the flash, like real life),
// crackle, poo vaanam hiss, and a music box that plays Happy Birthday. No audio files needed.

import { clamp, rand } from '../lib/util';

type Voice = [ratio: number, amp: number, decay: number];
const MUSIC_BOX: Voice[] = [
  [1, 1, 2.2],
  [2, 0.16, 0.9],
  [3, 0.06, 0.5],
  [4.2, 0.09, 0.35],
  [5.43, 0.04, 0.2],
];

const NOTE = {
  C3: 130.81, D3: 146.83, G3: 196.0, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, Fs4: 369.99, G4: 392.0, A4: 440,
  D5: 587.33, E5: 659.25, Fs5: 739.99, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.5, G6: 1567.98,
};

class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private reverbIn!: GainNode;
  private noise!: AudioBuffer;
  private ambient: { stop: (fade?: number) => void } | null = null;
  private track: HTMLAudioElement | null = null;
  muted = false;
  private listeners = new Set<(m: boolean) => void>();

  constructor() {
    // sound is always on when the page opens: a mute tapped by accident shouldn't silence her midnight
    try {
      localStorage.removeItem('bday-muted');
    } catch {
      /* private mode */
    }
  }

  /** Must be called from a user gesture (tap/click). Safe to call repeatedly. */
  init() {
    if (this.ctx) {
      if (this.ctx.state !== 'running') {
        // inside a gesture: a one-sample sound unlocks iOS output, then resume the clock
        try {
          const s = this.ctx.createBufferSource();
          s.buffer = this.ctx.createBuffer(1, 1, 22050);
          s.connect(this.ctx.destination);
          s.start(0);
        } catch {
          /* ignore */
        }
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    // 'playback' gives the audio thread big buffers: a busy phone (3D, video, animation) can't starve it into
    // crackles. Music goes straight to the speakers: no compressor, because the browser's compressor adds its own
    // make-up gain, which lifted the songs' quiet hiss and clipped their peaks (the "noise" heard on phones).
    const ctx = new AC({ latencyHint: 'playback' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.92;
    this.master.connect(ctx.destination);

    // only the synthesized effects (pops, crackers) pass a gentle limiter, so a big burst can't clip
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.12;
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.72;
    this.sfx.connect(limiter).connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0.88;
    this.music.connect(this.master);

    const conv = ctx.createConvolver();
    conv.buffer = this.makeImpulse(3.2, 2.4);
    this.reverbIn = ctx.createGain();
    const wet = ctx.createGain();
    wet.gain.value = 0.42;
    this.reverbIn.connect(conv).connect(wet).connect(this.master);

    this.noise = this.makeNoise(2.5);
    // iOS needs a sound started inside the gesture to unlock output
    const s = ctx.createBufferSource();
    s.buffer = ctx.createBuffer(1, 1, 22050);
    s.connect(ctx.destination);
    s.start(0);
    ctx.resume().catch(() => {});
  }

  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /** Resolves once the audio clock is running (immediately if it already is). */
  whenRunning(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return Promise.reject(new Error('no audio'));
    if (ctx.state === 'running') return Promise.resolve();
    return ctx.resume().then(() => (ctx.state === 'running' ? undefined : Promise.reject(new Error('suspended'))));
  }

  onMuteChange(fn: (m: boolean) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(m ? 0 : 0.92, t, 0.08);
    }
    if (this.track) this.track.muted = m;
    this.listeners.forEach((fn) => fn(m));
  }

  // ── building blocks ──────────────────────────────────────
  private makeNoise(seconds: number) {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  private makeImpulse(seconds: number, decay: number) {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // early reflections + smooth tail
        const er = i < ctx.sampleRate * 0.08 && Math.random() < 0.004 ? (Math.random() * 2 - 1) * 0.8 : 0;
        d[i] = ((Math.random() * 2 - 1) * Math.pow(1 - t, decay) + er) * 0.9;
      }
    }
    return buf;
  }

  /** A panned output with optional reverb send; auto-disconnects after `life` seconds. */
  private out(pan = 0, reverb = 0, life = 3, bus: GainNode = this.sfx): GainNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    let tail: AudioNode = g;
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      g.connect(p);
      tail = p;
    }
    tail.connect(bus);
    let send: GainNode | null = null;
    if (reverb > 0) {
      send = ctx.createGain();
      send.gain.value = reverb;
      tail.connect(send);
      send.connect(this.reverbIn);
    }
    setTimeout(() => {
      try {
        g.disconnect();
        tail.disconnect();
        send?.disconnect();
      } catch {
        /* already gone */
      }
    }, (life + 0.5) * 1000);
    return g;
  }

  private env(t: number, peak: number, attack: number, decay: number, dest: AudioNode) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(dest);
    return g;
  }

  private noiseSrc(t: number, dur: number, dest: AudioNode) {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    s.connect(dest);
    s.start(t, Math.random() * 2);
    s.stop(t + dur + 0.02);
    return s;
  }

  private filter(type: BiquadFilterType, freq: number, q = 0.7, dest?: AudioNode) {
    const f = this.ctx!.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    if (dest) f.connect(dest);
    return f;
  }

  private osc(type: OscillatorType, freq: number, t: number, dur: number, dest: AudioNode) {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  private now() {
    return this.ctx!.currentTime + 0.005;
  }

  // ── SFX ──────────────────────────────────────────────────
  pop(pan = 0, strength = 1) {
    if (!this.ctx) return;
    const t = this.now();
    const v = 0.85 + Math.random() * 0.3; // every balloon is a slightly different size
    const o = this.out(pan, 0.34, 1.6);
    // the crack: a near-instant broadband transient
    this.noiseSrc(t, 0.004, this.env(t, 1.0 * strength, 0.0002, 0.003, o));
    // the burst body
    this.noiseSrc(t, 0.09, this.filter('highpass', 700 * v, 0.6, this.env(t, 0.85 * strength, 0.0006, 0.06, o)));
    this.noiseSrc(t, 0.035, this.filter('bandpass', 2400 * v, 1.1, this.env(t, 0.32 * strength, 0.0004, 0.022, o)));
    // the latex slapping back
    this.noiseSrc(t + 0.004, 0.04, this.filter('bandpass', 1300 * v, 2.5, this.env(t + 0.004, 0.28 * strength, 0.001, 0.03, o)));
    this.noiseSrc(t + 0.028, 0.02, this.filter('bandpass', 900 * v, 2.0, this.env(t + 0.028, 0.12 * strength, 0.001, 0.015, o)));
    // the air leaving
    const thump = this.osc('sine', 165 / v, t, 0.13, this.env(t, 0.45 * strength, 0.001, 0.1, o));
    thump.frequency.exponentialRampToValueAtTime(45, t + 0.09);
  }

  // (the small, frequent clicks below are dry: a reverb send would wake the 3.2 s convolver on every click, extra
  // work for the sound card's thread while a song plays)
  tick(pan = 0) {
    if (!this.ctx) return;
    const t = this.now();
    const o = this.out(pan, 0, 0.3);
    this.noiseSrc(t, 0.015, this.filter('bandpass', 3300, 6, this.env(t, 0.32, 0.0005, 0.022, o)));
    this.osc('sine', 2150, t, 0.04, this.env(t, 0.05, 0.0005, 0.03, o));
  }

  clunk() {
    if (!this.ctx) return;
    const t = this.now();
    const o = this.out(0, 0.35, 2);
    const low = this.osc('sine', 110, t, 0.4, this.env(t, 0.8, 0.002, 0.33, o));
    low.frequency.exponentialRampToValueAtTime(62, t + 0.25);
    this.noiseSrc(t, 0.15, this.filter('lowpass', 520, 0.8, this.env(t, 0.5, 0.001, 0.12, o)));
    [1180, 1765, 2480, 3310].forEach((f, i) => this.osc('sine', f, t + 0.01, 1, this.env(t + 0.01, 0.05 / (i + 1), 0.002, 0.9, o)));
  }

  /** One split-flap card falling: a dry clack (quiet for seconds, fuller for bigger units). */
  flap(level = 0.35) {
    if (!this.ctx) return;
    const t = this.now();
    const o = this.out(0, 0.03, 0.4);
    this.noiseSrc(t, 0.03, this.filter('bandpass', 2600 + Math.random() * 700, 1.4, this.env(t, 0.22 * level, 0.0005, 0.025, o)));
    this.noiseSrc(t + 0.045, 0.02, this.filter('bandpass', 1700 + Math.random() * 400, 1.2, this.env(t + 0.045, 0.12 * level, 0.0005, 0.018, o)));
    this.osc('sine', 180, t, 0.05, this.env(t, 0.08 * level, 0.001, 0.04, o));
  }

  /** Something small rattling inside a box. */
  rattle() {
    if (!this.ctx) return;
    const t0 = this.now();
    const o = this.out(0, 0.08, 1);
    for (let i = 0; i < 6; i++) {
      const t = t0 + i * 0.075 + Math.random() * 0.03;
      this.noiseSrc(t, 0.03, this.filter('bandpass', 900 + Math.random() * 900, 2.2, this.env(t, 0.3 * (1 - i / 7), 0.0008, 0.03, o)));
      this.osc('triangle', 220 + Math.random() * 90, t, 0.06, this.env(t, 0.07, 0.001, 0.05, o));
    }
  }

  /** A cinematic title hit: sub-bass drop, body thump, crack, noisy tail and a gong-edge shimmer. */
  slam(size = 1) {
    if (!this.ctx) return;
    const t = this.now();
    const o = this.out(0, 0.5, 4);
    const sub = this.osc('sine', 96, t, 0.95, this.env(t, 0.95 * size, 0.003, 0.85, o));
    sub.frequency.exponentialRampToValueAtTime(33, t + 0.6);
    const body = this.osc('triangle', 190, t, 0.26, this.env(t, 0.34 * size, 0.001, 0.2, o));
    body.frequency.exponentialRampToValueAtTime(58, t + 0.18);
    this.noiseSrc(t, 0.05, this.filter('highpass', 1400, 0.7, this.env(t, 0.42 * size, 0.0004, 0.04, o)));
    this.noiseSrc(t, 0.7, this.filter('lowpass', 950, 0.6, this.env(t, 0.42 * size, 0.002, 0.6, o)));
    [2093, 2637, 3136, 4186].forEach((f, i) => this.osc('sine', f * (1 + (Math.random() - 0.5) * 0.004), t + 0.008, 1.8, this.env(t + 0.008, (0.03 * size) / (i + 1), 0.004, 1.6, o)));
  }

  /** The swell that pulls into a hit: noise through a rising band-pass with a climbing sine under it. */
  riser(dur = 0.5) {
    if (!this.ctx) return;
    const t = this.now();
    const o = this.out(0, 0.18, dur + 0.6);
    const bp = this.filter('bandpass', 260, 0.9, o);
    bp.frequency.setValueAtTime(260, t);
    bp.frequency.exponentialRampToValueAtTime(5200, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.32, t + dur * 0.97);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.03);
    g.connect(bp);
    this.noiseSrc(t, dur + 0.06, g);
    const s = this.osc('sine', 110, t, dur, this.env(t, 0.07, dur * 0.92, 0.05, o));
    s.frequency.exponentialRampToValueAtTime(520, t + dur);
  }

  whoosh(dur = 0.9) {
    if (!this.ctx) return;
    const t = this.now();
    const o = this.out(0, 0.25, dur + 1);
    const bp = this.filter('bandpass', 300, 1.1, o);
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(2200, t + dur * 0.5);
    bp.frequency.exponentialRampToValueAtTime(420, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28, t + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(bp);
    this.noiseSrc(t, dur, g);
  }

  paper(pan = 0) {
    if (!this.ctx) return;
    const t = this.now();
    const o = this.out(pan, 0, 0.6);
    this.noiseSrc(t, 0.07, this.filter('bandpass', rand(1800, 2600), 0.9, this.env(t, 0.16, 0.004, 0.05, o)));
    this.noiseSrc(t + 0.05, 0.06, this.filter('bandpass', rand(2600, 3400), 1.1, this.env(t + 0.05, 0.1, 0.003, 0.04, o)));
  }

  waxCrack() {
    if (!this.ctx) return;
    const t = this.now();
    const o = this.out(0, 0.15, 1);
    [0, 0.019, 0.043, 0.06].forEach((dt, i) =>
      this.noiseSrc(t + dt, 0.01, this.filter('highpass', 2400, 0.7, this.env(t + dt, [0.6, 0.4, 0.5, 0.25][i], 0.0004, 0.012, o))),
    );
    const th = this.osc('sine', 150, t, 0.15, this.env(t, 0.35, 0.001, 0.1, o));
    th.frequency.exponentialRampToValueAtTime(70, t + 0.1);
  }

  candleOut(pan = 0) {
    if (!this.ctx) return;
    const t = this.now();
    const o = this.out(pan, 0, 0.8);
    this.noiseSrc(t, 0.25, this.filter('bandpass', 1300, 0.8, this.env(t, 0.14, 0.01, 0.16, o)));
  }

  breath(level: number) {
    // soft wind noise while blowing (called repeatedly; very short grains)
    if (!this.ctx || level < 0.08) return;
    const t = this.now();
    const o = this.out(0, 0, 0.4);
    this.noiseSrc(t, 0.14, this.filter('lowpass', 700 + level * 900, 0.5, this.env(t, 0.06 * level, 0.03, 0.1, o)));
  }

  // ── Fireworks ────────────────────────────────────────────
  launch(pan = 0, whistle = true) {
    if (!this.ctx) return;
    const t = this.now();
    const o = this.out(pan, 0.3, 2);
    this.noiseSrc(t, 0.2, this.filter('lowpass', 260, 0.7, this.env(t, 0.5, 0.002, 0.17, o)));
    this.osc('sine', 72, t, 0.18, this.env(t, 0.3, 0.002, 0.14, o));
    this.noiseSrc(t + 0.03, 1, this.filter('bandpass', 5200, 0.8, this.env(t + 0.03, 0.06, 0.05, 0.85, o)));
    if (whistle) {
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.045, t + 0.2);
      g.gain.exponentialRampToValueAtTime(0.03, t + 0.9);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
      g.connect(o);
      const w = this.osc('sine', 820, t + 0.05, 1.15, g);
      w.frequency.exponentialRampToValueAtTime(rand(2100, 2600), t + 1.1);
      const lfo = this.osc('sine', 28, t + 0.05, 1.15, this.ctx.createGain());
      const depth = lfo.context.createGain();
      depth.gain.value = 18;
      lfo.disconnect();
      lfo.connect(depth).connect(w.frequency);
    }
  }

  boom(pan = 0, size = 1, distance = 0.4) {
    if (!this.ctx) return;
    const t = this.now() + 0.04 + distance * 0.45; // light travels faster than sound
    const life = 3.5;
    const o = this.out(pan * 0.8, 0.65, life);
    this.noiseSrc(t, 0.08, this.filter('highpass', 1100, 0.6, this.env(t, 0.45 * size, 0.0008, 0.05, o)));
    const lp = this.filter('lowpass', 1500, 0.35, this.env(t, 0.95 * size, 0.004, 1.5 + size * 0.7, o));
    lp.frequency.setValueAtTime(1500, t);
    lp.frequency.exponentialRampToValueAtTime(170, t + 1.4);
    this.noiseSrc(t, 2.4, lp);
    const sub = this.osc('sine', 56, t, 0.9, this.env(t, 0.85 * size, 0.004, 0.7, o));
    sub.frequency.exponentialRampToValueAtTime(38, t + 0.6);
  }

  crackle(pan = 0, dur = 1.4, density = 55, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.now() + delay;
    const o = this.out(pan, 0.35, dur + delay + 1);
    const n = Math.floor(dur * density);
    for (let i = 0; i < n; i++) {
      const tt = t0 + Math.pow(Math.random(), 0.8) * dur;
      const len = rand(0.003, 0.009);
      this.noiseSrc(tt, len, this.filter('highpass', rand(1600, 4200), 0.7, this.env(tt, rand(0.06, 0.24), 0.0005, rand(0.008, 0.03), o)));
    }
  }

  /** Continuous hiss for poo vaanam / chakkaram. Returns stop(). */
  fountain(pan = 0, dur = 7, kind: 'pot' | 'wheel' = 'pot') {
    if (!this.ctx) return () => {};
    const ctx = this.ctx;
    const t = this.now();
    const o = this.out(pan, 0.2, dur + 1.5);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(kind === 'pot' ? 0.24 : 0.18, t + 0.5);
    env.gain.setValueAtTime(kind === 'pot' ? 0.24 : 0.18, t + dur - 1);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    env.connect(o);
    const flutter = ctx.createGain();
    const curve = new Float32Array(240);
    for (let i = 0; i < curve.length; i++) curve[i] = kind === 'pot' ? rand(0.55, 1) : 0.5 + 0.5 * Math.sin(i * 1.6) * rand(0.6, 1);
    flutter.gain.setValueCurveAtTime(curve, t, dur);
    flutter.connect(env);
    const bp = this.filter('bandpass', kind === 'pot' ? 3400 : 2700, kind === 'pot' ? 0.55 : 1.3, flutter);
    const src = this.noiseSrc(t, dur, bp);
    const rumble = this.filter('lowpass', 280, 0.6, env);
    const src2 = this.noiseSrc(t, dur, rumble);
    return () => {
      try {
        const n = ctx.currentTime;
        env.gain.cancelScheduledValues(n);
        env.gain.setTargetAtTime(0.0001, n, 0.15);
        src.stop(n + 0.6);
        src2.stop(n + 0.6);
      } catch {
        /* ended */
      }
    };
  }

  // ── Music box ────────────────────────────────────────────
  private mbNote(t: number, freq: number, vel = 0.5, dest?: GainNode) {
    const ctx = this.ctx!;
    const hiDamp = clamp(700 / freq, 0.35, 1.3);
    const life = 2.2 * hiDamp * 1.4 + 0.2;
    const sum = this.out(0, 0, life, dest ?? this.music);
    sum.gain.value = vel * 0.32;
    const send = ctx.createGain();
    send.gain.value = 0.7;
    sum.connect(send).connect(this.reverbIn);
    setTimeout(() => send.disconnect(), (life + 0.5) * 1000);
    for (const [r, a, d] of MUSIC_BOX) {
      if (freq * r > 11000) continue;
      const g = this.env(t, a, 0.003, d * hiDamp * 1.4, sum);
      this.osc('sine', freq * r * (1 + (Math.random() - 0.5) * 0.002), t, d * hiDamp * 1.4, g);
    }
    this.noiseSrc(t, 0.006, this.filter('highpass', 3200, 0.7, this.env(t, 0.04, 0.0005, 0.005, sum)));
  }

  /**
   * A soft doppler-style baby heartbeat ("wub-wub" at ~144 bpm), like the sound on a scan.
   * Returns stop().
   */
  babyHeartbeat(seconds = 8, bpm = 144) {
    if (!this.ctx) return () => {};
    const ctx = this.ctx;
    const t0 = this.now() + 0.05;
    const period = 60 / bpm;
    const o = this.out(0, 0.18, seconds + 2);
    o.gain.setValueAtTime(0.0001, t0);
    o.gain.exponentialRampToValueAtTime(0.9, t0 + 1.2);
    o.gain.setValueAtTime(0.9, t0 + seconds - 1.2);
    o.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    // constant faint doppler hiss underneath
    this.noiseSrc(t0, seconds, this.filter('bandpass', 420, 0.8, this.env(t0, 0.07, 0.8, seconds - 0.9, o)));
    for (let t = t0; t < t0 + seconds; t += period * (0.97 + Math.random() * 0.06)) {
      [0, 0.11].forEach((dt, k) => {
        const bp = this.filter('bandpass', k ? 260 : 340, 1.6, this.env(t + dt, k ? 1.1 : 2.0, 0.025, k ? 0.12 : 0.16, o));
        this.noiseSrc(t + dt, 0.2, bp);
      });
      this.osc('sine', 78, t, 0.18, this.env(t, 0.45, 0.01, 0.15, o));
    }
    return () => {
      const n = ctx.currentTime;
      o.gain.cancelScheduledValues(n);
      o.gain.setTargetAtTime(0.0001, n, 0.2);
    };
  }

  /** A thermal receipt printer feeding line by line. */
  printer(seconds = 2.4) {
    if (!this.ctx) return;
    const t0 = this.now() + 0.02;
    const o = this.out(0.1, 0.08, seconds + 0.6);
    const step = 0.095;
    for (let t = t0; t < t0 + seconds; t += step) {
      this.noiseSrc(t, 0.07, this.filter('bandpass', 2300 + Math.random() * 500, 3, this.env(t, 0.13, 0.004, 0.055, o)));
      this.osc('square', 170 + Math.random() * 40, t, 0.05, this.env(t, 0.022, 0.003, 0.045, o));
    }
    // the tear at the end
    const te = t0 + seconds + 0.08;
    this.noiseSrc(te, 0.16, this.filter('highpass', 1800, 0.7, this.env(te, 0.3, 0.01, 0.14, o)));
  }

  /** A fountain pen writing a line: soft scratches in little strokes. */
  pen(seconds = 1.2) {
    if (!this.ctx) return;
    const t0 = this.now() + 0.01;
    const o = this.out(0.15, 0, seconds + 0.5); // dry: it scratches on under Zulfein
    for (let t = t0; t < t0 + seconds; t += 0.07 + Math.random() * 0.09) {
      const d = 0.05 + Math.random() * 0.08;
      this.noiseSrc(t, d, this.filter('bandpass', 3800 + Math.random() * 1600, 2.2, this.env(t, 0.05 + Math.random() * 0.05, 0.01, d, o)));
    }
  }

  /** A rubber stamp landing on paper. */
  stamp() {
    if (!this.ctx) return;
    const t = this.now() + 0.01;
    const o = this.out(0, 0.22, 1.2);
    const th = this.osc('sine', 120, t, 0.2, this.env(t, 0.75, 0.002, 0.18, o));
    th.frequency.exponentialRampToValueAtTime(48, t + 0.16);
    this.noiseSrc(t, 0.06, this.filter('lowpass', 1600, 0.7, this.env(t, 0.55, 0.001, 0.05, o)));
    this.noiseSrc(t + 0.004, 0.03, this.filter('bandpass', 3200, 1.5, this.env(t + 0.004, 0.18, 0.001, 0.025, o)));
  }

  /** Hooks for the music engine (src/audio/music.ts). */
  get context() {
    return this.ctx;
  }
  musicBus() {
    return this.music;
  }
  reverbBus() {
    return this.reverbIn;
  }
  musicBoxAt(t: number, freq: number, vel: number, dest?: GainNode) {
    if (this.ctx) this.mbNote(t, freq, vel, dest);
  }
  noiseAt(t: number, dur: number, dest: AudioNode) {
    if (this.ctx) this.noiseSrc(t, dur, dest);
  }

  chime() {
    if (!this.ctx) return;
    const t = this.now();
    [NOTE.G5, NOTE.B5, NOTE.D6, NOTE.G6].forEach((f, i) => this.mbNote(t + i * 0.085, f, 0.5));
  }

  sparkle() {
    if (!this.ctx) return;
    const t = this.now();
    const notes = [NOTE.D6, NOTE.E6, NOTE.G6, NOTE.B5];
    for (let i = 0; i < 3; i++) this.mbNote(t + i * 0.06, notes[Math.floor(Math.random() * notes.length)], 0.3);
  }

  note(freq: number, vel = 0.4) {
    if (!this.ctx) return;
    this.mbNote(this.now(), freq, vel);
  }

  /** Public-domain melody, music-box arrangement. Returns its length in seconds. */
  happyBirthday(delay = 0, beat = 0.6): number {
    if (!this.ctx) return 0;
    const N = NOTE;
    const G = [N.G3, N.D4, N.G4], D = [N.D3, N.A4 / 2 * 1, N.Fs4], C = [N.C3, N.C4, N.E4], D7 = [N.D3, N.C4, N.Fs4];
    const tune: [number, number, number[]?][] = [
      [N.D5, 0.75], [N.D5, 0.25],
      [N.E5, 1, G], [N.D5, 1], [N.G5, 1],
      [N.Fs5, 2, D], [N.D5, 0.75], [N.D5, 0.25],
      [N.E5, 1, D7], [N.D5, 1], [N.A5, 1],
      [N.G5, 2, G], [N.D5, 0.75], [N.D5, 0.25],
      [N.D6, 1, G], [N.B5, 1], [N.G5, 1],
      [N.Fs5, 1, C], [N.E5, 1.7], [N.C6, 0.75], [N.C6, 0.25],
      [N.B5, 1, G], [N.G5, 1], [N.A5, 1, D],
      [N.G5, 3.2, G],
    ];
    const t0 = this.now() + delay;
    let b = 0;
    for (const [f, d, chord] of tune) {
      const t = t0 + b * beat;
      this.mbNote(t, f, 0.62 + Math.random() * 0.08);
      if (chord) chord.forEach((cf, i) => this.mbNote(t + i * 0.055, cf, 0.22));
      b += d;
    }
    return b * beat + 1.5;
  }

  /** Dreamy generative bed: soft pad + random music-box twinkles in G major pentatonic. */
  startAmbient() {
    if (!this.ctx || this.ambient) return;
    if (import.meta.env && (window as unknown as { __bdayTrack?: string }).__bdayTrack) return;
    const ctx = this.ctx;
    const t = this.now();
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 4);
    g.connect(this.music);
    const lp = this.filter('lowpass', 650, 0.4, g);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain).connect(lp.frequency);
    lfo.start(t);
    const oscs = [
      [98, 'triangle', 0],
      [146.83, 'triangle', 4],
      [196, 'sine', -5],
      [293.66, 'sine', 3],
    ].map(([f, type, det]) => {
      const o = ctx.createOscillator();
      o.type = type as OscillatorType;
      o.frequency.value = f as number;
      o.detune.value = det as number;
      o.connect(lp);
      o.start(t);
      return o;
    });
    const scale = [NOTE.G5, NOTE.A5, NOTE.B5, NOTE.D6, NOTE.E6, NOTE.G6, NOTE.D5, NOTE.E5];
    let alive = true;
    let timer = 0;
    const twinkle = () => {
      if (!alive) return;
      this.mbNote(this.now(), scale[Math.floor(Math.random() * scale.length)], rand(0.12, 0.26));
      timer = window.setTimeout(twinkle, rand(900, 2600));
    };
    timer = window.setTimeout(twinkle, 1200);
    this.ambient = {
      stop: (fade = 2) => {
        alive = false;
        clearTimeout(timer);
        const n = ctx.currentTime;
        g.gain.cancelScheduledValues(n);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), n);
        g.gain.exponentialRampToValueAtTime(0.0001, n + fade);
        oscs.forEach((o) => o.stop(n + fade + 0.1));
        lfo.stop(n + fade + 0.1);
        this.ambient = null;
      },
    };
  }

  stopAmbient(fade = 2) {
    this.ambient?.stop(fade);
  }

  /** Optional mp3 from config.music */
  playTrack(url: string) {
    if (this.track) return;
    const a = new Audio(url);
    a.loop = true;
    a.volume = 0.7;
    a.muted = this.muted;
    a.play().catch(() => {});
    this.track = a;
    (window as unknown as { __bdayTrack?: string }).__bdayTrack = url;
  }

  duckTrack(to: number, seconds = 1) {
    if (!this.track) return;
    const a = this.track;
    const from = a.volume;
    const start = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - start) / (seconds * 1000));
      a.volume = from + (to - from) * k;
      if (k < 1) requestAnimationFrame(step);
    };
    step();
  }
}

export const audio = new AudioEngine();
export { NOTE };
