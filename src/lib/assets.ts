/**
 * Her first visit must never wait on the network. While she is on the front page, this downloads everything
 * her screen will need, in the order the story needs it:
 *  - clips, songs and the film become blob: URLs, so they play at once (no buffering, no range requests);
 *  - photos and backgrounds warm the browser cache with exactly the size the page will ask for.
 * The front page shows the progress and opens once the first scenes are in; the rest keeps loading ahead of her.
 */
import bgData from '../data/backgrounds.generated.json';
import photoData from '../data/photos.generated.json';
import videoData from '../data/videos.generated.json';
import musicData from '../data/music.generated.json';
import sizeData from '../data/media-sizes.generated.json';

interface Bg {
  src: string;
  w: number;
  h: number;
  src2x?: string;
}
interface Ph {
  src: string;
  md: string;
  sm: string;
  live?: string;
}
interface Vid {
  src: string;
  poster: string;
  srcP?: string;
  posterP?: string;
  audio?: string;
}
const BGS = bgData as unknown as Record<string, Bg>;
const PHOTOS = photoData as unknown as Record<string, Ph>;
const VIDEOS = videoData as unknown as Record<string, Vid>;
const TRACKS = musicData as unknown as Record<string, { src: string }>;
const SIZES = sizeData as unknown as Record<string, number>;

// ── one size of everything, chosen once for this screen ───────────────────────────────────────
const dpr = () => Math.min(window.devicePixelRatio || 1, 3);

/** Which photo file the polaroids use on this screen: enough pixels for a polaroid, no more. */
export const PHOTO_TIER: 'sm' | 'md' | 'src' = (() => {
  const short = Math.min(window.innerWidth, window.innerHeight) * dpr();
  return short >= 1600 ? 'src' : short >= 640 ? 'md' : 'sm';
})();

/** The background file for this screen: the 2x one when the screen would otherwise stretch the 1x. */
export function bgFile(b: Bg): string {
  const cover = Math.max(window.innerWidth, (window.innerHeight * b.w) / b.h) * dpr();
  return b.src2x && cover > b.w * 1.02 ? b.src2x : b.src;
}

// ── blob URLs ─────────────────────────────────────────────────────────────────────────────────
const blobs = new Map<string, string>();
/** URLs the page already asked the network for: those stay network URLs (no switching mid-play). */
const handed = new Set<string>();

/** The URL to give a <video>/<audio>: the downloaded copy when it's ready, the network otherwise. */
export function assetUrl(url: string): string {
  const b = blobs.get(url);
  if (b) return b;
  handed.add(url);
  return url;
}

/** Is the downloaded copy of this file ready? */
export const assetReady = (url: string) => blobs.has(url);

// ── the download plan ─────────────────────────────────────────────────────────────────────────
type Kind = 'blob' | 'image';
interface Item {
  url: string;
  kind: Kind;
  phase: 0 | 1;
  bytes: number;
  got: number;
  done: boolean;
}

export interface PlanInput {
  /** each scene's backdrop: [scene, image file or null, clip id or null] in story order */
  looks: { image: string | null; video: string | null; phase: 0 | 1 }[];
  /** clips and images and songs named by scene code, in story order */
  extra: { url: string; kind: Kind; phase: 0 | 1 }[];
}

const items: Item[] = [];
const seen = new Set<string>();
let started = false;
const listeners = new Set<() => void>();
let notifyQueued = false;

function add(url: string | null | undefined, kind: Kind, phase: 0 | 1) {
  if (!url || seen.has(url)) return;
  seen.add(url);
  items.push({ url, kind, phase, bytes: SIZES[url] ?? 120_000, got: 0, done: false });
}

/** A clip on this screen: its poster first (it shows the moment it's in), then the clip. */
export function addVideo(id: string, phase: 0 | 1, tall = window.innerWidth / window.innerHeight < 0.8) {
  const v = VIDEOS[id];
  if (!v) return;
  const portrait = tall && !!v.srcP;
  add(portrait ? v.posterP : v.poster, 'image', phase);
  add(portrait ? v.srcP : v.src, 'blob', phase);
}
export const addBg = (id: string | null | undefined, phase: 0 | 1) => id && BGS[id] && add(bgFile(BGS[id]), 'image', phase);
export const addBgFile = (url: string | undefined, phase: 0 | 1) => add(url, 'image', phase);
export function addPhoto(id: string, phase: 0 | 1, size: 'sm' | 'md' | 'src' = PHOTO_TIER) {
  const p = PHOTOS[id];
  if (!p) return;
  add(p[size], 'image', phase);
  if (p.live) add(p.live, 'blob', phase);
}
export const addTrack = (id: string, phase: 0 | 1) => TRACKS[id] && add(TRACKS[id].src, 'blob', phase);
export const addBlob = (url: string | undefined, phase: 0 | 1) => add(url, 'blob', phase);
export const videoAudio = (id: string) => VIDEOS[id]?.audio;

function notify() {
  if (notifyQueued) return;
  notifyQueued = true;
  requestAnimationFrame(() => {
    notifyQueued = false;
    listeners.forEach((fn) => fn());
  });
}

const TYPES: Record<string, string> = { mp4: 'video/mp4', mp3: 'audio/mpeg', webp: 'image/webp', jpg: 'image/jpeg' };

/**
 * Set once the browser can't keep any more downloaded copies. A private (incognito) window on Android keeps them in
 * memory only, about 1% of the phone's RAM, and when that is full it still hands back a copy, but an empty one that
 * can't be read: a song pointed at it plays nothing (Ravi heard silence from "Salt air" on, 22 Dec). So every copy
 * is read back before it's used, and once one fails, the rest simply play straight from the network.
 */
let blobFull = false;

async function fetchBlob(it: Item) {
  if (blobFull) return; // (it streams from the network when its page needs it)
  const r = await fetch(it.url);
  if (!r.ok) throw new Error(`${r.status}`);
  const len = Number(r.headers.get('content-length')) || it.bytes;
  it.bytes = len;
  const reader = r.body?.getReader();
  let blob: Blob;
  if (reader) {
    const parts: BlobPart[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value as BlobPart);
      it.got += value.byteLength;
      notify();
    }
    blob = new Blob(parts, { type: r.headers.get('content-type') || TYPES[it.url.split('.').pop() ?? ''] || '' });
  } else {
    blob = await r.blob();
  }
  // a copy the browser couldn't really keep fails to read: never hand that one to a song or a clip
  try {
    await blob.slice(0, 1).arrayBuffer();
    if (blob.size > 1) await blob.slice(blob.size - 1).arrayBuffer();
  } catch {
    blobFull = true;
    return;
  }
  if (!handed.has(it.url)) blobs.set(it.url, URL.createObjectURL(blob));
}

/**
 * The photos and backgrounds downloaded ahead stay referenced here, so the browser keeps them in memory and each one
 * shows at once when its page comes. (A private window has no disk cache: without this they'd be pushed out by the
 * clips and load again from the network, painting in top to bottom.) About 30 MB on a phone.
 */
const keep: HTMLImageElement[] = [];

function fetchImage(it: Item) {
  return new Promise<void>((res) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => {
      keep.push(im);
      im.decode?.().catch(() => {}).finally(() => res()) ?? res();
    };
    im.onerror = () => res();
    im.src = it.url;
  });
}

async function load(it: Item) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (it.kind === 'image') await fetchImage(it);
      else await fetchBlob(it);
      return;
    } catch {
      it.got = 0;
      if (blobFull) return;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

/** Start (once) downloading everything in `plan`, three at a time, in order. */
export function startDownloads() {
  if (started) return;
  started = true;
  // The first pages' files first, as planned. Then every remaining song before the clips and photos: songs are
  // small (about 45 MB in all) and each should be on the phone before its page, even where storage runs short
  // (a clip can stream, a song shouldn't stop). The order is otherwise kept (the sort is stable).
  const song = (it: Item) => (it.phase === 1 && it.url.startsWith('audio/') ? 0 : 1);
  items.sort((a, b) => a.phase - b.phase || song(a) - song(b));
  let next = 0;
  let active = 0;
  const pump = () => {
    while (active < 3 && next < items.length) {
      const it = items[next++];
      if (blobs.has(it.url) || (it.kind === 'blob' && handed.has(it.url))) {
        it.done = true;
        notify();
        continue;
      }
      active++;
      load(it).finally(() => {
        active--;
        it.done = true;
        it.got = it.bytes;
        notify();
        pump();
      });
    }
  };
  pump();
}

export interface Progress {
  /** 0..1 of everything */
  all: number;
  /** 0..1 of what the first scenes need */
  first: number;
  firstReady: boolean;
  allReady: boolean;
  mb: number;
}

export function progress(): Progress {
  let t = 0;
  let g = 0;
  let t0 = 0;
  let g0 = 0;
  let pending0 = 0;
  let pending = 0;
  for (const it of items) {
    const got = it.done ? it.bytes : Math.min(it.got, it.bytes);
    t += it.bytes;
    g += got;
    if (!it.done) pending++;
    if (it.phase === 0) {
      t0 += it.bytes;
      g0 += got;
      if (!it.done) pending0++;
    }
  }
  return { all: t ? g / t : 1, first: t0 ? g0 / t0 : 1, firstReady: started && pending0 === 0, allReady: started && pending === 0, mb: t / 1e6 };
}

export function onProgress(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Resolves when the first scenes' files are in (or after `maxMs`, so a slow network never traps her). */
export function whenFirstReady(maxMs = 45000) {
  return new Promise<void>((res) => {
    const t0 = performance.now();
    const check = () => {
      if (progress().firstReady || performance.now() - t0 > maxMs) {
        off();
        clearInterval(iv);
        res();
      }
    };
    const off = onProgress(check);
    const iv = window.setInterval(check, 500);
    check();
  });
}

export const planned = () => items.length;
