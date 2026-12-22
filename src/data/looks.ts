import type { BgId } from './backgrounds';
import { chapterBg, chapters } from './story';
import { hasVideo } from './videos';

export type SceneId = 'gate' | 'intro' | 'lock' | 'date' | 'kural' | 'balloons' | 'memories' | 'book' | 'littleone' | 'letter' | 'wish' | 'finale';
export const ORDER: SceneId[] = ['gate', 'intro', 'lock', 'date', 'kural', 'balloons', 'memories', 'book', 'littleone', 'letter', 'wish', 'finale'];

/** How a scene wants its backdrop: which photo (or clip), how dark, tinted toward what. */
export interface BackdropLook {
  id: BgId | null;
  /** a different photo for tall phone screens */
  portrait?: BgId;
  /** clips to prefer over the photo, first one that exists wins (see assets-raw/videos) */
  video?: string[];
  /** phones show the sharp photo instead of the clip (a clip's phone cut can be softer than the screen) */
  stillOnPhone?: boolean;
  /** 0..1 darkness laid over the picture so text stays readable */
  dim?: number;
  /** colour of the dimming layer */
  tint?: string;
  /** slow drift: zoom in, zoom out, or hold still (only ever within the picture's real resolution) */
  drift?: 'in' | 'out' | 'none';
  /** where to anchor the landscape clip on wide screens (CSS object-position), when its focal point isn't right */
  pos?: string;
  /** phones only: a CSS mask-image on the clip, to hide a part of it the page covers differently on a tall screen */
  maskP?: string;
}

/** the photograph behind each scene (scenes with their own world set none) */
export const LOOKS: Record<SceneId, BackdropLook> = {
  // one day, midnight to midnight: every chapter is lit by its hour
  gate: { id: 'night-sea', video: ['night-moon'], dim: 0.16, drift: 'in', pos: '45% 96%' }, // 11:59 pm, the moon over the city (phones too: their cut follows the moon)
  intro: { id: 'night-sea', video: ['night-lake'], dim: 0.3, drift: 'in' }, // 12:00 am: clouds racing over the Milky Way
  lock: { id: 'night-purple', video: ['night-tree'], dim: 0.24, drift: 'none' }, // the sky streaming past the old tree; the padlock's reflections still come from the still sky
  date: { id: null }, // its own black, its own fireworks
  kural: { id: 'diya', video: ['diya-flame'], dim: 0.34, tint: '#0c0503', drift: 'in' }, // 5:30 am, the lamp
  balloons: { id: null, video: ['sky-branches'], dim: 0, drift: 'none' }, // morning: looking up through branches in the wind
  memories: { id: null },
  book: { id: null }, // 5 pm: the book on the beach is part of the scene
  littleone: { id: 'pink-bokeh', video: ['love-sea'], dim: 0.3, tint: '#1c0a18', drift: 'in' }, // dusk: waves at a pink sunset, under the Irugapattru theme
  letter: { id: 'desk-coffee', video: ['wheat-sun'], dim: 0.38, tint: '#1a0d06', drift: 'none' }, // evening
  wish: { id: 'bokeh-row', video: ['gold-bokeh'], dim: 0.3, tint: '#060305', drift: 'none' }, // night
  // 11:59 pm again. On a phone the clip's moonlit sea showed as a second sky between the city lights and the temple
  // (on a laptop the houses hide it): there it fades out below the city lights (Ravi, 22 Dec)
  finale: { id: 'night-palms', portrait: 'palms-up', video: ['night-moon'], dim: 0.12, drift: 'none', maskP: 'linear-gradient(to bottom, #000 0%, #000 76%, transparent 83%)' },
};

/** Is this a phone-like screen (portrait, small)? */
export const phoneScreen = () => window.innerWidth / window.innerHeight < 0.8 && Math.min(window.innerWidth, window.innerHeight) < 700;

/** The clip a look plays on this screen (none on phones when the look prefers its sharp photo). */
export function lookVideo(look: BackdropLook): string | null {
  if (look.stillOnPhone && phoneScreen() && look.id) return null;
  return (look.video ?? []).find((v) => hasVideo(v)) ?? null;
}

/** The photo a look shows on this screen. */
export function lookImage(look: BackdropLook): BgId | null {
  if (!look.id) return null;
  if (look.portrait && window.innerWidth / window.innerHeight < 0.8) return look.portrait;
  return look.id;
}

/** A clip behind each memory chapter: matched to the mood where a matching clip exists. */
export const CHAPTER_VIDEO: Partial<Record<string, string>> = {
  laugh: 'mem-flowers-sea',
  giggle: 'mem-blossom',
  diwali: 'mem-sparkler', // a real sparkler burning in the dark
  drinks: 'mem-leaves-sky',
  treats: 'mem-coffee', // coffee by the window (a tall golden mug on phones)
  forever: 'mem-sea-sunset', // two silhouettes by the sea at sunset
  office: 'mem-forest',
  series: 'mem-leaves-sky',
  varun: 'mem-forest',
  keychain: 'mem-blossom',
  invites: 'mem-flowers-sea',
  colours: 'mem-blossom', // pink blossoms for the pink dress
  campus: 'nature-golden', // golden light through the trees
  aviary: 'nature-sky', // open sky and trees, where the birds live
  yes: 'wheat-sun', // gold for the sunflower morning
  beach: 'mem-sea-sunset', // the sea at sunset
  desk: 'blossom-dusk', // flowers at dusk
};
const POOL = ['mem-flowers-sea', 'mem-leaves-sky', 'mem-forest', 'mem-blossom'];

export interface ChapterBackdrop {
  key: string;
  video?: string;
  img?: BgId;
  /** clips that play first, each until that second of the chapter's song, before `video` takes over */
  seq?: { video: string; until: number }[];
}

/**
 * A chapter that opens on a little film before its own clip. 'Pink, then yellow': Maara opens on her spoken lines
 * (0 to 11 s), so mountains, then the misty forest, then the stream in the forest play under them, and the blossoms
 * come in with the song (Ravi, 22 Dec). Each clip plays until that second of the song (it repeats with the song).
 */
export const CHAPTER_SEQ: Partial<Record<string, { video: string; until: number }[]>> = {
  colours: [
    { video: 'colours-mountain', until: 3.7 },
    { video: 'colours-forest', until: 7.9 },
    { video: 'colours-water', until: 11.0 },
  ],
};

/** What plays behind memory chapter i. */
export function chapterBackdrop(i: number): ChapterBackdrop {
  const c = chapters[i];
  const v = CHAPTER_VIDEO[c.id];
  const seq = CHAPTER_SEQ[c.id]?.filter((q) => hasVideo(q.video));
  if (v && hasVideo(v)) return seq?.length ? { key: `seq-${v}`, video: v, seq } : { key: v, video: v };
  const id = chapterBg[c.id];
  if (id) return { key: id, img: id };
  const pool = POOL.filter((p) => hasVideo(p));
  if (pool.length) return { key: pool[i % pool.length], video: pool[i % pool.length] };
  return { key: 'none' };
}
