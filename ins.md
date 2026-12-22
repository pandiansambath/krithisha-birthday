# ins.md: update of 22 December 2026, morning (final, ~09:20 IST)

For the AI on Ravi's laptop (and for Ravi).

**Starting point:** the live site and the project on the laptop are the **22:52 zip of 21 December** (deployed last
night). Nothing has been deployed since. This zip is the **whole project** as of 22 Dec 2026, ~09:20 IST, and this
file lists **every** change since the 22:52 zip. If other zips arrived this morning (09:00, 09:45), ignore them: they
were never applied, and everything in them is in this one.

Deploy before **22 Dec 2026, 23:00 IST**; the site opens itself at **23 Dec 2026, 00:00 IST**. RULES.md applies to
everything (never mention the sender; no media in git; private bucket; no keys in files; deploy from the laptop only;
show `terraform plan` before `apply`; the Operation Unmask photos `varun-1`, `varun-4`, `varun-5` stay pixelated).

## Everything that changed since the 22:52 zip

**Front page**
- The loading line sits alone at the very bottom, clear of "Open your gift" (laptop and phone).
- Phones now get the moving moon time-lapse like the laptop. The phone cut slides with the moon, so it never leaves
  the frame and rides above the gift. If a phone blocks autoplay (battery saver), the video starts on the first touch.

**"Is it you?"**: a moving time-lapse: clouds racing over the Milky Way and a lake (new clip `night-lake`).

**Lock page**: the night sky streaming past an old tree behind the padlock (`night-tree`, sped up 2.8×). Phones too.

**Balloons**: nine foil letters K-R-I-T-H-I-S-H-A rise; each one she pops bursts into one of her photos, which flies
into its slot in the name tray below. Background: branches swaying against a blue sky (new clip `sky-branches`).

**Memories**
- Songs by chapter (new ones in bold): That laugh + Caught mid-giggle: Idhaya. **Diwali glow: Pavizha Mazha.**
  **Rule no. 1 carrying on into Rule no. 2: Maanja** (one song across both). **Little hands: With Love.** One year
  ago today: its reel. Christmas in red: With Love. Nine poses: love in every language. Pink, then yellow: Maara,
  **carrying on into Golden hour on campus.** **The bird whisperer: Pardesi.** **Operation Unmask: Maanja.**
  **Sunflower morning: Anbil Avan (Kalla Nikkiriye).** Salt air: Anisha theme. **Invites by day, carrom by night:
  the new reel (ReelAudio-56688).** And then, forever: the husband song. **The little couple: Haiyo Haiyo.**
  **The desk garden: Haiyo Haiyo (the other cut).** Other chapters keep their music.
- **No more stutter:** the songs lengthened from short reels had joins up to ~145 ms off the beat (Maara worst, then
  One year ago, Love in every language, the husband song, Anisha). Every join, old and new, is now cut on the song's
  own beat, checked on the finished files.
- The desk garden's "mission accomplished" story plays **its own original song**, in step with the clip; the
  chapter's song comes back when she taps on.
- New photos: Diwali glow +1 (the mall selfie), Rule no. 2 +1 (the office cake), Christmas in red +3 (the mall tree,
  the red umbrella walk, the garden selfie), Office hours +6 (the tiny flower handed over, **the pebble-path walk as
  a moving clip**, the balcony pose, the steps gang, the photobomb, the last workday of 2024), Golden hour on campus
  +1 (the walk into the sunset), Invites +1 (carrom). And then, forever now has **3 photos** (+ the garlands photo).
- The keychain caption says **"myth busted ✅"** instead of "sanda varuma?".

**Book**: the 3D book is built while Zulfein's voice sings, so the cut at 9.7 s is a smooth fade (no lag).

**Letter**: Yaara Ezhuthiyatho no longer starts on the seal. The music before fades while the envelope opens, Yaara
rises softly once the letter is open, the writing starts on its second line, and the song plays on (from the top
after a breath) for as long as she stays. No other song on that page.

**Cake**: a candlelit room lined with bookcases, every photo of the story made into an album on the shelves, string
lights, her framed photo beside the cake. The cake rises from the bottom of the screen (no stand, no plate). The
candles go out when she says **"Happy birthday!"** out loud (or shouts, sings, blows, or holds the button).

**Finale**: Gira Gira (part 1 + part 2) plays under the whole firework show and the wishes; Senjudare rises 2.5 s
before her yellow-dress photo.

**Not changed:** dependencies (`package.json`), `infra/` (no Terraform step), `src/config.ts` (gate opens 23 Dec 2026
00:00 IST; lock code 2312), RULES.md, README.md, the film (`public/film/`).

## Steps

### 1. Back up the current project
Copy the whole project folder to `krithisha-birthday-backup-2252` (next to it). If anything goes wrong, this is the
version that is live now.

### 2. Unzip into a new, empty folder
Unzip `krithisha-birthday.zip` into e.g. `../kb-update/`. **Don't** unzip on top of the project.

### 3. Replace these four folders completely
Delete `src/`, `public/`, `scripts/` and `docs/` in the project, then copy the same four folders from `kb-update/`.
(Replacing them whole is what keeps old and new files from mixing.)

PowerShell (in the project folder):
```powershell
foreach ($d in 'src','public','scripts','docs') { Remove-Item -Recurse -Force $d; Copy-Item -Recurse "..\kb-update\$d" $d }
```
bash:
```bash
for d in src public scripts docs; do rm -rf "$d" && cp -R "../kb-update/$d" "$d"; done
```

### 4. Overwrite these files at the root (copy over)
`ins.md`, `CLAUDE.md`, `assets.config.json`, `photos.config.json`. The other root files (`RULES.md`, `README.md`,
`package.json`, `package-lock.json`, `index.html`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, …) are unchanged;
copying them over is harmless.

### Never delete or overwrite
`node_modules/`, `.git/`, `photos-raw/`, `assets-raw/`, `film-build/`, `dist/`, `infra/.terraform/`,
`infra/.terraform.lock.hcl`, `infra/terraform.tfstate*`, `infra/terraform.tfvars`, any `.env` file.
(The originals of the new photos and songs are not in the zip and are not needed: their finished files are in
`public/`.)

### 5. Install and check
```bash
npm ci                    # optional (no new dependencies), harmless
npm run build:check       # must pass; it also writes src/data/media-sizes.generated.json
```
If `build:check` fails, stop: don't deploy, restore the backup from step 1, and send Ravi the error.

### 6. Look at it locally (sound on)
`npm run dev`, then open (on a phone-sized window too):
- `http://localhost:5173/?preview`: the moon moves (phone size too); the loading line is alone at the bottom.
- `?preview&scene=intro` and `?preview&scene=lock`: moving night skies.
- `?preview&scene=balloons`: tap the letters; each bursts into a photo that lands in the name tray.
- `?preview&scene=memories&test&ch=diwali`: Pavizha Mazha. `&ch=drinks`: Maanja; press the next-chapter arrow (Rule
  no. 2): it carries on. `&ch=invites`: the new reel. `&ch=desk`: Haiyo Haiyo; tap the photo three times:
  "mission accomplished" plays its own song; tap again: Haiyo Haiyo is back. `&ch=keychain`: "myth busted ✅".
- `?preview&scene=book`: the book opens at 9.7 s without a stutter.
- `?preview&scene=letter`: tap the seal; quiet while it opens, then Yaara rises and the writing begins.
- `?preview&scene=wish`: the album room; allow the mic and say "Happy birthday!" out loud.
- `?preview&scene=finale`: Gira Gira through the fireworks and wishes, Senjudare just before her photo.

### 7. Deploy
`.\scripts\deploy.ps1` on Windows or `./scripts/deploy.sh`. It uploads the new and changed files (about 49 MB of
media) and clears the CloudFront cache. No Terraform change, so don't run `terraform plan`/`apply`.

### 8. Check the live site
On a phone, in a **private tab** (a normal tab may still have last night's songs cached), open the live URL with
`?preview` and repeat the checks of step 6. Also once on the laptop. If something still looks old, wait a few
minutes for the CloudFront cache to clear and reload.

### 9. Git (code only)
`git status` must show **no** media (nothing under `public/photos`, `public/video`, `public/film`, `public/audio`,
`public/bg`, `photos-raw`, `assets-raw`, `film-build`). Commit the code and push to the private repo. GitHub never
deploys.

## Changed files since the 22:52 zip (44)

| File | Why |
|---|---|
| `CLAUDE.md` | project guide: every scene as it is now (skies, balloons, chapter songs, letter, cake room, finale), song joins, test hooks |
| `assets.config.json` | new background clips `night-lake` ("Is it you?") and `sky-branches` (balloons); `night-tree` sped up 2.8× for the lock page; the moon's phone cut follows the moon (`portraitPan`); new songs (Pardesi, Anbil Avan, Maanja ×2, Pavizha Mazha, Haiyo Haiyo ×2, the carrom reel, the desk story's own sound); every song join re-cut on the beat; the finale song is Gira part 1 + part 2 with its `future` mark |
| `docs/LOCAL_SETUP.md` | songs table (which page plays which song, how each is cut), the new photos, the clip size options |
| `ins.md` | this file |
| `photos.config.json` | the 13 new photos and the pebble-path clip; size options for busy clips |
| `public/audio/tracks/anisha-theme.mp3` | join re-cut on the beat (Salt air) |
| `public/audio/tracks/gira-gira.mp3` | part 1 + part 2: the whole firework show and the wishes |
| `public/audio/tracks/husband-song.mp3` | joins re-cut on the beat (And then, forever) |
| `public/audio/tracks/love-languages.mp3` | joins re-cut on the beat (Nine poses) |
| `public/audio/tracks/maara.mp3` | join re-cut on the beat (was ~145 ms off: the stumble in Pink, then yellow) |
| `public/audio/tracks/one-year-ago.mp3` | loop re-cut (One year ago today) |
| `public/video/night-moon-p.mp4` | front page, phones: the cut that follows the moon |
| `public/video/night-moon-p.webp` | its poster |
| `public/video/night-tree-p.mp4` | its phone cut |
| `public/video/night-tree-p.webp` | its poster |
| `public/video/night-tree.mp4` | the lock page's sky, sped up 2.8× |
| `public/video/night-tree.webp` | its poster |
| `scripts/process-assets.mjs` | phone window that slides with a moving subject; song joins at a file's very start/end padded so the beats keep time; finale `future` mark |
| `scripts/process-photos.mjs` | story clips can ask for a smaller size and a bitrate cap |
| `src/App.tsx` | the test hook also exposes the music engine (only with `?test`) |
| `src/audio/mic.ts` | the candles go out on her voice ("Happy birthday!"), a shout, singing or a blow; claps and taps are ignored; learns the room's noise |
| `src/audio/music.ts` | which chapter plays which new song (Pardesi, Anbil Avan, Maanja, Pavizha Mazha, Haiyo Haiyo, the carrom reel); a soft fade-in from silence (the letter) |
| `src/components/BackdropLayer.tsx` | if a phone blocks muted autoplay (battery saver), the background video starts on the first touch |
| `src/content.ts` | balloon lines; cake lines ("say Happy birthday! out loud") |
| `src/data/looks.ts` | front page: phones get the moving moon too; "Is it you?" and the lock get time-lapse skies; balloons get the branches clip |
| `src/data/media-sizes.generated.json` | rebuilt (exact download progress); it is rebuilt by every dev/build anyway |
| `src/data/music.generated.json` | beat maps and lengths of all songs (re-cut and new), finale marks |
| `src/data/photos.generated.json` | the new photos and the pebble-path clip |
| `src/data/story.ts` | chapter songs; the new photos in their chapters; a third photo on And then, forever; the keychain caption "myth busted ✅"; the desk story keeps its own song; the nine balloon photos |
| `src/data/videos.generated.json` | the new and changed clips |
| `src/lib/plan.ts` | downloads the balloon photos and every new song in time |
| `src/scenes/BalloonScene.tsx` | letter balloons: each pop bursts into one photo that flies into its KRITHISHA slot |
| `src/scenes/BookScene.tsx` | the 3D book is built and uploaded while the voice sings, so the cut at 9.7 s is only a fade |
| `src/scenes/FinaleScene.tsx` | Gira Gira under the whole firework show and the wishes; Senjudare rises 2.5 s before her photo |
| `src/scenes/LetterScene.tsx` | Yaara rises after the letter opens (not on the seal), the writing waits for it, and it plays on for the whole page |
| `src/scenes/MemoryScene.tsx` | the "mission accomplished" story plays its own song in step with the clip, then the chapter's song comes back |
| `src/scenes/WishScene.tsx` | the music goes almost silent while the mic listens |
| `src/scenes/balloons.css` | photo cards and the name tray |
| `src/scenes/book.css` | smoother cut into the book |
| `src/scenes/gate.css` | the loading line sits alone at the very bottom, clear of the button |
| `src/scenes/wish.css` | dark bands so the heading reads over the shelves and the cake's base melts into the dark |
| `src/three/balloons.ts` | tappable foil letters that burst into photos, over the branches video |
| `src/three/book.ts` | `warm()` uploads the pages ahead of time; safe to dispose twice |
| `src/three/cake.ts` | the album room; the cake rises from the bottom of the screen (stand hidden); the photo frame stands further back on the table |

## Added files since the 22:52 zip (58)

Code (1):

| File | What |
|---|---|
| `src/three/albumRoom.ts` | the room around the cake: bookcases, every photo as an album, string lights |

Songs (9):
- `public/audio/tracks/anbil-avan.mp3`
- `public/audio/tracks/carrom-reel.mp3`
- `public/audio/tracks/desk-story.mp3`
- `public/audio/tracks/haiyo-desk.mp3`
- `public/audio/tracks/haiyo-haiyo.mp3`
- `public/audio/tracks/maanja-rules.mp3`
- `public/audio/tracks/maanja-unmask.mp3`
- `public/audio/tracks/pardesi.mp3`
- `public/audio/tracks/pavizha-mazha.mp3`

Background clips (8):
- `public/video/night-lake-p.mp4`
- `public/video/night-lake-p.webp`
- `public/video/night-lake.mp4`
- `public/video/night-lake.webp`
- `public/video/sky-branches-p.mp4`
- `public/video/sky-branches-p.webp`
- `public/video/sky-branches.mp4`
- `public/video/sky-branches.webp`

Photos and the pebble-path clip (40):
- `public/photos/campus-6-md.webp`
- `public/photos/campus-6-sm.webp`
- `public/photos/campus-6.webp`
- `public/photos/diwali-3-md.webp`
- `public/photos/diwali-3-sm.webp`
- `public/photos/diwali-3.webp`
- `public/photos/invites-7-md.webp`
- `public/photos/invites-7-sm.webp`
- `public/photos/invites-7.webp`
- `public/photos/office-4-md.webp`
- `public/photos/office-4-sm.webp`
- `public/photos/office-4.webp`
- `public/photos/office-5-md.webp`
- `public/photos/office-5-sm.webp`
- `public/photos/office-5.webp`
- `public/photos/office-6-md.webp`
- `public/photos/office-6-sm.webp`
- `public/photos/office-6.webp`
- `public/photos/office-7-md.webp`
- `public/photos/office-7-sm.webp`
- `public/photos/office-7.webp`
- `public/photos/office-8-md.webp`
- `public/photos/office-8-sm.webp`
- `public/photos/office-8.webp`
- `public/photos/office-9-md.webp`
- `public/photos/office-9-sm.webp`
- `public/photos/office-9.mp4`
- `public/photos/office-9.webp`
- `public/photos/red-6-md.webp`
- `public/photos/red-6-sm.webp`
- `public/photos/red-6.webp`
- `public/photos/red-7-md.webp`
- `public/photos/red-7-sm.webp`
- `public/photos/red-7.webp`
- `public/photos/red-8-md.webp`
- `public/photos/red-8-sm.webp`
- `public/photos/red-8.webp`
- `public/photos/treats-7-md.webp`
- `public/photos/treats-7-sm.webp`
- `public/photos/treats-7.webp`

## Deleted files since the 22:52 zip
None.

Every other file in this zip is byte-identical to the 22:52 zip.
