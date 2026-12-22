# Krithisha's birthday site: the complete archive

This archive was made on 22 Dec 2026. The site went live at midnight on 23 Dec 2026.

It holds everything needed to watch the site on a computer or put it online again, years from now:

- every photo, video and song
- the birthday film
- the code
- the guides

**No passwords and no AWS keys are inside, on purpose.**

## What's inside

| Folder / file | What it is |
|---|---|
| `site-ready-to-host/` | The finished website, exactly as it went live. Nothing to install: watch it or upload it as it is. |
| `source/` | The whole project, for when you want to change something. It has the code (`src/`), all the media (`public/`), the build scripts (`scripts/`), the AWS setup (`infra/`) and the developer guides (`CLAUDE.md`, `RULES.md`, `docs/`). |
| `DEPLOY_GUIDE.md` | How it was deployed to AWS in 2026: personal account `394113606055`, region `ap-south-1`. Never use the work account. |
| `ARCHIVE_README.md` | This file. |

## 1. Watch it on your own computer (about 2 minutes)

The site needs a small local web server. If you double-click `index.html`, the videos won't load.

**With Python** (most computers have it):

1. Open a terminal inside the `site-ready-to-host` folder.
2. Run `python -m http.server 8000`. On Windows, use `py -m http.server 8000` if `python` isn't found.
3. Open **http://localhost:8000/?preview** in Chrome.

**With Node.js:**

1. Run `npx serve site-ready-to-host`.
2. Open the address it prints, with `?preview` added on the end.

`?preview` skips the countdown. After 23 Dec 2026 the site opens by itself anyway.

The music starts on your first tap or click, because browsers only allow sound after one.

## 2. Put it online again

Any "static website" host works: upload everything inside `site-ready-to-host`. The site is about 390 MB.

- **AWS, the way it ran in 2026.** Read `DEPLOY_GUIDE.md` and `source/docs/AWS_DEPLOY.md`.
  1. Make a new access key in your personal AWS account.
  2. Install Terraform, the AWS CLI and Node.js.
  3. `source/infra` creates the private S3 bucket and the CloudFront link. `source/scripts/deploy.ps1` builds the site and uploads it.
- **Other hosts** (Netlify, Cloudflare Pages, GitHub Pages and the like). Upload the `site-ready-to-host` folder. Some free hosts don't accept very large single files. The only big ones are the films in `film/`: `birthday-film-web.mp4` (32 MB, the one the site plays) and `birthday-film.mp4` (103 MB, the full-quality download). If a host refuses them, everything else still works.

`source/infra` also holds `terraform.tfstate`, the record of the 2026 AWS setup (it contains no keys). While that AWS setup still exists, Terraform needs this file to change it or remove it.

## 3. Change something and rebuild

1. Install **Node.js 22 LTS**. Old versions stay downloadable at https://nodejs.org/download/release/.
2. In a terminal inside `source`, run `npm ci`. This installs the exact library versions in `package-lock.json`.
3. Edit what you want. Where each thing lives:

| What | Where |
|---|---|
| Words she reads | `src/content.ts` |
| Chapters and photos | `src/data/story.ts` |
| Birthday date and time, PIN and candles | `src/config.ts` |

   For more, see `CLAUDE.md` and `docs/LOCAL_SETUP.md`.
4. Run `npm run build`. The new site is written to `source/dist`. Host that folder.
5. To preview while editing, run `npm run dev` and open the address it prints with `?preview` added.

`RULES.md` lists the rules the site was built with, for example: her name is spelled Krithisha, and the site never names who made it.

### For another birthday

Open `source/src/config.ts` and change **`unlockAt`**, the one date setting. For example, `'2027-12-23T00:00:00+05:30'` means midnight India time at the start of 23 Dec 2027.

The countdown, the hint cards and every date the site shows follow it by itself. The comments in that file explain each setting.

The full checklist (photos, words that mention the year, the film) is in `source/CLAUDE.md`, under "Reusing the site for another birthday".

## 4. The originals

`source/public` holds the web versions: photos as WebP, clips as MP4, songs as MP3. They are sharp enough for the site, but they aren't the full-quality originals.

Also keep the original photos, videos and songs (the zips that went into this project) in Drive next to this archive.
