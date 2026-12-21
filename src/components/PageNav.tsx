import { content } from '../content';

/** On every page: back a page, this page again, or the next page (so nothing she missed is lost). */
export function PageNav({ onBack, onAgain, onNext, canBack, canNext }: { onBack: () => void; onAgain: () => void; onNext: () => void; canBack: boolean; canNext: boolean }) {
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };
  return (
    <nav className="page-nav" aria-label={content.nav.label}>
      {canBack && (
        <button className="icon-btn page-nav-btn" onClick={stop(onBack)} aria-label={content.nav.back} title={content.nav.back}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14.5 5.5L8 12l6.5 6.5" />
          </svg>
        </button>
      )}
      <button className="icon-btn page-nav-btn" onClick={stop(onAgain)} aria-label={content.nav.again} title={content.nav.again}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" />
          <path d="M4.5 4.5v4h4" />
        </svg>
      </button>
      {canNext && (
        <button className="icon-btn page-nav-btn" onClick={stop(onNext)} aria-label={content.nav.next} title={content.nav.next}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9.5 5.5L16 12l-6.5 6.5" />
          </svg>
        </button>
      )}
    </nav>
  );
}
