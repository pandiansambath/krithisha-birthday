// Listens for her to put the candles out: saying "Happy birthday!" out loud, a shout, a song or a blow.
// Nothing is recorded or sent anywhere.
//
// Any sound she keeps up clearly above the room counts. A voice comes in syllables, so short gaps between them
// don't break it; a clap or a tap on the table is over in a few milliseconds and is ignored. The room's own
// level (a fan, the AC, the quiet music under the page) is learned when the mic starts and keeps adapting, so
// only something she does counts. Low rumble (traffic, a fan's hum) is filtered out before we listen.
//
// The cake turns the strength into flames bending and, kept up for about a second, going out.

import { audio } from './engine';

export class BlowDetector {
  private ctx: AudioContext | null = null;
  private ownCtx = true;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private time = new Float32Array(1024);
  private baseline = 0.004;
  private calibrated = false;
  private lastT = 0;
  private runStart = -1;
  private lastLoud = 0;
  level = 0;
  debug: Record<string, number> = {};

  static supported() {
    return !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;
  }

  async start(): Promise<boolean> {
    if (!BlowDetector.supported()) return false;
    try {
      // the browser's own noise suppression would remove a blow, and its gain control would chase the room
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch {
      return false;
    }
    // the page's own audio context when there is one (phones are happier with a single context)
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ownCtx = !audio.context;
    this.ctx = audio.context ?? new AC();
    await this.ctx.resume().catch(() => {});
    const src = this.ctx.createMediaStreamSource(this.stream);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 110;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    src.connect(hp).connect(this.analyser); // never connected to the speakers
    this.time = new Float32Array(this.analyser.fftSize);

    // ~0.6 s of the room for the starting baseline: a low percentile and a cap, so talking during it
    // can't push the threshold out of reach; it keeps adapting afterwards
    const t0 = performance.now();
    const samples: number[] = [];
    await new Promise<void>((resolve) => {
      const step = () => {
        samples.push(this.rms());
        if (performance.now() - t0 > 600) {
          samples.sort((a, b) => a - b);
          this.baseline = Math.min(0.02, Math.max(0.0015, samples[Math.floor(samples.length * 0.3)] ?? 0.004));
          this.calibrated = true;
          resolve();
        } else requestAnimationFrame(step);
      };
      step();
    });
    return true;
  }

  private rms() {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this.time);
    let s = 0;
    for (let i = 0; i < this.time.length; i++) s += this.time[i] * this.time[i];
    return Math.sqrt(s / this.time.length);
  }

  /** 0..1: how strongly she is speaking (or blowing) right now, once it has lasted a moment. Call every frame. */
  read(): number {
    if (!this.analyser || !this.calibrated) return 0;
    const now = performance.now();
    const dt = Math.min(0.25, this.lastT ? (now - this.lastT) / 1000 : 0.016);
    this.lastT = now;
    const ease = (tau: number) => 1 - Math.exp(-dt / tau);
    const r = this.rms();
    // about 8 dB over the room, with a floor so a silent room doesn't make every breath count
    const threshold = Math.min(0.2, Math.max(0.005, this.baseline * 2.5));
    const loud = r > threshold;
    // a run of sound: it starts on a loud frame and survives the short gaps between syllables (up to 220 ms)
    if (loud) {
      if (this.runStart < 0) this.runStart = now;
      this.lastLoud = now;
    } else if (this.runStart >= 0 && now - this.lastLoud > 220) this.runStart = -1;
    const run = this.runStart < 0 ? 0 : now - this.runStart;
    // strength on a log scale: the threshold is 0, three times the threshold (an ordinary voice) is full strength
    let raw = loud ? Math.min(1, Math.log(r / threshold) / Math.log(3)) : 0;
    // a voice gets a little help in the gaps, so "Hap-py birth-day" reads as one sustained sound
    if (!loud && this.runStart >= 0) raw = this.level * 0.85;
    // a clap or a tap is over long before 90 ms
    if (run < 90) raw = 0;
    this.level += (raw - this.level) * (raw > this.level ? ease(0.05) : ease(0.22));

    // Room baseline: falls quickly to quiet frames, rises slowly. A steady noise that keeps going for
    // seconds (a fan, the AC) becomes room; her voice doesn't stay long enough to move it much.
    if (r < this.baseline) this.baseline += (r - this.baseline) * ease(0.4);
    else if (!loud) this.baseline += (r - this.baseline) * ease(2.5);
    else if (run > 3000) this.baseline += (r - this.baseline) * ease(4);
    this.baseline = Math.min(0.07, Math.max(0.0015, this.baseline));

    this.debug = { r, threshold, baseline: this.baseline, run, raw, level: this.level };
    return this.level;
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.ownCtx) this.ctx?.close().catch(() => {});
    this.stream = null;
    this.ctx = null;
    this.analyser = null;
  }
}
