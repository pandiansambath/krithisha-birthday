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
| `public/photos/` | her photos as webp (3 sizes each) + the two live clips | `photos-raw/` → `npm run photos` |
| `public/bg/` | Pixabay backgrounds | `assets-raw/pixabay/` → `npm run assets bg` |
| `public/audio/tracks/` | the music, loudness-matched, incl. Gira Gira | `assets-raw/music/` → `npm run assets music` |
| `public/audio/inst/` | instrument samples for the generated music | comes with the project zip |
| `public/film/` | the birthday film (full quality + web copy + poster) | `scripts/film/` (below) |
| `public/og.jpg` | the WhatsApp link-preview image | comes with the project zip |

These folders came inside the project zip (`krithisha-birthday.zip`). Keep a copy of that zip, and of your
original photos (`photos-raw/`), somewhere safe (external drive or personal cloud): a fresh clone from GitHub
has no media until you copy `public/` back from it.

**The toy photo for the PIN screen:** save it as `photos-raw/toy-heart.jpg` and run `npm run photos -- toy-heart`.
It appears tucked into the padlock and slips out when the lock opens. (The entry is already in
`photos.config.json`. Photos whose originals aren't on the laptop keep their processed versions.)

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
| press and hold the kolam for 3 s | secret way past the countdown on a real phone |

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
python scripts/film/render.py stills 6.2 47 66.5   # look at a few frames in film-build/stills/
python scripts/film/render.py film # renders public/film/ (about 10 minutes)
```

The edit (shots, captions, timing on the Gira Gira beat grid) is `shot_list()` in `scripts/film/render.py`;
the words are at the top of `scripts/film/layers.py`.
