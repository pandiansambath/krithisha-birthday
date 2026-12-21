// ─────────────────────────────────────────────────────────────
//  Everything you might want to change lives here.
//  (All the words live in src/content.ts, photos in src/data/story.ts)
// ─────────────────────────────────────────────────────────────

export const config = {
  /** Her name, as it should appear in the fireworks and the letter. */
  name: 'Krithisha',

  /** The lock code = her birthday as DDMM. */
  lockCode: '2312',

  /**
   * A photo tucked into the padlock that slips out when it opens (photo id from photos.config.json).
   * It only shows once that photo has been processed; until then the lock is on its own.
   */
  lockPhoto: 'toy-heart',

  /**
   * Midnight gate. Before this moment the site shows a countdown and opens by itself
   * when it hits zero. Add ?preview to the URL to skip it while testing.
   */
  countdownGate: true,
  unlockAt: '2026-12-23T00:00:00+05:30',

  /** The gentle line about the little one after the wedding chapter. false = a neutral line instead. */
  littleOne: true,

  /** Candles on the cake. */
  candles: 7,

  /**
   * Optional background song. Drop an mp3 into /public/audio and set e.g. 'audio/song.mp3'.
   * Leave null to use the built-in music box (no files needed).
   */
  music: null as string | null,

  /**
   * Optional: your own mp3 per mood, e.g. { nostalgic: 'audio/moods/nostalgic.mp3' }.
   * Moods: night, playful, festive, tender, nostalgic, warm, dreamy, fun, sneaky, sweet, romantic, emotional, letter.
   * Anything not listed uses the built-in score (real piano, strings, harp, music box).
   */
  moodTracks: {} as Record<string, string>,
} as const;

export type Config = typeof config;
