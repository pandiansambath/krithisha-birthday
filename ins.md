# ins.md: update of 21 December 2026, evening (final)

For the AI on Ravi's laptop (and for Ravi). This zip is the **whole project** as of 21 Dec 2026, ~17:45 IST.
It replaces both earlier zips from today (16:33 and 17:29). The steps work whichever of them, if any, was applied.
Follow the steps in order. RULES.md still applies to everything.

## What this update does

**Film (`public/film/`)**
- The Gira Gira edit is back exactly as it was cut, with the same song sync. It now fades in at the start and out at the end.
- After it ends: 1.2 s of black and silence, then a **separate Kalla Nikkiriye edit** (1:17.7 to 1:34.7). It uses the new
  photos, has a short poem and ends with a pull back into a wall of 49 prints. Kalla Nikkiriye fades in and out.
- The total is now 94.7 s. The same film plays inside the site and is the one she can save.

**Site**
- 36 new photos and 3 Instagram stories from `kri_ka_2.zip`. The stories are the Children's Day napkin, the roses in the
  bottle and the money plant, and each plays inside its polaroid. Everything has a place:
  - **8 new memory chapters** (23 in all): Pink, then yellow · Golden hour on campus · The bird whisperer ·
    Happy Children's Day · Sunflower morning · Salt air · The little couple · The desk garden.
  - **Extended chapters:** treats (+3), Christmas in red (+1), Operation Unmask (now 5 exhibits), invites (+1),
    keychain (+1, now the last chapter: "This week").
- **The toy photo** (boy giving the heart) now sits inside the padlock's shackle on the PIN screen and falls free when
  the lock opens.
- **Operation Unmask** is a case file: the reel, the request, three AI attempts. The last one gets a CLASSIFIED stamp.
  The AI-made face stays pixelated.
- The "Employee of the month" card uses her ID-badge mirror selfie. The very last photo is the sunflower portrait.
- **No sudden songs:** Gira Gira in the finale fades in and out, and the background music fades before the film.

**Left out on purpose:** seven exact duplicates of photos already in the site, and one blurred retake
(`IMG-20260129-WA0015.jpg`).

**Not changed:** `package.json`, `package-lock.json`, `infra/` (no Terraform step needed), `src/config.ts`
(the gate still opens at 23 Dec 2026 00:00 IST; lock code 2312).

## Steps

### 1. Back up the current project
Copy the whole project folder to `krithisha-birthday-backup-2112` (next to it). Don't skip this.

### 2. Unzip into a new, empty folder
Unzip `krithisha-birthday.zip` into e.g. `../kb-update/`. **Don't** unzip on top of the project.

### 3. Replace these four folders completely
Delete `src/`, `public/`, `scripts/` and `docs/` in the project, then copy the same four folders from `kb-update/`.
Mirroring (not merging) also clears files removed in earlier updates, e.g. `src/components/Kolam.tsx` and `src/fx/kolam.ts`.

PowerShell (in the project folder):
```powershell
foreach ($d in 'src','public','scripts','docs') { Remove-Item -Recurse -Force $d; Copy-Item -Recurse "..\kb-update\$d" $d }
```
bash:
```bash
for d in src public scripts docs; do rm -rf "$d" && cp -R "../kb-update/$d" "$d"; done
```

### 4. Overwrite these files at the root (copy over)
`ins.md`, `CLAUDE.md`, `RULES.md`, `README.md`, `photos.config.json`, `assets.config.json`, `package.json`,
`package-lock.json`, `index.html`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, and in `infra/` only these five:
`main.tf`, `variables.tf`, `outputs.tf`, `versions.tf`, `terraform.tfvars.example`.

### Never delete or overwrite
`node_modules/`, `.git/`, `photos-raw/`, `assets-raw/`, `film-build/`, `dist/`, `infra/.terraform/`,
`infra/.terraform.lock.hcl`, `infra/terraform.tfstate*`, `infra/terraform.tfvars`, any `.env` file.
(The Terraform state is what lets you update the live site. Losing it is the one real way to break this.)

### 5. Install, check, look
```bash
npm ci                    # safe every time; needed if the laptop never applied the 16:33 zip
npm run build:check       # must pass
npm run dev               # then open the pages below
```
- `http://localhost:5173/?preview&scene=lock`: the toy photo sits inside the shackle. Code 2312 opens the lock.
- `http://localhost:5173/?preview&scene=memories`: 23 chapters.
  - In Operation Unmask, tap through to exhibit E: it gets a CLASSIFIED stamp and the face is pixelated.
  - Happy Children's Day plays the napkin story.
  - In The desk garden, the roses and the money plant play as stories.
- `http://localhost:5173/?preview&scene=finale`: wait for the film button. The film plays Gira Gira, goes black for
  a moment, then plays Kalla Nikkiriye (94.7 s in total).

### 6. Deploy (before 22 Dec 2026, 23:00 IST)
`.\scripts\deploy.ps1` on Windows or `./scripts/deploy.sh`. It runs the build check, uploads the new photos and the
new film, and clears the CloudFront cache. There is no Terraform change, so don't run `terraform apply`.
Then open the live URL with `?preview` on a phone. If a phone that played the old film still shows it, use a
private tab (the browser cached the old file).

### 7. Git (code only)
`git status` must show **no** media: nothing under `public/photos`, `public/video`, `public/film`, `public/audio`,
`public/bg`, `photos-raw`, `assets-raw` or `film-build` (`.gitignore` already blocks them). Commit the code changes
and push to the private repo. GitHub never deploys.

## Changed files since the 16:33 zip (22)

| File | Why |
|---|---|
| `CLAUDE.md` | story summary: 23 memory chapters, the two-part film, pointer to ins.md |
| `RULES.md` | Operation Unmask: varun-1, varun-4, varun-5 stay pixelated; the napkin and Raksha Bandhan stories are in because Ravi asked; our own words still never mention the sender |
| `docs/LOCAL_SETUP.md` | where the kri_ka_2 photos live, the story clips, the two-part film and how to re-render it |
| `photos.config.json` | 41 new entries (crops, focal points, redactions on varun-4 and varun-5, three story clips), toy-heart now real |
| `public/film/birthday-film-web.mp4` | the same film, the lighter copy the site streams |
| `public/film/birthday-film.mp4` | the film: Gira Gira edit as before (with fades), then the separate Kalla Nikkiriye edit (94.7 s) |
| `scripts/film/layers.py` | the Kalla Nikkiriye poem lines |
| `scripts/film/render.py` | prologue removed; Gira Gira first, then the Kalla Nikkiriye edit; song fades |
| `scripts/process-photos.mjs` | supports "clip" entries (a short video shown as a photo that plays), cropped like the photo |
| `src/audio/music.ts` | Gira Gira in the finale fades in instead of starting at full volume |
| `src/components/ChapterExtras.tsx` | CLASSIFIED stamp lands on the last Unmask exhibit |
| `src/components/FilmOverlay.tsx` | background music fades out more gently as the film starts |
| `src/content.ts` | stamp text CLASSIFIED, "Story" badge |
| `src/data/photos.generated.json` | the processed photo list (41 new) |
| `src/data/story.ts` | 8 new chapters, extended chapters, keychain moved to the end, ending photo = sunflower portrait |
| `src/scenes/BookScene.tsx` | screenshots and stories stay out of the notebook pages |
| `src/scenes/FinaleScene.tsx` | Gira Gira fades out over its last 3 seconds in the finale |
| `src/scenes/LittleOneScene.tsx` | "Employee of the month" card uses the ID-badge mirror selfie |
| `src/scenes/LockScene.tsx` | toy photo size and shape |
| `src/scenes/MemoryScene.tsx` | backgrounds for the new chapters, story clips play by themselves, smaller dots for many chapters |
| `src/scenes/lock.css` | toy photo sits inside the shackle loop |
| `src/scenes/memories.css` | scene can never be scrolled off-centre on phones; smaller dots |

## Added files since the 16:33 zip (126)

Each new photo comes as three sizes in `public/photos/`: `<id>.webp`, `<id>-md.webp` and `<id>-sm.webp`.
The three stories also have a video: `public/photos/kids-1.mp4`, `rakhi-1.mp4` and `desk-3.mp4`. The ids:
`aviary-1`, `aviary-2`, `aviary-3`, `aviary-4`, `aviary-5`, `aviary-6`, `beach-1`, `beach-2`, `beach-3`, `campus-1`, `campus-2`, `campus-3`, `campus-4`, `campus-5`, `desk-1`, `desk-2`, `desk-3`, `invites-6`, `keychain-2`, `kids-1`, `pink-1`, `pink-2`, `rakhi-1`, `red-5`, `toy-1`, `toy-2`, `toy-3`, `toy-4`, `toy-5`, `toy-heart`, `treats-4`, `treats-5`, `treats-6`, `varun-2`, `varun-3`, `varun-4`, `varun-5`, `yellow-1`, `yes-1`, `yes-2`, `yes-3`.

## Deleted files since the 16:33 zip
None. Step 3 also removes anything left over from older versions.

Every other file in this zip is byte-identical to the 16:33 zip.

## If the 17:29 zip was already applied
Only these differ from it:
- **Added (8):** `public/photos/kids-1-md.webp`, `public/photos/kids-1-sm.webp`, `public/photos/kids-1.mp4`, `public/photos/kids-1.webp`, `public/photos/rakhi-1-md.webp`, `public/photos/rakhi-1-sm.webp`, `public/photos/rakhi-1.mp4`, `public/photos/rakhi-1.webp`
- **Changed (11):** `CLAUDE.md`, `RULES.md`, `docs/LOCAL_SETUP.md`, `photos.config.json`, `public/film/birthday-film-web.mp4`, `public/film/birthday-film.mp4`, `scripts/film/render.py`, `scripts/process-photos.mjs`, `src/data/photos.generated.json`, `src/data/story.ts`, `src/scenes/BookScene.tsx`

Steps 3 to 7 above still cover it.

## Where each new photo is

| id | original file | chapter |
|---|---|---|
| `pink-1` | IMG-20250220-WA0059(1).jpg | Pink, then yellow |
| `pink-2` | IMG-20250220-WA0060.jpg | Pink, then yellow |
| `yellow-1` | IMG-20250606-WA0027.jpg | Pink, then yellow |
| `campus-1` | IMG-20250306-WA0013.jpg | Golden hour on campus |
| `campus-2` | IMG-20250225-WA0030.jpg | Golden hour on campus |
| `campus-3` | Screenshot_2026-12-20-21-26-30-55_1c337646f29875672b5a61192b9010f9.jpg | Golden hour on campus |
| `campus-4` | IMG-20260311-WA0026.jpg | Golden hour on campus |
| `campus-5` | Screenshot_2026-12-20-21-26-23-95_1c337646f29875672b5a61192b9010f9.jpg | Golden hour on campus |
| `aviary-1` | IMG-20250827-WA0041.jpg | The bird whisperer |
| `aviary-2` | IMG-20250827-WA0038.jpg | The bird whisperer |
| `aviary-3` | IMG-20250827-WA0045.jpg | The bird whisperer |
| `aviary-4` | IMG-20250827-WA0042.jpg | The bird whisperer |
| `aviary-5` | IMG-20250827-WA0043.jpg | The bird whisperer |
| `aviary-6` | IMG-20250827-WA0044.jpg | The bird whisperer |
| `treats-4` | IMG-20250228-WA0012.jpg | Rule no. 2 |
| `treats-5` | IMG-20251106-WA0018.jpg | Rule no. 2 |
| `treats-6` | IMG-20260129-WA0040.jpg | Rule no. 2 |
| `varun-2` | IMG-20251114-WA0017.jpg | Operation Unmask |
| `varun-3` | IMG-20251114-WA0018.jpg | Operation Unmask |
| `varun-4` | IMG-20251114-WA0020.jpg | Operation Unmask |
| `varun-5` | IMG-20251114-WA0021.jpg | Operation Unmask |
| `yes-1` | IMG-20251204-WA0043.jpg | Sunflower morning |
| `yes-2` | IMG-20251204-WA0044.jpg | Sunflower morning |
| `yes-3` | IMG-20251204-WA0019.jpg | Sunflower morning |
| `beach-1` | IMG-20251230-WA0022.jpg | Salt air |
| `beach-2` | IMG-20251230-WA0018.jpg | Salt air |
| `beach-3` | IMG-20251228-WA0003.jpg | Salt air |
| `invites-6` | IMG-20260129-WA0011.jpg | Invites by day, carrom by night |
| `toy-1` | IMG-20260311-WA0013.jpg | The little couple |
| `toy-2` | IMG-20260311-WA0008.jpg | The little couple |
| `toy-3` | IMG-20260311-WA0010.jpg | The little couple |
| `toy-4` | IMG-20260311-WA0011.jpg | The little couple |
| `toy-5` | IMG-20261118-WA0023.jpg | The little couple |
| `desk-1` | IMG-20260526-WA0025.jpg | The desk garden |
| `desk-2` | IMG-20260526-WA0026.jpg | The desk garden |
| `keychain-2` | Screenshot_2026-12-20-20-55-53-23_1c337646f29875672b5a61192b9010f9.jpg | The keychain theory |
| `kids-1` | AQOapvRyILpP7Ca8dFs8fj6r….mp4 | Happy Children’s Day |
| `rakhi-1` | AQPMV-hfxu3s47qDJUSR3q9m….mp4 | The desk garden |
| `desk-3` | snapgram.io_343935271634….mp4 | The desk garden |
| `red-5` | IMG-20241227-WA0020.jpg (first zip, never used before) | Christmas in red |
| `toy-heart` | IMG-20260311-WA0008.jpg | the padlock (PIN screen) |

The originals for re-processing are in `kri_ka_2.zip` (Ravi has it). They are not needed to deploy: the processed
images are already in `public/photos/`. To re-process one, put it at `photos-raw/kri2/<id>.jpg` (stories:
`photos-raw/kri2/<id>.mp4`) and run `npm run photos -- <id>`.
