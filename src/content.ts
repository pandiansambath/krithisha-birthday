import { config } from './config';

// All visible words in one place. Edit freely.
const name = config.name;

// Her birthday date comes from config.unlockAt (its 'YYYY-MM-DD' part), so every date the site shows follows that
// one setting: change the date there, never here.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const [bYear, bMonth, bDay] = config.unlockAt.slice(0, 10).split('-');
const birthday = { day: String(Number(bDay)), month: MONTHS[Number(bMonth) - 1], year: bYear };
/** A hint card's opening moment: config.hintHoursBefore[i] hours before the surprise opens. */
const hintAt = (i: number) => new Date(Date.parse(config.unlockAt) - config.hintHoursBefore[i] * 3600000).toISOString();

export const content = {
  gate: {
    loading: (pct: number) => `Getting your surprise ready · ${pct}%`,
    readyRest: (pct: number) => `Ready. The rest arrives while you play · ${pct}%`,
    arriving: (pct: number) => `One moment, the last pieces are arriving · ${pct}%`,
    fromStart: 'Start from the beginning',
    resume: 'Continue where you left off',
    lockedTitle: 'Something is waiting for you.',
    /** the date at the top of the front page, e.g. 23 · 12 · 2026 (from config.unlockAt) */
    dateMark: `${bDay} · ${bMonth} · ${bYear}`,
    /** the same date read out by screen readers, e.g. 23 December 2026 */
    dateLabel: `${birthday.day} ${birthday.month} ${birthday.year}`,
    open: 'Open your gift',
    openHint: 'or tap the gift',
    soundHint: 'Sound on, if you can.',
    itsTime: "It's time.",
    waitSound: 'Tap for sound, then wait here',
    waitingSound: 'Sound is on. See you at midnight.',
    finalHold: 'Stay right here…',
    /** what the present says when she taps it early */
    notYet: ['Not yet. It opens at midnight.', 'Patience. It’s part of the gift.', 'Something rattles in there…', 'Shaking won’t help. (It might.)', 'Midnight. Promise.'],
    daily: [
      [24, 'A new hint opens every few hours. Keep checking.'],
      [3, 'Tonight, at midnight. Keep your phone charged.'],
      [1, 'Just a few hours now.'],
      [0.17, 'Less than an hour. Stay close.'],
      [0, 'Almost there. Don’t go anywhere.'],
    ] as [number, string][],
    /** the hint cards, in order; each opens config.hintHoursBefore[i] hours before midnight (set in config.ts) */
    hints: [
      { at: hintAt(0), icon: 'lock', text: 'There’s a lock only you can open.' },
      { at: hintAt(1), icon: 'balloon', text: 'Some balloons are hiding memories.' },
      { at: hintAt(2), icon: 'book', text: 'A book that reads itself, very fast.' },
      { at: hintAt(3), icon: 'cake', text: 'A cake that listens. Bring your breath.' },
      { at: hintAt(4), icon: 'note', text: 'Sound on. A song you know.' },
      { at: hintAt(5), icon: 'film', text: 'And a film. Starring you.' },
    ],
    bypass: { title: 'Key', placeholder: 'Enter the key', wrong: 'Not quite.', go: 'Open' },
  },

  intro: {
    lines: ['This little universe was made for exactly one person.', 'Is it you?'],
    yes: "Yes, it's me",
    prove: 'Prove it.',
  },

  lock: {
    title: 'Only you know the code.',
    hint: 'The day you arrived: day, then month.',
    hintToday: "Psst. It's today's date.",
    hintDigits: 'It starts with 2 and ends with 2.',
    help: 'Open it for me',
  },

  /** the date that slams in after the lock: day, month and year come from config.unlockAt */
  date: {
    day: birthday.day,
    month: birthday.month,
    year: birthday.year,
    line: 'The day you arrived.',
    tamil: 'நீ பிறந்த நாள்',
  },

  kural: {
    tamil: ['அன்பிற்கும் உண்டோ அடைக்குந்தாழ் ஆர்வலர்', 'புன்கணீர் பூசல் தரும்.'],
    english: "Is there a lock that can keep love shut in? A loving heart's small tears will always give it away.",
    source: 'Thirukkural, 71',
    next: 'Tap to continue',
  },

  balloons: {
    instruction: 'Pop the letters of your name. There’s a photo inside each one.',
    keep: 'Keep going…',
    found: (n: number, total: number) => `${n} of ${total} letters`,
    happy: 'Happy Birthday',
    done: 'Nine letters, nine memories. Every one of them you.',
    next: 'Continue',
  },

  memories: {
    holdLive: 'Tap Live on the photo to watch it move',
    holdFlip: 'Hold the photo to play the whole shoot',
    holdBeat: 'Touch and hold to stop on a take',
    tapMore: 'Tap the photo for the next one',
    storyBadge: 'Story',
    prev: 'Previous memory',
    next: 'Next memory',
    finish: 'Continue',
    introTitle: 'The days that stayed',
    introLine: 'Breathe in. The trees go first.',
    begin: 'Begin',
  },

  littleOne: config.littleOne
    ? 'Next December, the birthday song gets one tiny new voice.'
    : 'And the best pages are still unwritten.',
  journey: [
    { title: 'Employee of the month', sub: 'the colleague who never let anyone pay' },
    { title: 'Wife of the year', sub: 'the bride of 19 February' },
    { title: 'Amma for a lifetime', sub: 'loading, with love' },
  ],
  amma: 'அம்மா',
  promotion: 'The best promotion never comes with an appraisal letter.',
  receipt: {
    shop: 'THE KRITHISHA CAFÉ',
    sub: 'office canteen · open every working day',
    items: [
      ['Filter coffee', '× ∞'],
      ['Ice cream', '× ∞'],
      ['Noodles', '× ∞'],
      ['Dosa, extra crisp', '× ∞'],
      ['Sweets & snacks', '× ∞'],
    ] as [string, string][],
    total: ['TOTAL', 'priceless'] as [string, string],
    paid: ['PAID BY', 'Krithisha'] as [string, string],
    change: ['ASKED IN RETURN', 'nothing'] as [string, string],
    thanks: 'Thank you. Come again (and again).',
    tear: 'tap to tear off',
  },
  stamps: {
    varun: ['CASE STATUS', 'CLASSIFIED'] as [string, string],
    keychain: ['THEORY', 'DISPROVED'] as [string, string],
  },
  buffering: { title: 'Office · Season 2', status: 'buffering since the finale…' },
  toLetter: 'Read the letter',

  letter: {
    tapSeal: 'Tap the seal',
    greeting: `Dear ${name},`,
    // each paragraph is written on one sung phrase of Yaara Ezhuthiyatho (LetterScene BLOCK_AT / BLOCK_END):
    // keep them about this long (32, 23, 27 words), or the pen has to hurry
    paragraphs: [
      'Whenever life feels heavy, look around. Bees gather sweetness flower by flower, birds rebuild their nests after every storm, ants carry many times their weight, and trees keep reaching for the light.',
      'Everyone is quietly fighting something. Ups and downs come to all of us. So breathe, step out of the stress, and look up.',
      'And in the end, love wins. Without it, people would only fight and the world would fall apart. Love is why it still turns. Keep giving yours.',
      'எப்போதும் இப்படியே சிரித்துக்கொண்டே இருங்கள்.',
    ],
    closing: 'Happy birthday.',
    next: 'Make a wish',
  },

  wish: {
    title: 'Make a wish.',
    sub: 'Close your eyes and make a wish. Then hold the button and blow out the candles.',
    hold: 'Hold to blow',
    explore: 'Drag to look around the room, and tap a photo to open it.',
    closePhoto: 'Close the photo',
  },

  finale: {
    skyLines: ['Happy', 'Birthday'],
    skyLineWide: 'Happy Birthday',
    name,
    tamil: 'இனிய பிறந்தநாள் வாழ்த்துகள்',
    tapHint: 'Tap the sky for more',
    filmTease: 'Stay till the sky goes quiet. Your birthday film comes next.',
  },

  nav: {
    label: 'Page',
    back: 'Back a page',
    again: 'This page again',
    next: 'Next page',
  },
  // asked when the top arrow would skip a part she hasn't finished
  ask: {
    stay: 'Stay and keep exploring',
    go: (next: string) => `Skip to ${next}`,
    names: { memories: 'your memories', book: 'the memory book', littleone: 'the next part', letter: 'the letter', wish: 'the cake', finale: 'the finale' } as Record<string, string | undefined>,
    balloons: (left: number) => ({
      title: 'There’s still more here',
      detail: `${left} ${left === 1 ? 'letter is' : 'letters are'} still waiting to be popped, and there’s a photo inside each one.`,
    }),
    memories: (seen: number, total: number) => ({
      title: 'There’s still more to see',
      detail: `You’ve seen ${seen} of ${total} memories. ${total - seen} more ${total - seen === 1 ? 'is' : 'are'} waiting for you.`,
    }),
    book: { title: 'The book is still opening', detail: 'Give it a moment: it opens by itself, and its pages turn with the music.' },
    littleone: { title: 'This page isn’t finished yet', detail: 'Stay a few more seconds, there’s more coming.' },
    letterSealed: { title: 'There’s a letter here for you', detail: 'Tap the seal and let it write itself to the song.' },
    letterWriting: { title: 'The letter is still writing itself', detail: 'Stay till the last line.' },
    wish: { title: 'The candles are still lit', detail: 'Make a wish, then hold the button to blow them out.' },
    finale: { title: 'The fireworks are still going', detail: 'Stay till the song ends. Something is waiting for you at the end.', go: 'Skip to the end' },
  },

  future: {
    lines: [
      'Here’s to the year ahead.',
      'Softer mornings. Louder laughs.',
      'More treats you’ll never let anyone else pay for.',
      'A home that keeps getting fuller, and warmer.',
      'Tiny socks on the line. Lullabies at 3 a.m.',
      'And the first time someone calls you அம்மா.',
      'Dreams that finally say yes.',
    ],
    final: `Happy birthday, ${name}.`,
    blessing: 'பல்லாண்டு வாழ்க',
    lanternHint: 'Tap to send up a wish lantern',
    replay: 'Watch again',
    play: 'Light more crackers',
  },

  play: {
    rocket: 'Rocket',
    pooVaanam: 'Poo vaanam',
    chakkaram: 'Chakkaram',
    sparkler: 'Kambi mathappu',
    hint: 'Pick a cracker, then tap the sky or the ground.',
    done: 'Done',
  },

  sound: { on: 'Turn sound on', off: 'Mute sound' },

  book: {
    lede: 'Every memory so far fits in one book.',
    open: 'Open the book',
    preparing: 'Binding the pages…',
    volume: 'VOLUME I · 2024 – 2026',
    belongs: 'This book belongs to',
    write: ['Dear Krithisha,', 'every page so far', 'has you laughing on it.', 'The next chapter', 'is already being written', 'by someone very small. ♡'],
    turn: 'Turn the page',
    browse: 'Look through the pages',
    swipeHint: 'Drag a page corner, or use the arrows',
    swipeHintPhone: 'Swipe to turn a page. Tap a page to look closer.',
    prev: 'Previous page',
    nextPage: 'Next page',
    first: 'Back to the first page',
    close: 'Close the book',
  },

  film: {
    open: 'Watch your birthday film',
    title: 'Your birthday film',
    save: 'Save the film',
    close: 'Close',
    fileName: 'Krithisha-birthday-film.mp4',
  },

  credits: {
    title: 'A little film for Krithisha',
    cast: [
      ['Starring', 'Krithisha'],
      ['Co-starring', 'the one in the beach selfie ♡'],
      ['And introducing', 'a tiny new co-star, coming soon'],
    ] as [string, string][],
    photosRole: 'Background photographs from Pixabay by',
    musicRole: 'Music from Pixabay by',
    songRole: 'Songs',
    song: 'Gira Gira Gingiraagirey (BGM)',
    wordsRole: 'Words of wisdom',
    words: 'Thiruvalluvar, Thirukkural',
    thanks: 'Made with a lot of love, for exactly one person.',
    skip: 'Skip',
    open: 'Roll the credits',
  },
};
