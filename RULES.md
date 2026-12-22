# Rules (non-negotiable)

## Privacy and media
- **Never commit media.** Her photos, the live clips, the film, the music, backgrounds, `og.jpg`,
  `photos-raw/`, `assets-raw/`, `film-build/` stay on this laptop. `.gitignore` already excludes them; never
  force-add (`git add -f`) anything under those paths.
- The GitHub repo is **private**. Never make it public.
- Never paste her photos, the site URL or AWS details into public places (issues, gists, forums).
- The S3 bucket stays **private** (Block Public Access on). Only CloudFront reads it, through Origin Access
  Control. Never add a public bucket policy or turn on S3 static website hosting.

## Secrets
- No AWS keys, tokens or passwords in files, commits or command history you write. Use the AWS CLI profile
  (`aws configure` / `aws sso login`). Terraform reads the same profile.
- `terraform.tfstate*` and `infra/terraform.tfvars` are never committed. Keep a local backup of the state file.

## Deploying
- Deploy **only from this laptop** with `scripts/deploy.sh` / `scripts/deploy.ps1`. No GitHub Actions, no CI.
- Show Ravi `terraform plan` before every `apply`, and ask before `destroy`.
- Always run `npm run build:check` before deploying (the deploy scripts do it).
- Deploy before **22 Dec 2026, 23:00 IST**. The gate opens by itself at **23 Dec 2026, 00:00 IST**
  (`unlockAt` in `src/config.ts`). Don't change that date for this birthday (for another birthday, see
  "Reusing the site for another birthday" in CLAUDE.md).

## Content and tone
- **Never mention the sender.** No "brother", "your brother", "from your brother", "anna", "thambi", or any
  sign-off naming who made it. The site speaks to her directly. This applies to every word added anywhere,
  including the film, credits, alt text and the link preview.
- Keep her name spelled **Krithisha**. Tamil text must stay in Tamil script (Tiro Tamil / Kavivanar fonts).
- Thirukkural verses are quoted exactly as in `src/data/kurals.ts`; English lines there are renderings.
- The Operation Unmask photo `varun-1` stays pixelated (a private person's real face). Keep its `redact` entry in
  `photos.config.json`. `varun-4` and `varun-5` are shown as they are (Ravi, 22 Dec): the face in them is an AI's
  guess, not hers, and exhibit E's note says so ("face revealed… by AI … in real life, still a surprise").
  Never unblur `varun-1`, and never present the AI's face as the real one.
- Ravi asked for the Children's Day napkin and the Raksha Bandhan story (21 Dec): they are in, as her own stories.
  Our own words (captions, notes, the film) still never mention the sender.

## Code
- TypeScript strict; `npm run build:check` must pass.
- Keep test hooks behind `flags.test` (`?test`).
- Test changes on a phone-size viewport (390×844) and a laptop (1366×768 and 1840×700).
