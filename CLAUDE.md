# CLAUDE.md: Krithisha's birthday site

You are working on a private surprise website for **Krithisha's birthday, 23 December 2026**.
It is a static site (Vite + React 19 + TypeScript + Three.js + GSAP + Web Audio). It opens itself at
**00:00 IST on 23 Dec 2026**; before that it shows a live countdown.

Ravi owns this laptop and the AWS account. Work end to end from this laptop:

1. run it locally and test it,
2. create the AWS infrastructure with **Terraform** (`infra/`),
3. store the **code only** in a new private **GitHub** repo (no photos, music or film),
4. deploy **from this laptop with the AWS CLI** (`scripts/deploy.sh` / `scripts/deploy.ps1`).
   GitHub only stores code; it never deploys.

Read and follow these. They are part of this file:

@RULES.md
@docs/LOCAL_SETUP.md
@docs/AWS_DEPLOY.md
@docs/GITHUB.md

---

## First run on this laptop (do this in order, report after each step)

1. **Check tools**: `node -v` (22.x LTS, or 20.19+), `npm -v`, `aws --version` (v2), `terraform -version` (1.6+),
   `git --version`, `gh --version` (optional). Install what's missing (docs/LOCAL_SETUP.md).
2. **Check the media is in place** (it never comes from git): `public/photos`, `public/bg`, `public/audio/tracks`,
   `public/audio/inst`, `public/video`, `public/film`, `public/og.jpg`. If any are missing, stop and ask Ravi for the
   project zip `krithisha-birthday.zip`, which holds them (docs/LOCAL_SETUP.md, "Media").
3. **Install and run**: `npm install`, then `npm run dev` and open `http://localhost:5173/?preview`.
   Walk the whole story once with `?preview`, then spot-check scenes with `?preview&scene=<id>`.
4. **Build check**: `npm run build:check` must pass (TypeScript + production build).
5. **AWS sign-in**: `aws sts get-caller-identity` must print Ravi's account. Use his profile (ask which).
6. **Infrastructure**: follow docs/AWS_DEPLOY.md (`terraform init`, `plan`, show Ravi the plan, `apply` after he says yes).
7. **GitHub**: follow docs/GITHUB.md (new **private** repo, verify no media is staged, push).
8. **Deploy**: `./scripts/deploy.sh` (or `.\scripts\deploy.ps1` on Windows). Open the printed URL on a phone.
9. **Verify on the live URL** (checklist in docs/AWS_DEPLOY.md): countdown shows, `?preview` walks the story,
   the cake's candles go out while the button is held, the film plays at the end.

## Where things live

| Want to change | File |
|---|---|
| Every word she reads (titles, lines, buttons, Tamil) | `src/content.ts` |
| Date/time the gate opens (`unlockAt`: every date on the site follows it), hint card times, lock code, candle count, toy photo id | `src/config.ts` |
| Page turns into a 3D page: the 3D is built only once the curtain has lifted, with a small CSS animation meanwhile (the keyhole after "Prove it." and on the lock, the candle flame on the cake), then it fades in | `src/lib/curtain.ts` (`afterCurtain`), `src/scenes/IntroScene.tsx`, `LockScene.tsx`, `WishScene.tsx` |
| Front page always fits the screen: the present is sized to the room the words leave (`--gift`, measured), the download line has its own row | `src/scenes/GateScene.tsx` (the `useLayoutEffect` fit), `src/scenes/gate.css`, `src/components/hint-cards.css` |
| When songs are decoded (only in quiet moments, never under a playing song) | `music.prepare` calls: `BookScene` (Zulfein's breath), `LetterScene`, `WishScene` |
| No heavy work under a playing song: the book is built in silence ("Binding the pages…") and Zulfein starts once it's ready (`startSong`); the cake's song starts once the room is revealed with its real photos (`photosLoaded`); the balloons' song after the sky's first frame; small clicks (paper, tick, pen, candles) are dry, so they never wake the reverb | `src/scenes/BookScene.tsx`, `WishScene.tsx`, `BalloonScene.tsx`, `src/audio/engine.ts` |
| Downloads on a phone's private window (memory-only storage, about 1% of RAM): every downloaded copy is read back before use (`blobFull`), songs download before clips, preloaded photos stay in memory (`keep`), and a song whose copy fails plays from the network | `src/lib/assets.ts`, `src/audio/music.ts` (`MemoryPlayer.prepare`, the `error` handler in `RealTrack`) |
| Why a 3D page can never vanish or come back black: the 3D check runs once (`webglAvailable`), and lighting is re-baked if the phone ever takes the 3D surface away and gives it back (`onContextRestored`, `setStudioEnv`) | `src/three/common.ts` |
| Memory chapters, photo notes, which photo goes where | `src/data/story.ts` |
| Thirukkural verses and their English meanings | `src/data/kurals.ts` |
| Photo crops / focal points / redactions | `photos.config.json` → `npm run photos` |
| Pixabay backgrounds and music tracks | `assets.config.json` → `npm run assets` |
| Background videos (which clip, cut, loop, phone crop) | `assets.config.json` → `videos.clips` → `npm run assets videos` |
| Scene order and per-scene backgrounds | `src/data/looks.ts` (`ORDER`, `LOOKS`, `CHAPTER_VIDEO`) |
| Each scene | `src/scenes/*Scene.tsx` (+ `.css`) |
| 3D: gift box, padlock, balloons, cake, memory book | `src/three/*.ts` |
| Mic blow detection (not used now: the cake is hold-to-blow) | `src/audio/mic.ts` |
| Music moods, the songs (which page plays which) and the Gira Gira finale | `src/audio/music.ts` (`TRACK_FOR`) |
| Songs a page keeps time with (book, letter, desk story, finale): played from memory, never stalled by a busy page | `src/audio/music.ts` (`MemoryPlayer`, `music.song`, `music.prepare`) |
| "There's still more here": the question when the top › arrow would skip an unfinished page | `src/lib/progress.ts` (`usePending`), `src/components/AskNext.tsx`, words in `src/content.ts` (`ask`) |
| Cake room (round, 360°): drag to turn it, tap an album to open its photo | `src/three/albumRoom.ts` (the room, `ROOM_R`, `WINDOWS`, `pickables`), `src/three/cake.ts` (`dragBy`, `pickPhoto`, the slow drift), `src/scenes/WishScene.tsx` |
| A chapter that opens on a little film before its own clip ('Pink, then yellow': mountains, forest, stream under Maara's spoken lines, then the blossoms) | `src/data/looks.ts` (`CHAPTER_SEQ`), `src/scenes/MemoryScene.tsx` (`SeqBg`) |
| 'Is it you?' sky: the clip's blocky stars melted out (`skySmooth` in `assets.config.json`), crisp drawn stars instead | `src/App.tsx` (`STAR_DENSITY`, `STAR_MASK`, `STAR_CRISP`), `src/fx/starfield.ts` |
| Song cuts, fades and sync marks | `assets.config.json` → `songs.list` → `npm run assets music` |
| What the front page downloads before she goes in | `src/lib/plan.ts` (order) and `src/lib/assets.ts` (the downloader) |
| The birthday film (optional re-render) | `scripts/film/` (docs/LOCAL_SETUP.md, "The film") |
| AWS infrastructure | `infra/*.tf` |
| Deploy | `scripts/deploy.sh`, `scripts/deploy.ps1` |

## Scenes, in order

The story runs as one day, midnight to midnight; every chapter's video is lit by its hour.

`gate` (moon over the city, a moving time-lapse on phones too: their cut slides with the moon; 3D gift box,
split-flap countdown board, hint cards; the front page's own reel (ReelAudio-73225) starts on her first tap, and With Love takes over on 'Is it you?' and the lock; everything the first pages need downloads
here before she goes in, the rest keeps downloading while she plays) → `intro` ("Is it you?": clouds racing over the
Milky Way and a lake) → `lock` (3D brass padlock, PIN 2312, the night sky streaming past an old tree) → `date`
(23 / DECEMBER / 2026 slam) → `kural` (a palm leaf by a real diya) → `balloons` (branches against a blue sky; nine foil
letters K-R-I-T-H-I-S-H-A rise, and each one she pops bursts into a photo that flies into its slot in the KRITHISHA
tray) → `memories` (23 chapters; Idhaya on the first two, Pavizha Mazha on Diwali glow, Maanja on Rule no. 1
carrying on into Rule no. 2, With
Love on Little hands, the carrom reel on Christmas in red (and again on Invites by day), FRIENDSHIP tha sothu namaku on Office hours, One year ago today on its reel, the love-in-every-language song on Nine poses where the takes flip on its beat, Maara on Pink, then
yellow carrying on into Golden hour on campus, Pardesi on The bird whisperer, Anbil Avan (Kalla Nikkiriye) on
Sunflower morning, Maanja on Operation Unmask, the Anisha theme on Salt air, a reel (ReelAudio-56688) on Invites by day, the
husband song on And then, forever, Haiyo Haiyo on The little couple and The desk garden, where the "mission
accomplished" story plays its own song in step with the clip) → `book` (Zulfein: the voice
over the wind clip, the 3D book is built while the voice sings, opens itself at 9.7 s and her pages riffle on the beat
drop; then "Look through the pages" turns them one by one; Zulfein repeats for as long as she stays, played from
memory so the busy 3D opening can't stall it) → `littleone` (employee → wife → amma, waves at a pink
sunset, Irugapattru) → `letter` (tap the seal: the music before fades while the envelope opens; Yaara Ezhuthiyatho starts as the
letter opens and "Dear Krithisha" is written on its first sung line, the rest on its phrases, and the song plays on
for as long as she stays) →
`wish` (it opens on one candle flame in the dark while the room builds, then the room fades in round it, with
Senthuri Nee on a loop; a round candlelit library all the way round the cake: bookcases of albums, one per photo in story order,
with books, plants, roses, globes and candles between them, four arched night windows with curtains, string and
fairy lights, a HAPPY BIRTHDAY KRITHISHA garland and balloons; the cake rises from the bottom of the screen;
dragging turns the whole room round the cake (it glides after a flick and drifts slowly when left alone), a tap on
an album opens its photo; she holds the button (or taps a flame) and the candles go out)
→ `finale` (Gira Gira, part 1 and part 2, under the whole firework show and the wishes; Senjudare rises 2.5 s before
her yellow-dress photo; crackers, credits, the film).

The songs Ravi sent as short reels are lengthened by repeating bars: every join is cut on the song's own beat
(`assets.config.json` → `songs.list[].segments`, measured on the finished files), so none of them stumbles.

Every page has Back / Again / Next at the top left, and a reload offers "Continue where you left off".

**What changed on 22 Dec** is listed file by file in `ins.md` (inside the zip).

Deep link any scene while testing: `/?preview&scene=wish`. Add `&test` to expose test hooks
(`window.__cake`, `window.__song`, `window.__gift`, `window.__lock`, `window.__riffle`, `window.__world`,
`window.__bday.music`), and
`&ch=<chapter id>` to open the memories on one chapter (`/?preview&scene=memories&test&ch=flowers`).

**Getting past the countdown before the 23rd (Ravi's bypass):** on the countdown page, tap the date at the top
(23 · 12 · 2026) twice quickly. A small box asks for a key (`config.earlyKeys`: `kri-bday` or `2312`). That browser
then stays unlocked (localStorage `kb-pass`); clear site data to lock it again. Note that `2312` is her birthday, so
it is guessable.

**After the unlock moment** the front page never shows the countdown again, for anyone, in any year: it is one fixed
moment (`config.unlockAt`), not a yearly one. Test any moment with `/?test&now=2026-12-23T00:00:05%2B05:30`.

## Reusing the site for another birthday

1. `src/config.ts` → **`unlockAt`**: the one date setting, e.g. `'2027-12-23T00:00:00+05:30'` (midnight India time
   at the start of the birthday). The countdown, the six hint cards (`hintHoursBefore`), the date on the front page
   and the date that slams in after the lock all follow it. Also there: `name`, `lockCode` (her birthday as DDMM),
   `candles`, `earlyKeys`, `littleOne`.
2. Words that mention this year, edited by hand in `src/content.ts`: the book's `volume` ('VOLUME I · 2024 – 2026'),
   the little-one line ('Next December, …'), the book's handwritten lines (`book.write`), and anything else that
   tells this year's story. Hint words: `gate.hints[].text`.
3. New photos and chapters: `photos-raw/` + `photos.config.json` → `npm run photos`, then `src/data/story.ts`
   (each chapter's `when`, photos and notes).
4. The birthday film (`public/film/`) is this year's; make a new one (`scripts/film/`) or set the film aside.
5. Test: `npm run dev`, then `/?test&now=<a moment just before the new unlockAt>` to watch the countdown open,
   and `/?preview` to walk the story. Then `npm run build:check` and deploy (`scripts/deploy.ps1`).
6. Keep `RULES.md`: the site never names who made it.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | local dev server, http://localhost:5173/?preview |
| `npm run build:check` | typecheck + production build into `dist/` |
| `npm run preview` | serve `dist/` at http://localhost:4173 |
| `npm run photos` | `photos-raw/` → `public/photos/` (webp + live clips) |
| `npm run assets` | `assets-raw/` → `public/bg/`, `public/audio/tracks/`, `public/video/` |
| `npm run assets videos` | only the clips (add `clip=<id>` to redo one) |
| `terraform -chdir=infra apply` | create/update the AWS hosting |
| `./scripts/deploy.sh` | build and upload to S3, refresh CloudFront |
| `terraform -chdir=infra destroy` | remove everything from AWS (after the birthday, if wanted) |
