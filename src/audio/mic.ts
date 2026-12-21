// Detects blowing into the microphone. Nothing is recorded or sent anywhere.
//
// A breath on a mic is turbulent air: loud, sustained, and *noise-like* (no harmonics), usually with
// a lot of low rumble from wind hitting the capsule. Voices, singing, laughing and music are
// *harmonic*: their spectrum is a comb of peaks. Claps are noise-like but last a few milliseconds.
//
// So a frame counts as "blowing" when it is
//   1. louder than the room (adaptive baseline, capped so a noisy calibration can't lock us out),
//   2. noise-like: spectral flatness measured inside each band (so wind's steep tilt doesn't read as
//      tonal), averaged over loud frames only, and
//   3. sustained for ~120 ms (claps and taps are ignored).

import { audio } from './engine';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class BlowDetector {
  private ctx: AudioContext | null = null;
  private ownCtx = true;
  private lowBins: [number, number] = [1, 13];
  private allBins: [number, number] = [1, 350];
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private time = new Float32Array(2048);
  private spec = new Float32Array(1024);
  private baseline = 0.008;
  private calibrated = false;
  private flatAvg = 0.2;
  private recent: { t: number; v: number }[] = [];
  private bands: [number, number][] = [];
  level = 0;
  debug: Record<string, number> = {};

  static supported() {
    return !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;
  }

  async start(): Promise<boolean> {
    if (!BlowDetector.supported()) return false;
    try {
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
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048; // ~23 Hz bins: resolves voice harmonics
    this.analyser.smoothingTimeConstant = 0.15;
    src.connect(this.analyser); // never connected to the speakers
    this.time = new Float32Array(this.analyser.fftSize);
    this.spec = new Float32Array(this.analyser.frequencyBinCount);
    const hz = this.ctx.sampleRate / this.analyser.fftSize;
    this.bands = [
      [200, 500],
      [500, 1100],
      [1100, 2400],
      [2400, 5000],
    ].map(([a, b]) => [Math.round(a / hz), Math.round(b / hz)]);
    this.lowBins = [Math.max(1, Math.round(30 / hz)), Math.round(300 / hz)];
    this.allBins = [Math.max(1, Math.round(30 / hz)), Math.round(8000 / hz)];

    // ~0.5 s of room sound for the starting baseline. A low percentile and a cap, so talking or
    // laughing during calibration can't push the threshold out of reach; it keeps adapting later.
    const t0 = performance.now();
    const samples: number[] = [];
    await new Promise<void>((resolve) => {
      const step = () => {
        samples.push(this.rms());
        if (performance.now() - t0 > 500) {
          samples.sort((a, b) => a - b);
          this.baseline = Math.min(0.03, Math.max(0.002, samples[Math.floor(samples.length * 0.3)] ?? 0.008));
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

  /** Mean of per-band spectral flatness (geometric / arithmetic mean of power). Noise ≈ 0.5+, voices ≈ 0.1. */
  bandVals = [0, 0, 0, 0];
  private bandFlatness() {
    let acc = 0;
    let bi = 0;
    for (const [i0, i1] of this.bands) {
      let logSum = 0;
      let sum = 0;
      let n = 0;
      for (let i = i0; i < i1 && i < this.spec.length; i++) {
        const db = Math.max(-160, this.spec[i]);
        const p = Math.pow(10, db / 10);
        logSum += Math.log(p);
        sum += p;
        n++;
      }
      const f = n && sum > 0 ? Math.exp(logSum / n) / (sum / n) : 0;
      this.bandVals[bi++] = f;
      acc += f;
    }
    return acc / this.bands.length;
  }

  private lastT = 0;
  private runStart = -1;

  /** 0..1 blow strength, smoothed. Call every frame. */
  read(): number {
    if (!this.analyser || !this.calibrated) return 0;
    const now = performance.now();
    const dt = Math.min(0.25, this.lastT ? (now - this.lastT) / 1000 : 0.016);
    this.lastT = now;
    const ease = (tau: number) => 1 - Math.exp(-dt / tau);
    const r = this.rms();
    this.analyser.getFloatFrequencyData(this.spec);
    const threshold = Math.min(0.25, Math.max(0.012, this.baseline * 2.2));
    const loud = r > threshold;

    // How noise-like is it? The least flat of the three voice bands (200 Hz – 2.4 kHz) decides:
    // breath is flat in all of them; a voice, a song or a ukulele has harmonic peaks in at least one.
    this.bandFlatness();
    const flatMin = Math.min(this.bandVals[0], this.bandVals[1], this.bandVals[2]);
    if (loud) this.flatAvg += (flatMin - this.flatAvg) * ease(0.1);
    else this.flatAvg += (0.2 - this.flatAvg) * ease(1.5);
    let noiseLike = smooth(0.13, 0.3, Math.min(flatMin, this.flatAvg));
    // a breath straight onto a phone's mic is mostly wind rumble below 300 Hz: that counts as blowing too
    let low = 0;
    let all = 0;
    for (let i = this.allBins[0]; i < this.allBins[1] && i < this.spec.length; i++) {
      const p = Math.pow(10, Math.max(-160, this.spec[i]) / 10);
      all += p;
      if (i < this.lowBins[1]) low += p;
    }
    const lowShare = all > 0 ? low / all : 0;
    if (loud) noiseLike = Math.max(noiseLike, smooth(0.5, 0.75, lowShare) * smooth(0.06, 0.16, flatMin));

    // loudness on a log scale: the threshold is 0, five times the threshold is full strength
    let raw = loud ? Math.log(r / threshold) / Math.log(5) : 0;
    raw = Math.min(1, Math.max(0, raw)) * noiseLike;

    // sustained: it must stay noise-like without a break for 180 ms (a clap is over in 30 ms, a drum
    // hit in ~100), then the average of the last 150 ms counts. Time-based, so slow phones behave
    // the same as fast ones.
    if (raw > 0.02) {
      if (this.runStart < 0) this.runStart = now;
    } else this.runStart = -1;
    const run = this.runStart < 0 ? 0 : now - this.runStart;
    this.recent.push({ t: now, v: raw });
    while (this.recent.length > 1 && now - this.recent[0].t > 150) this.recent.shift();
    let sustained = 0;
    for (const x of this.recent) sustained += x.v;
    sustained /= this.recent.length;
    if (run < 120) sustained = 0;

    // Room baseline: falls quickly to quiet frames, rises slowly in a louder room. A steady
    // noise that keeps "blowing" weakly for seconds (a fan, the AC, a mixie) is room, not breath.
    // Loud music or talking (loud but not breath) raises it too, so a blow has to stand out above
    // whatever the room is playing; a quiet moment (like the breath in before blowing) drops it fast.
    if (r < this.baseline) this.baseline += (r - this.baseline) * ease(0.3);
    else if (!loud || raw < 0.02) this.baseline += (r - this.baseline) * ease(loud ? 3 : 6);
    else if (run > 2500 && raw < 0.45) this.baseline += (r - this.baseline) * ease(1);
    this.baseline = Math.min(0.1, Math.max(0.002, this.baseline));

    this.level += (sustained - this.level) * (sustained > this.level ? ease(0.05) : ease(0.18));
    this.debug = { b0: this.bandVals[0], b1: this.bandVals[1], b2: this.bandVals[2], b3: this.bandVals[3], r, threshold, flatMin, flatAvg: this.flatAvg, lowShare, noiseLike, raw, sustained, level: this.level, baseline: this.baseline };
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
