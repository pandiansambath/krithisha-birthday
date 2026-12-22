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

  // ── THE BIRTHDAY MOMENT ───────────────────────────────────────
  //  For another birthday, change unlockAt (and the year words in the checklist in CLAUDE.md).
  /**
   * The exact moment the surprise opens: midnight at the start of her birthday, India time.
   *   Format:  'YYYY-MM-DDT00:00:00+05:30'      (+05:30 means India time: keep it)
   *   Example for next year:  '2027-12-23T00:00:00+05:30'
   *
   * Everything on the front page follows this one line by itself:
   *   - the countdown counts down to it, and the page opens by itself when it reaches zero;
   *   - the six hint cards open set hours before it (see hintHoursBefore);
   *   - the date on the front page ("23 · 12 · 2026") and the date that slams in after the lock.
   *
   * From this moment on, forever after, the front page shows the gift and its Open button,
   * with no countdown. It is one fixed moment, not a yearly one: it never counts down to the next year.
   * It works the same on a phone set to any other time zone (it opens at midnight India time).
   * To test before then, add ?preview to the address (skips the countdown).
   */
  unlockAt: '2026-12-23T00:00:00+05:30',

  /** true = show the countdown before unlockAt. false = never show a countdown (the gift can be opened any time). */
  countdownGate: true,

  /**
   * When each hint card on the countdown page opens: hours before unlockAt, in order.
   * 42 = 06:00 two days before, 30 = 18:00 the day before, 16, 10, 5, 1 = 23:00 the night before.
   * The hint words themselves are in src/content.ts (gate.hints).
   */
  hintHoursBefore: [42, 30, 16, 10, 5, 1],

  /**
   * The way past the countdown before midnight (for testing on your own phone): double-tap the date at the top
   * of the front page, then type one of these. It is remembered on that browser only.
   */
  earlyKeys: ['kri-bday', '2312'],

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
