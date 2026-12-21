# ins.md: update of 21 December 2026, late evening (final, 23:00)

For the AI on Ravi's laptop (and for Ravi). This zip is the **whole project** as of 21 Dec 2026, ~23:00 IST.
It replaces the 17:42 zip, the 22:43 zip and every earlier one. (Already applied the 22:43 zip? See the end.) Follow the steps in order. RULES.md still applies to everything.
Deploy before **22 Dec 2026, 23:00 IST**; the site opens itself at 23 Dec 00:00 IST.

## What this update does

**Songs, each cut and synced to its page** (raw files are not needed to deploy; the finished ones are in
`public/audio/tracks/`):
- Front page, "Is it you?", the lock, Christmas in red: **With Love** theme.
- Memories: **Idhaya** across That laugh + Caught mid-giggle; **love in every language** on Nine poses (the takes
  flip on its beat, rest on the last take, loop forever; touch and hold stops on a take); **Maara** on Pink, then
  yellow (her spoken lines first); the new reel on One year ago today; **Anisha theme** on Salt air; the husband
  song on And then, forever. Other chapters keep their music.
- Book: **Zulfein**. The voice plays over the wind clip, the book opens itself at 9.7 s and the pages riffle on the
  beat drop. No button any more. Then "Look through the pages": swipe or the arrows, back to the first page.
- Employee → Wife → Amma: **Irugapattru** theme, on a new background (waves at a pink sunset).
- Letter: **Yaara Ezhuthiyatho** starts when she taps the seal; each paragraph begins on a sung phrase.
- After the fireworks: **Senjudare** over the wishes and her photo page.
- Finale: Gira Gira part 1 only, fading in and out. The film: 2.5 s fade-in, 4 dB quieter, photo wall held ~3 s.

**Fixes from Ravi's phone test**
- Loading: the front page now downloads the first pages before she can go in, shows the progress, and keeps
  downloading everything else (all songs, videos, photos, the film last) while she plays.
- The hiss under the music is gone (the music no longer passes through the compressor).
- Back / Again / Next on every page; after a reload the front page offers **Continue where you left off**.
- Fireworks page can't get stuck: it always moves on, Next skips to her photo page, and a line under the
  fireworks says the film comes next. Sky-writing is bold, glowing and readable; Happy Birthday clears before her name.
- Balloons rebuilt (painted sky, KRITHISHA foil letters, no zoomed palm video, no leftover lamp).
- Countdown is a real flip board. Envelope matches the sunset and opens like paper. Cake sits on a candle-lit
  table. Mic blowing works with phone mics. Skyline looks natural. Live photos have a Live button.
- The Employee → Wife → Amma page fits short laptop windows without scrolling.

**Not changed:** dependencies (`package.json` only gained scripts), `infra/` (no Terraform step), `src/config.ts`
(gate opens 23 Dec 2026 00:00 IST; lock code 2312), RULES.md, README.md.

## Steps

### 1. Back up the current project
Copy the whole project folder to `krithisha-birthday-backup-2112-late` (next to it).

### 2. Unzip into a new, empty folder
Unzip `krithisha-birthday.zip` into e.g. `../kb-update/`. **Don't** unzip on top of the project.

### 3. Replace these four folders completely
Delete `src/`, `public/`, `scripts/` and `docs/` in the project, then copy the same four folders from `kb-update/`.

PowerShell (in the project folder):
```powershell
foreach ($d in 'src','public','scripts','docs') { Remove-Item -Recurse -Force $d; Copy-Item -Recurse "..\kb-update\$d" $d }
```
bash:
```bash
for d in src public scripts docs; do rm -rf "$d" && cp -R "../kb-update/$d" "$d"; done
```

### 4. Overwrite these files at the root (copy over)
`ins.md`, `CLAUDE.md`, `assets.config.json`, `package.json`. (The other root files are unchanged; copying them
over is harmless.)

### Never delete or overwrite
`node_modules/`, `.git/`, `photos-raw/`, `assets-raw/`, `film-build/`, `dist/`, `infra/.terraform/`,
`infra/.terraform.lock.hcl`, `infra/terraform.tfstate*`, `infra/terraform.tfvars`, any `.env` file.

### 5. Install, check, look
```bash
npm ci                    # optional (no new dependencies), harmless
npm run build:check       # must pass; it also writes src/data/media-sizes.generated.json
npm run dev               # then open the pages below with sound on
```
- `http://localhost:5173/?preview`: the progress thread on the front page; tap anywhere: With Love starts.
- `?preview&scene=book`: Zulfein's voice, the book opens by itself, pages riffle on the drop; then
  "Look through the pages".
- `?preview&scene=memories&test&ch=flowers`: the nine takes flip on the beat; hold one to stop it.
- `?preview&scene=letter`: tap the seal; the letter writes itself to the song.
- `?preview&scene=finale`: glowing Happy Birthday, then Krithisha; the film line; Senjudare after.
- Reload in the middle of the story: the front page offers "Continue where you left off".

### 6. Deploy
`.\scripts\deploy.ps1` on Windows or `./scripts/deploy.sh`. It uploads the new songs, the new clip and the
re-mixed film, then clears the CloudFront cache. No Terraform change, so don't run `terraform apply`.
Then open the live URL with `?preview` on a phone in a **private tab** (a normal tab may still have the old film
and old songs cached from earlier tests).

### 7. Git (code only)
`git status` must show **no** media (nothing under `public/photos`, `public/video`, `public/film`, `public/audio`,
`public/bg`, `photos-raw`, `assets-raw`, `film-build`). Commit the code and push to the private repo. GitHub never
deploys.

## Changed files since the 17:42 zip (45)

| File | Why |
|---|---|
| `CLAUDE.md` | scenes and where things live (songs, downloads) |
| `assets.config.json` | the songs (`songs.list`: cuts, fades, loudness, sync marks), the new sea-sunset clip `love-sea`, the finale song is part 1 only, the film keeps its own full soundtrack |
| `docs/LOCAL_SETUP.md` | the songs: raw names, where each plays, how to re-cut |
| `ins.md` | this file |
| `package.json` | scripts only: `media-sizes` runs before dev/build, new `npm run sizes` (no new dependencies) |
| `public/audio/tracks/gira-gira.mp3` | the firework song is now only part 1 (23.6 s), fading in and out |
| `public/film/birthday-film-web.mp4` | same film; audio fades in over 2.5 s and sits 4 dB lower (no jump in volume) |
| `public/film/birthday-film.mp4` | same film; the photo wall at the end holds ~3 s; audio fades in over 2.5 s, 4 dB lower |
| `scripts/film/render.py` | the film soundtrack is its own file (film-build/gira-gira-film.mp3), longer wall hold, softer start, lower level |
| `scripts/process-assets.mjs` | cuts the songs (segments joined on the beat, fades, loudness), finale/film songs |
| `src/App.tsx` | starts the front-page download, Back/Again/Next on every page, remembers the page for "Continue" |
| `src/audio/engine.ts` | music no longer goes through the compressor (the hiss), playback latency |
| `src/audio/mic.ts` | blow detection catches real phone/earphone blowing (wind rumble), shares the page audio |
| `src/audio/music.ts` | which page plays which song, song clocks for the book and letter, cake tune never crashes |
| `src/components/BackdropLayer.tsx` | sharp backgrounds by screen size, downloaded copies |
| `src/components/Credits.tsx` | a Songs line, apart from the Pixabay music |
| `src/components/FilmOverlay.tsx` | plays the downloaded film |
| `src/components/Polaroid.tsx` | Live button on motion photos (no Chrome long-press menu) |
| `src/components/split-flap.css` | the countdown as a real flip board (steel housing, glass, ivory digits) |
| `src/content.ts` | new lines: page buttons, book page-by-page, film teaser, Continue, hints |
| `src/data/music.generated.json` | beat maps and lengths of every song |
| `src/data/story.ts` | chapter moods: Idhaya, With Love, love song, Maara, reel, Anisha, husband song |
| `src/data/videos.generated.json` | the new sea-sunset clip |
| `src/data/videos.ts` | videos play from the downloaded copies |
| `src/fx/fireworks.ts` | bold, dense, glowing sky-writing; Happy Birthday fades before her name |
| `src/fx/skyline.ts` | natural skyline: hazy far trees, varied roofs, poles and wires, sky light on the edges |
| `src/scenes/BalloonScene.tsx` | rebuilt: painted sky, KRITHISHA foil letters, animated words |
| `src/scenes/BookScene.tsx` | Zulfein drives it (no button), beat-locked riffle, page-by-page mode |
| `src/scenes/FinaleScene.tsx` | Senjudare, film teaser, Next skips to her photo page, shorter wishes |
| `src/scenes/GateScene.tsx` | With Love, download progress, Start / Continue where you left off |
| `src/scenes/IntroScene.tsx` | With Love continues |
| `src/scenes/LetterScene.tsx` | Yaara on the seal, handwriting on its phrases, a more physical opening |
| `src/scenes/LittleOneScene.tsx` | Irugapattru, warms up the cake tune |
| `src/scenes/MemoryScene.tsx` | Nine poses flips on the beat, hold to stop; Live button; test hook &ch= |
| `src/scenes/WishScene.tsx` | quieter music while the mic listens |
| `src/scenes/balloons.css` | new balloon scene styles, dusk pool behind the words |
| `src/scenes/book.css` | page-by-page controls |
| `src/scenes/finale.css` | film teaser, film button glow |
| `src/scenes/gate.css` | download thread, Continue button, bigger board on phones |
| `src/scenes/letter.css` | envelope lit by the sunset, grain, readable hint |
| `src/scenes/littleone.css` | fits short laptop windows without scrolling |
| `src/styles/global.css` | page buttons, Live button |
| `src/three/balloons.ts` | painted sky, foil letters, celebration |
| `src/three/book.ts` | song clock, beat schedule, page-by-page turning |
| `src/three/cake.ts` | cake on a candle-lit teak table, camera at table height |

## Added files since the 17:42 zip (22)

Code (7):

| File | What |
|---|---|
| `scripts/media-sizes.mjs` | writes the byte size of every media file (exact download progress) |
| `src/components/PageNav.tsx` | Back / Again / Next buttons |
| `src/data/looks.ts` | scene order, backgrounds and chapter videos (moved out of App.tsx) |
| `src/data/media-sizes.generated.json` | made by the script above (it is rebuilt by every dev/build) |
| `src/lib/assets.ts` | the downloader behind the front page |
| `src/lib/plan.ts` | what downloads, in story order |
| `src/three/foilLetter.ts` | the KRITHISHA foil balloon letters |

Media (15), the finished songs and the sea-sunset clip:
- `public/audio/tracks/anisha-theme.mp3`
- `public/audio/tracks/husband-song.mp3`
- `public/audio/tracks/idhaya.mp3`
- `public/audio/tracks/irugapattru.mp3`
- `public/audio/tracks/love-languages.mp3`
- `public/audio/tracks/maara.mp3`
- `public/audio/tracks/one-year-ago.mp3`
- `public/audio/tracks/senjudare.mp3`
- `public/audio/tracks/with-love.mp3`
- `public/audio/tracks/yaara.mp3`
- `public/audio/tracks/zulfein.mp3`
- `public/video/love-sea-p.mp4`
- `public/video/love-sea-p.webp`
- `public/video/love-sea.mp4`
- `public/video/love-sea.webp`

## Deleted files since the 17:42 zip
None. (`public/audio/tracks/romantic-b.mp3` and `piano-emotional.mp3` are no longer played but stay; harmless.)

Every other file in this zip is byte-identical to the 17:42 zip.

## If the 22:43 zip was already applied
Only two files differ from it, both just the song credits (the three reel songs now appear in the credits roll):
`assets.config.json` and `src/data/music.generated.json`. Copy those two over, run `npm run build:check`, and deploy
again (step 6). If the site is already deployed and there's no time, this can be skipped: nothing else changed.
