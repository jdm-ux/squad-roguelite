"""Art for Cold Salvage: python3 tools/art/salvage.py
Needs numpy and Pillow. Writes src/theme/worlds/salvage/art/. One pixel here is one pixel in the game."""
import json, os
from pixel import *

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/theme/worlds/salvage/art')

# Every figure is drawn facing right in two steps (p = 0 or 1).

def feet(s, p, xs, r=STEEL, top=-7, w=3):
    """Legs that take turns lifting."""
    for i, x in enumerate(xs):
        up = 2 if (i + p) % 2 else 0
        s.limb([(x, top), (x, -3 - up)], r, w).box(x - 1, -2 - up, x + w, -up, DARK)
    return s

def captain(p):  # the Salvager
    s = Px(); b = -p
    s.box(-9, -19+b, -5, -9+b, STEEL).dot(-8, -20+b, TEAL).dot(-6, -20+b, FIRE)
    feet(s, p, (-4, 1), ORANGE, -7, 3)
    s.box(-5, -15+b, 5, -7+b, ORANGE, 1).fill(-5, -8+b, 5, -8+b, DARK[1]).box(-1, -13+b, 2, -10+b, YELLOW).dot(4, -12+b, TEAL)
    s.ball(0, -20+b, 6.5, 6, ORANGE)
    s.box(-2, -23+b, 6, -18+b, ('#0c3a44', '#14606a', '#1f8f94'), 1).fill(0, -22+b, 2, -22+b, '#c9fff4').dot(0, -21+b, '#8ff5e4').fill(4, -19+b, 5, -19+b, TEAL)
    s.limb([(-6, -14+b), (-7, -9+b)], ORANGE, 3).box(-8, -7+b, -5, -5+b, STEEL)
    s.limb([(5, -14+b), (9, -12+b)], ORANGE, 3).box(10, -13+b, 13, -11+b, WHITE).fill(14, -12+b, 15, -12+b, STEEL[1])
    s.ink()
    for x, y, c in ((17, -12, '#ffffff'), (18, -12, TEAL), (17, -13, TEAL), (17, -11, TEAL), (19, -14 + 3*p, TEAL), (18, -9 - 2*p, HOT)): s.dot(x, y+b, c)
    return s.shadow(10)

def guard(p):  # Loader
    s = Px(); b = -p
    feet(s, p, (-6, 3), STEEL, -7, 4)
    s.box(-9, -21+b, 9, -7+b, STEEL, 2).box(-6, -24+b, 6, -20+b, STEEL, 1)
    s.fill(-3, -22+b, 5, -21+b, '#0c2a33').fill(-2, -22+b, 0, -21+b, TEAL).fill(3, -22+b, 5, -21+b, TEAL)
    s.fill(-6, -17+b, 6, -17+b, STEEL[0]).fill(-6, -15+b, 6, -15+b, STEEL[0]).stripes(-7, -11+b, 7, -9+b)
    for x, up in ((-14, p), (10, 1-p)):
        s.box(x, -20-up, x+5, -15-up, YELLOW, 1).box(x+1, -15-up, x+4, -9-up, DARK).box(x-1, -9-up, x+6, -1-up, YELLOW, 1).fill(x, -3-up, x+5, -3-up, YELLOW[0]).fill(x+1, -6-up, x+4, -6-up, YELLOW[0])
    return s.ink().shadow(16)

def ward(p):  # Magnet rig
    s = Px(); b = -p
    feet(s, p, (-7, 4), DARK, -6, 3)
    s.box(-8, -14+b, 8, -6+b, DARK, 1).fill(-5, -12+b, 5, -11+b, '#0c2a33').fill(-1, -12+b, 1, -11+b, TEAL).fill(4, -12+b, 5, -11+b, TEAL).fill(-6, -8+b, 6, -8+b, COPPER[1])
    for x in range(-10, 11):  # the horseshoe
        for y in range(-31, -13):
            d = math.hypot(x, (y + 20) * 1.05) if y < -20 else abs(x)
            if 5.2 < d < 10.4: s.dot(x, y+b, ('#ffffff' if x < 0 else '#c6d3de') if y > -18 else RED[2] if x + y < -30 or d > 9.4 and x < 0 else RED[0] if x > 7 else RED[1])
    s.ink()
    if p: s.dot(-7, -11, '#ffffff'); 
    for x, y in ((-2, -18), (0, -20), (2, -17)) if p else ((-3, -20), (1, -17), (3, -21)): s.dot(x, y, TEAL)
    return s.shadow(12)

def saw(s, x, y, r, p):
    for j in range(-r-1, r+2):
        for i in range(-r-1, r+2):
            d = math.hypot(i, j); a = (math.atan2(j, i) + p * .4) * 8 / math.pi
            if d <= r - .2 or (d <= r + 1 and int(math.floor(a)) % 2): s.dot(x+i, y+j, '#ffffff' if i + j < -r*.6 else WHITE[1] if d > 2 else RED[1])
    return s

def blade(p):  # Cutter
    s = Px(); b = -p
    feet(s, p, (-4, 1), STEEL, -8, 2)
    s.box(-5, -16+b, 4, -8+b, STEEL, 1).fill(-3, -10+b, 2, -10+b, STEEL[0]).box(-4, -22+b, 4, -17+b, STEEL, 1).fill(0, -20+b, 4, -19+b, TEAL).fill(-3, -23+b, -2, -23+b, RED[1])
    s.limb([(-6, -15+b), (-9, -11+b)], RED, 3); s.box(-11, -9+b, -7, -6+b, RED).ink()
    s.limb([(4, -15+b), (8, -13+b)], RED, 3); t = Px(); saw(t, 13, -11+b, 6, p); t.ink(); s.put(t)
    return s.ink().shadow(10)

def breaker(p):  # Pile driver
    s = Px(); b = -p; d = 0 if p else -5
    feet(s, p, (-8, -1), STEEL, -7, 4)
    s.box(-10, -20+b, 3, -7+b, COPPER, 2).box(-8, -24+b, 1, -19+b, STEEL, 1).fill(-3, -22+b, 1, -21+b, TEAL).fill(-7, -15+b, 0, -15+b, COPPER[0]).fill(-7, -12+b, 0, -12+b, COPPER[0]).box(-11, -22+b, -9, -14+b, DARK).dot(-10, -24+b, '#8a93ad').dot(-10, -23+b, '#5a6480')
    s.ink(); t = Px()
    t.box(5, -28, 13, -14, YELLOW, 1).stripes(6, -19, 12, -17).box(7, -14, 11, -8+d, WHITE).box(4, -7+d, 14, -2+d, STEEL, 1)
    return s.put(t.ink()).shadow(14, 1)

def flame(s, x, y, p, n=5):
    for i in range(n):
        w = max(0, (n - i) // 2 - (i % 2 == p)); s.fill(x-w, y-i, x+w, y-i, FIRE if i > 1 else HOT)
    return s.dot(x + (1 if p else -1), y-n, '#ff5a2a')

def torch(p):  # Burner
    s = Px(); b = -p
    feet(s, p, (-5, 2), DARK, -6, 3)
    s.ball(0, -13+b, 8, 7.5, COPPER).fill(-7, -13+b, 7, -13+b, COPPER[0]).box(-3, -23+b, 3, -19+b, STEEL).fill(0, -21+b, 3, -21+b, TEAL)
    s.fill(-3, -11+b, 3, -8+b, '#2a0f12').fill(-2, -10+b, 2, -9+b, FIRE).fill(-1, -9+b, 1, -9+b, HOT)
    s.limb([(-8, -14+b), (-12, -13+b)], STEEL, 3).limb([(7, -14+b), (11, -13+b)], STEEL, 3).ink()
    flame(s, -11, -15+b, p, 6); flame(s, 12, -15+b, 1-p, 7)
    return s.shadow(12)

def bow(p):  # Rivet gun
    s = Px(); b = -p
    for x0, x1, up in ((-2, -9, p), (0, 0, 1-p), (2, 8, p)): s.limb([(x0, -10+b), (x1, -5), (x1, -1-up)], STEEL, 2).fill(x1-1, -up, x1+2, -up, DARK[1])
    s.box(-3, -13+b, 3, -9+b, DARK).ball(-1, -17+b, 6.5, 5, YELLOW).fill(1, -18+b, 4, -17+b, TEAL).fill(-6, -14+b, 5, -14+b, YELLOW[0])
    s.box(5, -18+b, 14, -15+b, WHITE).fill(8, -15+b, 9, -15+b, DARK[0]).box(13, -19+b, 15, -14+b, STEEL).box(-10, -20+b, -6, -14+b, COPPER)
    return s.ink().shadow(11)

def lobber(p):  # Flare mortar
    s = Px(); b = -p
    for x, up in ((-9, p), (-4, 1-p), (3, p), (8, 1-p)): s.limb([(x, -6+b), (x + (-1 if x < 0 else 1), -2-up)], STEEL, 2).fill(x-1, -up, x+2, -up, DARK[1])
    s.box(-10, -12+b, 10, -6+b, STEEL, 1).fill(4, -10+b, 7, -9+b, TEAL).stripes(-8, -8+b, 1, -7+b)
    for i in range(15):  # tube, leaning to the right
        x, y = -4 + i * .55, -12 - i + b
        r = RED if i in (4, 5) else YELLOW if i > 11 else DARK
        for j in range(-4, 5): s.dot(x+j, y, r[2] if j < -2 else r[0] if j > 2 else r[1])
    s.ink().fill(2, -28+b, 6, -27+b, FIRE).fill(3, -28+b, 5, -28+b, HOT)
    if p: s.dot(5, -31, FIRE).dot(3, -33, '#8a93ad').dot(7, -30, HOT)
    return s.shadow(13)

def chill(p):  # Coolant tank
    s = Px(); b = -p
    feet(s, p, (-5, 2), STEEL, -6, 3)
    s.box(-7, -9+b, 7, -5+b, STEEL, 1).box(-6, -23+b, 6, -9+b, ICE, 1).box(-7, -26+b, 7, -22+b, STEEL, 1).fill(1, -24+b, 5, -24+b, TEAL)
    s.fill(-4, -21+b, -4, -13+b, '#ffffff').fill(-5, -17+b, 5, -17+b, '#8fdcf2')
    for x, y in ((0, -13), (3, -15), (1, -11)) if p else ((2, -12), (-1, -15), (3, -10)): s.dot(x, y+b, '#ffffff')
    s.limb([(7, -14+b), (11, -15+b)], STEEL, 2).box(12, -17+b, 15, -12+b, WHITE).ink()
    for x, y in ((18, -15), (19, -12), (17, -18)) if p else ((18, -13), (20, -16), (17, -10)): s.dot(x, y, '#dffaff')
    return s.shadow(11)

def mender(p):  # Patch drone
    s = Px(); b = -4 - 2*p
    s.box(-9, -21+b, -5, -19+b, STEEL).box(5, -21+b, 9, -19+b, STEEL).ball(0, -15+b, 11, 4.6, WHITE)
    s.fill(-3, -16+b, 2, -14+b, RED[1]).fill(-2, -17+b, 1, -13+b, RED[1]).fill(-2, -16+b, 0, -16+b, RED[2]).fill(6, -16+b, 9, -15+b, TEAL).fill(-9, -15+b, -8, -15+b, TEAL).box(-3, -10+b, 3, -9+b, STEEL)
    s.limb([(4, -11+b), (7, -8+b)], STEEL, 1).ink()
    s.fill(-11, -22+b, -3, -22+b, '#9fb4cf' if p else '#5f7294').fill(3, -22+b, 11, -22+b, '#5f7294' if p else '#9fb4cf').fill(-2, -8+b, 2, -7+b, TEAL).dot(0, -6+b, '#ffffff')
    return s.shadow(9)

def caller(p):  # Drone rack
    s = Px(); b = -p
    feet(s, p, (-7, 3), DARK, -5, 4)
    s.box(-8, -24+b, 8, -5+b, DARK, 1).fill(-6, -22+b, 6, -7+b, '#0b1022')
    for i, y in enumerate((-20, -15, -10)):
        for x in (-3, 3):
            if (i + (x > 0) + p) % 3: s.ball(x, y+b, 2, 1.3, STEEL).dot(x+1, y+b, TEAL)
            s.fill(x-2, y+2+b, x+2, y+2+b, STEEL[0])
    s.limb([(-1, -25+b), (-1, -31+b)], STEEL, 2)
    for i in range(-5, 6): s.dot(i-1, -31+b-int(i*i/9), WHITE[1] if i < 2 else WHITE[0])
    s.ink().dot(-1, -35+b, PINK if False else TEAL)
    if p: s.dot(-4, -38, TEAL).dot(2, -38, TEAL)
    return s.shadow(12)

def wisp(p):  # Bolt drone
    s = Px(48, 48); b = -4 - p
    s.ball(0, -8+b, 4.4, 4, STEEL).fill(1, -9+b, 3, -8+b, TEAL).limb([(-1, -13+b), (-1, -14+b)], DARK, 2).ink()
    return s.fill(-7 if p else -5, -15+b, 6 if p else 4, -15+b, '#9fb4cf').dot(0, -3+b, TEAL).shadow(5)

def hulk(p):  # Forklift
    s = Px(80, 72); b = -p
    for x in (-13, 4): s.ball(x+4, -4, 5, 4.4, DARK).dot(x+4+p, -4, STEEL[2]).dot(x+3, -5+p, STEEL[1])
    s.box(-14, -20+b, 12, -6+b, ORANGE, 2).box(-10, -33+b, 7, -20+b, ORANGE, 2).fill(-6, -30+b, 6, -24+b, '#0c2a33').fill(-2, -28+b, 0, -26+b, TEAL).fill(3, -28+b, 5, -26+b, TEAL).stripes(-12, -10+b, 10, -8+b).box(-15, -30+b, -11, -16+b, STEEL)
    s.ink(); t = Px(80, 72)
    t.box(14, -32, 17, -2, STEEL).box(17, -12-4*p, 27, -10-4*p, WHITE).box(17, -5-4*p, 27, -3-4*p, WHITE)
    return s.put(t.ink()).shadow(22, 2)

# ---------------------------------------------------------------- what is left of the crew

def grunt(p):  # Empty suit
    s = Px(); b = -p; V = VIOLET
    feet(s, p, (-5, 1), V, -7, 3)
    s.box(-5, -16+b, 5, -7+b, V, 1).fill(-1, -13+b, 2, -12+b, PINK).fill(-4, -9+b, 4, -9+b, V[0]).box(-8, -17+b, -5, -10+b, DARK)
    s.ball(0, -21+b, 5.6, 5.4, V).box(-2, -24+b, 5, -18+b, ('#05040c', '#0d0818', '#1c1230'), 1).dot(0, -21+b, PINK).dot(4, -21+b, PINK).limb([(1, -23+b), (3, -19+b)], ('', '#5a4a78', ''), 1)
    s.limb([(-6, -14+b), (-9, -8+b+2*p)], V, 3).limb([(5, -14+b), (10, -14+b-2*p)], V, 3).fill(12, -14+b-2*p, 13, -12+b-2*p, V[2])
    s.limb([(-7, -10+b), (-10, -4)], ('', RED[0], ''), 1)
    return s.ink().shadow(9)

def runner(p):  # Skitter
    s = Px(48, 40); V = VIOLET
    for sx in (-1, 1):
        for i, x in enumerate((4, 7)):
            up = 2 if (i + p + (sx > 0)) % 2 else 0
            s.limb([(sx*x, -5), (sx*(x+4), -9-up), (sx*(x+5), -1-up)], ('', V[1], ''), 1).dot(sx*(x+5), -up, PINK)
    s.ball(0, -5, 6.5, 3.8, V).fill(1, -6, 2, -5, PINK).fill(4, -6, 5, -5, PINK).dot(1, -6, '#ffffff').fill(-4, -7, -1, -7, V[2])
    return s.ink().shadow(9)

def spitter(p):  # Watch eye
    s = Px(); b = -5 - 2*p; V = VIOLET
    s.ball(0, -14+b, 7.5, 7, V).ball(3, -14+b, 4.2, 4.2, ('#120818', '#1c0c26', '#2a1436')).ball(4, -14+b, 2.3, 2.3, ('#a82468', PINK, '#ffc0dc')).dot(3, -15+b, '#ffffff')
    s.box(-11, -17+b, -8, -10+b, DARK).limb([(-2, -21+b), (-4, -26+b)], ('', V[2], ''), 1).limb([(-3, -7+b), (-5, -2+b), (-3, 1+b)], ('', V[1], ''), 1).limb([(2, -7+b), (1, -3+b)], ('', V[1], ''), 1)
    return s.ink().dot(-4, -27+b, PINK).shadow(8)

def brute(p):  # Wrecker: the big machine that carries a part
    s = Px(96, 80); b = -p; V = ('#2a1024', '#6a2440', '#b04a5e')
    feet(s, p, (-13, 6), DARK, -10, 7)
    s.box(-16, -31+b, 15, -10+b, V, 3).fill(-12, -20+b, 11, -20+b, V[0]).stripes(-13, -14+b, 12, -12+b).box(-7, -37+b, 9, -29+b, DARK, 2).fill(-4, -34+b, 7, -31+b, '#1a0a1e')
    for x in (-2, 2, 6): s.fill(x-1, -33+b, x, -32+b, PINK).dot(x-1, -33+b, '#ffffff')
    s.ink(); t = Px(96, 80)
    for x, up in ((-26, 2*p), (17, 2-2*p)):
        t.ball(x+4, -27+b, 5, 4.5, V).box(x+2, -23-up, x+6, -13-up, DARK).box(x-1, -13-up, x+9, -3-up, STEEL, 2).fill(x+1, -6-up, x+7, -6-up, STEEL[0]).fill(x+2, -3-up, x+3, -1-up, WHITE[1]).fill(x+6, -3-up, x+7, -1-up, WHITE[1])
    return s.put(t.ink()).shadow(27)

def colossus(p):  # The Hauler
    s = Px(168, 124); b = -p
    for sx in (-1, 1):  # far legs
        up = 3 if (sx > 0) == bool(p) else 0
        s.limb([(sx*20, -40+b), (sx*34, -52+b), (sx*37, -8-up)], DARK, 5).box(sx*37-5, -7-up, sx*37+8, -3-up, DARK)
    s.ink(); t = Px(168, 124)
    t.box(-32, -78+b, 32, -34+b, RED, 6).box(-24, -90+b, 24, -76+b, RED, 4).fill(-30, -62+b, 30, -62+b, RED[0]).fill(-30, -61+b, 30, -61+b, RED[2])
    for y in range(-46, -36):
        for x in range(-28, 29): t.dot(x, y+b, YELLOW[1] if (x + y) // 5 % 2 else '#171a2a')
    t.box(-19, -75+b, 21, -58+b, ('#0a0716', '#241436', '#0a0716'), 2)
    for x in (-10, 2, 14): t.ball(x, -67+b, 4, 4, ('#a82468', PINK, '#ffa9cf')).fill(x-2, -69+b, x-1, -68+b, '#ffffff')
    for x in (-29, 26): t.fill(x, -74+b, x+2, -72+b, RED[2]).fill(x, -56+b, x+2, -54+b, RED[0])
    for i in range(4): t.fill(-22+i*4, -86+b, -20+i*4, -80+b, RED[0])
    t.box(10, -98+b, 15, -88+b, DARK).box(17, -96+b, 21, -88+b, DARK)
    # crane
    t.limb([(-8, -90+b), (-8, -108+b)], STEEL, 5).limb([(-8, -110+b), (-46, -104+b)], STEEL, 4).box(-14, -113+b, -2, -105+b, YELLOW, 1)
    t.limb([(-45, -100+b), (-45, -84+2*p)], ('', '#c6d3de', ''), 1)
    y = -83 + 2*p
    t.box(-48, y, -41, y+3, STEEL)
    for sx in (-1, 1): t.limb([(-45+sx*4, y+4), (-45+sx*9, y+9), (-45+sx*6, y+16), (-45+sx*2, y+18)], WHITE, 3)
    t.ink(); s.put(t); u = Px(168, 124)
    for sx in (-1, 1):  # near legs
        up = 0 if (sx > 0) == bool(p) else 3
        u.limb([(sx*28-3, -46+b), (sx*48-3, -58+b), (sx*54-3, -8-up)], STEEL, 7).ball(sx*48, -55+b, 6, 6, YELLOW).ball(sx*28, -44+b, 5, 5, YELLOW).box(sx*54-9, -7-up, sx*54+9, -up, STEEL, 1).fill(sx*54-7, -3-up, sx*54+7, -3-up, STEEL[0])
    return s.put(u.ink()).shadow(62, 0, -2, 11)

# ---------------------------------------------------------------- merged machines

def band(s, y, x0, x1):  # glowing weld seam
    for x in range(x0, x1 + 1):
        X, Y = x + s.ax, y + s.ay + (x // 2) % 2
        if s.a[Y, X, 3] == 255 and tuple(s.a[Y, X, :3]) != rgb(INK): s.dot(x, Y - s.ay, FIRE if x % 3 else HOT)
    return s

def solid(s):
    a = s.a.copy(); a[a[..., 3] < 255] = 0; o = Px(s.w, s.h, s.ax, s.ay); o.a = a; return o

def welded(fn, p, tier):
    """Two or three machines fused: the older ones stick out behind the newest, joined by hot seams."""
    base = fn(p)
    if tier == 1: return base
    one = solid(base); other = solid(fn(1 - p))
    m = one.a[..., 3] > 0; ys, xs = np.nonzero(m)
    w = xs.max() - xs.min() + 1; top = one.ay - ys.min(); fly = fn is mender
    s = Px(96, 96)
    d = max(6, int(w * .3))
    s.put(other, -d, -5 if not fly else -8, dim=.66)
    if tier == 3: s.put(other, d, -5 if not fly else -8, True, dim=.66); s.put(one, 0, -13, dim=.82)
    s.put(one, 0, 0)
    seam = -int(top * .42)
    band(s, seam - 4, -d - w//2 + 3, -3); band(s, seam - 3, 3, d + w//2 - 3) if tier == 3 else None
    if tier == 3:  # a beacon for the largest
        a = s.a[..., 3] > 0; cols = np.nonzero(a[:, s.ax])[0]; y = cols.min() - s.ay
        s.box(-3, y-3, 3, y-1, YELLOW).ink().fill(-1, y-7, 1, y-4, RED[1]).dot(-1, y-7, '#ffffff').fill(-2, y-4, 2, y-4, RED[0])
    return s.shadow(w * .5 + d * .8)

UNITS = dict(guard=guard, ward=ward, blade=blade, breaker=breaker, torch=torch, bow=bow, lobber=lobber, chill=chill, mender=mender, caller=caller)
OTHERS = dict(captain=captain, wisp=wisp, hulk=hulk, grunt=grunt, runner=runner, spitter=spitter, brute=brute, colossus=colossus)

# ---------------------------------------------------------------- parts, drawn standing on the spot they are welded to

def P(): return Px(40, 40, 20, 30)
def claw():
    s = P().limb([(-1, 0), (-1, -9)], STEEL, 3).limb([(0, -11), (8, -11)], YELLOW, 2).limb([(9, -9), (9, -7)], WHITE, 1)
    return s.limb([(8, -6), (6, -4), (7, -1)], WHITE, 1).limb([(10, -6), (12, -4), (11, -1)], WHITE, 1).box(-3, -13, 1, -9, YELLOW).ink()
def coil():
    s = P().box(-4, -4, 4, 0, DARK, 1).limb([(-1, -4), (-1, -10)], COPPER, 3)
    for y in (-6, -8): s.fill(-3, y, 3, y, COPPER[2])
    return s.box(-6, -14, 6, -11, STEEL, 1).ink().dot(-9, -15, TEAL).dot(-8, -14, '#ffffff').dot(-9, -12, TEAL).dot(8, -16, TEAL).dot(9, -15, '#ffffff').dot(8, -13, TEAL).dot(0, -17, '#ffffff').dot(1, -18, TEAL)
def rockets():
    s = P().box(-6, -10, 5, 0, STEEL, 1)
    for x, y in ((-3, -8), (2, -8), (-3, -3), (2, -3)): s.fill(x-1, y, x+1, y+2, '#0b1022').fill(x-1, y, x, y+1, RED[1]).dot(x-1, y, '#ffffff')
    return s.ink()
def furnace(): return P().box(-6, -10, 5, 0, COPPER, 1).box(1, -15, 4, -10, DARK).fill(-4, -6, 3, -2, '#2a0f12').fill(-3, -4, 2, -2, FIRE).fill(-2, -3, 1, -2, HOT).fill(-4, -8, 3, -8, COPPER[0]).ink().dot(2, -18, '#8a93ad').dot(4, -19, '#5a6480')
def door(): return P().box(-4, -14, 4, 1, STEEL, 1).stripes(-3, -9, 3, -5).fill(-2, -12, 2, -11, '#0c2a33').ink()
def reactor(): return P().box(-4, -13, 4, 0, DARK, 1).fill(-2, -10, 2, -3, '#ffd35a').fill(-1, -10, 0, -3, '#ffffff').fill(-4, -7, 4, -7, DARK[2]).box(-5, -15, 5, -12, YELLOW, 1).ink()
def arm(): return P().limb([(-3, 0), (-3, -8), (3, -11)], WHITE, 3).box(3, -14, 9, -8, WHITE, 1).fill(5, -12, 7, -10, RED[1]).dot(6, -13, RED[1]).dot(6, -9, RED[1]).dot(4, -11, RED[1]).dot(8, -11, RED[1]).ink()
def dome():
    s = P().limb([(-1, 0), (-1, -5)], STEEL, 3)
    for i in range(-6, 7): s.fill(i, -6 - int((36 - i*i) ** .5 * .0 + i*i/9), i, -5, ICE[1] if i > -3 else ICE[2])
    return s.ball(0, -10, 1.6, 1.6, (TEAL, TEAL, '#ffffff')).ink()
PARTS = dict(claw=claw, coil=coil, rockets=rockets, furnace=furnace, door=door, reactor=reactor, arm=arm, dome=dome)

# ---------------------------------------------------------------- things on the deck

def chest(): return Px().box(-11, -14, 11, 0, YELLOW, 1).box(-12, -18, 12, -12, YELLOW, 2).fill(-10, -7, 10, -7, YELLOW[0]).fill(-7, -14, -6, -1, YELLOW[0]).fill(6, -14, 7, -1, YELLOW[0]).box(-3, -13, 3, -7, DARK).fill(-1, -11, 1, -9, TEAL).ink().shadow(16)
def cache():
    s = Px().box(-9, -6, 9, 0, DARK, 1).fill(-7, -5, 7, -4, '#0b1022')
    for x, y in ((-5, -7), (1, -7), (-2, -10)): s.box(x, y, x+5, y+2, YELLOW).dot(x+1, y, '#ffffff')
    return s.ink().shadow(12)
def recruit():
    s = Px().box(-10, -34, 10, 0, STEEL, 3).fill(-7, -30, 7, -5, '#0a2530').fill(-7, -30, 7, -29, '#14606a')
    g = solid(bow(0)); t = Px(); t.put(g, 0, -7); m = t.a[..., 3] > 0
    for y, x in zip(*np.nonzero(m)):
        if abs(x - t.ax) <= 6: s.a[y, x] = (*(np.array(t.a[y, x, :3]) * .6 + np.array((20, 90, 90)) * .5).astype(int), 255)
    for y in range(-28, -5, 3): s.dot(-6, y, '#5fd8d0')
    return s.fill(-5, -27, -4, -14, '#bff8f0').box(-11, -38, 11, -33, YELLOW, 1).fill(-1, -36, 1, -35, TEAL).stripes(-9, -3, 9, -1).ink().shadow(15)
def shrine():
    s = Px().box(-10, -13, 10, 0, DARK, 1).box(-9, -33, 9, -14, DARK, 1).fill(-7, -31, 7, -17, '#2b0d2a').fill(-7, -31, 7, -31, '#6a1f56')
    for y, w in ((-28, 5), (-26, 9), (-24, 7), (-20, 3)): s.fill(-5, y, -5+w, y, PINK)
    for x in range(-7, 8, 3): s.dot(x, -9, TEAL if x % 2 else FIRE)
    return s.fill(-7, -6, 7, -6, DARK[2]).limb([(9, -30), (13, -36)], STEEL, 1).ink().dot(13, -38, PINK).shadow(14)
def gate():
    s = Px(96, 80).box(-22, -44, 22, 0, STEEL, 4).fill(-15, -38, 15, 0, '#06131c')
    for y in range(-37, 1):
        for x in range(-14, 15):
            k = 1 - abs(x) / 15 - abs(y + 16) / 40
            if k > ((x * 7 + y * 13) % 8) / 9: s.dot(x, y, TEAL if k > .62 else '#2aa8a8' if k > .35 else '#12525c')
    s.stripes(-22, -3, -16, 0).stripes(16, -3, 22, 0).box(-8, -48, 8, -42, YELLOW, 1).fill(-1, -46, 1, -45, INK).dot(0, -47, INK).fill(-3, -44, 3, -44, INK).fill(-2, -45, 2, -45, INK)
    return s.ink().shadow(26)

def Q(w=24, h=24): return Px(w, h, w//2, h//2)
def rivet(): return Q().fill(-5, 0, 0, 0, '#b4632a').fill(-1, -1, 3, 1, '#ffd35a').fill(1, 0, 4, 0, '#ffffff')
def plasma(): return Q().ball(0, 0, 2.2, 2.2, ('#2aa8a8', TEAL, '#ffffff')).dot(0, 0, '#ffffff')
def flare(): return Q().fill(-7, 0, -4, 0, FIRE).fill(-4, -1, -2, 1, HOT).box(-1, -2, 4, 2, RED).fill(5, -1, 6, 1, WHITE[1]).ink()
def bolt(): return Q().ball(0, 0, 3, 3, ('#8a1f58', PINK, '#ffc0dc')).fill(-1, -1, 0, 0, '#ffffff')
def heal(): return Q().fill(-1, -4, 1, 4, TEAL).fill(-4, -1, 4, 1, TEAL).fill(0, -3, 0, 3, '#ffffff').fill(-3, 0, 3, 0, '#ffffff')
def coin(): return Q().box(-3, -2, 3, 2, YELLOW).dot(-1, -1, '#ffffff')
def burst():
    s = Q()
    for i in range(8):
        a = i * math.pi / 4; n = 9 if i % 2 == 0 else 6
        for r in range(3, n): s.dot(math.cos(a)*r, math.sin(a)*r, '#ffffff')
    return s.fill(-2, -2, 2, 2, '#ffffff')
def scrap():
    s = Q()
    for x, y, r in ((-7, -4, STEEL), (4, -7, YELLOW), (6, 4, STEEL), (-5, 5, DARK), (0, 0, COPPER)): s.box(x-1, y-1, x+1, y+1, r)
    return s.ink().dot(-2, -7, FIRE).dot(8, -2, HOT).dot(1, 7, FIRE)

# ---------------------------------------------------------------- menu pictures of loot, on 20 x 20

def I(): return Px(22, 22, 11, 11)
def crossed(s, y, c): return s.limb([(-6, y), (6, y)], ('', c, ''), 1)
LOOT = dict(
    twinString=lambda: I().box(-8, -5, 7, -2, WHITE).box(-8, 1, 7, 4, WHITE).box(-9, -7, -5, 6, YELLOW, 1).fill(7, -5, 8, -2, DARK[0]).fill(7, 1, 8, 4, DARK[0]),
    needleTips=lambda: [I().put(o) for o in [I()]][0].limb([(-7, 7), (4, -4)], STEEL, 3).limb([(4, -5), (7, -8)], WHITE, 2).limb([(-5, 2), (-2, 5)], ('', DARK[0], ''), 1).limb([(-1, -2), (2, 1)], ('', DARK[0], ''), 1).box(-9, 5, -5, 9, YELLOW),
    spikedPlate=lambda: I().box(-6, -6, 6, 6, STEEL, 1).fill(-1, -9, 1, -7, RED[1]).fill(-1, 7, 1, 9, RED[1]).fill(-9, -1, -7, 1, RED[1]).fill(7, -1, 9, 1, RED[1]).fill(-2, -2, 2, 2, TEAL).dot(0, 0, '#ffffff'),
    redCharm=lambda: I().box(-6, -6, 6, 8, RED, 1).box(-3, -9, 3, -6, STEEL).fill(-4, 3, 4, 5, '#ffd0c0').fill(-4, 0, 4, 1, '#ffd0c0').fill(-4, -3, 4, -2, RED[0]),
    lastSpark=lambda: I().ball(0, 1, 7, 7, DARK).fill(-3, -2, 3, 4, FIRE).fill(-1, 0, 1, 2, HOT).limb([(-6, -6), (-2, -2), (-3, 2)], ('', FIRE, ''), 1).limb([(3, -5), (2, 0), (6, 3)], ('', FIRE, ''), 1),
    chainFuse=lambda: I().box(-5, -7, 5, 7, YELLOW, 2).stripes(-5, -1, 5, 2).box(-2, -9, 2, -7, STEEL).limb([(5, 5), (8, 9)], ('', '#9ad84a', ''), 1).dot(8, 7, '#9ad84a').dot(6, 9, '#c8f08a'),
    echoBell=lambda: I().limb([(0, 9), (0, -2)], STEEL, 2).box(-5, 6, 6, 9, DARK).limb([(-4, -5), (-6, -2), (-4, 1)], ('', TEAL, ''), 1).limb([(5, -5), (7, -2), (5, 1)], ('', TEAL, ''), 1).limb([(-7, -8), (-9, -2), (-7, 4)], ('', '#2aa8a8', ''), 1).limb([(8, -8), (9, -2), (8, 4)], ('', '#2aa8a8', ''), 1).ball(1, -3, 2, 2, (PINK, PINK, '#ffffff')),
    sharpCup=lambda: I().limb([(-8, 8), (-1, 1)], RED, 3).limb([(0, 0), (4, -4)], WHITE, 2).fill(5, -7, 6, -6, '#ffffff').dot(8, -8, TEAL).dot(5, -9, TEAL).dot(8, -5, TEAL).dot(3, -7, HOT),
    bannerPin=lambda: I().box(-9, 2, -1, 7, DARK, 1).limb([(0, 3), (9, -6)], ('', PINK, ''), 1).ball(7, -5, 2.4, 2.4, ('#a82468', PINK, '#ffffff')).fill(-7, 4, -5, 5, TEAL),
    smallBand=lambda: I().ball(-5, -2, 2.6, 2.6, ORANGE).ball(5, -2, 2.6, 2.6, ORANGE).box(-8, 2, -2, 8, ORANGE).box(2, 2, 8, 8, ORANGE).ball(0, -5, 3.4, 3.4, YELLOW).box(-4, 0, 4, 9, YELLOW, 1).fill(-1, -6, 2, -5, '#0c2a33'),
    hotCoals=lambda: I().box(-7, -2, 7, 8, DARK, 2).fill(-6, -3, 6, -1, FIRE).fill(-3, -5, 0, -3, HOT).fill(2, -4, 4, -3, FIRE).limb([(-7, -3), (-6, -8), (6, -8), (7, -3)], STEEL, 1),
    quickReel=lambda: I().ball(0, 0, 8, 8, STEEL).ball(0, 0, 3, 3, ('#141a30', '#0b1022', '#141a30')).fill(-1, -9, 1, -8, STEEL[1]).fill(-1, 8, 1, 9, STEEL[1]).fill(-9, -1, -8, 1, STEEL[1]).fill(8, -1, 9, 1, STEEL[1]).limb([(3, 3), (5, 9)], ('', YELLOW[2], ''), 1).dot(5, 7, YELLOW[1]),
    longLamp=lambda: I().box(-5, -7, 5, 8, WHITE, 1).box(-2, -9, 2, -7, STEEL).fill(-3, -4, 3, 5, '#0c3a44').fill(-3, 0, 3, 5, TEAL).fill(-3, -2, 3, -1, '#2aa8a8'),
    oldSigil=lambda: I().box(-8, -5, 8, 6, WHITE, 1).box(-6, -3, -1, 3, ORANGE).fill(-5, -2, -2, -1, '#14606a').fill(1, -2, 6, -2, DARK[1]).fill(1, 0, 5, 0, DARK[1]).fill(-8, 4, 8, 4, YELLOW[1]),
)

# ---------------------------------------------------------------- sheet

def head(s, size=26):
    """Menu picture of a figure: the middle of it, at the game's own pixel size."""
    m = s.a[..., 3] == 255; ys, xs = np.nonzero(m)
    cx = (xs.min() + xs.max()) // 2; cy = (ys.min() + ys.max()) // 2
    o = np.zeros((size, size, 4), np.uint8); src = np.where(m[..., None], s.a, 0)
    for y in range(size):
        for x in range(size):
            Y, X = y + cy - size // 2, x + cx - size // 2
            if 0 <= Y < s.h and 0 <= X < s.w: o[y, x] = src[Y, X]
    return o

def spots(s):
    """Where parts sit: on top, then on either shoulder. In pixels from the feet."""
    m = s.a[..., 3] == 255; ys, xs = np.nonzero(m)
    def top(x):
        c = np.nonzero(m[:, x])[0]; return int(c.min()) if len(c) else int(ys.min())
    mid = int(ys.min() + (ys.max() - ys.min()) * .5); row = np.nonzero(m[mid])[0]
    a, b, c = s.ax - 3, int(row.min()) + 2, int(row.max()) - 2
    return [[int(x - s.ax), int(y - s.ay)] for x, y in ((a, top(a) + 3), (b, max(top(b) + 2, mid - 6)), (c, max(top(c) + 2, mid - 6)))]

def main():
    frames, anchors = {}, {}
    for n, f in UNITS.items():
        for t in (1, 2, 3):
            for p in (0, 1): frames[f'{n}{t}{"ab"[p]}'] = welded(f, p, t)
            anchors[f'{n}{t}'] = spots(frames[f'{n}{t}a'])
        frames[f'icon_{n}'] = head(f(0))
    for n, f in OTHERS.items():
        for p in (0, 1): frames[f'{n}1{"ab"[p]}'] = f(p)
        anchors[f'{n}1'] = spots(frames[f'{n}1a'])
    for n, f in PARTS.items(): frames[f'part_{n}'] = f(); frames[f'icon_{n}'] = head(f(), 22)
    for n, f in LOOT.items(): frames[f'icon_{n}'] = f().ink().a
    frames.update(chest=chest(), cache=cache(), recruit=recruit(), shrine=shrine(), exit=gate(), arrow=rivet(), note=plasma(), fireskull=flare(), ember=bolt(), heal=heal(), coin=coin(), burst=burst(), scrap=scrap())
    W, x, y, shelf = 512, 1, 1, 0; sheet = Image.new('RGBA', (W, 1024)); out = {}
    items = []
    for n, s in frames.items():
        if isinstance(s, np.ndarray): a, px, py = s, s.shape[1] / 2, s.shape[0] / 2
        else:
            ys, xs = np.nonzero(s.a[..., 3]); a = s.a[ys.min():ys.max()+1, xs.min():xs.max()+1]; px, py = s.ax - xs.min(), s.ay - ys.min()
        items.append((n, a, int(px), int(py)))
    for n, a, px, py in sorted(items, key=lambda q: -q[1].shape[0]):
        h, w = a.shape[:2]
        if x + w + 1 > W: x, y, shelf = 1, y + shelf + 1, 0
        sheet.paste(Image.fromarray(a), (x, y)); shelf = max(shelf, h)
        out[n] = dict(frame=dict(x=x, y=y, w=w, h=h), pivot=dict(x=px / w, y=py / h), k=1); x += w + 1
    H = y + shelf + 1; H = 1 << (H - 1).bit_length()
    sheet.crop((0, 0, W, H)).save(f'{OUT}/sheet.png', optimize=True)
    out = {k: out[k] for k in sorted(out)}
    json.dump(dict(frames=out, spots=anchors), open(f'{OUT}/sheet.json', 'w'), separators=(',', ':'))
    print(len(out), 'frames', W, H, os.path.getsize(f'{OUT}/sheet.png') // 1024, 'KB')
    return frames

def title(F):
    """The salvager and two machines on the hull, facing what is left of the crew."""
    W, H = 384, 216; r = np.random.default_rng(3); BY = np.array([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]]) / 16
    Y, X = np.mgrid[0:H, 0:W]; dith = np.tile(BY, (H//4, W//4)); im = np.zeros((H, W, 3))
    def col(h): return np.array(rgb(h), float)
    im[:] = col('#080914')
    neb = np.clip(1 - np.hypot((X - 300) / 190, (Y - 40) / 90), 0, 1)
    for t, c in ((.2, '#0e1024'), (.42, '#171433'), (.62, '#241a44')): im[neb > t + (dith - .5) * .18] = col(c)
    for _ in range(210):
        x, y = r.integers(W), r.integers(140); im[y, x] = col(['#475a8c', '#b9c9e0', '#ffffff'][r.integers(3)])
    d = np.hypot(X - 292, Y - 52); lit = ((292 - X) * .75 + (52 - Y) * .65) / 46  # the planet
    body = d < 46
    for t, c in ((-2, '#150f2a'), (-.1, '#2c1d4a'), (.25, '#54306a'), (.55, '#8e4478'), (.85, '#d0647c')): im[body & (lit > t + (dith - .5) * .3)] = col(c)
    ring = np.abs(np.hypot((X - 292) + (Y - 52) * 1.0, (Y - 52 + (X - 292) * .28) * 4.2) - 74) < 5
    im[ring & ~(body & (Y - 52 + (X - 292) * .28 < 0)) & (dith > .25)] = col('#c98a8a')
    def fill(x0, y0, x1, y1, c): im[max(0, y0):y1+1, max(0, x0):x1+1] = col(c)
    # the wreck behind: one long hull, torn open where it broke in two
    tear = lambda y: 252 + int(7 * math.sin(y * .55) + 5 * math.sin(y * 1.3 + 1))
    for y in range(78, 160):
        for x in range(0, tear(y)):
            top = 104 + max(0, x - 196) * .55
            if 40 < x < 150: top = 84 + max(0, 52 - x) * 1.6 + max(0, x - 132) * 1.1
            if y < top: continue
            edge = y - top < 1.2
            c = '#3a4a78' if edge else '#1a2342' if y < 118 else '#141a34' if y < 142 else '#0f1429'
            if not edge and (y in (118, 142) or (x + (y // 24) * 17) % 46 == 0): c = '#0b0f22'
            if x > tear(y) - 3: c = '#7a4a3a' if (x + y) % 3 else '#28345a'
            im[y, x] = col(c)
    for x in range(8, 244, 9):  # one row of portholes, most of them dead
        q = r.random(); fill(x, 127, x + 2, 129, '#ffd35a' if q < .16 else PINK if q < .24 else '#0a0d1c')
    for x in range(56, 128, 12): fill(x, 96, x + 6, 97, TEAL if x == 92 else '#0a0d1c')
    for i, y in enumerate((112, 126, 140, 152)):  # bare beams reach out of the tear
        n = (30, 16, 38, 22)[i]; fill(tear(y), y, tear(y) + n, y + 1, '#28345a'); fill(tear(y) + n, y - 1, tear(y) + n + 1, y + 3, '#1a2342')
    for x in range(-6, 7): fill(104 + x, 74 - x * x // 9, 104 + x, 75 - x * x // 9, '#3a4a78')
    fill(104, 74, 105, 84, '#28345a'); fill(104, 68, 104, 69, PINK)
    for x, y, k in ((276, 96, 4), (292, 118, 3), (268, 136, 2), (306, 140, 4), (284, 78, 2)): fill(x, y, x + k, y + k // 2, '#28345a'); fill(x, y, x + k, y, '#475a8c')
    # the hull we stand on
    fill(0, 160, W, H, '#28345a'); fill(0, 160, W, 160, '#8fa5c8'); fill(0, 161, W, 162, '#475a8c')
    for y in range(174, H, 14):
        fill(0, y, W, y, '#141a30')
        for x in range((y * 7) % 34, W, 34): fill(x, y - 13, x, y, '#141a30'); fill(x + 2, y - 11, x + 2, y - 11, '#475a8c'); fill(x + 31, y - 11, x + 31, y - 11, '#475a8c')
    fig = Image.fromarray(np.dstack([im, np.full((H, W), 255)]).astype(np.uint8))
    def put(n, x, y, flip=False):
        s = F[n]; i = Image.fromarray(s.a); ax = s.ax
        if flip: i = i.transpose(Image.FLIP_LEFT_RIGHT); ax = s.w - 1 - s.ax
        q = Image.new('RGBA', (W, H)); q.paste(i, (x - ax, y - s.ay)); fig.alpha_composite(q)
    def part(n, x, y): put(f'part_{n}', x, y)
    put('colossus1a', 338, 176, False)
    cast = [('caller1a', 176, 172, 0), ('grunt1a', 300, 184, 1), ('mender1a', 214, 176, 0), ('grunt1b', 332, 200, 1), ('guard2a', 168, 196, 0), ('blade1a', 236, 190, 0), ('bow3a', 128, 186, 0), ('runner1a', 288, 200, 1), ('captain1a', 206, 204, 0), ('chill1a', 100, 200, 0), ('runner1b', 312, 212, 1), ('torch1b', 146, 211, 0), ('grunt1a', 368, 209, 1)]
    for n, x, y, f in sorted(cast, key=lambda q: q[2]):
        put(n, x, y, bool(f))
        if n == 'guard2a': part('claw', 170, 171)
    a = np.asarray(fig)[..., :3].astype(float)
    L = .34 + 1.1 * np.clip(1 - np.hypot(X - 214, (Y - 190) * 1.3) / 130, 0, 1) + .6 * np.clip(1 - np.hypot(X - 338, (Y - 110) * 1.1) / 80, 0, 1); L = np.where(Y < 158, np.maximum(L, .8), L)
    L = np.clip(np.floor(L * 6 + dith) / 6, .2, 1.12); glow = np.isin(a.astype(int).dot([65536, 256, 1]), [int(c[1:], 16) for c in (TEAL, PINK, '#ffffff', FIRE, HOT, '#ffd35a')])
    o = np.where(glow[..., None], a, a * L[..., None] + np.array((8, 9, 24)) * (1 - np.clip(L, 0, 1))[..., None])
    Image.fromarray(np.clip(o, 0, 255).astype(np.uint8)).save(f'{OUT}/title.png', optimize=True)

if __name__ == '__main__':
    F = main()
    title(F)
    if 'PREVIEW' in os.environ:
        im = Image.new('RGBA', (400, 330), '#2c3656'); x = 6; y = 50; row = 0
        for t in '123':
            for n in UNITS:
                s = F[f'{n}{t}a']; i = Image.fromarray(s.a); im.alpha_composite(i, (max(0, 22 + row * 40 - s.ax), max(0, y - s.ay))); row += 1
            row = 0; y += 58
        for n in OTHERS:
            if n == 'colossus': continue
            s = F[f'{n}1a']; im.alpha_composite(Image.fromarray(s.a), (max(0, 24 + row * 46 - s.ax), y + 6 - s.ay)); row += 1
        s = F['colossus1a']; im.alpha_composite(Image.fromarray(s.a), (0, 205)); 
        for i, n in enumerate(list(PARTS) + ['chest', 'cache', 'recruit', 'shrine', 'exit']):
            s = F.get(f'part_{n}') or F[n]; im.alpha_composite(Image.fromarray(s.a), (max(0, 165 + (i % 8) * 30 - s.ax if i < 8 else 180 + (i - 8) * 45 - s.ax), (240 if i < 8 else 310) - s.ay))
        for i, n in enumerate(LOOT): im.alpha_composite(Image.fromarray(F[f'icon_{n}']), (165 + (i % 14) * 16, 312 - 65 + (0)) if False else (0, 0)) if False else None
        im.resize((1600, 1320), 0).save(os.environ['PREVIEW'])
