"""Halftone comic look: flat SVG figures in, inked cut-outs with a colored rim and printed dots out.

Units as in woodcut.py: feet at (0, 0), up is negative, a person is about 100 tall.
"""
import base64, re
from woodcut import *
from scipy.ndimage import distance_transform_edt

INKK, YEL, PINK, PAPER, BLUE, DEAD, NIGHT = '#0b0b12', '#ffd21f', '#ff2f6d', '#fbf6e6', '#4f86ff', '#a8b4d8', '#1c1c3c'
FONT = os.path.join(HERE, '../../src/theme/worlds/fare/fonts/bangers-latin-400-normal.woff2')

def rgb(c): return np.array([int(c[i:i+2], 16) for i in (1, 3, 5)], float) / 255
def flat(s, c): return re.sub(r'(fill|stroke)="(?!none)[^"]*"', lambda m: f'{m[1]}="{c}"', s)
def font_face():
    with open(FONT, 'rb') as f: data = base64.b64encode(f.read()).decode()
    return f"<style>@font-face{{font-family:Bangers;src:url(data:font/woff2;base64,{data})}}</style>"
def text(s, x, y, size, c, x_=''): return f'<text x="{x}" y="{y}" font-family="Bangers" font-size="{size}" text-anchor="middle" fill="{c}" {x_}>{s}</text>'

def finish(a, k, rim, w=2.6, dots=True):
    """Rim light all round but strongest from the upper left, a black edge outside it, dots in the shade."""
    H, W = a.shape[:2]
    Y, X = np.mgrid[0:H, 0:W] / k
    al = a[..., 3]
    o = a[..., :3].copy()
    solid = al > .5
    if dots and solid.any():
        xs = X[solid]; ys = Y[solid]
        shade = np.clip(((X - xs.min()) / max(1, np.ptp(xs)) * .55 + (Y - ys.min()) / max(1, np.ptp(ys)) * .6 - .42) * 1.5, 0, 1)
        u, v = (X + Y) / 3.1, (X - Y) / 3.1
        d = np.hypot(u - np.round(u), v - np.round(v))
        m = np.clip((shade * .62 - d) * 3.1 * k + .5, 0, 1)
        light = (o.max(2) > .4)[..., None]
        o = np.where(light, o * (1 - m[..., None] * .34 * np.array([1, .95, .6])), o)
    out, alpha = o * al[..., None], al.copy()
    def under(color, cover):
        nonlocal out, alpha
        add = np.clip(cover - alpha, 0, 1)
        out = out + rgb(color) * add[..., None]
        alpha = alpha + add
    if rim:
        dist = distance_transform_edt(np.roll(al, (-round(.7*k), -round(1.3*k)), (0, 1)) < .5) / k
        under(rim, np.clip((w - dist) * k + .5, 0, 1))
    dist = distance_transform_edt(alpha < .5) / k
    under(INKK, np.clip((1.9 - dist) * k + .5, 0, 1))
    return np.dstack([np.clip(out / np.maximum(alpha, 1e-3)[..., None], 0, 1), alpha])

def night(a, k, lamps, rain=True):
    """Colored light printed as dots over the dark parts of a scene, then rain and paper."""
    a = a[..., :3]
    H, W = a.shape[:2]
    Y, X = np.mgrid[0:H, 0:W] / k
    o = a.copy()
    mean = a.mean(2)
    ground = (a[..., 2] >= a[..., 0]) & (mean > .055) & (mean < .42) & (a[..., 2] > a[..., 1] * 1.25)
    for c, x, y, reach, power, angle, size in lamps:
        u, v = (X*math.cos(angle) + Y*math.sin(angle)) / size, (-X*math.sin(angle) + Y*math.cos(angle)) / size
        light = np.clip(1 - np.hypot(X - x, (Y - y) * 1.45) / reach, 0, 1) ** .8 * power
        d = np.hypot(u - np.round(u), v - np.round(v))
        m = (np.clip((light * .74 - d) * size * k + .5, 0, 1) * ground)[..., None]
        o = o * (1 - m) + rgb(c) * m
    if rain:
        from PIL import ImageDraw
        r = np.random.default_rng(2)
        q = Image.new('L', (W, H)); d = ImageDraw.Draw(q)
        for _ in range(170):
            x, y, n = r.random()*W, r.random()*H, r.uniform(18, 60)*k
            d.line((x, y, x - n*.3, y + n), fill=int(r.uniform(60, 150)), width=max(1, int(1.1*k)))
        o = o + (np.asarray(q) / 255.)[..., None] * rgb('#aebcff') * .5
    return np.clip(o * (.95 + .08 * noise(H, W, 3*k, 1, 2)[..., None]), 0, 1)
