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
  | 'sweet' | 'romantic' | 'emotional' | 'letter' | 'book' | 'ending';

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
    mood: 'playful',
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
    mood: 'playful',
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
    mood: 'festive',
    when: 'November 2024',
    title: 'Diwali glow',
    caption: 'Outshining every lamp in the mall.',
    photos: [
      { id: 'diwali-1', note: 'festival mode ✌' },
      { id: 'diwali-2', note: 'two diyas' },
    ],
  },
  {
    id: 'drinks',
    mood: 'playful',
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
    mood: 'sweet',
    when: 'Every single working day',
    title: 'Rule no. 2',
    caption: 'Never check the price. Filter coffee, dosa, noodles, ice cream, sweets: whatever was asked for, you paid before anyone could even reach for a wallet.',
    photos: [
      { id: 'treats-1', note: 'your treat (again)' },
      { id: 'treats-2', note: 'snack run ✓' },
      { id: 'treats-3', note: 'on you. always.' },
    ],
  },
  {
    id: 'little',
    mood: 'tender',
    when: 'November 2024',
    title: 'Little hands',
    caption: 'Every little one’s favourite person.',
    photos: [{ id: 'little-1', note: 'favourite person' }],
  },
  {
    id: 'lastyear',
    mood: 'nostalgic',
    when: '23 December 2024',
    title: 'One year ago today',
    caption: 'Same date, same smile. Different year.',
    photos: [{ id: 'lastyear-1', note: '23.12.2024' }],
  },
  {
    id: 'red',
    mood: 'warm',
    when: 'December 2024',
    title: 'Christmas in red',
    caption: 'Some colours just belong to some people.',
    photos: [
      { id: 'red-1', note: 'main character' },
      { id: 'red-2', note: 'golden hour' },
      { id: 'red-3', note: 'partners in red' },
      { id: 'red-4', note: 'merry & bright' },
    ],
  },
  {
    id: 'flowers',
    mood: 'dreamy',
    when: '31 December 2024',
    title: 'Nine poses, zero bad angles',
    caption: 'One evening, one tiny flower, a whole photoshoot.',
    mode: 'flipbook',
    photos: Array.from({ length: 9 }, (_, i) => ({ id: `flowers-${i + 1}`, note: `take ${i + 1}` })),
  },
  {
    id: 'office',
    mood: 'fun',
    when: '2024 to 2025',
    title: 'Office hours',
    caption: 'Deadlines, lift selfies and a whole gang.',
    photos: [
      { id: 'office-1', note: 'deadline mode' },
      { id: 'office-2', note: 'lift selfie' },
      { id: 'office-3', note: 'the gang' },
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
    id: 'varun',
    mood: 'sneaky',
    when: 'Top secret',
    title: 'Operation Unmask',
    caption: 'A celebrity who always hides his girlfriend’s face, two detectives with screenshots, and one very confused AI. The case is still open.',
    photos: [{ id: 'varun-1', note: 'case #1: unsolved 🕵️' }],
  },
  {
    id: 'keychain',
    mood: 'sweet',
    when: 'A few months later',
    title: 'The keychain theory',
    caption: 'You once said gifting a keychain starts a fight. Then you gifted one anyway. Still no fight. Still kept safe.',
    photos: [{ id: 'keychain-1', note: 'sanda varuma? 🙂' }],
  },
  {
    id: 'invites',
    mood: 'festive',
    when: 'January 2026',
    title: 'Invites by day, carrom by night',
    caption: 'The day the whole office found out.',
    photos: [
      { id: 'invites-3', note: 'save the date!' },
      { id: 'invites-2', note: 'you’re invited' },
      { id: 'invites-4', note: 'winning ✌' },
      { id: 'invites-5', note: 'aim…' },
    ],
  },
  {
    id: 'forever',
    mood: 'romantic',
    when: 'February 2026',
    title: 'And then, forever',
    caption: 'The day a new chapter began.',
    photos: [
      { id: 'forever-1', note: '19.02.2026' },
      { id: 'forever-2', note: 'you two ♡' },
    ],
  },
];

/** Six memories hidden inside balloons. */
export const balloonMemories: { id: string; note: string }[] = [
  { id: 'laugh-1', note: 'that laugh' },
  { id: 'giggle-1', note: 'caught giggling' },
  { id: 'drinks-1', note: 'drinks first, always' },
  { id: 'flowers-1', note: 'flower girl' },
  { id: 'red-1', note: 'in red' },
  { id: 'invites-4', note: 'carrom champion' },
];

export const letterPhoto = { id: 'flowers-2', note: 'you' };
export const cakeFramePhoto = 'lastyear-1';
export const endingPhoto = { id: 'flowers-1', note: 'make it come true' };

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
  invites: 'rangoli-hands',
  forever: 'heart-lights',
};
