import { useEffect, useRef, useState } from 'react';
import { usePending } from '../lib/progress';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music, type SongHandle } from '../audio/music';
import { config } from '../config';
import { content } from '../content';
import { letterPhoto } from '../data/story';
import { rafLoop, vibrate } from '../lib/util';
import { Polaroid } from '../components/Polaroid';
import './letter.css';
import { KuralCard } from '../components/KuralCard';
import { kuralLetter } from '../data/kurals';

const isTamil = (s: string) => /[\u0B80-\u0BFF]/.test(s);

function Words({ text, className }: { text: string; className?: string }) {
  return (
    <p className={className} lang={isTamil(text) ? 'ta' : undefined}>
      {text.split(' ').map((w, i) => (
        <span key={i} className="lw">
          {w}
          {' '}
        </span>
      ))}
    </p>
  );
}

/**
 * Yaara Ezhuthiyatho starts as the pen does: the letter opens, the song begins, and "Dear Krithisha" is written on
 * its very first sung line (Ravi, 22 Dec: no wait between the song and the writing). The music before fades away as
 * the seal breaks. When each block of the letter begins (seconds of the song): the greeting on the first sung line,
 * the first paragraph on the second, the rest on new phrases, the Tamil line on the long last note. Then the song
 * plays on, from the top after a breath, for as long as she stays on the page.
 */
const BLOCK_AT = [0.4, 3.7, 13.3, 19.3, 27.0, 29.8];
const BLOCK_END = [3.4, 13.0, 18.9, 26.6, 29.5, 30.7];

export default function LetterScene({ next }: SceneProps) {
  const root = useRef<HTMLElement>(null);
  const envRef = useRef<HTMLDivElement>(null);
  const readRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<'sealed' | 'opening' | 'reading' | 'done'>('sealed');
  usePending(stage === 'done' ? null : stage === 'sealed' ? content.ask.letterSealed : content.ask.letterWriting);
  const writeTl = useRef<gsap.core.Timeline | null>(null);
  const song = useRef<SongHandle | null>(null);
  const songAt = useRef(0);
  const loopTimer = useRef(0);
  const synced = useRef(true);
  const W = Math.min(window.innerWidth * 0.86, 420);

  /** The letter's clock: the song's time, or seconds since the song was due if it can't play. */
  const clock = () => {
    const sg = song.current;
    if (sg && !sg.el.paused && !sg.el.error) return sg.el.currentTime;
    return (performance.now() - songAt.current) / 1000;
  };

  useEffect(() => {
    // the page before keeps playing softly under the envelope; the song waits for the seal
    music.warmSamples();
    music.prepare('yaara'); // (if the book didn't already)
    // (the cake's song decodes as its page opens, under its own 2.5 s fade-in; the finale's song decodes in the dark
    // pause after the candles go out. Neither is decoded here, while a song is playing: that work can make it blip.)
    gsap.fromTo(envRef.current, { y: 60, opacity: 0, rotation: -4 }, { y: 0, opacity: 1, rotation: -2, duration: 1.3, ease: 'power3.out', delay: 0.3 });
    gsap.fromTo(root.current!.querySelector('.letter-tap'), { opacity: 0 }, { opacity: 1, duration: 1, delay: 1.6 });
    return () => {
      clearTimeout(loopTimer.current);
      song.current?.el.removeEventListener('ended', onSongEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the song carries the whole page: when it ends, a breath, then it rises again from the top
  const onSongEnd = () => {
    clearTimeout(loopTimer.current);
    loopTimer.current = window.setTimeout(() => song.current?.start(2.0, 0, true), 900);
  };

  /** The letter is open: the song starts now (a quick rise, so its first line is heard) and the pen with it. */
  const startSong = () => {
    songAt.current = performance.now();
    const sg = music.song('yaara');
    song.current = sg;
    if (sg) {
      sg.start(0.35, 0, true);
      sg.el.addEventListener('ended', onSongEnd);
    } else music.play('letter', 2);
  };

  const crack = () => {
    if (stage !== 'sealed') return;
    setStage('opening');
    audio.init();
    // the page before's music fades away while the envelope opens; the song comes in with the letter
    music.stop(2.8);
    audio.waxCrack();
    vibrate([25, 20, 15]);
    const q = (s: string) => root.current!.querySelector(s) as HTMLElement;
    const tl = gsap.timeline();
    envRef.current?.classList.add('is-open');
    // the wax splits, the flap unsticks with a little resistance, then swings open; the letter is drawn
    // out in two pulls, catching on the envelope's lip for a beat, as paper does
    tl.to(q('.letter-tap'), { opacity: 0, duration: 0.3 }, 0)
      .to(envRef.current, { y: 3, duration: 0.08, yoyo: true, repeat: 1, ease: 'power1.inOut' }, 0)
      .to(q('.seal-l'), { x: -26, y: 40, rotation: -32, opacity: 0, duration: 0.7, ease: 'power2.in' }, 0)
      .to(q('.seal-r'), { x: 22, y: 46, rotation: 26, opacity: 0, duration: 0.7, ease: 'power2.in' }, 0.02)
      .add(() => audio.paper(0), 0.3)
      .to(q('.env-flap'), { rotateX: 14, duration: 0.22, ease: 'power2.out' }, 0.3)
      .to(q('.env-flap'), { rotateX: 180, duration: 0.8, ease: 'power3.inOut' }, 0.5)
      .set(q('.env-flap'), { zIndex: 1 }, 0.9)
      .to(q('.env-paper'), { yPercent: -28, rotation: -1.2, duration: 0.5, ease: 'power2.out' }, 1.1)
      .to(q('.env-paper'), { yPercent: -64, rotation: 0.4, duration: 0.62, ease: 'power2.out' }, 1.68)
      .add(() => audio.paper(0.2), 1.12)
      .add(() => audio.paper(0.35), 1.7)
      .add(() => {
        // FLIP from the peeking paper to the full reading letter
        const from = q('.env-paper').getBoundingClientRect();
        const read = readRef.current!;
        read.style.visibility = 'visible';
        const to = read.getBoundingClientRect();
        gsap.fromTo(
          read,
          { x: from.left + from.width / 2 - (to.left + to.width / 2), y: from.top + from.height / 2 - (to.top + to.height / 2), scale: from.width / to.width, opacity: 0.6 },
          {
            x: 0,
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.9,
            ease: 'power3.inOut',
            onComplete: () => {
              startSong();
              setStage('reading');
            },
          },
        );
        // folded in three: it opens downwards as it comes up to her
        const paper = read.querySelector<HTMLElement>('.letter-paper');
        if (paper) gsap.fromTo(paper, { clipPath: 'inset(0% 0% 66% 0%)', rotateX: 18, transformPerspective: 900, transformOrigin: '50% 0%' }, { clipPath: 'inset(0% 0% 0% 0%)', rotateX: 0, duration: 1.05, ease: 'power2.inOut', clearProps: 'clipPath,transform' });
        gsap.to(envRef.current, { y: window.innerHeight * 0.6, rotation: 8, opacity: 0, duration: 0.9, ease: 'power2.in' });
      }, 2.25);
  };

  // handwriting: words appear left to right like ink, with breaths at punctuation, each block on its phrase
  useEffect(() => {
    if (stage !== 'reading') return;
    const read = readRef.current!;
    const blocks = Array.from(read.querySelectorAll('.lblock'));
    const base = clock(); // song time at the first stroke
    const tl = gsap.timeline({ onComplete: () => setStage('done') });
    const onSong = !!song.current && blocks.length === BLOCK_AT.length;
    let t = 0.2;
    blocks.forEach((b, bi) => {
      const words = Array.from(b.querySelectorAll('.lw')) as HTMLElement[];
      // the block's natural pace, then stretched or squeezed (a little) to fill its phrase
      const plan = words.map((w) => {
        const len = Math.max(2, w.textContent!.trim().length);
        const d = Math.min(0.5, len * 0.032 + 0.06);
        const last = w.textContent!.trim().slice(-1);
        const pause = last === ',' ? 0.12 : last === '.' || last === '?' || last === '!' ? 0.32 : 0;
        return { w, d, step: d * 0.85 + pause };
      });
      const natural = plan.reduce((a, x) => a + x.step, 0);
      let k = 1;
      if (onSong) {
        t = Math.max(t, BLOCK_AT[bi] - base);
        k = Math.min(1.5, Math.max(0.55, (BLOCK_END[bi] - BLOCK_AT[bi]) / Math.max(0.3, natural)));
      }
      plan.forEach(({ w, d, step }) => {
        tl.fromTo(w, { '--p': 0, opacity: 1 }, { '--p': 1, duration: d * Math.min(1.2, k), ease: 'none' }, t);
        t += step * k;
        tl.add(() => {
          if (w.offsetTop + w.offsetHeight > read.scrollTop + read.clientHeight - 40) read.scrollTo({ top: w.offsetTop - read.clientHeight * 0.45, behavior: 'smooth' });
        }, t);
      });
      t += onSong ? 0.1 : 0.5;
    });
    writeTl.current = tl;
    synced.current = true;
    // follow the song if it stalls or a frame runs long
    const stop = onSong
      ? rafLoop(() => {
          if (!synced.current) return;
          const want = clock() - base;
          if (want < tl.duration() && Math.abs(tl.time() - want) > 0.15) tl.time(want);
        })
      : () => {};
    return () => {
      stop();
      tl.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  useEffect(() => {
    if (stage !== 'done') return;
    const btn = root.current!.querySelector('.letter-next') as HTMLElement;
    gsap.fromTo(btn, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.9, ease: 'power2.out' });
    readRef.current!.scrollTo({ top: readRef.current!.scrollHeight, behavior: 'smooth' });
  }, [stage]);

  const finishWriting = () => {
    if (stage === 'reading' && writeTl.current) {
      synced.current = false;
      writeTl.current.progress(1);
    }
  };

  return (
    <section ref={root} className="scene letter-scene">
      <div className="letter-glow" />
      <div className="letter-grain" aria-hidden="true" />
      <div className="center-stack">
        <div ref={envRef} className="env" style={{ width: W, height: W * 0.64 } as React.CSSProperties}>
          <div className="env-back" />
          <div className="env-paper">
            <span className="hand">{content.letter.greeting}</span>
          </div>
          <div className="env-front" />
          <div className="env-flap">
            <div className="flap-face flap-front" />
            <div className="flap-face flap-back" />
          </div>
          <button className="seal" onClick={crack} aria-label={content.letter.tapSeal}>
            <span className="seal-half seal-l">
              <span className="seal-wax">
                <span className="seal-mark" style={{ fontSize: W * 0.13 }}>
                  {config.name.charAt(0)}
                </span>
              </span>
            </span>
            <span className="seal-half seal-r">
              <span className="seal-wax">
                <span className="seal-mark" style={{ fontSize: W * 0.13 }}>
                  {config.name.charAt(0)}
                </span>
              </span>
            </span>
          </button>
        </div>
        <p className="letter-tap quiet">{content.letter.tapSeal}</p>
      </div>

      <div className="letter-read-wrap">
      <div ref={readRef} className={`letter-read ${stage === 'reading' || stage === 'done' ? 'is-open' : ''}`} onClick={finishWriting}>
        <div className="letter-paper">
          <div className="letter-photo">
            <Polaroid photoId={letterPhoto.id} note={letterPhoto.note} width={Math.min(118, window.innerWidth * 0.28)} tilt={7} eager />
            <span className="paperclip" />
          </div>
          <div className="lblock">
            <Words text={content.letter.greeting} className="l-greet" />
          </div>
          {content.letter.paragraphs.map((p, i) => (
            <div className="lblock" key={i}>
              <Words text={p} className={isTamil(p) ? 'l-tamil' : 'l-para'} />
            </div>
          ))}
          <div className="lblock">
            <Words text={content.letter.closing} className="l-close" />
          </div>
          <KuralCard kural={kuralLetter} variant="paper" delay={0} className="letter-kural" />
          <svg className="letter-flourish" viewBox="0 0 220 24" aria-hidden="true">
            <path d="M8 12 H92 M128 12 H212" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
            <path d="M110 19 C 101 13, 98 9, 101 6 C 103.5 3.5, 107.5 4.5, 110 8 C 112.5 4.5, 116.5 3.5, 119 6 C 122 9, 119 13, 110 19 Z" fill="currentColor" />
          </svg>
          <div className="letter-actions">
            <button
              className="btn btn-solid letter-next"
              style={{ opacity: 0 }}
              disabled={stage !== 'done'}
              onClick={(e) => {
                e.stopPropagation();
                audio.chime();
                next({ color: '#030308', out: 1.0, in: 1.4 });
              }}
            >
              {content.letter.next}
            </button>
          </div>
        </div>
      </div>
      </div>
    </section>
  );
}
