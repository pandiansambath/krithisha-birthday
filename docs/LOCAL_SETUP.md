# Local setup

## Tools

| Tool | Version | Windows (PowerShell) | macOS (Homebrew) |
|---|---|---|---|
| Node.js | 22 LTS (20.19+ works) | `winget install OpenJS.NodeJS.LTS` | `brew install node@22` |
| Git | any recent | `winget install Git.Git` | `brew install git` |
| AWS CLI | v2 | `winget install Amazon.AWSCLI` | `brew install awscli` |
| Terraform | 1.6+ | `winget install Hashicorp.Terraform` | `brew tap hashicorp/tap && brew install hashicorp/tap/terraform` |
| GitHub CLI (optional) | any | `winget install GitHub.cli` | `brew install gh` |

On Linux use the official installers for AWS CLI v2 and Terraform, and Node 22 from nodejs.org or `nvm`.
Open a new terminal after installing so the tools are on `PATH`.

On Windows, run the bash deploy script from **Git Bash** or **WSL**, or use `scripts/deploy.ps1` in PowerShell.

## Media

The code is in git; the media is **not** (see RULES.md). The site needs these folders to work:

| Folder | What | Made from |
|---|---|---|
| `public/photos/` | her photos as webp (3 sizes each) + the two live clips + three Instagram story clips (`kids-1`, `rakhi-1`, `desk-3`) | `photos-raw/` → `npm run photos` |
| `public/bg/` | Pixabay backgrounds | `assets-raw/pixabay/` → `npm run assets bg` |
| `public/audio/tracks/` | the music, loudness-matched, incl. Gira Gira and Ravi's songs (below) | `assets-raw/music/` → `npm run assets music` |
| `public/audio/inst/` | instrument samples for the generated music | comes with the project zip |
| `public/video/` | every background clip, a landscape cut and a phone (portrait) cut each, with posters | `assets-raw/videos/` → `npm run assets videos` |
| `public/film/` | the birthday film (full quality + web copy + poster) | `scripts/film/` (below) |
| `public/og.jpg` | the WhatsApp link-preview image | comes with the project zip |

These folders came inside the project zip (`krithisha-birthday.zip`). Keep a copy of that zip, and of your
original photos (`photos-raw/`), somewhere safe (external drive or personal cloud): a fresh clone from GitHub
has no media until you copy `public/` back from it.

**The photos from kri_ka_2.zip** are in `photos-raw/kri2/<id>.jpg` (renamed by where they appear, e.g. `aviary-1.jpg`,
`toy-2.jpg`); `photos.config.json` records each one's original file name in `_from`. A `clip` entry (the napkin,
roses and money-plant stories: `kids-1`, `rakhi-1`, `desk-3`) is a video: one frame becomes the photo and the clip
plays inside its polaroid.
**The toy photo at the PIN screen** is `photos-raw/toy-heart.jpg`: it sits inside the padlock's shackle and slips out
when the lock opens. Photos whose originals aren't on the laptop keep their processed versions.

**The videos (`public/video/`)** are already made and come with the project zip. To change a clip, its cut or its
phone crop, you need the raw Pixabay downloads: unzip `trees-swaying.zip`, `your-keyword-videos-part1.zip`,
`your-keyword-videos-part2.zip` and `second-batch.zip` into `assets-raw/videos/`, each into a folder with the zip's
name (so `assets-raw/videos/trees-swaying/…`), edit `assets.config.json` → `videos.clips`, and run
`npm run assets videos`. Every clip comes out as a silent seamless loop at most 1920 wide (bitrate-capped, 30 fps)
plus a 720×1280 portrait cut for phones taken from the full-resolution original, so phones never see a zoomed-in,
soft landscape video. Which scene uses which clip: `LOOKS` and `CHAPTER_VIDEO` in `src/data/looks.ts`, and the date, book and
finale scenes.

**The songs (21 Dec).** Ravi's songs are cut, faded and levelled for the page each one plays on. The processed
files are already in `public/audio/tracks/` (in the zip); the raw ones only matter for re-cutting. Raw files go in
`assets-raw/music/songs/` under these names, then `npm run assets music`:

| Raw file (rename to) | From | Plays on | Cut |
|---|---|---|---|
| `with-love-theme.mp3` | withlove-theme-music.mp3 | front page, "Is it you?", the lock, Christmas in red | whole, loops |
| `idhaya.mp3` | idhaya-song.mp3 | That laugh + Caught mid-giggle (one song across both) | whole, loops |
| `zulfein.mp3` | zulfein.mp3 | the book: voice over the wind clip, opens at 9.70 s, pages riffle from the drop at 10.30 s | 0 to 29.7 s, then its 8 bars once more |
| `yaara-ezhuthiyatho.mp3` | yaara-ezhuthiyatho-song-thegidi-movie.mp3 | the letter: starts on the seal, paragraphs on its phrases | whole |
| `senjudare.mp3` | senjudare-from-om-movie-2026.mp3 | after the fireworks: the wishes and her photo page | whole, loops |
| `irugapattru-climax-bgm.mp3` | irugapattru-climax-sad-bgm.mp3 | Employee → Wife → Amma | whole, loops |
| `husband-song.mp3` | ReelAudio-55044.mp3 | And then, forever | its 4-chord phrase repeated |
| `love-languages.mp3` | ReelAudio-7829.mp3 | Nine poses (the takes flip on its beat) | 18-beat passes ×3 |
| `anisha-theme.mp3` | Anisha_Theme…Sean_Roldan….mp3 | Salt air | intro, then its 6 s groove repeated |
| `maara.mp3` | maara-movei-song.mp3 | Pink, then yellow (her spoken lines, then the song) | speech, then phrases repeated |
| `one-year-ago.mp3` | reelaudio-51346….mp3 | One year ago today | 16-beat loop ×4 |

The cuts, fades and loudness live in `assets.config.json` → `songs.list` (`segments` are seconds of the original;
`marks` are the moments a page syncs to). Which page plays which song: `TRACK_FOR` in `src/audio/music.ts` and the
chapter `mood` in `src/data/story.ts`.

## Run it

```bash
npm install
npm run dev
```

Open **http://localhost:5173/?preview** (`?preview` skips the countdown).

| URL | Does |
|---|---|
| `/` | the real thing: countdown until 23 Dec 00:00 IST |
| `/?preview` | skip the countdown |
| `/?preview&scene=wish` | jump to a scene: `intro`, `lock`, `date`, `kural`, `balloons`, `memories`, `book`, `littleone`, `letter`, `wish`, `finale` |
| `/?test&now=2026-12-22T23:59:50%2B05:30` | pretend it's that time (watch the last 10 seconds of the countdown) |
| `&test` | test hooks: `window.__cake`, `window.__mic`, `window.__song` |
| tap the date at the top of the countdown twice | asks for a key: `kri-bday` or `2312` opens the site on that browser |

**On a phone (same Wi-Fi):** open the *Network* URL that `npm run dev` prints. Browsers block the microphone on
plain `http`, so use *Hold to blow* there; the mic works on the deployed `https` site.

**Production build:**

```bash
npm run build:check   # typecheck + build into dist/
npm run preview       # serve dist/ at http://localhost:4173/?preview
```

## The film (optional re-render)

The film is already rendered in `public/film/`. Re-render only if photos or the edit change.

Needs Python 3.10+, ffmpeg on `PATH`, and:

```bash
pip install opencv-python numpy playwright
playwright install chromium        # or set CHROME=/path/to/chrome
python scripts/film/layers.py      # text + polaroid layers, rendered by Chrome in the site's fonts
python scripts/film/render.py stills 6.2 47 e3.5   # a few frames in film-build/stills/ (e3.5 = 3.5 s into Kalla Nikkiriye)
python scripts/film/render.py film   # the Kalla Nikkiriye part + soundtrack + web copy (Gira Gira's pieces are reused)
python scripts/film/render.py all    # everything from scratch (about 12 minutes)
```

The edit (shots, captions, timing on the Gira Gira beat grid) is `shot_list()` in `scripts/film/render.py`;
the words are at the top of `scripts/film/layers.py`.

The film is two edits in one file. First the **Gira Gira** edit (0:00 to 1:16.5), cut on the song's beat grid
exactly as before. Its song fades in to the first hit and fades out over the last three seconds. Then 1.2 seconds
of black and silence, and a separate little edit on **Kalla Nikkiriye** (1:17.7 to 1:34.7) from the kri_ka_2 photos:
one line of a short poem on each phrase, glints on the hits, and a pull back into a wall of 49 prints at the end
(`E_SHOTS` and `WALL` in `render.py`). Kalla Nikkiriye fades in and out too. The Gira Gira pieces
(`film-build/gira-*.mp4`) are reused when they exist, so `render.py film` only redraws the Kalla Nikkiriye part.
