"""
The birthday film: a 1080x1920 beat-cut montage of her year, cut on the beat grid of Gira Gira
(src/data/music.generated.json), with Ken Burns moves, polaroid cards, her live laugh, light leaks,
kinetic gold titles and fireworks on the drop. When it has faded out, a second little film starts on its own:
Kalla Nikkiriye over her newest photos.

Every frame is a pure function of the song clock (fireworks use closed-form trajectories), so stills can
be drawn at any moment and the film renders in independent pieces.

  python3 scripts/film/layers.py                 # text + polaroid layers (Chrome)
  python3 scripts/film/render.py stills 6.2 47 e3.5   # look at a few frames (e3.5 = 3.5 s into Kalla Nikkiriye)
  python3 scripts/film/render.py film                 # render public/film/birthday-film.mp4 (Gira Gira, then Kalla Nikkiriye)
  python3 scripts/film/render.py all                  # the same, re-rendering Gira Gira's pieces too
"""
import json, math, os, pathlib, subprocess, sys
import numpy as np
import cv2

cv2.setNumThreads(2)
ROOT = pathlib.Path(__file__).resolve().parents[2]
BUILD = ROOT / 'film-build'
LAYERS = BUILD / 'layers'
PHOTOS = ROOT / 'public' / 'photos'
BG = ROOT / 'public' / 'bg'
W, H, FPS = 1080, 1920, 30

MUSIC = json.load(open(ROOT / 'src' / 'data' / 'music.generated.json'))['gira-gira-film']  # all three parts (the site's finale plays only part 1)
BEATS = MUSIC['beats']
DOWN = MUSIC['downbeats']
STRONG = MUSIC['strong']
DROP = MUSIC['drop']
DUR = MUSIC['duration']
NFRAMES = int(round(DUR * FPS))
META = json.load(open(ROOT / 'src' / 'data' / 'photos.generated.json'))
WINDOWS = json.load(open(LAYERS / 'windows.json')) if (LAYERS / 'windows.json').exists() else {}


# ── small helpers ───────────────────────────────────────────────────────────────────────────────────
def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def ease_out(x, p=3):
    x = clamp(x)
    return 1 - (1 - x) ** p


def ease_in_out(x):
    x = clamp(x)
    return x * x * (3 - 2 * x)


def back_out(x, s=1.7):
    x = clamp(x) - 1
    return 1 + x * x * ((s + 1) * x + s)


def beat_after(t):
    for b in BEATS:
        if b >= t - 1e-6:
            return b
    return DUR


def nearest_beat(t):
    return min(BEATS, key=lambda b: abs(b - t))


_cache = {}


def photo(pid):
    k = ('p', pid)
    if k not in _cache:
        _cache[k] = cv2.imread(str(PHOTOS / f'{pid}.webp'), cv2.IMREAD_COLOR)
    return _cache[k]


def bgimg(name):
    k = ('b', name)
    if k not in _cache:
        _cache[k] = cv2.imread(str(BG / f'{name}.webp'), cv2.IMREAD_COLOR)
    return _cache[k]


# ── layers with a small mip pyramid, so scaled text and cards stay clean ───────────────────────────
class Layer:
    def __init__(self, img, base_scale=0.5):
        """img: BGRA at 2x. base_scale: scale that maps it to output pixels at size 1."""
        self.levels = [img]
        self.base = base_scale
        while min(self.levels[-1].shape[:2]) > 48:
            l = self.levels[-1]
            self.levels.append(cv2.resize(l, (max(1, l.shape[1] // 2), max(1, l.shape[0] // 2)), interpolation=cv2.INTER_AREA))

    @property
    def size(self):
        h, w = self.levels[0].shape[:2]
        return w * self.base, h * self.base

    def pick(self, s):
        """level and its residual scale for an absolute scale s relative to level 0"""
        i = 0
        while i + 1 < len(self.levels) and s <= 0.5 ** (i + 1) * 1.0001:
            i += 1
        return self.levels[i], s / (0.5 ** i)


def layer(name):
    k = ('l', name)
    if k not in _cache:
        img = cv2.imread(str(LAYERS / f'{name}.png'), cv2.IMREAD_UNCHANGED)
        _cache[k] = Layer(img)
    return _cache[k]


def blend_bgra(dst, src, M, opacity=1.0):
    """Composite src (BGRA, straight alpha) onto dst through the forward affine M (src -> dst)."""
    if opacity <= 0.003:
        return
    h, w = src.shape[:2]
    corners = np.array([[0, 0, 1], [w, 0, 1], [0, h, 1], [w, h, 1]], np.float64) @ M.T
    x0 = int(max(0, math.floor(corners[:, 0].min())))
    y0 = int(max(0, math.floor(corners[:, 1].min())))
    x1 = int(min(dst.shape[1], math.ceil(corners[:, 0].max())))
    y1 = int(min(dst.shape[0], math.ceil(corners[:, 1].max())))
    if x1 <= x0 or y1 <= y0:
        return
    Mr = M.copy()
    Mr[0, 2] -= x0
    Mr[1, 2] -= y0
    roi = cv2.warpAffine(src, Mr, (x1 - x0, y1 - y0), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    a = roi[:, :, 3].astype(np.uint16)
    if opacity < 0.999:
        a = (a * int(opacity * 256)) >> 8
    a3 = a[:, :, None]
    d = dst[y0:y1, x0:x1]
    d[:] = ((roi[:, :, :3].astype(np.uint16) * a3 + d.astype(np.uint16) * (255 - a3) + 127) // 255).astype(np.uint8)


def place(dst, lay, cx, cy, scale=1.0, angle=0.0, opacity=1.0, anchor=(0.5, 0.5)):
    """Draw a Layer centred (by anchor) at (cx, cy), scaled (1 = its output size) and rotated (degrees)."""
    s_abs = scale * lay.base
    img, s = lay.pick(s_abs)
    h, w = img.shape[:2]
    ax, ay = anchor[0] * w, anchor[1] * h
    c, sn = math.cos(math.radians(angle)) * s, math.sin(math.radians(angle)) * s
    M = np.array([[c, -sn, cx - (c * ax - sn * ay)], [sn, c, cy - (sn * ax + c * ay)]], np.float64)
    blend_bgra(dst, img, M, opacity)


# ── photos: cover + Ken Burns, blurred backgrounds ─────────────────────────────────────────────────
def cover_src(pid, margin=1.16):
    k = ('cover', pid, margin)
    if k not in _cache:
        img = photo(pid)
        h, w = img.shape[:2]
        s = max(W / w, H / h) * margin
        if s < 1:
            img = cv2.resize(img, (int(w * s + 0.5), int(h * s + 0.5)), interpolation=cv2.INTER_AREA)
        _cache[k] = img
    return _cache[k]


def kenburns(pid, u, z0=1.0, z1=1.08, drift=(0.0, 0.0), focal=None):
    """The photo covering the frame at zoom z (1 = just covering), centred near its focal point."""
    src = cover_src(pid)
    h, w = src.shape[:2]
    s_min = max(W / w, H / h)
    z = z0 + (z1 - z0) * u
    s = s_min * z
    fx, fy = focal or META.get(pid, {}).get('focal', [0.5, 0.4])
    cx = fx * w + drift[0] * u * w * 0.04
    cy = fy * h + drift[1] * u * h * 0.04
    hw, hh = W / (2 * s), H / (2 * s)
    cx = min(max(cx, hw), w - hw)
    cy = min(max(cy, hh), h - hh)
    M = np.array([[s, 0, W / 2 - s * cx], [0, s, H / 2 - s * cy]], np.float64)
    return cv2.warpAffine(src, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def blurred_bg(pid_or_bg, dim=0.42, sigma=14, is_bg=False):
    """A 1.12x-frame background (cover-cropped), optionally blurred (done at quarter size) and dimmed."""
    k = ('blur', pid_or_bg, dim, sigma)
    if k not in _cache:
        img = bgimg(pid_or_bg) if is_bg else photo(pid_or_bg)
        h, w = img.shape[:2]
        BW, BH = int(W * 1.12), int(H * 1.12)
        s = max(BW / w, BH / h)
        if sigma > 0:
            small = cv2.resize(img, (int(w * s / 4) + 1, int(h * s / 4) + 1), interpolation=cv2.INTER_AREA)
            small = cv2.GaussianBlur(small, (0, 0), sigma / 4)
            big = cv2.resize(small, (int(w * s) + 1, int(h * s) + 1), interpolation=cv2.INTER_CUBIC)
        else:
            big = cv2.resize(img, (int(w * s) + 1, int(h * s) + 1), interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC)
        y0 = (big.shape[0] - BH) // 2
        x0 = (big.shape[1] - BW) // 2
        _cache[k] = cv2.convertScaleAbs(big[y0:y0 + BH, x0:x0 + BW], alpha=dim)
    return _cache[k]


def drift_bg(img, u, z0=1.0, z1=1.06):
    """Slow zoom into a 1.12x background: z = 1 shows its centre at 1:1."""
    h, w = img.shape[:2]
    z = z0 + (z1 - z0) * u
    M = np.array([[z, 0, W / 2 - z * w / 2], [0, z, H / 2 - z * h / 2]], np.float64)
    return cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


# ── live laugh clip ────────────────────────────────────────────────────────────────────────────────
def live_frames():
    k = ('live',)
    if k not in _cache:
        cap = cv2.VideoCapture(str(PHOTOS / 'laugh-1.mp4'))
        frames = []
        while True:
            ok, f = cap.read()
            if not ok:
                break
            frames.append(f)
        fps = cap.get(cv2.CAP_PROP_FPS) or 30
        _cache[k] = (frames, fps)
    return _cache[k]


def live_card(t_local):
    """The 'can't. breathe.' polaroid with the live clip in its window, at 1x."""
    k = ('livecard',)
    if k not in _cache:
        lay = layer('card-laugh-live')
        base = cv2.resize(lay.levels[0], None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
        x, y, w, h = [v // 2 for v in WINDOWS['card-laugh-live']]
        _cache[k] = (base, (x, y, w, h))
    base, (x, y, w, h) = _cache[k]
    frames, fps = live_frames()
    i = min(len(frames) - 1, int(t_local * fps))
    f = cv2.resize(frames[i], (w, h), interpolation=cv2.INTER_LANCZOS4)
    f = cv2.addWeighted(f, 1.35, cv2.GaussianBlur(f, (0, 0), 1.2), -0.35, 0)
    card = base.copy()
    card[y:y + h, x:x + w, :3] = f
    card[y:y + h, x:x + w, 3] = 255
    return Layer(card, base_scale=1.0)


# ── light leaks, vignette, grade, scrim ────────────────────────────────────────────────────────────
def leak_img(name):
    k = ('leak', name)
    if k not in _cache:
        img = bgimg(name)
        if img.shape[1] > img.shape[0]:
            img = cv2.rotate(img, cv2.ROTATE_90_CLOCKWISE)
        img = cv2.resize(img, (int(W * 1.3), int(H * 1.3)), interpolation=cv2.INTER_AREA)
        _cache[k] = img
    return _cache[k]


LEAKS = [  # time, strength, which, direction
    (0.97, 0.75, 'leak-1', 1), (5.04, 0.55, 'leak-2', -1), (18.52, 0.5, 'leak-1', -1), (23.91, 0.6, 'leak-2', 1),
    (29.3, 0.45, 'leak-1', 1), (45.37, 0.6, 'leak-2', -1), (56.32, 0.55, 'leak-1', 1), (66.21, 0.38, 'leak-2', 1),
    (72.49, 0.4, 'leak-1', -1),
]


def apply_leaks(frame, t):
    for t0, st, name, d in LEAKS:
        a = t - t0 + 0.2
        if a < 0 or a > 1.6:
            continue
        env = ease_out(a / 0.3, 2) if a < 0.3 else math.exp(-(a - 0.3) * 2.6)
        env *= st
        if env < 0.01:
            continue
        img = leak_img(name)
        ox = int((W * 0.3) * (0.5 + 0.5 * d * (a / 1.6 - 0.5)))
        oy = int((H * 0.3) * 0.5)
        crop = img[oy:oy + H, ox:ox + W]
        cv2.addWeighted(frame, 1.0, crop, env, 0, dst=frame)


def make_vignette():
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt(((xx - W / 2) / (W * 0.62)) ** 2 + ((yy - H * 0.48) / (H * 0.6)) ** 2)
    v = 1 - 0.42 * np.clip(d - 0.55, 0, 1) ** 1.6 / 0.45 ** 1.6
    v = np.clip(v, 0.55, 1)
    return cv2.merge([(v * 255).astype(np.uint8)] * 3)


def make_grade():
    x = np.arange(256, dtype=np.float32) / 255
    base = 0.5 + (x - 0.5) * 1.05
    base = 0.03 + base * 0.96
    r = np.clip(base + 0.025 * np.sin(np.pi * x) * x, 0, 1)
    g = np.clip(base + 0.008 * np.sin(np.pi * x), 0, 1)
    b = np.clip(base - 0.03 * x * x + 0.012 * (1 - x) ** 3, 0, 1)
    return np.stack([(b * 255), (g * 255), (r * 255)], axis=1).astype(np.uint8).reshape(256, 1, 3)


def make_scrim(top=0.56, strength=0.72):
    y = np.arange(H, dtype=np.float32) / H
    a = np.clip((y - top) / (1 - top), 0, 1) ** 1.4 * strength
    m = ((1 - a) * 255).astype(np.uint8)
    return cv2.merge([np.repeat(m[:, None], W, axis=1)] * 3)


VIG = GRADE = SCRIM = None


def finish(frame, t):
    global VIG, GRADE
    if VIG is None:
        VIG = make_vignette()
        GRADE = make_grade()
    apply_leaks(frame, t)
    frame = cv2.multiply(frame, VIG, scale=1 / 255)
    return cv2.LUT(frame, GRADE)


def scrim(frame, top=0.56, strength=0.72):
    global SCRIM
    k = ('scrim', top, strength)
    if k not in _cache:
        _cache[k] = make_scrim(top, strength)
    m = _cache[k]
    y0 = int(H * top)
    frame[y0:] = cv2.multiply(frame[y0:], m[y0:], scale=1 / 255)


def shade(frame, cx, cy, rx, ry, strength=0.6):
    """A soft dark pool behind a block of text."""
    k = ('shade', int(rx), int(ry), strength)
    if k not in _cache:
        yy, xx = np.mgrid[-ry:ry, -rx:rx].astype(np.float32)
        d = np.sqrt((xx / rx) ** 2 + (yy / ry) ** 2)
        m = 1 - strength * np.clip(1 - d, 0, 1) ** 1.5
        _cache[k] = cv2.merge([(m * 255).astype(np.uint8)] * 3)
    m = _cache[k]
    x0, y0 = int(cx - rx), int(cy - ry)
    x1, y1 = x0 + m.shape[1], y0 + m.shape[0]
    fx0, fy0, fx1, fy1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
    roi = frame[fy0:fy1, fx0:fx1]
    roi[:] = cv2.multiply(roi, m[fy0 - y0:fy1 - y0, fx0 - x0:fx1 - x0], scale=1 / 255)


def flash(frame, amount, color=(235, 246, 255)):
    if amount <= 0.004:
        return frame
    white = np.empty_like(frame)
    white[:] = color
    return cv2.addWeighted(frame, 1 - amount, white, amount, 0)


# ── fireworks (closed form: position from launch time, no state) ───────────────────────────────────
PALETTES = {
    'gold': [(155, 217, 243), (74, 162, 216), (210, 240, 255)],
    'rose': [(200, 180, 255), (120, 110, 255), (235, 225, 255)],
    'peacock': [(205, 225, 120), (150, 200, 40), (240, 250, 220)],
    'kumkum': [(70, 60, 235), (130, 120, 255), (225, 225, 255)],
    'white': [(245, 245, 255), (210, 230, 255), (255, 255, 255)],
}


class Burst:
    def __init__(self, t, x, y, palette='gold', n=150, speed=540, kind='peony', seed=0):
        rng = np.random.default_rng(seed)
        self.t, self.x, self.y, self.kind = t, x, y, kind
        self.launch = 0.62
        th = rng.uniform(0, 2 * np.pi, n)
        if kind == 'ring':
            sp = speed * rng.uniform(0.92, 1.0, n)
        else:
            sp = speed * np.cbrt(rng.uniform(0.25, 1.0, n))
        self.vx = np.cos(th) * sp
        self.vy = np.sin(th) * sp * 0.92 - 40
        cols = PALETTES[palette]
        self.col = np.array([cols[i % len(cols)] for i in rng.integers(0, len(cols), n)], np.float32)
        self.life = rng.uniform(1.4, 2.3, n) * (1.6 if kind == 'willow' else 1.0)
        self.tw = rng.uniform(0, 6.28, n)
        self.drag = 2.2 if kind != 'willow' else 1.5
        self.g = 230 if kind != 'willow' else 170

    def pos(self, a):
        k, g = self.drag, self.g
        e = np.exp(-k * a)
        px = self.x + self.vx * (1 - e) / k
        py = self.y + self.vy * (1 - e) / k + g * (a / k - (1 - e) / (k * k))
        return px, py


def draw_fireworks(frame, t, bursts):
    sparks = np.zeros_like(frame)  # sparks add light: dim ones never darken a photo
    glow = np.zeros((H // 4, W // 4, 3), np.uint8)
    for b in bursts:
        la = t - (b.t - b.launch)
        if la < 0:
            continue
        if la < b.launch:  # the rocket climbing to its burst point
            u = ease_out(la / b.launch, 2)
            sx, sy = b.x + (b.x - W / 2) * -0.08, H + 40
            x = sx + (b.x - sx) * u
            y = sy + (b.y - sy) * u
            x2 = sx + (b.x - sx) * max(0, u - 0.06)
            y2 = sy + (b.y - sy) * max(0, u - 0.06)
            cv2.line(sparks, (int(x2), int(y2)), (int(x), int(y)), (170, 220, 255), 3, cv2.LINE_AA)
            cv2.circle(glow, (int(x / 4), int(y / 4)), 3, (120, 180, 255), -1, cv2.LINE_AA)
            continue
        a = la - b.launch
        if a > b.life.max():
            continue
        if a < 0.1:  # the bloom of the burst
            r = int(30 + 300 * a)
            k = 1 - a / 0.1
            cv2.circle(glow, (int(b.x / 4), int(b.y / 4)), max(1, r // 4), (90 * k, 130 * k, 170 * k), -1, cv2.LINE_AA)
        x1, y1 = b.pos(a)
        x0, y0 = b.pos(max(0.0, a - (0.16 if b.kind != 'willow' else 0.34)))
        fade = np.clip(1 - a / b.life, 0, 1) ** 1.3
        hot = np.clip(1 - a / 0.35, 0, 1)
        tw = 0.75 + 0.25 * np.sin(b.tw + a * 38)
        br = fade * tw
        for i in np.nonzero(br > 0.03)[0]:
            c = b.col[i] * br[i] + (255 - b.col[i]) * hot * 0.6 * br[i]
            c = tuple(float(v) for v in np.clip(c, 0, 255))
            p0 = (int(x0[i]), int(y0[i]))
            p1 = (int(x1[i]), int(y1[i]))
            cv2.line(sparks, p0, p1, c, 2, cv2.LINE_AA)
            cv2.line(glow, (p0[0] // 4, p0[1] // 4), (p1[0] // 4, p1[1] // 4), tuple(v * 0.9 for v in c), 2, cv2.LINE_AA)
    cv2.add(frame, sparks, dst=frame)
    g = cv2.GaussianBlur(glow, (0, 0), 3.5)
    g = cv2.resize(g, (W, H), interpolation=cv2.INTER_LINEAR)
    cv2.add(frame, g, dst=frame)
    cv2.add(frame, cv2.resize(cv2.GaussianBlur(glow, (0, 0), 10), (W, H), interpolation=cv2.INTER_LINEAR), dst=frame)


def finale_bursts():
    k = ('bursts',)
    if k in _cache:
        return _cache[k]
    rng = np.random.default_rng(23)
    out = []
    pals = ['gold', 'rose', 'gold', 'white', 'peacock', 'kumkum', 'gold', 'rose']
    beats = [b for b in BEATS if DROP - 0.05 <= b <= DUR - 1.2]
    for i, b in enumerate([DROP] + beats):
        n = 2 if b in DOWN or b == DROP else 1
        for j in range(n):
            x = rng.uniform(W * 0.15, W * 0.85)
            y = rng.uniform(H * 0.12, H * 0.42)
            out.append(Burst(b, x, y, pals[(i + j) % len(pals)], n=int(rng.integers(120, 170)), speed=float(rng.uniform(460, 620)),
                             kind='ring' if (i + j) % 5 == 3 else 'peony', seed=int(rng.integers(1 << 30))))
    # the grand barrage for the end card
    for k2 in range(9):
        tb = 72.49 + k2 * 0.17
        out.append(Burst(tb, rng.uniform(W * 0.1, W * 0.9), rng.uniform(H * 0.1, H * 0.38), ['gold', 'rose', 'white'][k2 % 3], n=150,
                         speed=float(rng.uniform(520, 680)), kind='willow' if k2 % 3 == 0 else 'peony', seed=int(rng.integers(1 << 30))))
    _cache[k] = out
    return out


# ── captions ───────────────────────────────────────────────────────────────────────────────────────
def caption(frame, key, t, t_in, t_out, y_sub=H - 250):
    """Title + handwritten line, left-aligned at the bottom, over a soft scrim."""
    if t < t_in - 0.05 or t > t_out + 0.05:
        return
    scrim(frame)
    title = layer(f'cap-{key}-title')
    sub = layer(f'cap-{key}-sub')
    tw, th = title.size
    sw, sh = sub.size
    room = W - 78 - 56  # text width available (the layers carry 70 px of padding each side)
    ts = min(1.0, room / max(1, tw - 140))
    ss = min(1.0, room / max(1, sw - 140))
    out_k = clamp((t_out - t) / 0.3)
    for lay, sc, delay, y in ((title, ts, 0.0, y_sub - 98), (sub, ss, 0.22, y_sub)):
        u = ease_out((t - t_in - delay) / 0.5)
        if u <= 0:
            continue
        place(frame, lay, 78 - 70 * sc, y + (1 - u) * 26, scale=sc, opacity=u * out_k, anchor=(0.0, 0.5))


# ── the edit ───────────────────────────────────────────────────────────────────────────────────────
def shot_list():
    S = []
    add = lambda t0, kind, **kw: S.append(dict(t0=t0, kind=kind, **kw))
    add(0.0, 'black')
    add(0.97, 'open')
    add(5.04, 'live', cap=('laugh', 5.04, 7.6))
    add(7.73, 'cover', pid='giggle-1', z=(1.0, 1.07), cap=('giggle', 7.73, 10.3))
    add(9.09, 'cover', pid='giggle-2', z=(1.08, 1.01))
    add(10.43, 'cover', pid='diwali-2', z=(1.0, 1.07), cap=('diwali', 10.43, 13.0))
    add(11.78, 'card', card='card-diwali-1', bgp='diwali-1', tilt=-2.5)
    add(13.12, 'cover', pid='drinks-1', z=(1.08, 1.01), cap=('drinks', 13.12, 15.7))
    add(14.47, 'cover', pid='drinks-4', z=(1.0, 1.07))
    add(15.82, 'cover', pid='red-1', z=(1.07, 1.0), punch=True, cap=('red', 15.82, 18.4))
    add(16.50, 'cover', pid='red-2', z=(1.07, 1.0), punch=True)
    add(17.17, 'cover', pid='red-4', z=(1.07, 1.0), punch=True)
    add(17.85, 'cover', pid='red-3', z=(1.07, 1.0), punch=True)
    add(18.52, 'grid', cap=('flowers', 19.95, 21.1))
    add(21.21, 'card', card='card-lastyear-1', bgp='lastyear-1', tilt=2.0, cap=('lastyear', 21.5, 23.8))
    add(23.91, 'card', card='card-treats-2', bgp='treats-2', tilt=-2.0, cap=('treats', 24.1, 29.2))
    add(26.61, 'card', card='card-treats-3', bgp='treats-3', tilt=2.4)
    add(29.30, 'cover', pid='office-1', z=(1.0, 1.08), cap=('office', 29.5, 34.5))
    add(31.89, 'card', card='card-office-3', bgp='office-3', tilt=-1.8)
    add(34.59, 'card', card='card-keychain-1', bgp='keychain-1', tilt=2.6, cap=('keychain', 34.8, 37.2))
    add(37.28, 'cover', pid='invites-3', z=(1.08, 1.0), cap=('invites', 37.5, 42.6))
    add(39.98, 'card', card='card-invites-4', bgp='invites-4', tilt=-2.2)
    add(42.68, 'card', card='card-little-1', bgp='little-1', tilt=1.8, cap=('little', 42.9, 45.3))
    add(45.37, 'employee')
    add(50.77, 'wife')
    add(53.63, 'card', card='card-forever-2', bgp='forever-2', tilt=-1.5, cap=('forever', 53.85, 56.25))
    add(56.32, 'amma')
    add(64.41, 'cover', pid='flowers-6', z=(1.09, 1.0), punch=True, flash=0.5)
    add(65.07, 'cover', pid='red-2', z=(1.09, 1.0), punch=True, flash=0.5)
    add(65.75, 'cover', pid='giggle-2', z=(1.09, 1.0), punch=True, flash=0.5, blackout=True)
    add(DROP, 'drop')
    half = [69.8 + i * (72.49 - 69.8) / 8 for i in range(8)]
    for i, (tt, pid) in enumerate(zip(half, ['flowers-5', 'red-1', 'giggle-1', 'diwali-2', 'drinks-2', 'invites-5', 'flowers-8', 'forever-1'])):
        add(tt, 'cover', pid=pid, z=(1.1, 1.02), punch=True, flash=0.35 if i % 2 == 0 else 0.2, fireworks=True)
    add(72.49, 'end')
    for i, s in enumerate(S):
        s['t1'] = S[i + 1]['t0'] if i + 1 < len(S) else DUR + 0.1
    return S


SHOTS = None


def render_frame(t):
    global SHOTS
    if SHOTS is None:
        SHOTS = shot_list()
    sh = next(s for s in reversed(SHOTS) if t >= s['t0'] - 1e-6)
    t0, t1 = sh['t0'], sh['t1']
    lt = t - t0
    u = clamp(lt / max(0.01, t1 - t0))
    k = sh['kind']
    frame = None

    if k == 'black':
        frame = np.zeros((H, W, 3), np.uint8)
        g = ease_in_out((t - 0.3) / 0.67) * 0.5
        if g > 0:
            yy, xx = np.ogrid[0:H // 4, 0:W // 4]
            d = np.sqrt((xx - W / 8) ** 2 + (yy - H / 8) ** 2) / (W / 4)
            m = np.clip(1 - d, 0, 1) ** 2 * g
            small = (np.dstack([m * 80, m * 160, m * 230])).astype(np.uint8)
            frame = cv2.resize(small, (W, H), interpolation=cv2.INTER_LINEAR)

    elif k == 'open':
        frame = drift_bg(blurred_bg('flowers-1', dim=0.36, sigma=22), u, 1.0, 1.08)
        a = t - 0.97
        s = 1.0 + 0.55 * (1 - ease_out(a / 0.42, 4))
        place(frame, layer('open-name'), W / 2, H * 0.44, scale=s * 0.98, opacity=ease_out(a / 0.12))
        b = t - 2.33
        if b > 0:
            place(frame, layer('open-sub'), W / 2, H * 0.44 + 168 + (1 - ease_out(b / 0.7)) * 24, opacity=ease_out(b / 0.7))
        frame = flash(frame, 0.55 * clamp(1 - a / 0.3))

    elif k == 'cover':
        z0, z1 = sh.get('z', (1.0, 1.07))
        uu = u
        if sh.get('punch'):
            uu = ease_out(lt / 0.5, 3)
        frame = kenburns(sh['pid'], uu, z0, z1)
        if sh.get('fireworks'):
            pass

    elif k in ('card', 'live'):
        bgp = sh.get('bgp', 'laugh-1')
        frame = drift_bg(blurred_bg(bgp, dim=0.4, sigma=26), u, 1.0, 1.07)
        lay = live_card(lt) if k == 'live' else layer(sh['card'])
        cw, ch = lay.size
        target_w = 900 if cw > 1000 else 860
        sc = min(target_w / cw, (H * 0.62) / ch) * (1.0 + 0.035 * u)
        enter = ease_out(lt / 0.42, 3)
        tilt = sh.get('tilt', -2.0)
        ang = tilt + (1 - enter) * tilt * 1.6 + math.sin(lt * 0.9) * 0.35
        place(frame, lay, W / 2, H * 0.43 + (1 - enter) * 40, scale=sc * (1.08 - 0.08 * enter), angle=ang, opacity=clamp(lt / 0.12))

    elif k == 'grid':
        frame = drift_bg(blurred_bg('night-purple', dim=0.5, sigma=8, is_bg=True), u, 1.0, 1.04)
        m, gap = 30, 18
        cw = (W - 2 * m - 2 * gap) // 3
        chh = int(cw / 0.7)
        top = 70
        for i in range(9):
            pt = 18.52 + i * 0.2985
            a = t - pt
            if a < 0:
                continue
            key = ('cell', i, cw, chh)
            if key not in _cache:
                pid = f'flowers-{i + 1}'
                img = photo(pid)
                hh, ww = img.shape[:2]
                s = max(cw / ww, chh / hh)
                r = cv2.resize(img, (int(ww * s + 1), int(hh * s + 1)), interpolation=cv2.INTER_AREA)
                fx, fy = META[pid]['focal']
                x0 = int(min(max(fx * r.shape[1] - cw / 2, 0), r.shape[1] - cw))
                y0 = int(min(max(fy * r.shape[0] - chh * 0.42, 0), r.shape[0] - chh))
                cell = r[y0:y0 + chh, x0:x0 + cw]
                bgra = cv2.cvtColor(cell, cv2.COLOR_BGR2BGRA)
                _cache[key] = Layer(bgra, base_scale=1.0)
            row, col = divmod(i, 3)
            cx = m + col * (cw + gap) + cw / 2
            cy = top + row * (chh + gap) + chh / 2
            sc = 0.55 + 0.45 * back_out(a / 0.3, 2.2)
            place(frame, _cache[key], cx, cy, scale=sc, opacity=clamp(a / 0.1))
            fl = clamp(1 - a / 0.22) * 0.6
            if fl > 0.01:
                ww2, hh2 = int(cw * sc), int(chh * sc)
                x0, y0 = int(cx - ww2 / 2), int(cy - hh2 / 2)
                roi = frame[max(0, y0):y0 + hh2, max(0, x0):x0 + ww2]
                roi[:] = cv2.addWeighted(roi, 1 - fl, np.full_like(roi, 255), fl, 0)

    elif k == 'employee':
        frame = drift_bg(blurred_bg('office-1', dim=0.34, sigma=26), u, 1.0, 1.06)
        lay = layer('card-office-2')
        cw, ch = lay.size
        enter = ease_out(lt / 0.5, 3)
        place(frame, lay, W / 2, H * 0.33 + (1 - enter) * 40, scale=min(860 / cw, H * 0.5 / ch) * (1.06 - 0.06 * enter), angle=-2.5 + math.sin(lt * 0.8) * 0.4, opacity=clamp(lt / 0.15))
        kinetic(frame, t, [('emp-word', 45.37, H * 0.70, 'slam'), ('emp-of', 46.05, H * 0.78, 'rise'), ('emp-sub', 47.4, H * 0.845, 'rise')])

    elif k == 'wife':
        frame = kenburns('forever-1', u, 1.0, 1.08)
        scrim(frame, top=0.5, strength=0.93)
        shade(frame, W / 2, H * 0.8, 620, 300, 0.62)
        kinetic(frame, t, [('wife-word', 50.77, H * 0.735, 'slam'), ('wife-of', 51.44, H * 0.815, 'rise'), ('wife-sub', 52.78, H * 0.868, 'rise')])

    elif k == 'amma':
        frame = drift_bg(blurred_bg('pink-bokeh', dim=0.5, sigma=0, is_bg=True), u, 1.0, 1.1)
        # a slow heartbeat in the light
        hb = (t - 56.32) * 1.15
        pulse = math.exp(-((hb % 1) * 9)) + 0.6 * math.exp(-(((hb - 0.28) % 1) * 9))
        frame = cv2.convertScaleAbs(frame, alpha=1.0 + 0.07 * pulse)
        a = t - 56.32
        if a > 0:
            s = 0.92 + 0.08 * ease_out(a / 1.4)
            place(frame, layer('amma-ta'), W / 2, H * 0.42, scale=s * (1 + 0.012 * pulse), opacity=ease_out(a / 1.4))
        kinetic(frame, t, [('amma-en', 57.67, H * 0.535, 'rise'), ('amma-sub', 59.01, H * 0.60, 'rise')])
        lb = t - 59.01
        if lb > 0:  # "loading, with love"
            frac = 0.92 * ease_in_out(lb / 5.2)
            x0, x1, y = int(W * 0.26), int(W * 0.74), int(H * 0.655)
            cv2.line(frame, (x0, y), (x1, y), (60, 70, 90), 4, cv2.LINE_AA)
            cv2.line(frame, (x0, y), (int(x0 + (x1 - x0) * frac), y), (110, 200, 245), 4, cv2.LINE_AA)
        frame = flash(frame, 0.0)

    elif k == 'drop':
        frame = drift_bg(blurred_bg('palms-up', dim=0.55, sigma=0, is_bg=True), clamp((t - DROP) / 6.3), 1.0, 1.05)
        draw_fireworks(frame, t, finale_bursts())
        a = t - DROP
        s = 1.0 + 1.2 * (1 - ease_out(a / 0.32, 4))
        place(frame, layer('hb-happy'), W / 2, H * 0.55, scale=s, opacity=ease_out(a / 0.1))
        b = t - 67.11
        if b > 0:
            s2 = 1.0 + 1.4 * (1 - ease_out(b / 0.34, 4))
            place(frame, layer('hb-name'), W / 2, H * 0.64, scale=s2, opacity=ease_out(b / 0.1))
        frame = flash(frame, 0.6 * clamp(1 - a / 0.3) + 0.35 * clamp(1 - max(0, b) / 0.28) * (b > 0))
        shake = max(clamp(1 - a / 0.4), clamp(1 - b / 0.4) if b > 0 else 0)
        if shake > 0.02:
            dx, dy = math.sin(t * 91) * 14 * shake, math.cos(t * 77) * 12 * shake
            frame = cv2.warpAffine(frame, np.float32([[1, 0, dx], [0, 1, dy]]), (W, H), borderMode=cv2.BORDER_REFLECT)

    elif k == 'end':
        frame = drift_bg(blurred_bg('palms-up', dim=0.5, sigma=0, is_bg=True), clamp((t - 72.49) / 4), 1.05, 1.1)
        draw_fireworks(frame, t, finale_bursts())
        kinetic(frame, t, [('end-happy', 72.49, H * 0.53, 'rise'), ('end-name', 73.18, H * 0.615, 'slamsoft'), ('end-date', 73.84, H * 0.695, 'rise')])
        out = clamp((t - (DUR - 0.95)) / 0.9)
        if out > 0:
            frame = cv2.convertScaleAbs(frame, alpha=1 - ease_in_out(out))

    # fireworks keep going faintly under the fast montage after the drop
    if sh.get('fireworks'):
        draw_fireworks(frame, t, finale_bursts())

    if k != 'drop' and k != 'end':
        cap = sh.get('cap')
        if cap:
            caption(frame, cap[0], t, cap[1], cap[2])
        else:
            prev = [s for s in SHOTS if s['t0'] < t0 and s.get('cap') and s['cap'][2] > t0]
            if prev:
                c = prev[-1]['cap']
                caption(frame, c[0], t, c[1], c[2])

    # cut accents: punch flashes on beats where asked
    fl = sh.get('flash', 0)
    if fl:
        frame = flash(frame, fl * clamp(1 - lt / 0.12))
    if sh.get('blackout'):
        frame = cv2.convertScaleAbs(frame, alpha=1 - clamp((t - (DROP - 0.16)) / 0.14))
    return finish(frame, t)


def kinetic(frame, t, items):
    for name, t_in, y, mode in items:
        a = t - t_in
        if a < 0:
            continue
        lay = layer(name)
        if mode == 'slam':
            s = 1.0 + 1.1 * (1 - ease_out(a / 0.34, 4))
            place(frame, lay, W / 2, y, scale=s, opacity=ease_out(a / 0.1))
        elif mode == 'slamsoft':
            s = 1.0 + 0.35 * (1 - ease_out(a / 0.5, 3))
            place(frame, lay, W / 2, y, scale=s, opacity=ease_out(a / 0.25))
        else:
            u = ease_out(a / 0.6)
            place(frame, lay, W / 2, y + (1 - u) * 22, opacity=u)


# ── the second film: Kalla Nikkiriye, its own little edit after Gira Gira has ended ─────────────────
# Gira Gira plays exactly as it was cut (same sync), with a soft fade in and out. A breath of black, then this
# edit fades in on Kalla Nikkiriye: her newest photos, one line of a small poem on each phrase of the song,
# crystal glints on the hits, a sweep of light on every cut, and a pull back into a wall of the whole year.
KALLA_FILE = ROOT / 'public' / 'audio' / 'tracks' / 'kalla.mp3'
GIRA_FILE = ROOT / 'film-build' / 'gira-gira-film.mp3'   # npm run assets music writes it
KALLA_DUR = 16.58                    # the clip Ravi sent
G_FRAMES = int(round(DUR * FPS))     # the Gira Gira edit, frame for frame as before
G_END = G_FRAMES / FPS
GAP = 1.2                            # black and silence between the two films
E_END = 19.1                         # song time when the picture has faded out (the song is silent by 16.58)
E_LEN = GAP + 19.4                   # length of the second film on its own clock
E_FRAMES = int(round(E_LEN * FPS))
E_SHOTS = [  # song time, photo ('wall' = the pull back), line, line time
    (0.0, 'campus-1', 'e-one', 0.63),
    (2.11, 'yes-1', 'e-little', 2.38),
    (4.11, 'aviary-1', 'e-birds', 4.38),
    (6.10, 'desk-1', 'e-desk', 6.37),
    (8.09, 'toy-1', 'e-heart', 8.36),
    (10.11, 'beach-1', 'e-sea', 10.38),
    (12.11, 'yes-3', 'e-garlands', 12.38),
    (14.12, 'wall', 'e-you', 14.62),
]
E_GLINTS = [0.63, 2.11, 4.11, 4.62, 6.10, 8.09, 10.11, 12.11, 12.62, 14.12]
E_XF = 0.32
WALL_ZOOM = (14.3, 15.5)   # then the whole wall holds for about three seconds
# 7 x 7 prints; the centre one (index 24) is where the last shot starts
WALL = [
    'aviary-3', 'red-1', 'campus-2', 'toy-3', 'laugh-1', 'desk-2', 'yellow-1',
    'giggle-1', 'beach-3', 'pink-2', 'flowers-2', 'aviary-5', 'invites-6', 'campus-4',
    'treats-4', 'toy-2', 'yes-1', 'beach-1', 'aviary-1', 'forever-2', 'diwali-1',
    'lastyear-1', 'campus-1', 'desk-1', 'yes-2', 'toy-1', 'pink-1', 'kids-1',
    'drinks-1', 'aviary-2', 'flowers-1', 'yes-3', 'beach-2', 'red-5', 'little-1',
    'campus-3', 'keychain-2', 'aviary-4', 'forever-1', 'toy-4', 'office-3', 'treats-6',
    'invites-4', 'aviary-6', 'laugh-3', 'desk-3', 'toy-5', 'campus-5', 'treats-1',
]
TILE_W, TILE_H, GUT = 540, 960, 16


def k_lines(frame, t, lines, y0, gap=118):
    for i, (name, t_in) in enumerate(lines):
        a = t - t_in
        if a < 0:
            continue
        u = ease_out(a / 0.95)
        place(frame, layer(name), W / 2, y0 + i * gap + (1 - u) * 20, opacity=u)


def tile_crop(img, focal, tw, th):
    """Cover-crop a photo to tw x th around its focal point."""
    h, w = img.shape[:2]
    s = max(tw / w, th / h)
    cw, ch = tw / s, th / s
    cx = min(max(focal[0] * w, cw / 2), w - cw / 2)
    cy = min(max(focal[1] * h, ch / 2), h - ch / 2)
    x0, y0 = int(round(cx - cw / 2)), int(round(cy - ch / 2))
    crop = img[y0:y0 + max(1, int(round(ch))), x0:x0 + max(1, int(round(cw)))]
    return cv2.resize(crop, (tw, th), interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC)


def wall_layers():
    """The wall of prints, plus a sharp full-size copy of the centre print so the pull back starts crisp."""
    k = ('wall',)
    if k not in _cache:
        cols = rows = 7
        mw, mh = cols * TILE_W + (cols + 1) * GUT, rows * TILE_H + (rows + 1) * GUT
        m = np.zeros((mh, mw, 4), np.uint8)
        m[:, :, :3] = (16, 12, 18)
        m[:, :, 3] = 255
        for i, pid in enumerate(WALL):
            r, c = divmod(i, cols)
            x, y = GUT + c * (TILE_W + GUT), GUT + r * (TILE_H + GUT)
            m[y:y + TILE_H, x:x + TILE_W, :3] = tile_crop(photo(pid), META[pid]['focal'], TILE_W, TILE_H)
        mid = WALL[len(WALL) // 2]
        centre = tile_crop(photo(mid), META[mid]['focal'], W, H)
        cb = np.dstack([centre, np.full((H, W), 255, np.uint8)])
        _cache[k] = (Layer(m, base_scale=1.0), Layer(cb, base_scale=TILE_W / W), (mw, mh))
    return _cache[k]


def wall_scale(s):
    """Output pixels per wall pixel: 2 = the centre print fills the frame."""
    _, _, (mw, mh) = wall_layers()
    end = H / mh
    z0, z1 = WALL_ZOOM
    if s < z0:
        return 2.0 * (1 + 0.04 * (1 - clamp((s - E_SHOTS[-1][0]) / (z0 - E_SHOTS[-1][0]))))
    u = ease_in_out(clamp((s - z0) / (z1 - z0)))
    return math.exp(math.log(2.0) + (math.log(end) - math.log(2.0)) * u)


def wall_frame(s):
    mos, mid, _ = wall_layers()
    frame = np.zeros((H, W, 3), np.uint8)
    frame[:] = (16, 12, 18)
    sc = wall_scale(s)
    place(frame, mos, W / 2, H / 2, scale=sc)
    place(frame, mid, W / 2, H / 2, scale=sc)
    return frame


def e_shot_frame(i, s):
    """Shot i of the second film at song time s (shots render past their end so cuts can dissolve)."""
    t0, pid, line, t_line = E_SHOTS[i]
    t1 = E_SHOTS[i + 1][0] if i + 1 < len(E_SHOTS) else E_END
    u = clamp((s - t0) / max(0.01, t1 - t0))
    if pid == 'wall':
        frame = wall_frame(s)
        scrim(frame, top=0.62, strength=0.8)
    else:
        frame = kenburns(pid, u, 1.0, 1.07)
        scrim(frame, top=0.58, strength=0.9)
    if pid == 'wall':  # a busy wall needs a deeper pool behind the last line
        shade(frame, W / 2, H * 0.84, 640, 210, 0.78)
    else:
        shade(frame, W / 2, H * 0.84, 560, 170, 0.55)
    k_lines(frame, s, [(line, t_line)], H * 0.84)
    return frame


def star_sprite():
    k = ('star',)
    if k not in _cache:
        r = 90
        yy, xx = np.mgrid[-r:r + 1, -r:r + 1].astype(np.float32)
        d = np.sqrt(xx ** 2 + yy ** 2)
        core = np.exp(-(d / 6.5) ** 2) + 0.35 * np.exp(-(d / 20.0) ** 2)
        cross = np.exp(-(yy / 1.5) ** 2) * np.exp(-np.abs(xx) / (r * 0.36)) + np.exp(-(xx / 1.5) ** 2) * np.exp(-np.abs(yy) / (r * 0.36))
        a, b = (xx + yy) / math.sqrt(2), (xx - yy) / math.sqrt(2)
        diag = 0.4 * (np.exp(-(a / 1.1) ** 2) * np.exp(-np.abs(b) / (r * 0.16)) + np.exp(-(b / 1.1) ** 2) * np.exp(-np.abs(a) / (r * 0.16)))
        s = np.clip(core + cross + diag, 0, 1)
        _cache[k] = np.clip(np.dstack([s * 238, s * 247, s * 255]), 0, 255).astype(np.uint8)
    return _cache[k]


def shot_at(s):
    return max(i for i, sh in enumerate(E_SHOTS) if sh[0] <= s + 1e-6)


def glint_points(gi):
    """Where glint gi sparkles: the brightest spots of the shot at the moment it lands (above the text)."""
    k = ('gpts', gi)
    if k not in _cache:
        tg = E_GLINTS[gi]
        base = e_shot_frame(shot_at(tg), tg)
        small = cv2.cvtColor(cv2.resize(base, (W // 12, H // 12), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
        small[int(H * 0.7) // 12:] = 0
        # sparkle where a highlight stands out from its surroundings (not in a flat bright sky)
        local = cv2.subtract(small, cv2.GaussianBlur(small, (0, 0), 4))
        score = cv2.addWeighted(local, 2.0, small, 0.35, 0)
        dil = cv2.dilate(score, np.ones((9, 9), np.uint8))
        peaks = np.argwhere((score == dil) & (small > 110) & (local > 12))
        pts = []
        if len(peaks):
            vals = score[peaks[:, 0], peaks[:, 1]]
            order = np.argsort(-vals)[:10]
            rng = np.random.default_rng(gi + 7)
            pick = rng.choice(order, size=min(3 if gi % 2 else 5, len(order)), replace=False)
            pts = [((peaks[i][1] + 0.5) * 12, (peaks[i][0] + 0.5) * 12) for i in pick]
        _cache[k] = pts
    return _cache[k]


def glints(frame, s):
    spr = star_sprite()
    sh, sw = spr.shape[:2]
    for gi, tg in enumerate(E_GLINTS):
        a = s - tg
        if a < 0 or a > 1.1:
            continue
        env = math.sin(math.pi * clamp(a / 1.1)) ** 1.4
        for j, (x, y) in enumerate(glint_points(gi)):
            sc = (0.35 + 0.75 * env) * (0.7 + 0.55 * ((j * 37 + gi * 11) % 7) / 7)
            ang = (a * 36 + j * 23) % 90
            M = cv2.getRotationMatrix2D((sw / 2, sh / 2), ang, sc)
            half = int(sw * sc * 0.75) + 2
            x0, y0 = int(x - half), int(y - half)
            x1, y1 = min(W, x0 + 2 * half), min(H, y0 + 2 * half)
            x0c, y0c = max(0, x0), max(0, y0)
            if x1 <= x0c or y1 <= y0c:
                continue
            M[0, 2] += x - sw / 2 - x0c
            M[1, 2] += y - sh / 2 - y0c
            star = cv2.warpAffine(spr, M, (x1 - x0c, y1 - y0c), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0))
            roi = frame[y0c:y1, x0c:x1]
            roi[:] = cv2.add(roi, cv2.convertScaleAbs(star, alpha=env))
    return frame


def shine(frame, s):
    """A sweep of light across the frame on every cut, like light catching a glass."""
    for t0, _, _, _ in E_SHOTS[1:]:
        a = s - (t0 - 0.12)
        if a < 0 or a > 0.62:
            continue
        k = ('shinegrid',)
        if k not in _cache:
            yy, xx = np.mgrid[0:H // 4, 0:W // 4].astype(np.float32)
            _cache[k] = xx * 4 * math.cos(math.radians(24)) + yy * 4 * math.sin(math.radians(24))
        proj = _cache[k]
        span = W * math.cos(math.radians(24)) + H * math.sin(math.radians(24))
        c = -0.15 * span + ease_in_out(a / 0.62) * 1.3 * span
        m = np.exp(-((proj - c) / 110.0) ** 2) * 0.5 * math.sin(math.pi * clamp(a / 0.62))
        m = cv2.resize(m.astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR)
        frame = cv2.add(frame, (m[:, :, None] * np.array([228, 242, 255], np.float32)).astype(np.uint8))
    return frame


def bloom(frame, k=0.5):
    small = cv2.resize(frame, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    hi = cv2.GaussianBlur(cv2.subtract(small, np.full_like(small, 150)), (0, 0), 6)
    return cv2.addWeighted(frame, 1.0, cv2.resize(hi, (W, H), interpolation=cv2.INTER_LINEAR), k, 0)


def render_encore(k):
    """The second film at time k on its own clock (song time is k - GAP)."""
    s = k - GAP
    if s < 0 or s >= E_END:
        return np.zeros((H, W, 3), np.uint8)
    idx = shot_at(s)
    frame = e_shot_frame(idx, s)
    lt = s - E_SHOTS[idx][0]
    if idx >= 1 and lt < E_XF:  # dissolve from the shot before
        prev = e_shot_frame(idx - 1, s)
        frame = cv2.addWeighted(prev, 1 - ease_in_out(lt / E_XF), frame, ease_in_out(lt / E_XF), 0)
    frame = bloom(frame, 0.3 if E_SHOTS[idx][1] == 'wall' else 0.5)
    frame = glints(frame, s)
    frame = shine(frame, s)
    # up from black with the song, down to black as it fades away
    fade = ease_in_out(clamp(s / 0.63)) * (1 - ease_in_out(clamp((s - 18.3) / (E_END - 18.3))))
    if fade < 1:
        frame = cv2.convertScaleAbs(frame, alpha=fade)
    return finish(frame, -100.0)


def render_index(i):
    """Frame i of the whole film: the Gira Gira edit, then the second film."""
    return render_frame(i / FPS) if i < G_FRAMES else render_encore((i - G_FRAMES) / FPS)


# ── output ─────────────────────────────────────────────────────────────────────────────────────────
def stills(times):
    """Look at a few frames. Times on the film's clock; 'e3.5' means 3.5 s into Kalla Nikkiriye (song time)."""
    out = BUILD / 'stills'
    out.mkdir(parents=True, exist_ok=True)
    for t in times:
        if t.startswith('e'):
            f, name = render_encore(float(t[1:]) + GAP), f'e{float(t[1:]):05.2f}'
        else:
            f, name = render_index(int(round(float(t) * FPS))), f'{float(t):06.2f}'
        cv2.imwrite(str(out / f'{name}.jpg'), f, [cv2.IMWRITE_JPEG_QUALITY, 92])
        print('still', name)


# Gira Gira in the same pieces as before (gira-N.mp4), the second film in two more
PIECES = [('gira', j, a, b) for j, (a, b) in enumerate(zip([0.0, 5.04, 18.52, 23.91, 45.37, DROP], [5.04, 18.52, 23.91, 45.37, DROP, G_END]))]
PIECES += [('encore', 0, 0.0, 9.1), ('encore', 1, 9.1, E_LEN)]


def piece_path(kind, j):
    return BUILD / f'{kind}-{j}.mp4'


def render_piece(kind, j, t0, t1, crf, preset):
    off, n = (0, G_FRAMES) if kind == 'gira' else (G_FRAMES, E_FRAMES)
    a = int(math.ceil(t0 * FPS - 1e-6))
    b = min(n, int(math.ceil(t1 * FPS - 1e-6)))
    dst = piece_path(kind, j)
    tmp = BUILD / f'{kind}-{j}.tmp.mp4'
    cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
           '-c:v', 'libx264', '-preset', preset, '-crf', str(crf), '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-tune', 'film',
           '-x264-params', 'keyint=60:min-keyint=30', str(tmp)]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for fi in range(a, b):
        p.stdin.write(render_index(off + fi).tobytes())
    p.stdin.close()
    if p.wait() == 0:
        tmp.replace(dst)
    else:
        raise SystemExit(f'{kind} piece {j} failed')
    print(kind, 'piece', j, 'frames', a, b, flush=True)


def film(crf=18, preset='medium', redo=('encore',)):
    """Render the pieces asked for (and any that are missing), then join them and lay the two songs under them."""
    BUILD.mkdir(exist_ok=True)
    for kind, j, t0, t1 in PIECES:
        if kind in redo or not piece_path(kind, j).exists():
            render_piece(kind, j, t0, t1, crf, preset)
    lst = BUILD / 'pieces.txt'
    lst.write_text(''.join(f"file '{piece_path(kind, j)}'\n" for kind, j, _, _ in PIECES))
    silent = BUILD / 'film-silent.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst), '-c', 'copy', str(silent)], check=True)
    outdir = ROOT / 'public' / 'film'
    outdir.mkdir(parents=True, exist_ok=True)
    final = outdir / 'birthday-film.mp4'
    tmp = outdir / 'birthday-film.tmp.mp4'
    # Gira Gira fades in to its first hit and out over its last bars; Kalla Nikkiriye fades in after the gap
    ms = int(round((G_END + GAP) * 1000))
    # a slow 2.5 s rise at the start, and the whole film about 4 dB quieter than before (≈ -16.5 LUFS,
    # the same level as the songs in the site), so pressing play never startles
    mix = (f'[1:a]afade=t=in:st=0:d=2.5:curve=qsin,afade=t=out:st={G_END - 3.0:.2f}:d=3.0[g];'
           f'[2:a]volume=2dB,afade=t=in:st=0:d=2.0:curve=qsin,afade=t=out:st={KALLA_DUR - 2.4:.2f}:d=2.4,adelay={ms}|{ms}[k];'
           f'[g][k]amix=inputs=2:normalize=0:duration=longest,volume=-4dB,apad[a]')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(silent), '-i', str(GIRA_FILE), '-i', str(KALLA_FILE),
                    '-filter_complex', mix, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', str(tmp)], check=True)
    tmp.replace(final)
    # a lighter copy that plays in the page (preloaded on the front page; the full-quality one is what she saves)
    web = outdir / 'birthday-film-web.mp4'
    wtmp = outdir / 'birthday-film-web.tmp.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(final), '-vf', 'scale=720:1280:flags=lanczos', '-c:v', 'libx264', '-preset', 'medium',
                    '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', str(wtmp)], check=True)
    wtmp.replace(web)
    poster = outdir / 'birthday-film-poster.jpg'
    cv2.imwrite(str(poster), render_frame(73.9), [cv2.IMWRITE_JPEG_QUALITY, 88])
    print('film', final)


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'film'
    if cmd == 'mux':  # only redo the soundtrack, web copy and poster from the rendered pieces
        film(redo=())
    elif cmd == 'stills':
        stills(sys.argv[2:])
    elif cmd == 'all':  # every piece, Gira Gira included (about 10 minutes)
        film(redo=('gira', 'encore'))
    else:  # the second film's pieces (Gira Gira's are reused when they exist)
        film()
