"""Pixel-art helpers: a small canvas with its origin at the feet (x right, y down, so up is negative)."""
import math
import numpy as np
from PIL import Image

INK = '#080914'
def rgb(h): return tuple(int(h[i:i+2], 16) for i in (1, 3, 5))
# ramps: shadow, body, light
ORANGE, STEEL, DARK = ('#7a2f1a', '#d4602b', '#ffa552'), ('#39466a', '#6c7fa3', '#b9c9e0'), ('#141a30', '#28345a', '#475a8c')
YELLOW, RED, WHITE = ('#8a5520', '#dd9f2c', '#ffe07a'), ('#651a2e', '#c23644', '#ff8074'), ('#74839f', '#c6d3de', '#ffffff')
COPPER, ICE, VIOLET = ('#54291f', '#9a5736', '#dd9a66'), ('#24587c', '#4fa9d0', '#c4f3ff'), ('#1f1433', '#443060', '#75609a')
TEAL, PINK, FIRE, HOT = '#6ff2de', '#ff4fa0', '#ff8a2c', '#ffe9a0'
LIT = {TEAL, PINK, FIRE, HOT, '#ffffff'}

class Px:
    def __init__(s, w=72, h=72, ax=None, ay=None):
        s.w, s.h = w, h
        s.ax, s.ay = (w // 2 if ax is None else ax), (h - 10 if ay is None else ay)
        s.a = np.zeros((h, w, 4), np.uint8)
    def dot(s, x, y, c):
        X, Y = int(round(x)) + s.ax, int(round(y)) + s.ay
        if 0 <= X < s.w and 0 <= Y < s.h: s.a[Y, X] = (*rgb(c), 255)
        return s
    def fill(s, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1): s.dot(x, y, c)
        return s
    def box(s, x0, y0, x1, y1, r, cut=0):
        """A plate lit from the top left. `cut` takes the corners off."""
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if min(x - x0, x1 - x) + min(y - y0, y1 - y) < cut: continue
                c = r[2] if y == y0 or (x == x0 and y < y1 - 1) else r[0] if y == y1 or x == x1 else r[1]
                s.dot(x, y, c)
        return s
    def ball(s, cx, cy, rx, ry, r):
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
                u, v = (x - cx) / (rx + .3), (y - cy) / (ry + .3)
                if u*u + v*v > 1: continue
                k = -u * .6 - v * .8
                s.dot(x, y, r[2] if k > .5 else r[0] if k < -.42 else r[1])
        return s
    def limb(s, pts, r, w=2):
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            n = int(max(abs(x1 - x0), abs(y1 - y0), 1))
            for i in range(n + 1):
                x, y = x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n
                for j in range(w):
                    for k in range(w): s.dot(int(x) + j, int(y) + k, r[2] if j == 0 and w > 1 else r[0] if j == w - 1 and w > 2 else r[1])
        return s
    def stripes(s, x0, y0, x1, y1):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1): s.dot(x, y, YELLOW[1] if (x + y) // 2 % 2 else '#1a1c2c')
        return s
    def put(s, o, dx=0, dy=0, flip=False, dim=1.0):
        a = o.a[:, ::-1] if flip else o.a
        ax = o.w - 1 - o.ax if flip else o.ax
        ys, xs = np.nonzero(a[..., 3])
        for y, x in zip(ys, xs):
            X, Y = x - ax + dx + s.ax, y - o.ay + dy + s.ay
            if 0 <= X < s.w and 0 <= Y < s.h:
                c = a[y, x].astype(float); c[:3] *= dim
                s.a[Y, X] = c.astype(np.uint8)
        return s
    def ink(s, c=INK):
        """Outline around everything drawn so far."""
        m = s.a[..., 3] > 0
        e = np.zeros_like(m)
        e[1:] |= m[:-1]; e[:-1] |= m[1:]; e[:, 1:] |= m[:, :-1]; e[:, :-1] |= m[:, 1:]
        s.a[e & ~m] = (*rgb(c), 255)
        return s
    def shadow(s, rx, x=0, y=0, ry=None):
        ry = ry or max(1.5, rx * .28)
        for j in range(s.h):
            for i in range(s.w):
                if s.a[j, i, 3] == 0 and ((i - s.ax - x) / rx) ** 2 + ((j - s.ay - y) / ry) ** 2 <= 1: s.a[j, i] = (4, 5, 14, 130)
        return s
    def copy(s):
        o = Px(s.w, s.h, s.ax, s.ay); o.a = s.a.copy(); return o
