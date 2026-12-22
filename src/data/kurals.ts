// Thirukkural couplets chosen for each moment, with plain English meanings.
// Tamil text follows the standard edition; the English is our own rendering.

export interface Kural {
  n: number;
  ta: [string, string];
  en: string;
}

/** One for each memory chapter that has its own (keyed by chapter id). */
export const chapterKurals: Record<string, Kural> = {
  laugh: {
    n: 621,
    ta: ['இடுக்கண் வருங்கால் நகுக அதனை', 'அடுத்தூர்வது அஃதொப்ப தில்.'],
    en: 'When trouble comes, laugh. Nothing rides it down the way a laugh does.',
  },
  diwali: {
    n: 299,
    ta: ['எல்லா விளக்கும் விளக்கல்ல சான்றோர்க்குப்', 'பொய்யா விளக்கே விளக்கு.'],
    en: 'Not every lamp is a light. To the wise, a heart that never lies is the lamp that truly shines.',
  },
  treats: {
    n: 103,
    ta: ['பயன்தூக்கார் செய்த உதவி நயன்தூக்கின்', 'நன்மை கடலின் பெரிது.'],
    en: 'Kindness given without weighing what comes back, once weighed, is bigger than the sea.',
  },
  little: {
    n: 64,
    ta: ['அமிழ்தினும் ஆற்ற இனிதேதம் மக்கள்', 'சிறுகை அளாவிய கூழ்.'],
    en: 'Sweeter than nectar is the food that little hands have stirred.',
  },
  red: {
    n: 72,
    ta: ['அன்பிலார் எல்லாம் தமக்குரியர் அன்புடையார்', 'என்பும் உரியர் பிறர்க்கு.'],
    en: 'The loveless keep everything for themselves. The loving would give away even their bones.',
  },
  office: {
    n: 785,
    ta: ['புணர்ச்சி பழகுதல் வேண்டா உணர்ச்சிதான்', 'நட்பாங் கிழமை தரும்.'],
    en: 'Friendship needs no years of meeting. One shared feeling is enough to make the bond.',
  },
  keychain: {
    n: 789,
    ta: ['நட்பிற்கு வீற்றிருக்கை யாதெனின் கொட்பின்றி', 'ஒல்லும்வாய் ஊன்றும் நிலை.'],
    en: 'Where does friendship sit enthroned? In standing by, steady, in every way one can.',
  },
  invites: {
    n: 45,
    ta: ['அன்பும் அறனும் உடைத்தாயின் இல்வாழ்க்கை', 'பண்பும் பயனும் அது.'],
    en: 'A home that holds love and goodness has found both its grace and its reward.',
  },
  forever: {
    n: 1122,
    ta: ['உடம்பொடு உயிரிடை என்னமற் றன்ன', 'மடந்தையொடு எம்மிடை நட்பு.'],
    en: 'What the body is to the soul, that is the bond between the two of you.',
  },
};

export const kuralLittleOne: Kural = {
  n: 66,
  ta: ['குழலினிது யாழினிது என்பதம் மக்கள்', 'மழலைச்சொல் கேளா தவர்.'],
  en: '“The flute is sweet, the yazh is sweet,” say only those who have never heard their own little one babble.',
};

export const kuralWish: Kural = {
  n: 666,
  ta: ['எண்ணிய எண்ணியாங் கெய்துப எண்ணியார்', 'திண்ணியர் ஆகப் பெறின்.'],
  en: 'Wish it with a steady heart, and what you wished for comes, exactly as you wished it.',
};

export const kuralReceipt: Kural = {
  n: 211,
  ta: ['கைம்மாறு வேண்டா கடப்பாடு மாரிமாட்டு', 'என்ஆற்றுங் கொல்லோ உலகு.'],
  en: 'Real giving asks nothing back. What does the world ever return to the rain?',
};

// the letter's own: the world goes on because kindness lives in people (Ravi, 22 Dec: "without love the world will fall")
export const kuralLetter: Kural = {
  n: 571,
  ta: ['கண்ணோட்டம் என்னும் கழிபெருங் காரிகை', 'உண்மையான் உண்டிவ் வுலகு.'],
  en: 'This world still stands because kindness, the greatest grace of all, lives on in people. Without it, the world would fall.',
};

export const kuralFuture: Kural = {
  n: 596,
  ta: ['உள்ளுவ தெல்லாம் உயர்வுள்ளல் மற்றது', 'தள்ளினுந் தள்ளாமை நீர்த்து.'],
  en: 'Let every thought reach higher. Even if life pushes back, a high thought never falls.',
};
