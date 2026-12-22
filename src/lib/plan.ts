/** What each scene will show, queued for the front-page download in story order (see lib/assets.ts). */
import { addBg, addBgFile, addBlob, addPhoto, addTrack, addVideo, startDownloads, videoAudio } from './assets';
import { chapterBackdrop, LOOKS, lookImage, lookVideo, type SceneId } from '../data/looks';
import { cakeFramePhoto, chapters, endingPhoto, letterPhoto, letterPhotos, photos, photoSound } from '../data/story';
import { backgrounds } from '../data/backgrounds';

let queued = false;

function look(s: SceneId, phase: 0 | 1) {
  const l = LOOKS[s];
  addBg(lookImage(l), phase);
  const v = lookVideo(l);
  if (v) addVideo(v, phase);
}

/** Queue everything and start downloading (safe to call more than once). */
export function preloadEverything() {
  if (!queued) {
    queued = true;
    // ── the first scenes: the front page waits for these ──
    look('gate', 0);
    addTrack('front-reel', 0); // the front page's own song (countdown and gift), on her first tap
    addTrack('with-love', 0); // Ravi's With Love theme: 'Is it you?' and the lock
    look('intro', 0);
    look('lock', 0);
    addBgFile(backgrounds['night-purple'].src, 0); // the padlock's reflections
    addPhoto('toy-heart', 0);
    addVideo('date-dust', 0);
    addVideo('date-burst', 0);
    look('kural', 0);
    look('balloons', 0); // the branches-and-sky clip
    letterPhotos.forEach((p) => addPhoto(p.id, 0)); // the photos inside the letter balloons
    addTrack('ukulele-kids', 0); // the balloons' song
    // ── everything after, downloading while she plays ──
    addVideo('nature-sky', 1, false); // the memories open on Ravi's own clip (landscape, its own frame)
    addBlob(videoAudio('nature-sky'), 1);
    addTrack('idhaya', 1); // the first two chapters
    chapters.forEach((c, i) => {
      const b = chapterBackdrop(i);
      b.seq?.forEach((q) => addVideo(q.video, 1)); // a chapter's opening film first
      if (b.video) addVideo(b.video, 1);
      if (b.img) addBg(b.img, 1);
      c.photos.forEach((p) => addPhoto(p.id, 1));
      if (c.mood === 'husband') addTrack('husband-song', 1); // 'And then, forever'
      if (c.mood === 'lovewords') addTrack('love-languages', 1); // 'Nine poses'
      if (c.mood === 'saltair') addTrack('anisha-theme', 1); // 'Salt air'
      if (c.mood === 'maara') addTrack('maara', 1); // 'Pink, then yellow'
      if (c.mood === 'oneyear') addTrack('one-year-ago', 1); // 'One year ago today'
      if (c.mood === 'anbil') addTrack('anbil-avan', 1); // 'Sunflower morning'
      if (c.mood === 'pardesi') addTrack('pardesi', 1); // 'The bird whisperer'
      if (c.mood === 'rules') addTrack('maanja-rules', 1); // 'Rule no. 1' and 'Rule no. 2'
      if (c.mood === 'unmask') addTrack('maanja-unmask', 1); // 'Operation Unmask'
      if (c.mood === 'pavizha') addTrack('pavizha-mazha', 1); // 'Diwali glow'
      if (c.mood === 'carrom') addTrack('carrom-reel', 1); // 'Christmas in red', 'Invites by day, carrom by night'
      if (c.mood === 'friendship') addTrack('friendship', 1); // 'Office hours'
      if (c.mood === 'remo') addTrack('remo-bgm', 1); // 'Happy Children’s Day'
      if (c.mood === 'haiyo') addTrack('haiyo-haiyo', 1); // 'The little couple'
      if (c.mood === 'garden') addTrack('haiyo-desk', 1); // 'The desk garden'
      c.photos.forEach((p) => photoSound[p.id] && addTrack(photoSound[p.id], 1)); // a story's own song
      if (i === 1) ['ukulele-a', 'ukulele-b', 'festive', 'music-box', 'lullaby', 'creepy-box', 'romantic-a'].forEach((t) => addTrack(t, 1));
    });
    addTrack('zulfein', 1); // the book: the voice over the wind clip, then the pages on the drop
    addVideo('book-wind', 1);
    addBgFile(backgrounds['book-open'].src, 1);
    addBgFile(backgrounds['book-closed'].src, 1);
    Object.keys(photos).forEach((id) => addPhoto(id, 1, 'sm')); // the notebook pages
    look('littleone', 1);
    addTrack('irugapattru', 1); // Employee → Wife → Amma
    look('letter', 1);
    addPhoto(letterPhoto.id, 1);
    addTrack('yaara', 1); // the letter writes itself to Yaara Ezhuthiyatho
    addTrack('piano-letter', 1);
    look('wish', 1);
    addPhoto(cakeFramePhoto, 1, 'src');
    addTrack('cake-song', 1); // the cake room's song (Senthuri Nee), on a loop until the candles are out
    look('finale', 1);
    addVideo('fireworks-show', 1);
    addTrack('gira-gira', 1);
    addTrack('senjudare', 1); // after the fireworks
    addPhoto(endingPhoto.id, 1);
    addBgFile('film/birthday-film-poster.jpg', 1);
    addBlob('film/birthday-film-web.mp4', 1); // the film last: it is the biggest and comes at the very end
  }
  startDownloads();
}
