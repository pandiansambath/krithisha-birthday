import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { audio } from './audio/engine';
import { music } from './audio/music';
import { config } from './config';
import { content } from './content';
import { flags } from './lib/util';
import { preloadEverything } from './lib/plan';
import { LOOKS, ORDER, type SceneId } from './data/looks';
import { SoundToggle } from './components/SoundToggle';
import { PageNav } from './components/PageNav';
import { AskNext } from './components/AskNext';
import { pending, type Pending } from './lib/progress';
import { curtainClosing, curtainOpened } from './lib/curtain';
import { StarfieldLayer } from './components/StarfieldLayer';
import { BackdropLayer } from './components/BackdropLayer';
import { GateScene } from './scenes/GateScene';

export { ORDER };
export type { SceneId };
const NIGHT: SceneId[] = ['gate', 'intro', 'lock', 'date', 'finale'];
/** twinkling stars over the real night photographs */
const STARS: Partial<Record<SceneId, number>> = { gate: 0.55, intro: 0.95, lock: 0.5, date: 0.3, finale: 0.35 };
// 'Is it you?': the clip's own stars are melted out of its sky (they looked blocky), so the crisp drawn ones fill
// it, a little denser, and stop above the treeline and the lake
const STAR_DENSITY: Partial<Record<SceneId, number>> = { intro: 3 };
const STAR_CRISP: SceneId[] = ['intro'];
const STAR_MASK: Partial<Record<SceneId, string>> = { intro: 'linear-gradient(to bottom, #000 0%, #000 47%, transparent 57%)' };

/** Where she is, so a reload can carry on from the same page. */
const SAVE_KEY = 'kb-at';
const RESUMABLE: SceneId[] = ['date', 'kural', 'balloons', 'memories', 'book', 'littleone', 'letter', 'wish', 'finale'];
export function savedScene(): SceneId | null {
  try {
    const s = localStorage.getItem(SAVE_KEY) as SceneId | null;
    return s && RESUMABLE.includes(s) ? (s === 'date' ? 'kural' : s) : null;
  } catch {
    return null;
  }
}
const saveScene = (s: SceneId) => {
  try {
    if (RESUMABLE.includes(s)) localStorage.setItem(SAVE_KEY, s);
  } catch {
    /* private mode */
  }
};
/** pages where the dock stays out of the way: the front page, the timed date slam */
const NO_NAV: SceneId[] = ['gate', 'date'];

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
}

export function App() {
  const initial: SceneId = flags.scene && ORDER.includes(flags.scene as SceneId) ? (flags.scene as SceneId) : 'gate';
  const [scene, setScene] = useState<SceneId>(initial);
  const [nonce, setNonce] = useState(0);
  const curtain = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  // everything her screen will need starts downloading the moment the page opens
  useEffect(() => {
    preloadEverything();
  }, []);

  const goto = useCallback((s: SceneId, t: Transition = {}) => {
    if (busy.current) return;
    busy.current = true;
    const c = curtain.current!;
    curtainClosing();
    gsap
      .timeline({
        onComplete: () => {
          busy.current = false;
          curtainOpened(); // 3D pages build now (src/lib/curtain.ts)
        },
      })
      .set(c, { background: t.color ?? '#04050d' })
      .to(c, { opacity: 1, duration: t.out ?? 0.7, ease: 'power2.inOut' })
      .add(() => {
        setScene(s);
        setNonce((n) => n + 1); // a fresh page, even when it's the same one again
        saveScene(s);
      })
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
    if (flags.test) (window as unknown as { __bday: unknown }).__bday = { goto: (s: SceneId) => setScene(s), music };
  }, []);

  const props: SceneProps = { next, goto };
  const idx = ORDER.indexOf(scene);
  const k = `${scene}-${nonce}`;
  const goNext = () => (idx < ORDER.length - 1 ? goto(ORDER[idx + 1]) : window.dispatchEvent(new Event('kb-skip')));
  // the "still more here" question, when the top arrow would skip an unfinished page
  const [ask, setAsk] = useState<Pending | null>(null);
  useEffect(() => setAsk(null), [scene, nonce]);

  return (
    <div className="app">
      <BackdropLayer look={LOOKS[scene]} />
      <StarfieldLayer visible={NIGHT.includes(scene)} intensity={STARS[scene] ?? 1} density={STAR_DENSITY[scene] ?? 1} mask={STAR_MASK[scene]} crisp={STAR_CRISP.includes(scene)} />
      <Suspense fallback={null}>
        {scene === 'gate' && <GateScene key={k} {...props} onOpen={startPreload} resume={savedScene()} />}
        {scene === 'intro' && <IntroScene key={k} {...props} />}
        {scene === 'lock' && <LockScene key={k} {...props} />}
        {scene === 'date' && <DateScene key={k} {...props} />}
        {scene === 'kural' && <KuralScene key={k} {...props} />}
        {scene === 'balloons' && <BalloonScene key={k} {...props} />}
        {scene === 'memories' && <MemoryScene key={k} {...props} />}
        {scene === 'book' && <BookScene key={k} {...props} />}
        {scene === 'littleone' && <LittleOneScene key={k} {...props} />}
        {scene === 'letter' && <LetterScene key={k} {...props} />}
        {scene === 'wish' && <WishScene key={k} {...props} />}
        {scene === 'finale' && <FinaleScene key={k} {...props} />}
      </Suspense>
      {!NO_NAV.includes(scene) && (
        <PageNav
          canBack={idx > 4}
          canNext={scene !== 'lock'}
          onBack={() => goto(ORDER[idx - 1])}
          onAgain={() => goto(scene)}
          onNext={() => {
            // a page she hasn't finished asks first, so a stray tap never skips a whole part of the story
            const p = pending.get();
            if (p) setAsk(p);
            else goNext();
          }}
        />
      )}
      {ask && (
        <AskNext
          ask={ask}
          nextName={content.ask.names[ORDER[idx + 1]] ?? 'the next part'}
          onStay={() => setAsk(null)}
          onGo={() => {
            setAsk(null);
            goNext();
          }}
        />
      )}
      <SoundToggle />
      <div ref={curtain} className="curtain" />
    </div>
  );
}
