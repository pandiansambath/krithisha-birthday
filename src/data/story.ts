import generated from './photos.generated.json';
import type { BgId } from './backgrounds';

export interface PhotoMeta {
  w: number;
  h: number;
  src: string;
  md: string;
  sm: string;
  lqip: string;
  focal: [number, number];
  live?: string;
  /** the live clip is a whole story (plays forward, by itself) rather than a motion photo */
  clip?: boolean;
}

export const photos = generated as unknown as Record<string, PhotoMeta>;

export function photo(id: string): PhotoMeta {
  const p = photos[id];
  if (!p) throw new Error(`Unknown photo id: ${id}`);
  return p;
}

export type ChapterMode = 'stack' | 'flipbook';
export type MoodName =
  | 'night' | 'playful' | 'party' | 'festive' | 'tender' | 'nostalgic' | 'warm' | 'dreamy' | 'fun' | 'sneaky'
  | 'sweet' | 'romantic' | 'emotional' | 'letter' | 'book' | 'ending'
  | 'breeze' | 'welcome' | 'idhaya' | 'husband' | 'lovewords' | 'saltair' | 'maara' | 'oneyear' | 'anbil' | 'pardesi'
  | 'rules' | 'unmask' | 'pavizha' | 'haiyo' | 'garden' | 'carrom' | 'friendship' | 'front' | 'remo';

export interface Chapter {
  id: string;
  when: string;
  title: string;
  caption: string;
  mode?: ChapterMode;
  /** background music for this chapter (changes with the mood of the photos) */
  mood: MoodName;
  /** id + the handwritten note on the polaroid strip; `video` = an mp4 in public/videos that plays with its own sound */
  photos: { id: string; note: string; video?: string }[];
}

// Memory lane, in the order it happened.
export const chapters: Chapter[] = [
  {
    id: 'laugh',
    mood: 'idhaya',
    when: 'July 2024',
    title: 'That laugh',
    caption: 'The kind of laugh that makes strangers smile too.',
    photos: [
      { id: 'laugh-1', note: 'can’t. breathe.' },
      { id: 'laugh-2', note: 'okay, okay…' },
      { id: 'laugh-3', note: 'the calm before' },
    ],
  },
  {
    id: 'giggle',
    mood: 'idhaya',
    when: 'October 2024',
    title: 'Caught mid-giggle',
    caption: 'Cafeteria, lunch break, zero composure.',
    photos: [
      { id: 'giggle-1', note: 'busted' },
      { id: 'giggle-2', note: 'acting normal' },
    ],
  },
  {
    id: 'diwali',
    mood: 'pavizha',
    when: 'November 2024',
    title: 'Diwali glow',
    caption: 'Outshining every lamp in the mall.',
    photos: [
      { id: 'diwali-1', note: 'festival mode ✌' },
      { id: 'diwali-2', note: 'two diyas' },
      { id: 'diwali-3', note: 'the festival squad' },
    ],
  },
  {
    id: 'drinks',
    mood: 'rules',
    when: 'November 2024 to May 2025',
    title: 'Rule no. 1',
    caption: 'The drink always gets the front seat.',
    photos: [
      { id: 'drinks-1', note: 'rule no. 1' },
      { id: 'drinks-2', note: 'still the rule' },
      { id: 'drinks-3', note: 'no exceptions' },
      { id: 'drinks-4', note: 'six months later' },
    ],
  },
  {
    id: 'treats',
    mood: 'rules',
    when: 'Every single working day',
    title: 'Rule no. 2',
    caption: 'Never check the price. Filter coffee, dosa, noodles, ice cream, sweets: whatever was asked for, you paid before anyone could even reach for a wallet.',
    photos: [
      { id: 'treats-1', note: 'your treat (again)' },
      { id: 'treats-2', note: 'snack run ✓' },
      { id: 'treats-3', note: 'on you. always.' },
      { id: 'treats-4', note: 'the vending machine knew you' },
      { id: 'treats-5', note: 'four bites, five stars' },
      { id: 'treats-6', note: 'snack run, take two' },
    ],
  },
  {
    id: 'little',
    mood: 'welcome',
    when: 'November 2024',
    title: 'Little hands',
    caption: 'Every little one’s favourite person.',
    photos: [{ id: 'little-1', note: 'favourite person' }],
  },
  {
    id: 'lastyear',
    mood: 'oneyear',
    when: '23 December 2024',
    title: 'One year ago today',
    caption: 'Same date, same smile. Different year.',
    photos: [{ id: 'lastyear-1', note: '23.12.2024' }],
  },
  {
    id: 'red',
    mood: 'carrom', // the carrom reel, as on 'Invites by day, carrom by night' (Ravi, 22 Dec)
    when: 'December 2024',
    title: 'Christmas in red',
    caption: 'Some colours just belong to some people.',
    photos: [
      { id: 'red-1', note: 'main character' },
      { id: 'red-2', note: 'golden hour' },
      { id: 'red-3', note: 'partners in red' },
      { id: 'red-4', note: 'merry & bright' },
      { id: 'red-5', note: 'the shy pose ☺' },
      { id: 'red-6', note: 'tree spotted, squad assembled 🎄' },
      { id: 'red-7', note: 'red umbrella, red everything' },
      { id: 'red-8', note: 'one more for the album' },
    ],
  },
  {
    id: 'flowers',
    mood: 'lovewords',
    when: '31 December 2024',
    title: 'Nine poses, zero bad angles',
    caption: 'One evening, one tiny flower, a whole photoshoot.',
    mode: 'flipbook',
    photos: Array.from({ length: 9 }, (_, i) => ({ id: `flowers-${i + 1}`, note: `take ${i + 1}` })),
  },
  {
    id: 'office',
    mood: 'friendship', // FRIENDSHIP tha sothu namaku (Ravi, 22 Dec)
    when: '2024 to 2025',
    title: 'Office hours',
    caption: 'Deadlines, lift selfies, a balcony photoshoot, evenings on the steps and a whole gang.',
    photos: [
      { id: 'office-4', note: 'the tiny flower, handed over 🌼' },
      { id: 'office-9', note: 'the pebble path challenge 😂' },
      { id: 'office-1', note: 'deadline mode' },
      { id: 'office-2', note: 'lift selfie' },
      { id: 'office-3', note: 'the gang' },
      // a colleague's birthday at the office (Ravi, 22 Dec: not a treat, so it lives here)
      { id: 'treats-7', note: 'cake first, work later' },
      { id: 'office-5', note: 'balcony photoshoot' },
      { id: 'office-6', note: 'the steps gang' },
      { id: 'office-7', note: 'photobomb, perfected' },
      { id: 'office-8', note: 'last workday of 2024' },
    ],
  },
  {
    id: 'colours',
    mood: 'maara',
    when: 'February to June 2025',
    title: 'Pink, then yellow',
    caption: 'Pink dress and a peace sign at the office mirror, then yellow on a windy terrace. Every outfit got its own photoshoot.',
    photos: [
      { id: 'pink-1', note: 'badge on ✌' },
      { id: 'pink-2', note: 'one more, for luck' },
      { id: 'yellow-1', note: 'sunshine on a cloudy day' },
    ],
  },
  {
    id: 'campus',
    mood: 'maara',
    when: '2024 to 2026',
    title: 'Golden hour on campus',
    caption: 'The lake at sunset, the long steel canopy, glass towers catching the sun, the walk out after dark. And one photo with your name in the credits.',
    photos: [
      { id: 'campus-1', note: 'the lake at 6 pm' },
      { id: 'campus-2', note: 'the long walk in' },
      { id: 'campus-3', note: 'sun on the glass' },
      { id: 'campus-6', note: 'walking into golden hour' },
      { id: 'campus-4', note: 'logging off' },
      { id: 'campus-5', note: 'photo credit: you 📸' },
    ],
  },
  {
    id: 'series',
    mood: 'fun',
    when: 'Binge season',
    title: 'Office, the series',
    caption: 'Office by day, Office on screen by night. Guru’s fan club had exactly two very loud members. Still waiting for Season 2.',
    photos: [{ id: 'series-1', note: 'season 2 when?!' }],
  },
  {
    id: 'aviary',
    mood: 'pardesi',
    when: '27 August 2025',
    title: 'The bird whisperer',
    caption: 'A holiday at the aviary: parakeets queuing up on your fingers, a conure that refused to leave your hand, and cats acting like they weren’t impressed.',
    photos: [
      { id: 'aviary-1', note: 'fan club' },
      { id: 'aviary-2', note: 'they chose you' },
      { id: 'aviary-3', note: 'lunch is served' },
      { id: 'aviary-4', note: 'the day-out squad' },
      { id: 'aviary-5', note: 'not impressed (impressed)' },
      { id: 'aviary-6', note: 'nap time' },
    ],
  },
  {
    id: 'varun',
    mood: 'unmask',
    when: 'Top secret, 14 November 2025',
    title: 'Operation Unmask',
    caption: 'A celebrity who always hides his girlfriend’s face. Two detectives, five exhibits and one very obliging AI. Tap through the evidence.',
    photos: [
      { id: 'varun-2', note: 'exhibit A: the reel' },
      { id: 'varun-3', note: 'exhibit B: the request' },
      { id: 'varun-1', note: 'exhibit C: first attempt' },
      { id: 'varun-4', note: 'exhibit D: “here’s the updated image”' },
      { id: 'varun-5', note: 'exhibit E: face revealed… by AI 🤖 in real life, still a surprise. case not closed 🕵️' },
    ],
  },
  {
    id: 'kids',
    mood: 'remo', // Anirudh's Remo BGM (Ravi, 22 Dec)
    when: '14 November 2025',
    title: 'Happy Children’s Day',
    caption: 'Same day, different case: one paper napkin, two stick figures nobody can explain, and a very official verdict in your handwriting.',
    photos: [{ id: 'kids-1', note: 'signed, sealed, on a napkin' }],
  },
  {
    id: 'yes',
    mood: 'anbil',
    when: '4 December 2025',
    title: 'Sunflower morning',
    caption: 'A sunflower tucked behind your ear on the way there, garlands by evening. The day it all became real.',
    photos: [
      { id: 'yes-1', note: 'sunflower girl' },
      { id: 'yes-2', note: 'deep breath 🌼' },
      { id: 'yes-3', note: 'and then, garlands' },
    ],
  },
  {
    id: 'beach',
    mood: 'saltair',
    when: '28 to 30 December 2025',
    title: 'Salt air',
    caption: 'A welcome-home sign, a bench under the ivy, a café on the sand and the sea right behind you. The last days of the year, spent well.',
    photos: [
      { id: 'beach-1', note: 'sea breeze' },
      { id: 'beach-2', note: 'under the ivy' },
      { id: 'beach-3', note: 'welcome home' },
    ],
  },
  {
    id: 'invites',
    mood: 'carrom',
    when: 'January 2026',
    title: 'Invites by day, carrom by night',
    caption: 'The day the whole office found out.',
    photos: [
      { id: 'invites-3', note: 'save the date!' },
      { id: 'invites-6', note: 'how am I dressed?' },
      { id: 'invites-2', note: 'you’re invited' },
      { id: 'invites-4', note: 'winning ✌' },
      { id: 'invites-5', note: 'aim…' },
      { id: 'invites-7', note: 'focus face 🎯' },
    ],
  },
  {
    id: 'forever',
    mood: 'husband',
    when: 'February 2026',
    title: 'And then, forever',
    caption: 'The day a new chapter began.',
    photos: [
      { id: 'forever-1', note: '19.02.2026' },
      { id: 'forever-2', note: 'you two ♡' },
      { id: 'yes-3', note: 'from garlands to forever' },
    ],
  },
  {
    id: 'toy',
    mood: 'haiyo',
    when: 'March 2026',
    title: 'The little couple',
    caption: 'Remember the two tiny ones at the lock? A boy in a red hoodie holding out a big red heart, a girl in a red cap pretending not to notice. Months later they’re still on the shelf, still holding on.',
    photos: [
      { id: 'toy-1', note: 'for you ♥' },
      { id: 'toy-2', note: 'pretending not to notice' },
      { id: 'toy-3', note: 'eye level' },
      { id: 'toy-4', note: 'still holding on' },
      { id: 'toy-5', note: 'their spot on the shelf' },
    ],
  },
  {
    id: 'desk',
    mood: 'garden',
    when: 'Between meetings, 2026',
    title: 'The desk garden',
    caption: 'Jasmine and kanakambaram strung by hand between meetings, roses in a glass bottle, then a money plant smuggled in from the office garden to keep them company. Mission accomplished.',
    photos: [
      { id: 'desk-1', note: 'one flower at a time' },
      { id: 'desk-2', note: 'almost done' },
      { id: 'rakhi-1', note: 'roses on the desk 🌹' },
      { id: 'desk-3', note: 'mission accomplished 🌱' },
    ],
  },
  {
    id: 'keychain',
    mood: 'sweet',
    when: 'This week',
    title: 'The keychain theory',
    caption: 'You once said gifting a keychain starts a fight. Then you gifted one anyway. Still no fight. Still kept safe.',
    photos: [
      { id: 'keychain-1', note: 'myth busted ✅' },
      { id: 'keychain-2', note: 'still safe 🦄' },
    ],
  },
];

/** Six memories hidden inside balloons. */
/** In the order they come out of the balloons: the first one popped is always "the red". */
export const balloonMemories: { id: string; note: string }[] = [
  { id: 'red-1', note: 'in red' },
  { id: 'laugh-1', note: 'that laugh' },
  { id: 'giggle-1', note: 'caught giggling' },
  { id: 'drinks-1', note: 'drinks first, always' },
  { id: 'flowers-1', note: 'flower girl' },
  { id: 'invites-4', note: 'carrom champion' },
];

/** One photo inside each letter balloon of her name, in order: K R I T H I S H A. */
/** Stories that came with their own song: it plays with the clip (in step, looping with it) instead of the chapter's music. */
export const photoSound: Record<string, string> = { 'desk-3': 'desk-story' };

export const letterPhotos: { id: string; note: string }[] = [
  { id: 'red-1', note: 'in red' },
  { id: 'laugh-1', note: 'that laugh' },
  { id: 'giggle-1', note: 'caught giggling' },
  { id: 'drinks-1', note: 'drinks first, always' },
  { id: 'flowers-1', note: 'flower girl' },
  { id: 'beach-2', note: 'under the ivy' },
  { id: 'yes-2', note: 'deep breath 🌼' },
  { id: 'aviary-1', note: 'fan club' },
  { id: 'invites-4', note: 'carrom champion' },
];

export const letterPhoto = { id: 'flowers-2', note: 'you' };
export const cakeFramePhoto = 'lastyear-1';
export const endingPhoto = { id: 'yes-1', note: 'make it come true' };

/** Every image the experience needs, for preloading. */
export function allPhotoUrls(size: 'src' | 'sm' = 'src'): string[] {
  return Object.values(photos).map((p) => p[size]);
}

/** A real photograph behind the chapters that have a matching mood (others use their own photo, blurred). */
export const chapterBg: Partial<Record<string, BgId>> = {
  diwali: 'diwali-hand',
  treats: 'gingham',
  little: 'water-drop',
  lastyear: 'star-jar',
  red: 'xmas-gold',
  flowers: 'cosmos',
  forever: 'heart-lights',
  toy: 'heart-lights',
  kids: 'desk-coffee',
};
