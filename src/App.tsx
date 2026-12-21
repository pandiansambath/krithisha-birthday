import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { audio } from './audio/engine';
import { music } from './audio/music';
import { config } from './config';
import { allPhotoUrls } from './data/story';
import { flags, preloadAll } from './lib/util';
import { SoundToggle } from './components/SoundToggle';
import { StarfieldLayer } from './components/StarfieldLayer';
import { BackdropLayer, type BackdropLook } from './components/BackdropLayer';
import { GateScene } from './scenes/GateScene';

const IntroScene = lazy(() => import('./scenes/IntroScene'));
const LockScene = lazy(() => import('./scenes/LockScene'));
const DateScene = lazy(() => import('./scenes/DateScene'));
const KuralScene = lazy(() => import('./scenes/KuralScene'));
const BalloonScene = lazy(() => import('./scenes/BalloonScene'));
const MemoryScene = lazy(() => import('./scenes/MemoryScene'));
const BookScene = lazy(() => import('./scenes/BookScene'));
const LittleOneScene = lazy(() => import('./scenes/LittleOneScene'));
const LetterScene = lazy(() => import('./scenes/LetterScene'));
const WishScene = lazy(() => import('./scenes/WishScene'));
const FinaleScene = lazy(() => import('./scenes/FinaleScene'));

export type SceneId = 'gate' | 'intro' | 'lock' | 'date' | 'kural' | 'balloons' | 'memories' | 'book' | 'littleone' | 'letter' | 'wish' | 'finale';
export const ORDER: SceneId[] = ['gate', 'intro', 'lock', 'date', 'kural', 'balloons', 'memories', 'book', 'littleone', 'letter', 'wish', 'finale'];
const NIGHT: SceneId[] = ['gate', 'intro', 'lock', 'date', 'finale'];
/** twinkling stars over the real night photographs */
const STARS: Partial<Record<SceneId, number>> = { gate: 0.55, intro: 0.6, lock: 0.5, date: 0.3, finale: 0.35 };

/** the photograph behind each scene (scenes with their own world set none) */
const LOOKS: Record<SceneId, BackdropLook> = {
  // one day, midnight to midnight: every chapter is lit by its hour
  gate: { id: 'night-sea', video: ['night-moon'], dim: 0.16, drift: 'in', pos: '45% 96%' }, // 11:59 pm, the moon over the city (kept above the words)
  intro: { id: 'night-sea', video: ['night-tree'], dim: 0.36, drift: 'in' }, // 12:00 am
  lock: { id: 'night-purple', dim: 0.22, drift: 'none' }, // the padlock's reflections are made from this sky
  date: { id: null }, // its own black, its own fireworks
  kural: { id: 'diya', video: ['diya-flame'], dim: 0.34, tint: '#0c0503', drift: 'in' }, // 5:30 am, the lamp
  balloons: { id: null, video: ['balloon-sky'] }, // morning, by the sea (the balloon world draws over it)
  memories: { id: null },
  book: { id: null }, // 5 pm: the book on the beach is part of the scene
  littleone: { id: 'pink-bokeh', video: ['blossom-dusk'], dim: 0.42, tint: '#1c0a18', drift: 'in' }, // dusk
  letter: { id: 'desk-coffee', video: ['wheat-sun'], dim: 0.38, tint: '#1a0d06', drift: 'none' }, // evening
  wish: { id: 'bokeh-row', video: ['gold-bokeh'], dim: 0.3, tint: '#060305', drift: 'none' }, // night
  finale: { id: 'night-palms', portrait: 'palms-up', video: ['night-moon'], dim: 0.12, drift: 'none' }, // 11:59 pm again
};

export interface Transition {
  color?: string;
  out?: number;
  in?: number;
}
export interface SceneProps {
  next: (t?: Transition) => void;
  goto: (s: SceneId, t?: Transition) => void;
}

/** Keep the screen awake (nobody wants the phone to dim mid-letter) and let sound play even on silent mode. */
function immersive() {
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string }; wakeLock?: { request: (t: 'screen') => Promise<unknown> } };
    if (nav.audioSession) nav.audioSession.type = 'playback';
    const lock = () => nav.wakeLock?.request('screen').catch(() => {});
    lock();
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && lock());
  } catch {
    /* unsupported */
  }
}

let preloaded = false;
function startPreload() {
  if (preloaded) return;
  preloaded = true;
  // warm up the next scenes' code (Three.js is the big one) while she reads the first screens
  setTimeout(() => {
    import('./scenes/LockScene');
    import('./scenes/DateScene');
    import('./scenes/KuralScene');
    import('./scenes/BalloonScene');
    import('./scenes/MemoryScene');
    import('./scenes/BookScene');
  }, 800);
  setTimeout(() => {
    import('./scenes/LetterScene');
    import('./scenes/WishScene');
    import('./scenes/FinaleScene');
  }, 6000);
  preloadAll(allPhotoUrls('sm'), 3).then(() => preloadAll(allPhotoUrls('src'), 2));
}

export function App() {
  const initial: SceneId = flags.scene && ORDER.includes(flags.scene as SceneId) ? (flags.scene as SceneId) : 'gate';
  const [scene, setScene] = useState<SceneId>(initial);
  const curtain = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  const goto = useCallback((s: SceneId, t: Transition = {}) => {
    if (busy.current) return;
    busy.current = true;
    const c = curtain.current!;
    gsap
      .timeline({ onComplete: () => (busy.current = false) })
      .set(c, { background: t.color ?? '#04050d' })
      .to(c, { opacity: 1, duration: t.out ?? 0.7, ease: 'power2.inOut' })
      .add(() => setScene(s))
      .to(c, { opacity: 0, duration: t.in ?? 1.0, ease: 'power2.inOut', delay: 0.25 });
  }, []);

  const next = useCallback(
    (t?: Transition) => {
      const i = ORDER.indexOf(scene);
      goto(ORDER[Math.min(ORDER.length - 1, i + 1)], t);
    },
    [scene, goto],
  );

  // Music starts on the very first touch, click or key anywhere (browsers allow sound only after one).
  // pointerup/touchend/click count as that gesture on phones; pointerdown alone doesn't on Android.
  useEffect(() => {
    const EVENTS = ['pointerup', 'touchend', 'click', 'keydown', 'mousedown'] as const;
    let done = false;
    const unlock = () => {
      audio.init();
      if (done) return;
      done = true;
      immersive();
      startPreload();
      audio
        .whenRunning()
        .then(() => {
          music.preload();
          music.resume();
          if (config.music) audio.playTrack(config.music);
        })
        .catch(() => {
          done = false; // the browser said no this time: the next gesture tries again
        });
    };
    EVENTS.forEach((e) => window.addEventListener(e, unlock, { capture: true }));
    // some browsers (a returning visitor) allow sound right away: try without waiting for a tap
    audio.init();
    window.setTimeout(() => {
      if (audio.ready) unlock();
    }, 120);
    if (initial !== 'gate') startPreload();
    return () => EVENTS.forEach((e) => window.removeEventListener(e, unlock, { capture: true }));
  }, [initial]);

  useEffect(() => {
    if (flags.test) (window as unknown as { __bday: unknown }).__bday = { goto: (s: SceneId) => setScene(s) };
  }, []);

  const props: SceneProps = { next, goto };

  return (
    <div className="app">
      <BackdropLayer look={LOOKS[scene]} />
      <StarfieldLayer visible={NIGHT.includes(scene)} intensity={STARS[scene] ?? 1} />
      <Suspense fallback={null}>
        {scene === 'gate' && <GateScene {...props} onOpen={startPreload} />}
        {scene === 'intro' && <IntroScene {...props} />}
        {scene === 'lock' && <LockScene {...props} />}
        {scene === 'date' && <DateScene {...props} />}
        {scene === 'kural' && <KuralScene {...props} />}
        {scene === 'balloons' && <BalloonScene {...props} />}
        {scene === 'memories' && <MemoryScene {...props} />}
        {scene === 'book' && <BookScene {...props} />}
        {scene === 'littleone' && <LittleOneScene {...props} />}
        {scene === 'letter' && <LetterScene {...props} />}
        {scene === 'wish' && <WishScene {...props} />}
        {scene === 'finale' && <FinaleScene {...props} />}
      </Suspense>
      <SoundToggle />
      <div ref={curtain} className="curtain" />
    </div>
  );
}
