"""
Render every text layer and polaroid card of the birthday film as transparent PNGs, using Chrome so the
type is exactly the site's (Bodoni Moda, Great Vibes, Caveat, Noto Serif Tamil with proper Tamil shaping,
gold-leaf gradients) and the cards have real soft shadows. Output: film-build/layers/<id>.png at 2x (the compositor scales them).

  python3 scripts/film/layers.py        (needs: pip install playwright && playwright install chromium)
"""
import asyncio, html, json, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'film-build' / 'layers'
FONTS = ROOT / 'node_modules'
PHOTOS = ROOT / 'public' / 'photos'

# ── what the film says ──────────────────────────────────────────────────────────────────────────────
CAPTIONS = {
    'laugh': ('That laugh', 'the kind that makes strangers smile too'),
    'giggle': ('Caught mid-giggle', 'cafeteria, lunch break, zero composure'),
    'diwali': ('Diwali glow', 'outshining every lamp in the mall'),
    'drinks': ('Rule no. 1', 'the drink always gets the front seat'),
    'red': ('Christmas in red', 'some colours just belong to some people'),
    'flowers': ('Nine poses, zero bad angles', 'one evening, one tiny flower'),
    'lastyear': ('One year ago today', 'same date, same smile'),
    'treats': ('Rule no. 2', 'never check the price. you paid, every single time.'),
    'office': ('Office hours', 'deadlines, lift selfies and a whole gang'),
    'keychain': ('The keychain theory', 'still no fight. still kept safe.'),
    'invites': ('Invites by day', 'carrom by night'),
    'little': ('Little hands', 'every little one’s favourite person'),
    'forever': ('And then, forever', 'the day a new chapter began'),
}

# polaroid cards: id -> (photo, card width in output px, handwritten note)
CARDS = {
    'card-laugh-live': (None, 700, 'can’t. breathe.'),  # the window gets the live clip's frames
    'card-diwali-1': ('diwali-1', 900, 'festival mode ✌'),
    'card-lastyear-1': ('lastyear-1', 760, '23.12.2024'),
    'card-treats-2': ('treats-2', 720, 'snack run ✓'),
    'card-treats-3': ('treats-3', 720, 'on you. always.'),
    'card-office-3': ('office-3', 900, 'the gang'),
    'card-keychain-1': ('keychain-1', 660, 'sanda varuma? 🙂'),
    'card-invites-4': ('invites-4', 860, 'winning ✌'),
    'card-little-1': ('little-1', 700, 'favourite person'),
    'card-office-2': ('office-2', 900, 'lift selfie'),
    'card-forever-2': ('forever-2', 940, 'you two ♡'),
    'card-laugh-3': ('laugh-3', 900, 'the calm before'),
}

BIG = [
    # id, html, class
    ('open-name', 'Krithisha', 'gold script s-xl'),
    ('open-sub', 'a little film about your year', 'hand h-md'),
    ('emp-word', 'Employee', 'gold g-lg'),
    ('emp-of', 'of the month', 'hand h-lg'),
    ('emp-sub', 'the colleague who never let anyone pay', 'hand h-sm'),
    ('wife-word', 'Wife', 'gold g-xl'),
    ('wife-of', 'of the year', 'hand h-lg'),
    ('wife-sub', 'the bride of 19 February', 'hand h-sm'),
    ('amma-ta', 'அம்மா', 'gold g-ta'),
    ('amma-en', 'Amma for a lifetime', 'cream c-md'),
    ('amma-sub', 'loading, with love', 'hand h-sm'),
    ('hb-happy', 'Happy Birthday', 'gold g-md'),
    ('hb-name', 'Krithisha', 'gold script s-xl'),
    ('end-happy', 'Happy Birthday,', 'hand h-lg'),
    ('end-name', 'Krithisha', 'gold script s-xl'),
    ('end-date', '23.12.2026', 'cream c-date'),
    # the second film, on Kalla Nikkiriye (one line per phrase of the song)
    ('e-one', 'One more song,', 'cream c-ital'),
    ('e-little', 'for the little things:', 'cream c-ital'),
    ('e-birds', 'birds on your fingers,', 'cream c-ital'),
    ('e-desk', 'flowers on your desk,', 'cream c-ital'),
    ('e-heart', 'a tiny heart, held out,', 'cream c-ital'),
    ('e-sea', 'the sea in December,', 'cream c-ital'),
    ('e-garlands', 'garlands by evening,', 'cream c-ital'),
    ('e-you', 'and you, in all of it.', 'gold g-ital g-fit'),
]


def font_face(family, files):
    srcs = []
    for f, rng in files:
        srcs.append(
            f"@font-face{{font-family:'{family}';src:url('file://{FONTS / f}') format('woff2');"
            f"font-weight:400;font-style:normal;font-display:block;unicode-range:{rng};}}"
        )
    return '\n'.join(srcs)


LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'
TAMIL = 'U+0964-0965,U+0B82-0BFA,U+200C-200D,U+20B9,U+25CC'

def face(family, file, weight='400', style='normal', rng=None):
    r = f'unicode-range:{rng};' if rng else ''
    return (f"@font-face{{font-family:'{family}';src:url('file://{FONTS / file}') format('woff2');"
            f"font-weight:{weight};font-style:{style};font-display:block;{r}}}")


CSS = (
    '\n'.join([
        face('Bodoni', '@fontsource-variable/bodoni-moda/files/bodoni-moda-latin-wght-normal.woff2', '400 900', 'normal', LATIN),
        face('Bodoni', '@fontsource-variable/bodoni-moda/files/bodoni-moda-latin-ext-wght-normal.woff2', '400 900', 'normal', LATIN_EXT),
        face('Bodoni', '@fontsource-variable/bodoni-moda/files/bodoni-moda-latin-wght-italic.woff2', '400 900', 'italic', LATIN),
        face('Bodoni', '@fontsource-variable/bodoni-moda/files/bodoni-moda-latin-ext-wght-italic.woff2', '400 900', 'italic', LATIN_EXT),
        face('Vibes', '@fontsource/great-vibes/files/great-vibes-latin-400-normal.woff2', '400', 'normal', LATIN),
        face('Vibes', '@fontsource/great-vibes/files/great-vibes-latin-ext-400-normal.woff2', '400', 'normal', LATIN_EXT),
        face('Hand', '@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2', '400 700', 'normal', LATIN),
        face('Hand', '@fontsource-variable/caveat/files/caveat-latin-ext-wght-normal.woff2', '400 700', 'normal', LATIN_EXT),
        face('TamilSerif', '@fontsource-variable/noto-serif-tamil/files/noto-serif-tamil-tamil-wght-normal.woff2', '100 900', 'normal', TAMIL),
    ])
    + """
html,body{margin:0;background:transparent;}
body{display:flex;flex-direction:column;align-items:flex-start;gap:40px;padding:40px;}
.layer{display:inline-block;padding:60px 70px;}
.gold{font-family:'Bodoni',serif;font-weight:500;line-height:1.05;color:transparent;
  background-image:linear-gradient(180deg,#fff4d2 0%,#f3d99b 26%,#d8a24a 52%,#9a6a1e 72%,#f0cf86 100%);
  -webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 0 30px rgba(216,162,74,.35)) drop-shadow(0 6px 14px rgba(0,0,0,.55));
  padding:.06em .08em;white-space:nowrap;}
.g-xl{font-size:200px}.g-lg{font-size:168px}.g-md{font-size:128px}.g-ta{font-family:'TamilSerif',serif;font-weight:700;font-size:180px;line-height:1.35}
.g-ital{font-style:italic;font-size:118px}.g-fit{font-size:100px}
.script{font-family:'Vibes',cursive;font-weight:400;line-height:1.25;padding:.12em .22em .18em}.s-xl{font-size:250px}
.hand{font-family:'Hand',cursive;font-weight:600;color:#f3d99b;white-space:nowrap;text-shadow:0 3px 14px rgba(0,0,0,.7),0 0 2px rgba(0,0,0,.45);}
.h-lg{font-size:100px}.h-md{font-size:70px}.h-sm{font-size:56px}
.cream{font-family:'Bodoni',serif;color:#fbf6ea;white-space:nowrap;text-shadow:0 3px 18px rgba(0,0,0,.75);}
.c-md{font-size:76px}.c-date{font-size:58px;letter-spacing:.14em}.c-ital{font-style:italic;font-size:84px}
.cap-title{font-family:'Bodoni',serif;font-weight:500;color:#fbf6ea;font-size:90px;line-height:1.05;white-space:nowrap;text-shadow:0 4px 22px rgba(0,0,0,.8);}
.cap-sub{font-family:'Hand',cursive;font-weight:600;color:#f3d99b;font-size:58px;white-space:nowrap;text-shadow:0 3px 16px rgba(0,0,0,.85);}
.cardwrap{display:inline-block;padding:90px;}
.card{background:#fbf6ea;padding:26px 26px 0;border-radius:4px;
  box-shadow:0 30px 60px rgba(0,0,0,.55),0 8px 18px rgba(0,0,0,.35);}
.card .win{display:block;width:100%;background:#000;}
.card img{display:block;width:100%;height:100%;object-fit:cover;}
.card .note{font-family:'Hand',cursive;font-weight:600;color:#3b2a1a;font-size:56px;text-align:center;height:116px;line-height:116px;margin:0;white-space:nowrap;}
"""
)


def build_html():
    parts = [f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>']
    for lid, text, cls in BIG:
        parts.append(f'<div class="layer" data-layer="{lid}"><div class="{cls}">{html.escape(text)}</div></div>')
    for key, (title, sub) in CAPTIONS.items():
        parts.append(f'<div class="layer" data-layer="cap-{key}-title"><div class="cap-title">{html.escape(title)}</div></div>')
        parts.append(f'<div class="layer" data-layer="cap-{key}-sub"><div class="cap-sub">{html.escape(sub)}</div></div>')
    meta = json.load(open(ROOT / 'src' / 'data' / 'photos.generated.json'))
    for cid, (pid, width, note) in CARDS.items():
        inner = width - 52
        if pid:
            m = meta[pid]
            aspect = m['w'] / m['h']
            aspect = min(1.45, max(0.72, aspect))
            win_h = round(inner / aspect)
            img = f'<img src="file://{PHOTOS / (pid + ".webp")}">'
        else:
            win_h = round(inner / (410 / 422))
            img = ''
        parts.append(
            f'<div class="cardwrap" data-layer="{cid}"><div class="card" style="width:{inner}px">'
            f'<div class="win" style="height:{win_h}px" data-win>{img}</div>'
            f'<p class="note">{html.escape(note)}</p></div></div>'
        )
    parts.append('</body></html>')
    return '\n'.join(parts)


async def main():
    from playwright.async_api import async_playwright

    OUT.mkdir(parents=True, exist_ok=True)
    page_path = OUT.parent / 'layers.html'
    page_path.write_text(build_html(), encoding='utf-8')
    chrome = os.environ.get('CHROME', '/usr/bin/google-chrome')
    async with async_playwright() as p:
        kw = {'executable_path': chrome} if os.path.exists(chrome) else {}
        b = await p.chromium.launch(args=['--allow-file-access-from-files'], **kw)
        pg = await b.new_page(viewport={'width': 1600, 'height': 2400}, device_scale_factor=2)
        await pg.goto(page_path.as_uri())
        await pg.evaluate('document.fonts.ready')
        await pg.evaluate("Promise.all([...document.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; })))")
        await pg.wait_for_timeout(300)
        windows = {}
        for el in await pg.query_selector_all('[data-layer]'):
            lid = await el.get_attribute('data-layer')
            await el.screenshot(path=str(OUT / f'{lid}.png'), omit_background=True)
            win = await el.query_selector('[data-win]')
            if win:
                bb = await el.bounding_box()
                wb = await win.bounding_box()
                windows[lid] = [round((wb['x'] - bb['x']) * 2), round((wb['y'] - bb['y']) * 2), round(wb['width'] * 2), round(wb['height'] * 2)]
        (OUT / 'windows.json').write_text(json.dumps(windows, indent=1))
        await b.close()
    print('layers:', len(list(OUT.glob('*.png'))))


if __name__ == '__main__':
    asyncio.run(main())
