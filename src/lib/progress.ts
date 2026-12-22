import { useEffect } from 'react';

/**
 * What the current page still has to show. A page sets it while it is unfinished; the top "next" arrow reads it and
 * asks before skipping, so a stray tap there never skips a whole part of the story (the memories, the book…)
 * without her knowing.
 */
export interface Pending {
  title: string;
  detail: string;
  /** the skip button's words, when "Skip to <next page>" doesn't fit (the finale) */
  go?: string;
}

let current: Pending | null = null;

export const pending = {
  get: () => current,
};

/** While `p` is set, this page counts as unfinished. Cleared when the page finishes or goes away. */
export function usePending(p: Pending | null) {
  const key = p ? `${p.title}|${p.detail}|${p.go ?? ''}` : '';
  useEffect(() => {
    current = p;
    return () => {
      current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
