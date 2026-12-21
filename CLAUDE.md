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
   the mic blow works on the cake over https, the film plays at the end.

## Where things live

| Want to change | File |
|---|---|
| Every word she reads (titles, lines, buttons, Tamil) | `src/content.ts` |
| Date/time the gate opens, lock code, candle count, toy photo id | `src/config.ts` |
| Memory chapters, photo notes, which photo goes where | `src/data/story.ts` |
| Thirukkural verses and their English meanings | `src/data/kurals.ts` |
| Photo crops / focal points / redactions | `photos.config.json` → `npm run photos` |
| Pixabay backgrounds and music tracks | `assets.config.json` → `npm run assets` |
| Background videos (which clip, cut, loop, phone crop) | `assets.config.json` → `videos.clips` → `npm run assets videos` |
| Scene order and per-scene backgrounds | `src/App.tsx` (`ORDER`, `LOOKS`) |
| Each scene | `src/scenes/*Scene.tsx` (+ `.css`) |
| 3D: gift box, padlock, balloons, cake, memory book | `src/three/*.ts` |
| Mic blow detection | `src/audio/mic.ts` |
| Music moods and the Gira Gira finale | `src/audio/music.ts` |
| The birthday film (optional re-render) | `scripts/film/` (docs/LOCAL_SETUP.md, "The film") |
| AWS infrastructure | `infra/*.tf` |
| Deploy | `scripts/deploy.sh`, `scripts/deploy.ps1` |

## Scenes, in order

The story runs as one day, midnight to midnight; every chapter's video is lit by its hour.

`gate` (moon over the city: 3D gift box, split-flap countdown, hint cards that unlock over two days) → `intro` →
`lock` (3D brass padlock, PIN 2312) → `date` (23 / DECEMBER / 2026 slam: star rush, gold dust, a real firework on
the year) → `kural` (a palm leaf by a real diya) → `balloons` (3D, real sea and sky, "the red" always comes out
first) → `memories` (opens with your own trees-in-the-wind clip and its music; 23 chapters from July 2024 to this
week, every one on a sharp nature video) → `book` (the wind turns a book's pages on the beach, then her own pages riffle) → `littleone` (employee →
wife → amma, blossom at dusk) → `letter` (wheat in the setting sun) → `wish` (3D cake, gold bokeh) → `finale`
(Gira Gira, real fireworks blended with the drawn ones, crackers, credits, the film: the Gira Gira edit, then a
separate Kalla Nikkiriye edit).

**What changed on 21 Dec, evening** is listed file by file in `ins.md` (inside the zip).

Deep link any scene while testing: `/?preview&scene=wish`. Add `&test` to expose test hooks
(`window.__cake`, `window.__mic`, `window.__song`, `window.__gift`, `window.__lock`).

**Getting past the countdown before the 23rd (Ravi's bypass):** on the countdown page, tap the date at the top
(23 · 12 · 2026) twice quickly. A small box asks for a key: `kri-bday` or `2312`. That browser then stays unlocked
(localStorage `kb-pass`); clear site data to lock it again. Note that `2312` is her birthday, so it is guessable.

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
