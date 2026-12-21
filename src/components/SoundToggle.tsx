import { useEffect, useState } from 'react';
import { audio } from '../audio/engine';
import { content } from '../content';

export function SoundToggle() {
  const [muted, setMuted] = useState(audio.muted);
  useEffect(() => {
    const off = audio.onMuteChange(setMuted);
    return () => {
      off();
    };
  }, []);
  return (
    <button
      className="icon-btn sound-toggle"
      aria-label={muted ? content.sound.on : content.sound.off}
      aria-pressed={!muted}
      onClick={(e) => {
        e.stopPropagation();
        audio.init();
        audio.setMuted(!muted);
      }}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor" fillOpacity="0.15" />
        {muted ? (
          <path d="M16 9.5l5 5M21 9.5l-5 5" />
        ) : (
          <>
            <path d="M15.5 9.2a4 4 0 0 1 0 5.6" />
            <path d="M18 6.8a7.5 7.5 0 0 1 0 10.4" />
          </>
        )}
      </svg>
    </button>
  );
}
