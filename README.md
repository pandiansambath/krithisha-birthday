# A tiny universe, locked for one person

A surprise birthday experience for **Krithisha**, opening by itself at **00:00 IST on 23 December 2026**.

Vite + React 19 + TypeScript, Three.js, GSAP, Canvas 2D and the Web Audio API. It builds to a plain static
site, hosted on a private S3 bucket behind CloudFront and deployed from the laptop with the AWS CLI.

**Working on it with Claude Code?** Start with [CLAUDE.md](CLAUDE.md). The how-tos are in
[docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md), [docs/AWS_DEPLOY.md](docs/AWS_DEPLOY.md) and
[docs/GITHUB.md](docs/GITHUB.md); the rules are in [RULES.md](RULES.md).

## What she sees

| Scene | What happens |
|---|---|
| **Midnight gate** | A live countdown with a lamp lit for each night and a photo slowly developing. The last ten seconds take over the screen; at zero it opens with a boom. |
| **"Is it you?"** | A few lines, then *Prove it.* |
| **The lock** | A brass padlock with four wheels: her birthday, 2312. A photo tucked into the shackle slips out when it opens. |
| **The date** | 23 · DECEMBER · 2026 slam onto the screen one by one, each pulled in by a riser and landing with a hit, sparks and a shock ring; then the camera flies through the 0 of 2026. |
| **Thirukkural 71** | அன்பிற்கும் உண்டோ அடைக்குந்தாழ்: is there a lock that can keep love shut in? |
| **Balloon sky** | Photoreal 3D balloons to pop; the clear ones hold memories. |
| **Memory lane** | Her year in chapters, each with a Thirukkural, real backgrounds and its own music: the laugh, Diwali, the treats receipt, office, the keychain theory, Operation Unmask, the wedding. |
| **The memory book** | A gold-foiled book riffles through every page in a blink and lands open on a handwritten note. |
| **Employee → wife → amma** | The softest part, with its own music. |
| **The letter** | A wax-sealed envelope that writes itself out. |
| **Make a wish** | A three-tier 3D cake with her name in gold. She blows into the mic and the candles go out one by one (or holds to blow). |
| **Finale** | *Gira Gira* on the name reveal, fireworks on the beat, lanterns, crackers to light herself, a credits roll, and her birthday film. |

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173/?preview
```

The media (her photos, music, film) is not in git; after a fresh clone, copy `public/` back from the project zip (docs/LOCAL_SETUP.md).
