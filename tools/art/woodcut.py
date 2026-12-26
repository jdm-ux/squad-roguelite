"""Woodcut look: flat SVG figures in, carved black, bone and red prints out.

Figures are drawn in "art units": feet at (0, 0), up is negative, a person is about 100 tall.
Gray turns into engraved lines, pure red becomes the one red of the print.
"""
import math, os, subprocess, tempfile
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom

HERE = os.path.dirname(os.path.abspath(__file__))
WHITE, BLACK, RED = '#ffffff', '#000000', '#ff0000'
BONE, INK, BLOOD = (0xe9, 0xdc, 0xc0), (0x14, 0x10, 0x0f), (0xc4, 0x30, 0x1f)


# ---------------------------------------------------------------- SVG pieces

def smooth(p, close=False):
    n = len(p)
    at = (lambda i: p[i % n]) if close else (lambda i: p[max(0, min(n - 1, i))])
    d = f'M{p[0][0]:.1f} {p[0][1]:.1f}'
    for i in range(n if close else n - 1):
        a, b, c, e = at(i - 1), at(i), at(i + 1), at(i + 2)
        d += (f'C{b[0]+(c[0]-a[0])/6:.1f} {b[1]+(c[1]-a[1])/6:.1f} {c[0]-(e[0]-b[0])/6:.1f} {c[1]-(e[1]-b[1])/6:.1f} {c[0]:.1f} {c[1]:.1f}')
    return d + ('Z' if close else '')

def edge(color=BLACK, w=2.4): return f'stroke="{color}" stroke-width="{w}" stroke-linejoin="round"'
def blob(p, f, x=''): return f'<path d="{smooth(p, True)}" fill="{f}" {x}/>'
def poly(p, f, x=''): return '<polygon points="' + ' '.join(f'{a:.1f},{b:.1f}' for a, b in p) + f'" fill="{f}" {x}/>'
def curve(p, w, c): return f'<path d="{smooth(p)}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
def line(p, w, c):
    d = 'M' + 'L'.join(f'{a:.1f} {b:.1f}' for a, b in p)
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
def dot(x, y, r, f, x_='', ry=None): return f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{ry or r}" fill="{f}" {x_}/>'
def put(c, x, y, s=1.0, flip=False, rot=0.0): return f'<g transform="translate({x} {y}) scale({-s if flip else s} {s}) rotate({rot})">{c}</g>'


def rasterize(svg_body, w, h, k):
    """SVG to an RGBA array, with the browser as the renderer."""
    with tempfile.TemporaryDirectory() as tmp:
        src, out = os.path.join(tmp, 'a.svg'), os.path.join(tmp, 'a.png')
        with open(src, 'w') as f:
            f.write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{svg_body}</svg>')
        subprocess.run(['node', os.path.join(HERE, 'rasterize.cjs'), src, out, str(k)], check=True)
        return np.asarray(Image.open(out).convert('RGBA')).astype(float) / 255


# ---------------------------------------------------------------- carving

def noise(h, w, size, seed=0, octaves=4):
    rng = np.random.default_rng(seed)
    a, total = np.zeros((h, w)), 0
    for i in range(octaves):
        q = max(2, size / 2 ** i)
        g = rng.random((int(h / q) + 4, int(w / q) + 4))
        z = zoom(g, (q, q), order=1)[:h, :w]
        a += z / 2 ** i
        total += 1 / 2 ** i
    return a / total

def _colors(v, red, k, X, Y, wob, seed):
    H, W = v.shape
    ink = noise(H, W, 5 * k, seed + 5, 2)
    v = np.clip((v - .5) * 3 + .5 + (ink - .5) * .5, 0, 1)[..., None]
    paper = np.array(BONE) / 255 * (.93 + .1 * noise(H, W, 8 * k, seed + 6)[..., None])
    black = np.array(INK) / 255 * (1 + .5 * (ink[..., None] - .5))
    o = black * (1 - v) + paper * v
    r = gaussian_filter(red.astype(float), .4 * k)[..., None]
    grain = (.5 + .5 * np.cos(2 * np.pi * (X - Y * .7 + wob * 3) / 6.5) > .94)[..., None]
    return o * (1 - r) + np.where(grain, np.array([.2, .05, .04]), np.array(BLOOD) / 255 * (.92 + .25 * ink[..., None])) * r

def _figure(a, k, X, Y, wob, pitch):
    g = a[..., :3].mean(2)
    red = (a[..., 0] > .6) & (a[..., 1] < .35) & (a[..., 3] > .5)
    lines = .5 + .5 * np.cos(2 * np.pi * (X * .6 + Y + wob * 3) / pitch)
    tone = np.where(g > .9, 1, np.where(g < .08, 0, (lines > 1 - g * .95).astype(float)))
    return gaussian_filter(tone, .4 * k), red

def carve_sprite(a, k, seed=0, halo=2.6, pitch=6.5):
    """A cut-out figure with a black halo, so it reads on any ground."""
    H, W = a.shape[:2]
    Y, X = np.mgrid[0:H, 0:W] / k
    wob = noise(H, W, 14 * k, seed + 1) - .5
    v, red = _figure(a, k, X, Y, wob, pitch)
    al = a[..., 3]
    rgb = _colors(v * al, red, k, X, Y, wob, seed)
    alpha = np.clip(gaussian_filter((al > .4).astype(float), halo * k * .6) * 5 - .35, 0, 1)
    return np.dstack([np.clip(rgb, 0, 1), np.maximum(alpha, al)])

def carve_scene(a, k, cx, cy, moon=None, seed=0):
    """A whole picture: grooves ring round (cx, cy) on the ground and round the moon in the sky."""
    H, W = a.shape[:2]
    Y, X = np.mgrid[0:H, 0:W] / k
    n, wob = noise(H, W, 120 * k, seed) - .5, noise(H, W, 14 * k, seed + 1) - .5
    d = np.hypot(X - cx, (Y - cy) * 1.7)
    ph = (d + n * 50 + wob * 3) / 9.5
    tone = np.clip(.80 - d / 760, .04, .8) * (.72 + .7 * noise(H, W, 70 * k, seed + 3))
    if moon:
        mx, my, mr, horizon = moon
        sky = Y < horizon + n * 26
        dm, an = np.hypot(X - mx, Y - my), np.arctan2(Y - my, X - mx)
        ph = np.where(sky, an * 150 / (2 * np.pi) + wob * .5, ph)
        tone = np.where(sky, np.clip(.62 - (dm - mr) / 520, .05, .6), tone)
        disk = dm < mr
        ph = np.where(disk, (X + Y * .4 + wob * 4) / 7, ph)
        tone = np.where(disk, .93 - .5 * np.clip((X - mx + 30) / mr / 1.6, 0, 1), tone)
        tone = np.where((dm > mr) & (dm < mr + 7), 0, tone)
    ground = gaussian_filter((.5 + .5 * np.cos(2 * np.pi * ph) > 1 - tone).astype(float), .55 * k)
    al = a[..., 3]
    halo = gaussian_filter((al > .4).astype(float), 2.2 * k) > .12
    ground = np.where(halo & (al < .5), 0, ground)
    v, red = _figure(a, k, X, Y, wob, 4.6)
    return np.clip(_colors(ground * (1 - al) + v * al, red, k, X, Y, wob, seed), 0, 1)
