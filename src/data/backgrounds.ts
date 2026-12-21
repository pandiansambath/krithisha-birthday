import data from './backgrounds.generated.json';

export interface BackgroundMeta {
  src: string;
  w: number;
  h: number;
  focal: [number, number];
  lqip: string;
  credit: string;
  /** a 2x version (larger original or AI upscale) for big and high-density screens */
  src2x?: string;
  w2x?: number;
}

export const backgrounds = data as unknown as Record<keyof typeof data, BackgroundMeta>;
export type BgId = keyof typeof data;

export const bgUrl = (id: BgId) => backgrounds[id].src;
