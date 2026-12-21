import data from './videos.generated.json';
import { assetUrl } from '../lib/assets';

export interface VideoMeta {
  src: string;
  poster: string;
  w: number;
  h: number;
  duration: number;
  credit: string;
  /** where the subject sits (0..1), for object-position on screens that crop the landscape version */
  focal?: [number, number];
  /** portrait 9:16 cut for phones, made from the full-resolution original */
  srcP?: string;
  posterP?: string;
  wP?: number;
  hP?: number;
  audio?: string;
}

/** Clips built by `npm run assets videos` (see assets.config.json → videos.clips). */
export const videos = data as unknown as Record<string, VideoMeta>;
export const hasVideo = (id: string | undefined | null): id is string => !!id && !!videos[id];
/** the first of these clips that exists */
export const firstVideo = (...ids: string[]) => ids.find((id) => hasVideo(id)) ?? null;

/** Is this screen tall enough that the portrait cut fits better than the landscape one? */
export const tallScreen = () => window.innerWidth / window.innerHeight < 0.8;

/** The file to play for this screen: the portrait cut on tall screens (when there is one), else landscape. */
export function videoSource(id: string, tall = tallScreen()) {
  const v = videos[id];
  const portrait = tall && !!v.srcP;
  return {
    src: assetUrl(portrait ? v.srcP! : v.src),
    poster: portrait ? v.posterP! : v.poster,
    w: portrait ? v.wP! : v.w,
    h: portrait ? v.hP! : v.h,
    // the portrait cut is already centred on the subject; the landscape one is steered by its focal point
    position: portrait ? '50% 50%' : `${(v.focal?.[0] ?? 0.5) * 100}% ${(v.focal?.[1] ?? 0.5) * 100}%`,
    portrait,
  };
}
