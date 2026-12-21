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
   `public/audio/inst`, `public/film`, `public/og.jpg`. If any are missing, stop and ask Ravi for the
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
| Scene order and per-scene backgrounds | `src/App.tsx` (`ORDER`, `LOOKS`) |
| Each scene | `src/scenes/*Scene.tsx` (+ `.css`) |
| 3D: balloons, cake, memory book | `src/three/*.ts` |
| Mic blow detection | `src/audio/mic.ts` |
| Music moods and the Gira Gira finale | `src/audio/music.ts` |
| The birthday film (optional re-render) | `scripts/film/` (docs/LOCAL_SETUP.md, "The film") |
| AWS infrastructure | `infra/*.tf` |
| Deploy | `scripts/deploy.sh`, `scripts/deploy.ps1` |

## Scenes, in order

`gate` (countdown, lamps, developing photo) → `intro` → `lock` (PIN 2312, toy photo tucked in the padlock) →
`date` (23 / DECEMBER / 2026 slam) → `kural` → `balloons` (3D, memories inside) → `memories` (chapters, receipts,
stamps, kurals) → `book` (3D page riffle) → `littleone` (employee → wife → amma) → `letter` → `wish` (3D cake,
blow into the mic or hold to blow) → `finale` (Gira Gira, fireworks name reveal, lanterns, crackers, credits, the film).

Deep link any scene while testing: `/?preview&scene=wish`. Add `&test` to expose test hooks
(`window.__cake`, `window.__mic`, `window.__song`).

## Commands

| Command | Does |
|---|---|
| `npm run dev` | local dev server, http://localhost:5173/?preview |
| `npm run build:check` | typecheck + production build into `dist/` |
| `npm run preview` | serve `dist/` at http://localhost:4173 |
| `npm run photos` | `photos-raw/` → `public/photos/` (webp + live clips) |
| `npm run assets` | `assets-raw/` → `public/bg/`, `public/audio/tracks/` |
| `terraform -chdir=infra apply` | create/update the AWS hosting |
| `./scripts/deploy.sh` | build and upload to S3, refresh CloudFront |
| `terraform -chdir=infra destroy` | remove everything from AWS (after the birthday, if wanted) |
