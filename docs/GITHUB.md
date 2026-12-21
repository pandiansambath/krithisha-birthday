# GitHub: code only, private repo

GitHub stores the code. It never deploys, and it never holds her photos, music or the film.

## What goes in / what stays out

| In the repo | Stays on the laptop |
|---|---|
| `src/`, `scripts/`, `infra/*.tf`, `infra/terraform.tfvars.example`, `infra/.terraform.lock.hcl` | `public/photos`, `public/film`, `public/audio`, `public/bg`, `public/og.jpg` |
| `index.html`, `package.json`, `package-lock.json`, configs, `*.md` | `photos-raw/`, `assets-raw/`, `film-build/`, `dist/` |
| `photos.config.json`, `assets.config.json`, `public/favicon.svg` | `infra/terraform.tfvars`, `*.tfstate*`, `infra/.terraform/` |

## First push

```bash
git init -b main
git add -A
git status
```

Before committing, prove that no media and no secrets are staged. This must print **nothing**:

```bash
git diff --cached --name-only | grep -Ei '\.(webp|jpe?g|png|gif|heic|mov|mp4|mp3|wav|exr|zip)$|tfstate|terraform\.tfvars$'
```

Spot-check one file is ignored: `git check-ignore -v public/photos/laugh-1.webp` names the `.gitignore` rule.

```bash
git commit -m "Krithisha's birthday site"
```

Create the **private** repo and push, either with the GitHub CLI:

```bash
gh auth login
gh repo create krithisha-birthday --private --source=. --remote=origin --push
```

or on github.com → New repository → name `krithisha-birthday`, **Private**, no README/licence → then:

```bash
git remote add origin https://github.com/<username>/krithisha-birthday.git
git push -u origin main
```

## After that

- Commit and push code changes as usual. Deploy separately from the laptop (`scripts/deploy.sh`).
- Never `git add -f` anything under the ignored media paths.
- No GitHub Actions or other CI deploy workflows.
- Keep the repo private.
