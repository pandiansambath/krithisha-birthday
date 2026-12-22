// Mood music.
// Real instrument samples (piano, cello, violin, harp, xylophone, flute, nylon guitar; MIT-licensed
// tonejs-instruments recordings) played by a small generative composer. Every mood has its own key,
// tempo, chord progression and arrangement, plus a melody that is "written" once per mood so it repeats
// like a real tune. Moods crossfade when the scene or the memory chapter changes.
// Drop your own mp3s into config.moodTracks to replace any mood.

import { assetReady, assetUrl } from '../lib/assets';
import { audio } from './engine';
import { config } from '../config';
import type { MoodName } from '../data/story';
import { videos } from '../data/videos';
import musicData from '../data/music.generated.json';

export interface TrackInfo {
  src: string;
  duration: number;
  credit?: string;
  hit?: number;
  bpm?: number;
  beats?: number[];
  downbeats?: number[];
  strong?: number[];
  drop?: number;
  marks?: { open?: number; pickup?: number; drop?: number; bar?: number; phrases?: number[]; future?: number };
  /** one of the Tamil (and other) songs, not a Pixabay track */
  kind?: 'song';
}
export const TRACKS = musicData as unknown as Record<string, TrackInfo>;

/** The recorded track for each mood (Pixabay, see assets.config.json). Missing ones use the generative score. */
const TRACK_FOR: Partial<Record<MoodName, string>> = {
  // Ravi's songs (21 Dec): With Love on the front pages, Idhaya for the first two chapters, Senjudare after the fireworks
  welcome: 'with-love',
  idhaya: 'idhaya',
  husband: 'husband-song',
  lovewords: 'love-languages', // 'Nine poses': the takes flip on its beat
  saltair: 'anisha-theme', // 'Salt air'
  maara: 'maara', // 'Pink, then yellow': her spoken lines, then the song
  oneyear: 'one-year-ago', // 'One year ago today'
  anbil: 'anbil-avan', // 'Sunflower morning': Kalla Nikkiriye
  pardesi: 'pardesi', // 'The bird whisperer'
  rules: 'maanja-rules', // 'Rule no. 1' carrying on into 'Rule no. 2'
  unmask: 'maanja-unmask', // 'Operation Unmask'
  pavizha: 'pavizha-mazha', // 'Diwali glow'
  carrom: 'carrom-reel', // 'Christmas in red' and 'Invites by day, carrom by night'
  friendship: 'friendship', // 'Office hours'
  remo: 'remo-bgm', // 'Happy Children’s Day' (Anirudh's Remo BGM)
  front: 'front-reel', // the front page (countdown and gift); 'Is it you?' and the lock keep With Love
  haiyo: 'haiyo-haiyo', // 'The little couple'
  garden: 'haiyo-desk', // 'The desk garden'
  night: 'music-box',
  playful: 'ukulele-a',
  party: 'ukulele-kids',
  festive: 'festive',
  tender: 'lullaby',
  nostalgic: 'music-box',
  warm: 'music-box',
  dreamy: 'music-box',
  fun: 'ukulele-b',
  sweet: 'ukulele-b',
  sneaky: 'creepy-box',
  romantic: 'romantic-a',
  emotional: 'irugapattru', // Employee → Wife → Amma (Ravi: 'the music that brings the deeper love outside')
  letter: 'piano-letter',
  book: 'music-box',
  ending: 'senjudare',
};

type InstName = 'piano' | 'cello' | 'violin' | 'harp' | 'xylophone' | 'flute' | 'guitar';
type Voice = InstName | 'musicbox';

const SAMPLES: Record<InstName, { folder: string; notes: string[]; release: number; attack: number; gain: number }> = {
  piano: { folder: 'piano', notes: 'C2 Ds2 Fs2 A2 C3 Ds3 Fs3 A3 C4 Ds4 Fs4 A4 C5 Ds5 Fs5 A5 C6 Ds6 Fs6 A6 C7'.split(' '), release: 1.0, attack: 0.003, gain: 0.95 },
  cello: { folder: 'cello', notes: 'C2 E2 G2 C3 E3 G3 C4 E4 G4'.split(' '), release: 0.55, attack: 0.05, gain: 0.85 },
  violin: { folder: 'violin', notes: 'G3 C4 E4 G4 A4 C5 E5 G5 A5 C6 E6 G6'.split(' '), release: 0.7, attack: 0.08, gain: 0.6 },
  harp: { folder: 'harp', notes: 'C3 E3 G3 B3 D4 F4 A4 C5 E5 G5 B5 D6 F6'.split(' '), release: 1.3, attack: 0.002, gain: 0.9 },
  xylophone: { folder: 'xylophone', notes: 'G4 C5 G5 C6 G6 C7'.split(' '), release: 0.5, attack: 0.001, gain: 0.55 },
  flute: { folder: 'flute', notes: 'C4 E4 A4 C5 E5 A5 C6 E6'.split(' '), release: 0.35, attack: 0.04, gain: 0.6 },
  guitar: { folder: 'guitar-nylon', notes: 'E2 A2 D3 G3 B3 E4 A4 E5'.split(' '), release: 0.8, attack: 0.002, gain: 0.85 },
};

const PITCH: Record<string, number> = { C: 0, Cs: 1, D: 2, Ds: 3, E: 4, F: 5, Fs: 6, G: 7, Gs: 8, A: 9, As: 10, B: 11 };
const noteMidi = (n: string) => {
  const m = /^([A-G]s?)(\d)$/.exec(n)!;
  return 12 * (Number(m[2]) + 1) + PITCH[m[1]];
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class Sampler {
  private buffers = new Map<number, AudioBuffer>();
  private loading: Promise<void> | null = null;
  constructor(private spec: (typeof SAMPLES)[InstName]) {}
  load(ctx: BaseAudioContext) {
    if (!this.loading)
      this.loading = Promise.all(
        this.spec.notes.map(async (n) => {
          try {
            const r = await fetch(`audio/inst/${this.spec.folder}/${n}.mp3`);
            const buf = await ctx.decodeAudioData(await r.arrayBuffer());
            this.buffers.set(noteMidi(n), buf);
          } catch {
            /* missing sample: that note is simply skipped */
          }
        }),
      ).then(() => {});
    return this.loading;
  }
  play(ctx: AudioContext, dest: AudioNode, midi: number, t: number, vel: number, dur: number) {
    let best = -1;
    let bd = 99;
    for (const k of this.buffers.keys()) {
      const d = Math.abs(k - midi);
      if (d < bd) {
        bd = d;
        best = k;
      }
    }
    if (best < 0) return;
    const src = ctx.createBufferSource();
    src.buffer = this.buffers.get(best)!;
    src.playbackRate.value = Math.pow(2, (midi - best) / 12);
    const g = ctx.createGain();
    const peak = Math.max(0.0001, vel * this.spec.gain);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + this.spec.attack);
    const end = t + Math.max(0.05, dur);
    g.gain.setValueAtTime(peak, end);
    g.gain.setTargetAtTime(0, end, this.spec.release / 3);
    src.connect(g).connect(dest);
    src.start(t);
    src.stop(end + this.spec.release * 2.5);
    src.onended = () => g.disconnect();
  }
}

// ── harmony helpers ─────────────────────────────────────────
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] } as const;
type ScaleName = keyof typeof SCALES;
const degMidi = (root: number, scale: ScaleName, deg: number) => {
  const s = SCALES[scale];
  const o = Math.floor(deg / 7);
  return root + 12 * o + s[((deg % 7) + 7) % 7];
};
/** chord tone index → scale degree (0 root, 1 third, 2 fifth, 3 root+8va ...) */
const toneDeg = (rootDeg: number, idx: number) => rootDeg + [0, 2, 4][idx % 3] + 7 * Math.floor(idx / 3);

function rng(seed: number) {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// ── mood specs ──────────────────────────────────────────────
interface Layer {
  type: 'arp' | 'chord' | 'bass' | 'melody' | 'perc' | 'twinkle' | 'walk';
  inst?: Voice;
  oct?: number;
  vel?: number;
  steps?: number;
  pattern?: number[];
  len?: number;
  beats?: number[];
  voicing?: number[];
  strum?: number;
  density?: 'sparse' | 'medium' | 'busy';
  seed?: number;
  every?: number[];
  kit?: 'tabla' | 'shaker';
  hits?: string;
  chance?: number;
}
interface Mood {
  bpm: number;
  meter: 3 | 4;
  key: number;
  scale: ScaleName;
  pentatonicMelody?: boolean;
  prog: number[];
  layers: Layer[];
  reverb: number;
  gain: number;
}

const MOODS_BASE: Record<Exclude<MoodName, 'party' | 'book' | 'ending' | 'breeze' | 'welcome' | 'idhaya' | 'husband' | 'lovewords' | 'saltair' | 'maara' | 'oneyear' | 'anbil' | 'pardesi' | 'rules' | 'unmask' | 'pavizha' | 'haiyo' | 'garden' | 'carrom' | 'friendship' | 'front' | 'remo'>, Mood> = {
  night: {
    bpm: 54, meter: 4, key: 62, scale: 'major', prog: [0, 3, 5, 3], reverb: 0.75, gain: 0.85,
    layers: [
      { type: 'arp', inst: 'harp', oct: -12, steps: 8, pattern: [0, 2, 4, 5, 4, 2, -1, -1], len: 3, vel: 0.3 },
      { type: 'chord', inst: 'cello', oct: -24, beats: [0], voicing: [0], len: 3.9, vel: 0.2 },
      { type: 'twinkle', inst: 'musicbox', oct: 12, chance: 0.35, vel: 0.17 },
    ],
  },
  playful: {
    bpm: 112, meter: 4, key: 60, scale: 'major', prog: [0, 4, 5, 3], reverb: 0.32, gain: 0.72,
    layers: [
      { type: 'bass', inst: 'cello', oct: -24, beats: [0, 2], len: 0.32, vel: 0.5 },
      { type: 'chord', inst: 'guitar', oct: -12, beats: [1, 3], voicing: [0, 1, 2, 3], len: 0.5, vel: 0.34, strum: 0.014 },
      { type: 'melody', inst: 'xylophone', oct: 12, density: 'busy', seed: 7, vel: 0.42, every: [1, 1, 0, 1] },
      { type: 'perc', kit: 'shaker', hits: 'x.x.x.x.', vel: 0.1 },
    ],
  },
  festive: {
    bpm: 100, meter: 4, key: 62, scale: 'major', pentatonicMelody: true, prog: [0, 0, 3, 4], reverb: 0.4, gain: 0.65,
    layers: [
      { type: 'arp', inst: 'harp', oct: -12, steps: 8, pattern: [0, 1, 2, 3, 2, 1, 2, 3], len: 2, vel: 0.28 },
      { type: 'melody', inst: 'flute', oct: 12, density: 'medium', seed: 11, vel: 0.4, every: [1, 1, 1, 0] },
      { type: 'perc', kit: 'tabla', hits: 'D.ND.TN.', vel: 0.42 },
      { type: 'bass', inst: 'cello', oct: -24, beats: [0], len: 1.5, vel: 0.32 },
    ],
  },
  tender: {
    bpm: 72, meter: 3, key: 65, scale: 'major', prog: [0, 3, 4, 0], reverb: 0.55, gain: 0.8,
    layers: [
      { type: 'bass', inst: 'piano', oct: -24, beats: [0], len: 2.5, vel: 0.3 },
      { type: 'chord', inst: 'piano', oct: -12, beats: [1, 2], voicing: [1, 2, 3], len: 0.9, vel: 0.18 },
      { type: 'melody', inst: 'musicbox', oct: 12, density: 'medium', seed: 3, vel: 0.5 },
    ],
  },
  nostalgic: {
    bpm: 66, meter: 3, key: 67, scale: 'major', prog: [0, 5, 3, 4], reverb: 0.62, gain: 0.84,
    layers: [
      { type: 'arp', inst: 'harp', oct: -12, steps: 6, pattern: [0, 2, 3, 4, 3, 2], len: 2, vel: 0.24 },
      { type: 'chord', inst: 'violin', oct: 0, beats: [0], voicing: [0, 2], len: 2.7, vel: 0.15 },
      { type: 'melody', inst: 'musicbox', oct: 12, density: 'medium', seed: 21, vel: 0.5 },
    ],
  },
  warm: {
    bpm: 76, meter: 4, key: 58, scale: 'major', prog: [0, 4, 5, 3], reverb: 0.5, gain: 0.82,
    layers: [
      { type: 'arp', inst: 'piano', oct: 0, steps: 8, pattern: [0, 2, 3, 4, 5, 4, 3, 2], len: 3, vel: 0.24 },
      { type: 'bass', inst: 'cello', oct: -12, beats: [0, 2], len: 1.9, vel: 0.28 },
      { type: 'melody', inst: 'cello', oct: 0, density: 'sparse', seed: 5, vel: 0.36, every: [0, 1, 1, 1] },
    ],
  },
  dreamy: {
    bpm: 84, meter: 4, key: 64, scale: 'major', prog: [0, 3, 0, 3], reverb: 0.72, gain: 0.69,
    layers: [
      { type: 'arp', inst: 'harp', oct: -12, steps: 16, pattern: [0, 1, 2, 3, 4, 5, 4, 3, 2, 3, 4, 5, 6, 5, 4, 3], len: 3, vel: 0.2 },
      { type: 'melody', inst: 'flute', oct: 12, density: 'sparse', seed: 13, vel: 0.34, every: [1, 0, 1, 1] },
      { type: 'twinkle', inst: 'musicbox', oct: 24, chance: 0.3, vel: 0.13 },
    ],
  },
  fun: {
    bpm: 116, meter: 4, key: 57, scale: 'major', prog: [0, 5, 3, 4], reverb: 0.28, gain: 0.67,
    layers: [
      { type: 'bass', inst: 'piano', oct: -12, beats: [0, 2], len: 0.45, vel: 0.4 },
      { type: 'chord', inst: 'piano', oct: 0, beats: [1, 3], voicing: [0, 1, 2], len: 0.4, vel: 0.26 },
      { type: 'melody', inst: 'xylophone', oct: 12, density: 'medium', seed: 17, vel: 0.4, every: [1, 1, 0, 1] },
      { type: 'perc', kit: 'shaker', hits: '.x.x.x.x', vel: 0.1 },
    ],
  },
  sneaky: {
    bpm: 104, meter: 4, key: 62, scale: 'minor', prog: [0, 0, 5, 4], reverb: 0.3, gain: 0.99,
    layers: [
      { type: 'walk', inst: 'cello', oct: -24, vel: 0.48 },
      { type: 'chord', inst: 'piano', oct: 0, beats: [0.5, 2.5], voicing: [0, 2], len: 0.15, vel: 0.24 },
      { type: 'melody', inst: 'xylophone', oct: 12, density: 'sparse', seed: 29, vel: 0.4, every: [1, 0, 1, 1] },
    ],
  },
  sweet: {
    bpm: 92, meter: 4, key: 60, scale: 'major', prog: [0, 3, 4, 3], reverb: 0.45, gain: 0.69,
    layers: [
      { type: 'arp', inst: 'guitar', oct: -12, steps: 8, pattern: [0, 2, 3, 2, 4, 2, 3, 2], len: 2, vel: 0.28 },
      { type: 'melody', inst: 'musicbox', oct: 12, density: 'medium', seed: 31, vel: 0.45 },
      { type: 'bass', inst: 'cello', oct: -24, beats: [0], len: 2.5, vel: 0.26 },
    ],
  },
  romantic: {
    bpm: 68, meter: 4, key: 62, scale: 'major', prog: [0, 4, 5, 3], reverb: 0.6, gain: 0.92,
    layers: [
      { type: 'arp', inst: 'piano', oct: -12, steps: 8, pattern: [0, 2, 3, 4, 5, 4, 3, 2], len: 4, vel: 0.25 },
      { type: 'chord', inst: 'cello', oct: -24, beats: [0], voicing: [0], len: 3.5, vel: 0.28 },
      { type: 'melody', inst: 'violin', oct: 12, density: 'sparse', seed: 37, vel: 0.34, every: [0, 1, 1, 1] },
    ],
  },
  emotional: {
    bpm: 60, meter: 4, key: 60, scale: 'major', prog: [5, 3, 0, 4], reverb: 0.68, gain: 0.93,
    layers: [
      { type: 'arp', inst: 'piano', oct: -12, steps: 8, pattern: [0, 2, 3, 4, 5, 4, 3, 2], len: 4, vel: 0.27 },
      { type: 'chord', inst: 'cello', oct: -24, beats: [0], voicing: [0], len: 3.8, vel: 0.32 },
      { type: 'chord', inst: 'violin', oct: 0, beats: [0], voicing: [1, 2], len: 3.8, vel: 0.09 },
      { type: 'melody', inst: 'violin', oct: 12, density: 'sparse', seed: 41, vel: 0.33, every: [0, 1, 1, 1] },
    ],
  },
  letter: {
    bpm: 62, meter: 4, key: 65, scale: 'major', prog: [0, 5, 3, 4], reverb: 0.6, gain: 0.83,
    layers: [
      { type: 'arp', inst: 'piano', oct: -12, steps: 8, pattern: [0, 2, 3, 4, 3, 2, 3, 4], len: 4, vel: 0.23 },
      { type: 'melody', inst: 'piano', oct: 12, density: 'sparse', seed: 43, vel: 0.27, every: [0, 1, 1, 1] },
    ],
  },
};

const MOODS: Record<MoodName, Mood> = { ...MOODS_BASE, party: MOODS_BASE.playful, book: MOODS_BASE.nostalgic, ending: MOODS_BASE.romantic, breeze: MOODS_BASE.nostalgic, welcome: MOODS_BASE.night, idhaya: MOODS_BASE.playful, husband: MOODS_BASE.romantic, lovewords: MOODS_BASE.playful, saltair: MOODS_BASE.warm, maara: MOODS_BASE.dreamy, oneyear: MOODS_BASE.nostalgic, anbil: MOODS_BASE.romantic, pardesi: MOODS_BASE.playful, rules: MOODS_BASE.playful, unmask: MOODS_BASE.sneaky, pavizha: MOODS_BASE.festive, haiyo: MOODS_BASE.sweet, garden: MOODS_BASE.tender, carrom: MOODS_BASE.festive, friendship: MOODS_BASE.playful, front: MOODS_BASE.festive, remo: MOODS_BASE.playful };

// ── melody writer ───────────────────────────────────────────
const RHYTHMS: Record<3 | 4, Record<'sparse' | 'medium' | 'busy', number[][]>> = {
  4: {
    sparse: [[0, 2], [0, 3], [0, 1.5, 2], [0, 2, 3]],
    medium: [[0, 1, 2, 3], [0, 1.5, 2, 3], [0, 0.5, 1, 2], [0, 1, 1.5, 2, 3]],
    busy: [[0, 0.5, 1, 1.5, 2, 3], [0, 0.5, 1, 2, 2.5, 3, 3.5], [0, 1, 1.5, 2, 2.5, 3]],
  },
  3: {
    sparse: [[0, 2], [0, 1.5], [0, 1, 2]],
    medium: [[0, 1, 2], [0, 1.5, 2], [0, 0.5, 1, 2]],
    busy: [[0, 0.5, 1, 1.5, 2, 2.5], [0, 1, 1.5, 2, 2.5]],
  },
};
interface Note {
  bar: number;
  beat: number;
  deg: number;
  len: number;
}

function writeMelody(m: Mood, l: Layer): Note[] {
  const r = rng(l.seed ?? 1);
  const bars = m.prog.length;
  const pool = RHYTHMS[m.meter][l.density ?? 'medium'];
  const penta = (d: number) => {
    if (!m.pentatonicMelody) return d;
    const i = ((d % 7) + 7) % 7;
    return i === 3 ? d - 1 : i === 6 ? d - 1 : d;
  };
  const lo = 2;
  const hi = 11;
  let cur = 4;
  const rhythms: number[][] = [];
  for (let b = 0; b < bars; b++) rhythms.push(b === 2 ? rhythms[0] : pool[Math.floor(r() * pool.length)]);
  const notes: Note[] = [];
  const nearestChordTone = (root: number, from: number) => {
    let best = from;
    let bd = 99;
    for (let i = 0; i < 7; i++) {
      const d = toneDeg(root, i) - 7;
      for (const dd of [d, d + 7, d - 7]) {
        if (dd < lo || dd > hi) continue;
        if (Math.abs(dd - from) < bd) {
          bd = Math.abs(dd - from);
          best = dd;
        }
      }
    }
    return best;
  };
  for (let b = 0; b < bars; b++) {
    const root = m.prog[b];
    const rh = rhythms[b];
    rh.forEach((beat, i) => {
      const last = b === bars - 1 && i === rh.length - 1;
      if (b === 2 && notes.length) {
        // sequence: bar 3 echoes bar 1, moved with the harmony
        const src = notes.filter((n) => n.bar === 0)[i];
        if (src) {
          const shift = m.prog[2] - m.prog[0];
          cur = Math.min(hi, Math.max(lo, src.deg + shift));
        }
      } else if (last) {
        cur = cur > 5 ? 7 : 0;
        if (cur < lo) cur = 7;
      } else if (beat === 0 || beat === 2) {
        cur = nearestChordTone(root, cur + (r() < 0.5 ? 1 : -1));
      } else {
        const steps = [-2, -1, -1, 1, 1, 2];
        cur = Math.min(hi, Math.max(lo, cur + steps[Math.floor(r() * steps.length)]));
      }
      const next = rh[i + 1] ?? m.meter;
      notes.push({ bar: b, beat, deg: penta(cur), len: Math.min(2, next - beat) * (last ? 1.6 : 0.92) });
    });
  }
  return notes;
}

// ── percussion (synthesised) ────────────────────────────────
function tabla(ctx: AudioContext, dest: AudioNode, t: number, kind: string, vel: number) {
  const out = ctx.createGain();
  out.gain.value = vel;
  out.connect(dest);
  const env = (a: number, d: number) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(a, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    g.connect(out);
    return g;
  };
  if (kind === 'D' || kind === 'G') {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(kind === 'G' ? 92 : 118, t);
    o.frequency.exponentialRampToValueAtTime(kind === 'G' ? 140 : 68, t + 0.28);
    o.connect(env(0.9, 0.42));
    o.start(t);
    o.stop(t + 0.45);
  }
  if (kind === 'D' || kind === 'N' || kind === 'T') {
    const f = kind === 'T' ? 790 : 615;
    ([[1, 0.45, kind === 'T' ? 0.36 : 0.14], [2.02, 0.16, 0.08], [3.08, 0.07, 0.05]] as const).forEach(([mul, a, d]) => {
      const o = ctx.createOscillator();
      o.frequency.value = f * mul;
      o.connect(env(a, d));
      o.start(t);
      o.stop(t + d + 0.02);
    });
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3200;
    bp.connect(env(0.25, 0.012));
    audio.noiseAt(t, 0.015, bp);
  }
  setTimeout(() => out.disconnect(), 1500);
}

function shaker(ctx: AudioContext, dest: AudioNode, t: number, vel: number) {
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 6500;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vel, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  hp.connect(g).connect(dest);
  audio.noiseAt(t, 0.08, hp);
  setTimeout(() => g.disconnect(), 400);
}

// ── a playing mood ──────────────────────────────────────────
class Track {
  readonly out: GainNode;
  private send: GainNode;
  private timer = 0;
  private bar = 0;
  private next: number;
  private melodies: Map<Layer, Note[]>;
  constructor(
    private ctx: AudioContext,
    readonly mood: MoodName,
    private m: Mood,
    private samplers: Record<InstName, Sampler>,
    fade: number,
  ) {
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.out.gain.exponentialRampToValueAtTime(m.gain, ctx.currentTime + fade);
    this.out.connect(audio.musicBus());
    this.send = ctx.createGain();
    this.send.gain.value = m.reverb;
    this.out.connect(this.send).connect(audio.reverbBus());
    this.melodies = new Map(m.layers.filter((l) => l.type === 'melody').map((l) => [l, writeMelody(m, l)]));
    this.next = ctx.currentTime + 0.08;
    this.timer = window.setInterval(() => this.tick(), 60);
    this.tick();
  }

  private tick() {
    const ctx = this.ctx;
    const beat = 60 / this.m.bpm;
    const barDur = beat * this.m.meter;
    while (this.next < ctx.currentTime + 0.4) {
      this.scheduleBar(this.bar, this.next, beat);
      this.bar++;
      this.next += barDur;
    }
  }

  private voice(inst: Voice, midi: number, t: number, vel: number, dur: number) {
    const v = vel * (0.9 + Math.random() * 0.2);
    const tt = t + (Math.random() - 0.5) * 0.012;
    if (inst === 'musicbox') audio.musicBoxAt(tt, mtof(midi), v, this.out);
    else this.samplers[inst].play(this.ctx, this.out, midi, tt, v, dur);
  }

  private scheduleBar(bar: number, t0: number, beat: number) {
    const m = this.m;
    const bars = m.prog.length;
    const b = bar % bars;
    const loop = Math.floor(bar / bars);
    const root = m.prog[b];
    const nextRoot = m.prog[(b + 1) % bars];
    for (const l of m.layers) {
      const inst = l.inst ?? 'piano';
      const base = m.key + (l.oct ?? 0);
      const vel = l.vel ?? 0.3;
      if (l.every && !l.every[loop % l.every.length]) continue;
      switch (l.type) {
        case 'arp': {
          const steps = l.steps ?? 8;
          const sd = (beat * m.meter) / steps;
          (l.pattern ?? []).forEach((idx, i) => {
            if (idx < 0) return;
            this.voice(inst, degMidi(base, m.scale, toneDeg(root, idx)), t0 + i * sd, vel * (i === 0 ? 1.15 : 1), (l.len ?? 2) * sd);
          });
          break;
        }
        case 'chord':
          (l.beats ?? [0]).forEach((bt) =>
            (l.voicing ?? [0, 1, 2]).forEach((idx, k) =>
              this.voice(inst, degMidi(base, m.scale, toneDeg(root, idx)), t0 + bt * beat + k * (l.strum ?? 0), vel, (l.len ?? 1) * beat),
            ),
          );
          break;
        case 'bass':
          (l.beats ?? [0]).forEach((bt) => this.voice(inst, degMidi(base, m.scale, root), t0 + bt * beat, vel, (l.len ?? 1) * beat));
          break;
        case 'walk': {
          const r = degMidi(base, m.scale, root);
          const target = degMidi(base, m.scale, nextRoot);
          const line = [r, degMidi(base, m.scale, root + 2), degMidi(base, m.scale, root + 4), target + (target > r ? -1 : 1)];
          line.forEach((n, i) => this.voice(inst, n, t0 + i * beat, vel * (i === 0 ? 1.1 : 0.9), 0.42 * beat));
          break;
        }
        case 'melody':
          for (const n of this.melodies.get(l) ?? []) {
            if (n.bar !== b) continue;
            this.voice(inst, degMidi(base, m.scale, n.deg), t0 + n.beat * beat, vel, n.len * beat);
          }
          break;
        case 'twinkle':
          for (let i = 0; i < m.meter; i++) {
            if (Math.random() > (l.chance ?? 0.3)) continue;
            const degs = [0, 1, 2, 4, 5, 7, 8, 9];
            this.voice(inst, degMidi(base, m.scale, degs[Math.floor(Math.random() * degs.length)]), t0 + i * beat + Math.random() * beat * 0.5, vel, 1);
          }
          break;
        case 'perc': {
          const hits = l.hits ?? '';
          const sd = (beat * m.meter) / Math.max(1, hits.length);
          hits.split('').forEach((h, i) => {
            if (h === '.') return;
            const t = t0 + i * sd;
            if (l.kit === 'tabla') tabla(this.ctx, this.out, t, h, vel * (i === 0 ? 1.1 : 0.85));
            else shaker(this.ctx, this.out, t, vel * (i % 2 ? 0.7 : 1));
          });
          break;
        }
      }
    }
  }

  stop(fade: number) {
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(Math.max(0.0001, this.out.gain.value), t);
    this.out.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    clearInterval(this.timer);
    setTimeout(() => {
      this.out.disconnect();
      this.send.disconnect();
    }, (fade + 4) * 1000);
  }
}

/** What a page reads from a song it keeps time with: an <audio> element, or the in-memory player below. */
export interface SongClock {
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  readonly ended: boolean;
  readonly error: unknown;
  loop: boolean;
  addEventListener(type: 'ended', fn: () => void): void;
  removeEventListener(type: 'ended', fn: () => void): void;
}

/**
 * A song played from memory: decoded once into a buffer and played by the sound card's own thread.
 * An <audio> element decodes as it goes, and a page busy with 3D pages or fireworks can starve it for a moment:
 * the song stops dead for a second or two, then picks up again (Ravi heard it as the book opened, on a laptop).
 * Nothing on the page can stall a buffer. The pages that keep time with a song (the book, the letter, the desk
 * story, the finale) play theirs this way; the chapter music stays on elements (long songs, little to sync).
 */
class MemoryPlayer implements SongClock {
  /** called when the sound actually starts (after decoding, if play() came first) */
  onBegin: (() => void) | null = null;
  private buf: AudioBuffer | null = null;
  private loading = false;
  private ctx: AudioContext | null = null;
  private out: AudioNode | null = null;
  private src: AudioBufferSourceNode | null = null;
  private env: GainNode | null = null;
  private at = 0; // context time at which position 0 was (would have been) rendered
  private pos = 0; // the position while stopped
  private want = false; // play() asked while still decoding
  private looping = false;
  private done = false;
  private err: unknown = null;
  private fns = new Set<() => void>();
  private dropTimer = 0;
  private lastT = 0;
  /** the position was set to line up with a picture (the desk story's clip): be *heard* there, not just sent there */
  private align = false;
  /** if this browser can't decode the file, the song streams from an element after all */
  private fb: HTMLAudioElement | null = null;

  constructor(private url: string, private dur: number) {}

  get duration() {
    if (this.fb) return this.fb.duration || this.dur;
    return this.buf?.duration ?? this.dur;
  }
  get paused() {
    return this.fb ? this.fb.paused : !this.src;
  }
  get ended() {
    return this.fb ? this.fb.ended : this.done;
  }
  get error() {
    return this.fb ? this.fb.error : this.err;
  }
  get loop() {
    return this.looping;
  }
  set loop(v: boolean) {
    this.looping = v;
    if (this.src) this.src.loop = v;
    if (this.fb) this.fb.loop = v;
  }
  /** The position being heard, on a smooth clock (the sound card's own clock moves in steps of up to ~40 ms). */
  get currentTime() {
    if (this.fb) return this.fb.currentTime;
    if (!this.src || !this.ctx) return this.pos;
    // (just after a start, what's heard is still a few milliseconds behind: hold at the start until it arrives)
    let t = Math.max(0, this.heard() - this.at);
    t = this.looping ? t % this.duration : Math.min(t, this.duration);
    // never step backwards between two looks (except round a loop)
    if (!this.looping && t < this.lastT && this.lastT - t < 0.08) t = this.lastT;
    this.lastT = t;
    return t;
  }
  set currentTime(t: number) {
    if (this.fb) {
      try {
        this.fb.currentTime = t;
      } catch {
        /* not seekable yet */
      }
      return;
    }
    const was = !!this.src;
    if (was) this.halt(true);
    this.pos = Math.min(Math.max(0, t), Math.max(0, this.duration - 0.01));
    this.align = this.pos > 0;
    this.done = false;
    this.lastT = 0;
    if (was) this.begin();
  }
  addEventListener(_type: 'ended', fn: () => void) {
    this.fns.add(fn);
  }
  removeEventListener(_type: 'ended', fn: () => void) {
    this.fns.delete(fn);
  }

  connect(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.out = out;
  }

  /** Fetch and decode now: the copy the front page downloaded, or (with `force`) the network. */
  prepare(force = false) {
    clearTimeout(this.dropTimer);
    if (this.buf || this.loading || this.fb) return;
    const ctx = audio.context;
    if (!ctx || (!force && !assetReady(this.url))) return;
    this.loading = true;
    this.err = null;
    const get = (u: string) =>
      fetch(u).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      });
    const first = assetUrl(this.url);
    get(first)
      // the downloaded copy couldn't be read (a private window out of room): fetch the song from the network
      .catch((e) => (first.startsWith('blob:') ? get(this.url) : Promise.reject(e)))
      .then((a) => new Promise<AudioBuffer>((res, rej) => ctx.decodeAudioData(a, res, rej)))
      .then((b) => {
        this.buf = b;
      })
      .catch((e) => {
        this.err = e ?? new Error('could not decode');
        this.fallback();
      })
      .finally(() => {
        this.loading = false;
        if (this.want && !this.src) this.play();
      });
  }

  play() {
    this.want = true;
    clearTimeout(this.dropTimer);
    if (this.fb) {
      this.fb.play().catch(() => {});
      this.onBegin?.();
      return;
    }
    if (this.src) return;
    if (!this.buf) this.prepare(true);
    else this.begin();
  }

  pause() {
    this.want = false;
    if (this.fb) {
      this.fb.pause();
      return;
    }
    if (this.src) {
      this.pos = this.rendered();
      this.halt(false);
    }
    this.align = false; // a resume carries on from what was already sent to the speakers
    // let the decoded song go a while after it stops (it decodes again if its page comes back)
    clearTimeout(this.dropTimer);
    this.dropTimer = window.setTimeout(() => {
      if (!this.src && !this.want) this.buf = null;
    }, 45000);
  }

  private fallback() {
    if (this.fb || !this.ctx || !this.out) return;
    const a = new Audio();
    a.preload = 'auto';
    a.crossOrigin = 'anonymous';
    a.loop = this.looping;
    a.src = this.url; // (straight from the network: the downloaded copy is what just failed)
    try {
      a.currentTime = this.pos;
    } catch {
      /* it starts from the top */
    }
    this.ctx.createMediaElementSource(a).connect(this.out);
    a.addEventListener('ended', () => this.fns.forEach((f) => f()));
    this.fb = a;
  }

  private begin() {
    const ctx = this.ctx;
    if (!this.buf || !ctx || !this.out || this.src) return;
    if (this.pos >= this.buf.duration - 0.01) this.pos = 0;
    const env = ctx.createGain();
    const s = ctx.createBufferSource();
    s.buffer = this.buf;
    s.loop = this.looping;
    s.connect(env).connect(this.out);
    const now = ctx.currentTime;
    // lining up with a picture: start ahead by what the speakers lag behind, so it's heard in step with it
    const lat = this.align ? Math.min(0.25, Math.max(0, now - this.heard())) : 0;
    let off = this.pos + lat;
    off = this.looping ? off % this.buf.duration : Math.min(off, this.buf.duration - 0.01);
    // a few milliseconds' rise, so a jump to a new place (a resync) never clicks
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(1, now + 0.012);
    s.onended = () => {
      if (this.src !== s) return; // stopped on purpose (a pause, a jump)
      this.src = null;
      this.env = null;
      this.pos = this.buf?.duration ?? this.dur;
      this.done = true;
      this.want = false;
      env.disconnect();
      this.fns.forEach((f) => f());
    };
    s.start(now, off);
    this.at = now - off; // what plays at context time c is position c - at; what's heard now is heard() - at
    this.src = s;
    this.env = env;
    this.done = false;
    this.lastT = 0;
    this.onBegin?.();
  }

  private halt(soft: boolean) {
    const s = this.src;
    const env = this.env;
    if (!s || !this.ctx) return;
    this.src = null;
    this.env = null;
    s.onended = null;
    const now = this.ctx.currentTime;
    try {
      if (soft && env) {
        env.gain.cancelScheduledValues(now);
        env.gain.setValueAtTime(env.gain.value, now);
        env.gain.linearRampToValueAtTime(0, now + 0.012);
        s.stop(now + 0.02);
        window.setTimeout(() => env.disconnect(), 120);
      } else {
        s.stop();
        env?.disconnect();
      }
    } catch {
      /* already stopped */
    }
  }

  /** The position being rendered now (where a pause leaves off). */
  private rendered() {
    const ctx = this.ctx!;
    const t = ctx.currentTime - this.at;
    return this.looping ? t % this.duration : Math.min(Math.max(t, 0), this.duration);
  }

  /** The context time being heard right now, interpolated between the sound card's updates. */
  private heard() {
    const ctx = this.ctx!;
    const now = performance.now();
    const ts = typeof ctx.getOutputTimestamp === 'function' ? ctx.getOutputTimestamp() : null;
    if (ts && ts.performanceTime && ts.contextTime) {
      const t = ts.contextTime + (now - ts.performanceTime) / 1000;
      // trust it only while it agrees with the context clock (some browsers report stale stamps)
      if (t <= ctx.currentTime + 0.06 && t >= ctx.currentTime - 0.5) return t;
    }
    return ctx.currentTime;
  }
}

/** A recorded track routed through Web Audio (so fades work on iPhone too). It remembers where it paused. */
class RealTrack {
  readonly el: SongClock;
  private media: HTMLAudioElement | null = null;
  readonly mem: MemoryPlayer | null = null;
  private out: GainNode | null = null;
  private stopTimer = 0;
  /** should be playing (a fade-in asked for, no fade-out since): a reload from the network resumes only then */
  private wanted = false;
  /** a fade asked for while the in-memory song was still decoding: it runs when the sound really starts */
  private held: { fade: number; soft: boolean } | null = null;
  constructor(readonly id: string, private url: string, loop = true, public level = 0.9, memory: { duration: number } | null = null) {
    if (memory) {
      const m = new MemoryPlayer(url, memory.duration);
      m.loop = loop;
      m.onBegin = () => this.onBegin();
      this.mem = m;
      this.el = m;
    } else {
      // the file is attached when it's first needed: by then it is usually the copy the front page downloaded
      const a = new Audio();
      a.preload = 'auto';
      a.loop = loop;
      a.crossOrigin = 'anonymous';
      // if that copy can't be read (a private window out of room), play it straight from the network instead
      a.addEventListener('error', () => {
        if (!a.currentSrc.startsWith('blob:') && !a.src.startsWith('blob:')) return;
        a.src = this.url;
        a.load();
        if (this.wanted) a.play().catch(() => {});
      });
      this.media = a;
      this.el = a;
    }
    if (assetReady(url)) this.attach();
  }
  /** Give the element its file (once), or start decoding the in-memory song. */
  attach() {
    if (this.media) {
      if (!this.media.getAttribute('src')) this.media.src = assetUrl(this.url);
    } else this.mem?.prepare();
  }
  private wire(ctx: AudioContext) {
    if (this.out) return this.out;
    this.out = ctx.createGain();
    this.out.gain.value = 0.0001;
    if (this.media) ctx.createMediaElementSource(this.media).connect(this.out);
    else this.mem?.connect(ctx, this.out);
    this.out.connect(audio.musicBus());
    return this.out;
  }
  private ramp(ctx: AudioContext, g: GainNode, fade: number, soft: boolean) {
    const t = ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    if (soft) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(this.level, t + Math.max(0.02, fade));
    } else {
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
      g.gain.exponentialRampToValueAtTime(this.level, t + Math.max(0.02, fade));
    }
  }
  private onBegin() {
    const ctx = audio.context;
    if (!ctx || !this.out || !this.held) return;
    const { fade, soft } = this.held;
    this.held = null;
    this.ramp(ctx, this.out, fade, soft);
  }
  /** `soft`: rise from silence on a straight line (an audible fade-in), instead of easing on from where it is. */
  fadeIn(ctx: AudioContext, fade: number, from?: number, soft = false) {
    const g = this.wire(ctx);
    this.wanted = true;
    clearTimeout(this.stopTimer);
    this.attach();
    if (this.el.ended) this.el.currentTime = 0;
    if (from !== undefined) {
      try {
        this.el.currentTime = from;
      } catch {
        /* not seekable yet: it plays from wherever it is */
      }
    }
    if (this.mem && this.mem.paused) {
      // the in-memory song starts once it's decoded: the fade waits for it, so it's heard whole
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(0.0001, t);
      this.held = { fade, soft };
      this.mem.play();
    } else {
      this.ramp(ctx, g, fade, soft);
      if (this.media) this.media.play().catch(() => {});
    }
  }
  fadeOut(ctx: AudioContext, fade: number) {
    this.held = null;
    this.wanted = false;
    const g = this.out;
    if (!g) return;
    const t = ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.02, fade));
    clearTimeout(this.stopTimer);
    this.stopTimer = window.setTimeout(() => (this.media ? this.media.pause() : this.mem?.pause()), (fade + 0.15) * 1000);
  }
}

const MUSIC_LEVEL = 0.88;
/** Tracks that begin again from the top when a page brings them back (their intros matter). */
const FROM_TOP = new Set(['with-love', 'husband-song', 'idhaya', 'love-languages', 'anisha-theme', 'maara', 'one-year-ago', 'anbil-avan', 'pardesi', 'maanja-rules', 'maanja-unmask', 'pavizha-mazha', 'haiyo-haiyo', 'haiyo-desk', 'carrom-reel', 'friendship', 'front-reel', 'remo-bgm']);

export interface SongHandle {
  el: SongClock;
  info: TrackInfo;
  start: (fade?: number, from?: number, soft?: boolean) => void;
  stop: (fade: number) => void;
}

class Music {
  private samplers: Record<InstName, Sampler> | null = null;
  private current: Track | null = null;
  private real = new Map<string, RealTrack>();
  /** the songs pages keep time with, played from memory (see MemoryPlayer) */
  private mem = new Map<string, RealTrack>();
  private currentReal: RealTrack | null = null;
  private currentMood: MoodName | null = null;
  private pending: { mood: MoodName; fade: number } | null = null;
  private ducked = false;

  /** Every mood plays a recorded song now, so the instrument samples load only if a mood ever needs them. */
  preload() {}

  /** Start downloading the instrument samples (only the generative moods use them). */
  private loadSamples() {
    const ctx = audio.context;
    if (!ctx || this.samplers) return;
    this.samplers = Object.fromEntries(Object.entries(SAMPLES).map(([k, v]) => [k, new Sampler(v)])) as Record<InstName, Sampler>;
    // the instruments most moods need first
    const order: InstName[] = ['harp', 'piano', 'cello', 'xylophone', 'violin', 'flute', 'guitar'];
    order.reduce((p, k) => p.then(() => this.samplers![k].load(ctx)), Promise.resolve());
  }

  private trackFor(mood: MoodName): { id: string; src: string } | null {
    // the breeze: the soundtrack of your own nature clip (trees in the wind)
    if (mood === 'breeze') {
      const v = videos['nature-sky'] ?? videos['nature-golden'];
      return v?.audio ? { id: 'breeze', src: v.audio } : null;
    }
    const custom = (config.moodTracks as Partial<Record<MoodName, string>>)[mood];
    if (custom) return { id: custom, src: custom };
    const id = TRACK_FOR[mood];
    return id && TRACKS[id] ? { id, src: TRACKS[id].src } : null;
  }

  private memTrack(id: string, info: TrackInfo, level: number) {
    let t = this.mem.get(id);
    if (!t) {
      t = new RealTrack(id, info.src, false, level, { duration: info.duration });
      this.mem.set(id, t);
    }
    t.level = level;
    return t;
  }

  /**
   * Decode a song a page will keep time with, a page or two ahead, so it starts the moment its page does. From the
   * downloaded copy, or the network if there's none (a private window out of room), so it's ready either way.
   */
  prepare(id: string) {
    const info = TRACKS[id];
    if (!info || !audio.context) return;
    this.memTrack(id, info, id === 'gira-gira' ? 0.82 : 0.9).mem?.prepare(true);
  }

  private realTrack(id: string, src: string, loop = true, level = 0.9) {
    let t = this.real.get(id);
    if (!t) {
      t = new RealTrack(id, src, loop, level);
      this.real.set(id, t);
    }
    return t;
  }

  /**
   * One of Ravi's songs, played once from the top for a page that syncs to it (the book, the letter).
   * `el.currentTime` is the page's clock. Whatever was playing fades out under it.
   */
  song(id: string, level = 0.9): SongHandle | null {
    const info = TRACKS[id];
    const ctx = audio.context;
    if (!info || !ctx) return null;
    const t = this.memTrack(id, info, level);
    return {
      el: t.el,
      info,
      start: (fade = 0.4, from = 0, soft = false) => {
        this.current?.stop(1.2);
        this.current = null;
        if (this.currentReal && this.currentReal !== t) this.currentReal.fadeOut(ctx, 1.2);
        this.currentReal = t;
        this.currentMood = null;
        this.pending = null;
        const bus = audio.musicBus?.();
        if (bus && !this.ducked) bus.gain.setTargetAtTime(MUSIC_LEVEL, ctx.currentTime, 0.3);
        t.attach();
        try {
          t.el.currentTime = from;
        } catch {
          /* not seekable yet: it starts from the top */
        }
        t.fadeIn(ctx, fade, undefined, soft);
      },
      stop: (fade: number) => {
        t.fadeOut(ctx, fade);
        if (this.currentReal === t) this.currentReal = null;
      },
    };
  }

  /** Start decoding the piano, cello and harp the cake's Happy Birthday needs (call a page or two before). */
  warmSamples() {
    this.loadSamples();
  }

  /** Start buffering the tracks these moods will need. */
  prefetch(moods: MoodName[]) {
    for (const m of moods) {
      const t = this.trackFor(m);
      if (t) this.realTrack(t.id, t.src);
    }
  }

  /** Crossfade to a mood. Safe to call repeatedly with the same mood. */
  play(mood: MoodName, fade = 2.2) {
    if (config.music) return; // one song for everything (config.music) is handled by the engine
    const ctx = audio.context;
    const bus = audio.musicBus?.();
    if (ctx && bus && !this.ducked) bus.gain.setTargetAtTime(MUSIC_LEVEL, ctx.currentTime, 0.3);
    if (!ctx || ctx.state !== 'running') {
      // no gesture yet: play it the moment the first tap unlocks sound
      this.pending = { mood, fade };
      return;
    }
    if (this.currentMood === mood && (this.current || this.currentReal)) return;
    this.currentMood = mood;
    const rec = this.trackFor(mood);
    if (rec) {
      if (this.currentReal?.id === rec.id) return; // e.g. nostalgic → warm share one track
      this.current?.stop(fade);
      this.current = null;
      this.currentReal?.fadeOut(ctx, fade);
      const t = this.realTrack(rec.id, rec.src);
      t.fadeIn(ctx, fade, FROM_TOP.has(rec.id) && t.el.paused ? 0 : undefined);
      this.currentReal = t;
      return;
    }
    this.loadSamples();
    this.currentReal?.fadeOut(ctx, fade);
    this.currentReal = null;
    this.current?.stop(fade);
    this.current = new Track(ctx, mood, MOODS[mood], this.samplers!, fade);
  }

  /**
   * The finale song, joined from the three Gira Gira parts. Returns a handle whose `el.currentTime`
   * drives the beat-synced fireworks.
   */
  finaleSong(): { el: SongClock; info: TrackInfo; start: () => void; stop: (fade: number) => void } | null {
    const info = TRACKS['gira-gira'];
    const ctx = audio.context;
    if (!info || !ctx) return null;
    const t = this.memTrack('gira-gira', info, 0.82);
    return {
      el: t.el,
      info,
      start: () => {
        this.stop(0.6);
        t.attach();
        t.el.currentTime = 0;
        t.fadeIn(ctx, 1.6); // a soft rise (the file fades in too), so it never startles
      },
      stop: (fade: number) => t.fadeOut(ctx, fade),
    };
  }

  /** The recorded track playing now (a page can sync to its clock), or null. */
  currentEl(): SongClock | null {
    const t = this.currentReal;
    return t && !t.el.paused ? t.el : null;
  }

  /** Called after the first tap unlocks audio. */
  resume() {
    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      this.play(p.mood, p.fade);
    }
  }

  stop(fade = 2) {
    this.current?.stop(fade);
    this.current = null;
    const ctx = audio.context;
    if (ctx) this.currentReal?.fadeOut(ctx, fade);
    this.currentReal = null;
    this.currentMood = null;
    this.pending = null;
  }

  /** Lower the music while a video with its own sound plays. */
  duck(on: boolean, level = 0.1) {
    const bus = audio.musicBus?.();
    const ctx = audio.context;
    if (!bus || !ctx || on === this.ducked) return;
    this.ducked = on;
    bus.gain.setTargetAtTime(on ? level : MUSIC_LEVEL, ctx.currentTime, 0.25);
  }

  /** Happy Birthday on real piano, with harp chords, a cello line and a music box an octave above. */
  happyBirthday(delay = 0, beat = 0.58): number {
    const ctx = audio.context;
    if (!ctx) return 0;
    this.loadSamples();
    const s = this.samplers;
    if (!s) return 0;
    const out = ctx.createGain();
    out.gain.value = 0.55;
    out.connect(audio.musicBus());
    const send = ctx.createGain();
    send.gain.value = 0.45;
    out.connect(send).connect(audio.reverbBus());
    const D5 = 74, E5 = 76, Fs5 = 78, G5 = 79, A5 = 81, B5 = 83, C6 = 84, D6 = 86;
    const G = [43, 55, 59, 62], D = [38, 50, 54, 57], C = [36, 48, 52, 55], D7 = [38, 50, 54, 60];
    const tune: [number, number, number[]?][] = [
      [D5, 0.75], [D5, 0.25],
      [E5, 1, G], [D5, 1], [G5, 1],
      [Fs5, 2, D], [D5, 0.75], [D5, 0.25],
      [E5, 1, D7], [D5, 1], [A5, 1],
      [G5, 2, G], [D5, 0.75], [D5, 0.25],
      [D6, 1, G], [B5, 1], [G5, 1],
      [Fs5, 1, C], [E5, 1.8], [C6, 0.75], [C6, 0.25],
      [B5, 1, G], [G5, 1], [A5, 1, D],
      [G5, 3.4, G],
    ];
    const t0 = ctx.currentTime + delay + 0.05;
    let b = 0;
    for (const [n, d, chord] of tune) {
      const t = t0 + b * beat;
      s.piano.play(ctx, out, n - 12, t, 0.62, d * beat * 1.05);
      audio.musicBoxAt(t, mtof(n), 0.32, out);
      if (chord) {
        s.cello.play(ctx, out, chord[0], t, 0.42, 2.6 * beat);
        chord.slice(1).forEach((c, i) => s.harp.play(ctx, out, c, t + i * 0.05, 0.36, 2.5 * beat));
      }
      b += d;
    }
    setTimeout(() => out.disconnect(), (b * beat + delay + 6) * 1000);
    return b * beat + 2;
  }
}

export const music = new Music();
