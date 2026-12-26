"""Art for The Long Dance: python3 tools/art/dance.py
Needs numpy, scipy, Pillow and Playwright. Writes src/theme/worlds/dance/art/."""
import json, os, sys
from woodcut import *

OUT = os.path.join(HERE, '../../src/theme/worlds/dance/art')
K = 1.6          # pixels per art unit in the sheet
SHEET = 2048
S = edge()       # black outline
SW = edge(WHITE)

# ---------------------------------------------------------------- bones

def bone(p, w=3.8): return line(p, w + 3.4, BLACK) + line(p, w, WHITE) + ''.join(dot(x, y, w * .74, WHITE) for x, y in p[1:])

def skull(x, y, s=1.0, hat='', eyes=BLACK):
    return put(blob([(-9,-10),(-6,-19),(3,-21),(10,-14),(10,-5),(6,-1),(5,5),(-4,5),(-5,-1),(-9,-4)], WHITE, S)
        + dot(-2.6,-8,3.3,eyes) + dot(5.4,-8,3,eyes) + poly([(1.6,-4),(0,0),(3.4,0)], BLACK) + curve([(-3,3),(4,3)], 1.2, BLACK)
        + ''.join(curve([(q,1.4),(q,5)], 1, BLACK) for q in (-2,1,4)) + hat, x, y, s)

LEGS = [  # two dance steps: left leg, right leg
    ([(-13,-16),(-6,0),(-12,0)], [(14,-20),(20,-5),(26,-7)]),
    ([(-16,-22),(-22,-8),(-28,-10)], [(9,-15),(4,0),(11,0)]),
]

def share(t):
    """Merged dancers wear the bones of the ones they were made from."""
    s = ''
    if t >= 2: s += bone([(-8,-58),(-27,-66),(-24,-86)]) + bone([(8,-58),(28,-68),(26,-88)])
    if t >= 3: s += bone([(-8,-54),(-32,-50),(-40,-66)]) + bone([(8,-54),(33,-50),(41,-66)])
    return s

def shoulders(t):
    s = ''
    if t >= 2: s += skull(-15,-61,.52)
    if t >= 3: s += skull(17,-61,.52) + poly([(-10,-86),(-13,-100),(-5,-93),(1,-104),(6,-93),(14,-100),(11,-86)], RED, S)
    return s

def skeleton(pose, tier, la, ra, back='', front='', hat='', legs=None):
    ll, rl = legs or LEGS[pose]
    ribs = ''.join(curve([(-8+i*.6,-58+i*6),(0,-55+i*6),(8-i*.6,-58+i*6)], w, c) for i in range(4) for w, c in ((5.6,BLACK),(2.9,WHITE)))
    body = (share(tier) + back + bone([(0,-62),(0,-30)],3) + bone([(-4,-30)]+ll) + bone([(4,-30)]+rl) + ribs
        + blob([(-8,-33),(0,-30),(8,-33),(6,-25),(0,-28),(-6,-25)], WHITE, edge(w=2))
        + bone([(-9,-60)]+la) + bone([(9,-60)]+ra) + skull(0,-68,1.08,'' if tier >= 3 else hat) + front + shoulders(tier))
    return sway(body, pose)

def sway(s, pose): return f'<g transform="rotate({(-4, 4)[pose]})">{s}</g>'

# ---------------------------------------------------------------- the dead

def guard(p, t):  # Drummer
    up = (-58, -44) if p else (-44, -58)
    return skeleton(p, t, [(-21,-50),(-12,-40)], [(23,-52),(18,-40)],
        front=dot(2,-31,23,RED,edge(w=3)) + dot(2,-31,17.5,'#dddddd',S) + line([(-25,up[0]-6),(-5,-36)],3.4,WHITE) + line([(31,up[1]-6),(9,-36)],3.4,WHITE) + dot(-4,-35,3.2,BLACK) + dot(9,-35,3.2,BLACK))

def ward(p, t):  # Pallbearer: holds a coffin like a shield
    lift = (0, -4)[p]
    coffin = poly([(-12,-78),(12,-78),(20,-58),(12,-8),(-12,-8),(-20,-58)], '#999', S) + line([(0,-68),(0,-26)],5,BLACK) + line([(-9,-54),(9,-54)],5,BLACK)
    return skeleton(p, t, [(-17,-46),(2,-38)], [(24,-52),(26,-38)], front=put(coffin, 13, lift, .92))

def blade(p, t):  # Reaper
    a = put(line([(-22,-30),(38,-86)],6.4,BLACK) + line([(-22,-30),(38,-86)],3.2,WHITE)
        + blob([(38,-88),(28,-104),(4,-108),(-14,-98),(6,-101),(24,-95),(33,-82)], WHITE, S), 0, 0, 1, rot=(0, 9)[p])
    hat = poly([(-14,-16),(16,-18),(10,-22),(6,-36),(-6,-34),(-8,-20)], RED, S)
    return skeleton(p, t, [(-20,-52),(-6,-46)], [(22,-66),(26,-76)], front=a, hat=hat)

def breaker(p, t):  # Mason: a gravestone on a pole
    head = poly([(-13,-14),(-13,8),(13,8),(13,-14),(8,-22),(-8,-22)], '#bbb', S) + line([(0,-15),(0,3)],3.4,BLACK) + line([(-6,-9),(6,-9)],3.4,BLACK)
    x, y, r = ((26,-92,14), (32,-84,30))[p]
    pole = [(-14,-36),(x,y)]
    return skeleton(p, t, [(-18,-46),(-6,-42)], [(22,-54),(12,-62)], front=line(pole,7,BLACK) + line(pole,3.8,WHITE) + put(head, x, y, 1.15, rot=r))

def candle(x, y, s=1.0):
    return put(poly([(-3,0),(3,0),(3,-15),(-3,-15)], WHITE, S) + blob([(0,-15),(-5,-22),(0,-34),(5,-22)], RED, S), x, y, s)

def torch(p, t):  # Candler: candles in both hands and on the head
    la, ra = (([(-24,-58),(-34,-70)], [(24,-52),(36,-56)]), ([(-24,-52),(-36,-56)], [(24,-58),(34,-72)]))[p]
    return skeleton(p, t, la, ra, front=candle(la[1][0], la[1][1]-1, 1.15) + candle(ra[1][0], ra[1][1]-1, 1.15), hat=candle(1,-19,.95))

def bow(p, t):  # Archer
    d = (0, -4)[p]
    g = line([(30,-90),(2+d,-58),(30,-28)],1.4,WHITE) + curve([(30,-90),(42,-74),(42,-44),(30,-28)],6.6,BLACK) + curve([(30,-90),(42,-74),(42,-44),(30,-28)],3.4,WHITE) + line([(d,-58),(54+d,-58)],3,RED) + poly([(51+d,-63),(63+d,-58),(51+d,-53)], RED)
    return skeleton(p, t, [(-16,-58),(2+d,-58)], [(24,-60),(36,-58)], front=g)

def lobber(p, t):  # Juggler: burning skulls in the air
    def fire(x, y, s=.62): return blob([(x-8,y-4),(x-6,y-16),(x-1,y-13),(x+3,y-24),(x+7,y-12),(x+9,y-4),(x,y+2)], RED, S) + skull(x-.5, y, s)
    spots = (((-26,-84),(2,-112),(30,-88)), ((-28,-98),(12,-108),(28,-74)))[p]
    la, ra = (([(-20,-50),(-27,-66)], [(22,-52),(29,-70)]), ([(-20,-54),(-28,-74)], [(22,-48),(28,-60)]))[p]
    return skeleton(p, t, la, ra, front=''.join(fire(x, y) for x, y in spots))

def gown(fill, line_, w=0): return blob([(-17-w,0),(-15,-34),(-10,-62),(0,-72),(10,-62),(16,-34),(20+w,0),(9,-5),(1,0),(-8,-5)], fill, line_)

def chill(p, t):  # Bride: cold flowers
    veil = blob([(-13,-60),(-14,-82),(0,-94),(14,-82),(15,-60),(24,-22),(12,-34),(-12,-34),(-24,-20)], '#666', edge(WHITE, 1.8))
    posy = ''.join(dot(x, y, 4.6, RED, edge(w=1.6)) for x, y in ((2,-46),(9,-51),(16,-46),(6,-41),(13,-40))) + line([(9,-38),(7,-26)],3,WHITE)
    return sway(share(t) + veil + gown(WHITE, S, 4) + curve([(-6,-40),(-10,-8)],1.6,BLACK) + curve([(5,-30),(9,-8)],1.6,BLACK)
        + skull(0,-68,.95) + bone([(-10,-56),(-15,-46),(3,-42)],3.2) + bone([(10,-56),(18,-46),(9,-40)],3.2) + posy + shoulders(t), p)

def mender(p, t):  # Widow
    return sway(share(t) + gown('#555', edge(WHITE, 2.2)) + curve([(-15,-58),(-11,-86),(0,-93),(12,-86),(16,-58)],8,BLACK) + curve([(-15,-58),(-11,-86),(0,-93),(12,-86),(16,-58)],5,'#999') + skull(0,-68,.9)
        + bone([(-12,-54),(-3,-42)],3.4) + bone([(13,-54),(6,-42)],3.4) + candle(2,-40+(0,-3)[p],1.35) + shoulders(t), p)

def caller(p, t):  # Bellman: a nightcap and a hand bell
    r = (-22, 24)[p]
    bell = put(line([(0,0),(0,-10)],4,WHITE) + blob([(-5,-1),(-7,14),(-13,24),(13,24),(7,14),(5,-1)], RED, S) + dot(0,27,3.6,WHITE,S), 31, -84, 1.1, rot=r)
    cap = blob([(-12,-82),(-9,-98),(2,-104),(-14,-108),(-28,-94),(-31,-76),(-26,-76),(-20,-90),(-12,-94)], '#777', SW) + blob([(-13,-80),(-11,-94),(0,-102),(11,-94),(14,-81),(0,-85)], '#777', SW) + dot(-29,-72,5,RED,S)
    return skeleton(p, t, [(-18,-46),(-10,-36)], [(24,-66),(30,-84)], back=blob([(-12,-62),(-20,-20),(-8,-16),(0,-20),(10,-15),(20,-20),(12,-62)], '#444', SW), front=('' if t >= 3 else cap) + bell)

def wisp(p, t):  # Rattler: a skull on legs
    ll, rl = (([(-12,-9),(-8,0),(-14,0)], [(10,-12),(17,-4),(22,-6)]), ([(-10,-12),(-17,-4),(-22,-6)], [(12,-9),(8,0),(14,0)]))[p]
    return bone([(-4,-18)]+ll, 4.4) + bone([(5,-18)]+rl, 4.4) + skull(0,-26,1.75, eyes=RED)

def hulk(p, t):  # Bone Giant
    a = (([(-34,-66),(-40,-34)], [(34,-78),(46,-98)]), ([(-34,-78),(-46,-98)], [(34,-66),(40,-34)]))[p]
    s = skeleton(p, 1, a[0], a[1])
    extra = ''.join(skull(x, y, .6) for x, y in ((-20,-64),(20,-64),(-11,-34),(12,-34))) + ''.join(bone([(x,-44),(x*1.3,-30)],4) for x in (-14,15))
    return s + extra

def captain(p, t):  # the Fiddler
    x, y = ((8,-34), (18,-28))[p]
    legs = ((curve([(-8,-28),(-14,-14),(-10,0),(-3,0)],7,WHITE) + curve([(6,-28),(14,-14),(12,0),(20,0)],7,WHITE)),
            (curve([(-8,-28),(-10,-14),(-6,0),(1,0)],7,WHITE) + curve([(6,-28),(20,-22),(22,-8),(30,-8)],7,WHITE)))[p]
    return sway(legs + blob([(-14,-64),(-20,-36),(-32,-14),(-13,-19),(0,-12),(13,-19),(30,-12),(18,-38),(13,-64),(0,-70)], RED, edge(w=2.6))
        + curve([(-2,-66),(-1,-18)],2,BLACK) + dot(1,-76,9.8,WHITE,S) + dot(5,-77,1.6,BLACK) + curve([(9,-75),(14,-73),(9,-71)],2.2,WHITE)
        + poly([(-20,-82),(24,-86),(12,-90),(8,-108),(-8,-106),(-10,-88)], BLACK, SW) + curve([(-10,-88),(-26,-118),(-35,-113)],3.4,RED)
        + blob([(8,-66),(18,-70),(26,-64),(34,-66),(38,-58),(28,-54),(20,-58),(12,-56)], '#aaa', S) + line([(34,-62),(54,-66)],4.4,WHITE)
        + curve([(12,-60),(24,-46),(30,-52)],6.4,RED) + line([(x,y),(x+34,y-52)],2.8,WHITE), p)

# ---------------------------------------------------------------- the living

BOOTS = [([(-6,-26),(-9,0),(-1,0)], [(6,-26),(12,-4),(19,-6)]), ([(-6,-26),(-12,-4),(-5,-6)], [(6,-26),(9,0),(16,0)])]
def boots(p, w=7): return curve(BOOTS[p][0], w, '#999') + curve(BOOTS[p][1], w, '#999')

def grunt(p, t):  # Gravekeeper
    r = (0, 8)[p]
    spade = put(line([(-30,-10),(-10,-80)],4.4,WHITE) + poly([(-17,-80),(-3,-76),(0,-96),(-9,-106),(-18,-96)], WHITE, S), 0, 0, 1, rot=r)
    return (boots(p) + blob([(-13,-62),(-18,-20),(0,-15),(17,-20),(12,-62),(0,-67)], BLACK, edge(WHITE, 2.8)) + ''.join(curve([(-9+i*6,-54),(-10+i*6.4,-22)],1.7,WHITE) for i in range(4))
        + dot(0,-72,8.4,'#777',SW) + poly([(-18,-76),(18,-76),(9,-79),(8,-93),(-8,-93),(-9,-79)], BLACK, SW) + spade + curve([(-12,-56),(-24,-42),(-14,-32)],6.4,'#999'))

def runner(p, t):  # Hound
    if p: legs = [[(-20,-18),(-32,-8),(-38,-1)],[(-14,-16),(-24,-6),(-20,0)],[(14,-16),(26,-10),(34,-3)],[(18,-18),(32,-14),(40,-9)]]
    else: legs = [[(-20,-18),(-16,-8),(-8,-1)],[(-14,-16),(-8,-7),(2,-2)],[(14,-16),(8,-8),(0,-4)],[(18,-18),(16,-8),(10,0)]]
    d = (0, -4)[p]
    dog = (''.join(curve(l, 7, WHITE) + curve(l, 3, BLACK) for l in legs) + curve([(-24,-30),(-38,-40),(-46,-38)],5,WHITE)
        + blob([(-28,-28),(-20,-36),(2,-32),(20,-38),(30,-46),(38,-58),(43,-49),(58,-42),(56,-36),(40,-33),(28,-20),(8,-18),(-10,-22),(-24,-16)], BLACK, edge(WHITE, 3))
        + dot(42,-44,2.8,RED) + poly([(44,-37),(48,-31),(51,-37),(54,-33),(56,-37)], WHITE) + line([(20,-36),(30,-22)],3.4,RED))
    return put(dog, -4, d, 1)

def spitter(p, t):  # Watchman: lantern and blunderbuss
    lamp = put(line([(0,-8),(0,0)],2.4,WHITE) + poly([(-8,0),(8,0),(9,18),(-9,18)], RED, SW) + poly([(-10,0),(10,0),(0,-8)], WHITE, S), -27, -46, 1, rot=(-10, 12)[p])
    gun = put(line([(-8,-40),(28,-52)],7,'#999') + poly([(26,-48),(46,-66),(50,-50),(30,-55)], WHITE, S), 0, (0, 2)[p])
    return (boots(p) + poly([(-10,-64),(-24,-14),(-8,-18),(0,-12),(9,-18),(24,-14),(11,-64)], BLACK, edge(WHITE, 2.8)) + line([(0,-60),(0,-18)],1.8,WHITE) + ''.join(dot(5,-52+i*10,1.9,WHITE) for i in range(4))
        + dot(1,-72,8.6,'#777',SW) + poly([(-24,-76),(0,-84),(26,-78),(14,-92),(-10,-94)], BLACK, SW) + curve([(-10,-58),(-24,-54),(-27,-48)],6.4,'#999') + lamp + gun)

def brute(p, t):  # Undertaker: a coffin lid for a club
    lid = poly([(-11,-60),(11,-60),(19,-40),(11,12),(-11,12),(-19,-40)], '#aaa', edge(BLACK, 3)) + line([(0,-50),(0,-10)],5,BLACK) + line([(-8,-36),(8,-36)],5,BLACK)
    x, y, r = ((31,-62,24), (36,-54,48))[p]
    return (curve([(-10,-30),(-14-p*4,-2),(-4-p*4,-2)],12,'#999') + curve([(10,-30),(15,-2+p*-3),(26,-2+p*-3)],12,'#999')
        + blob([(-24,-72),(-34,-40),(-28,-16),(0,-10),(28,-16),(33,-42),(22,-72),(0,-80)], BLACK, edge(WHITE, 3.2)) + poly([(-9,-76),(9,-76),(4,-50),(0,-44),(-4,-50)], WHITE) + poly([(-3,-74),(3,-74),(3,-54),(0,-50),(-3,-54)], RED)
        + dot(0,-84,11,'#777',SW) + dot(-3,-85,1.8,BLACK) + dot(5,-85,1.8,BLACK) + curve([(-6,-77),(1,-79),(8,-76)],3,BLACK)
        + poly([(-22,-90),(22,-90),(12,-94),(14,-124),(-14,-124),(-12,-94)], BLACK, SW) + line([(-12,-97),(12,-97)],5,RED)
        + put(lid, x, y, .95, rot=r) + curve([(20,-66),(34,-54),(x-4,y+6)],10,'#999') + curve([(-22,-66),(-38,-50),(-32,-34)],10,'#999'))

def colossus(p, t):  # The Bell Tower
    s = ''
    for x, k in ((-46,-66),(44,66)):
        f = 1 + (.12 if (x < 0) == bool(p) else 0)
        q = [(x,-70),(k*f,-40),(k*.92*f,-8*(f-1)*8),(k*1.2*f,-8*(f-1)*8)]
        s += line(q,21,BLACK) + line(q,14,'#aaa')
    s += poly([(-62,-64),(-54,-250),(54,-250),(62,-64)], '#777', edge(WHITE, 4))
    for j in range(9):
        for i in range(-3, 4):
            x, y = i*17+(j%2)*8, -70-j*20
            if abs(x) < 48: s += poly([(x-7,y),(x+7,y),(x+7,y-14),(x-7,y-14)], ['#333','#999','#666','#444'][(i*3+j*5)%4])
    bell = blob([(-26,-156),(-20,-172),(-17,-200),(0,-214),(17,-200),(20,-172),(26,-156),(0,-151)], RED, edge(WHITE, 3)) + dot(0,-148,8,WHITE) + dot(-9,-184,5.4,WHITE) + dot(9,-184,5.4,WHITE)
    s += poly([(-38,-146),(-38,-215),(0,-246),(38,-215),(38,-146)], BLACK, edge(WHITE, 4)) + f'<g transform="rotate({(-9, 9)[p]} 0 -214)">{bell}</g>'
    s += poly([(-70,-248),(0,-350),(70,-248)], BLACK, edge(WHITE, 4)) + ''.join(line([(-52+i*15,-256),(-6+i*1.8,-334)],2.4,WHITE) for i in range(8)) + line([(0,-350),(0,-384)],5,WHITE) + line([(-12,-370),(12,-370)],5,WHITE)
    s += poly([(-22,-64),(-22,-104),(0,-126),(22,-104),(22,-64)], BLACK, edge(WHITE, 4))
    s += ''.join(poly([(x,-64),(x+5.5,-80),(x+11,-64)], WHITE) for x in (-22,-11,0,11)) + ''.join(poly([(x,-108+abs(x+5)*.5),(x+5,-90),(x+10,-108+abs(x+5)*.5)], WHITE) for x in (-15,-5,5))
    return s

# ---------------------------------------------------------------- things

def chest(): return poly([(-26,0),(-26,-24),(26,-24),(26,0)], '#888', SW) + blob([(-26,-24),(-24,-38),(0,-44),(24,-38),(26,-24)], '#555', SW) + line([(-26,-24),(26,-24)],4,BLACK) + poly([(-6,-30),(6,-30),(6,-14),(-6,-14)], RED, SW) + dot(0,-21,2.2,WHITE)
def coins(): return ''.join(dot(x,y,9,WHITE,S,5.5) + dot(x,y,5,'#888','',2.6) for x, y in ((-12,-5),(10,-4),(-2,-9),(-9,-14),(7,-13),(-1,-19)))
def recruit():
    return blob([(-34,0),(-24,-12),(-8,-15),(10,-14),(26,-11),(35,0),(0,5)], '#555', SW) + bone([(0,-8),(2,-38)],5.4) + ''.join(bone([(2,-40),(x,y)],3) for x, y in ((-12,-50),(-5,-60),(3,-63),(11,-59),(17,-47))) + put(gravestone(), -24, -7, .8)
def shrine():
    return poly([(-24,0),(-24,-10),(24,-10),(24,0)], '#777', SW) + poly([(-18,-10),(-18,-58),(0,-82),(18,-58),(18,-10)], '#999', SW) + poly([(-11,-10),(-11,-50),(0,-65),(11,-50),(11,-10)], BLACK, edge(WHITE,2)) + skull(-1,-30,.9) + candle(-28,0,1.1) + candle(28,0,1.1)
def gate():
    s = blob([(-52,0),(-52,-74),(-30,-110),(0,-122),(30,-110),(52,-74),(52,0)], '#999', edge(WHITE,3)) + blob([(-36,0),(-36,-70),(-20,-94),(0,-102),(20,-94),(36,-70),(36,0)], BLACK, edge(WHITE,3))
    s = s.replace('Z"', 'L-52 0Z"', 1)
    for i in range(6): s += poly([(-30+i*10,-4),(-22+i*10,-4),(-2+i*1.6,-76),(-4+i*1.6,-76)], RED)
    return s + poly([(-60,2),(60,2),(60,-7),(-60,-7)], '#bbb', SW) + skull(-1,-106,1)
def gravestone(): return poly([(-13,0),(-13,-26),(-8,-36),(8,-36),(13,-26),(13,0)], '#777', edge(WHITE,2)) + line([(0,-29),(0,-10)],3.4,BLACK) + line([(-6,-23),(6,-23)],3.4,BLACK)
def slab(): return put(poly([(-10,0),(-12,-32),(10,-34),(13,0)], '#555', edge(WHITE,2)) + ''.join(line([(-6,-26+i*7),(7,-27+i*7)],1.8,WHITE) for i in range(3)), 0, 0, 1, rot=-7)
def cross(): return line([(0,0),(0,-40)],9,BLACK) + line([(-12,-28),(12,-28)],9,BLACK) + line([(0,0),(0,-40)],5.4,'#bbb') + line([(-12,-28),(12,-28)],5.4,'#bbb')
def urn(): return blob([(-7,0),(-5,-6),(-13,-20),(-8,-32),(8,-32),(13,-20),(5,-6),(7,0)], '#777', SW) + poly([(-10,-32),(10,-32),(5,-39),(-5,-39)], '#bbb', S)
def tree():
    b = [([(0,0),(-3,-26),(2,-50),(-2,-74)],8), ([(0,-42),(18,-60),(20,-78)],4.6), ([(-1,-54),(-18,-66),(-26,-82)],4.6), ([(13,-55),(30,-62),(38,-74)],3), ([(-14,-64),(-30,-64),(-38,-72)],3), ([(-2,-72),(8,-88),(6,-100)],3.2), ([(-2,-72),(-10,-88),(-8,-98)],2.8)]
    return ''.join(curve(p, w+3.6, BLACK) for p, w in b) + ''.join(curve(p, w, '#aaa') for p, w in b)
def fence():
    return ''.join(line([(x,0),(x,-26)],2.8,WHITE) + poly([(x-3.6,-26),(x,-34),(x+3.6,-26)], WHITE) for x in range(-20,21,8)) + line([(-24,-8),(24,-8)],2.6,WHITE) + line([(-24,-20),(24,-20)],2.6,WHITE)

# ---------------------------------------------------------------- effects and shots (drawn pointing right, centred)

def star(n, r1, r2, f, x=''): return poly([(math.cos(i*math.pi/n)*(r1 if i%2 else r2), math.sin(i*math.pi/n)*(r1 if i%2 else r2)) for i in range(2*n)], f, x)
FX = {
    'burst': ''.join(poly([(math.cos(a)*18-math.sin(a)*2.6, math.sin(a)*18+math.cos(a)*2.6), (math.cos(a)*18+math.sin(a)*2.6, math.sin(a)*18-math.cos(a)*2.6), (math.cos(a)*r, math.sin(a)*r)], WHITE) for i in range(18) for a, r in [(i*math.pi/9, 48 if i%2 else 36)]),
    'bones': bone([(-22,-14),(-4,-22)],4) + bone([(8,-20),(22,-6)],4) + bone([(-20,10),(-6,20)],4) + bone([(6,20),(20,12)],4) + skull(0,6,.9),
    'note': line([(-5,10),(-5,-16),(11,-20),(11,5)],3.4,WHITE) + line([(-5,-15),(11,-19)],6,WHITE) + dot(-9,11,5.6,WHITE,'',4.4) + dot(7,6,5.6,WHITE,'',4.4),
    'heal': blob([(0,14),(-14,0),(-13,-11),(-5,-13),(0,-7),(5,-13),(13,-11),(14,0)], RED, SW),
    'arrow': line([(-22,0),(16,0)],4,WHITE) + poly([(13,-7),(27,0),(13,7)], RED, S) + line([(-22,0),(-29,-6)],3,WHITE) + line([(-22,0),(-29,6)],3,WHITE),
    'fireskull': blob([(-30,-3),(-18,-12),(-4,-14),(12,-8),(13,8),(-4,14),(-18,11),(-26,8)], RED, S) + skull(2,6,.75),
    'ember': dot(0,0,13,WHITE,S) + dot(0,0,8.6,RED),
}

# ---------------------------------------------------------------- loot icons: 100 by 100, centred at (0, -50)

def lifted(s): return put(s, 0, -50)
LOOT = {
    'twinString': lifted(blob([(-13,42),(-20,20),(-9,6),(-15,-10),(0,-20),(15,-10),(9,6),(20,20),(13,42),(0,47)], RED, SW) + line([(0,-18),(0,-46)],7,WHITE) + ''.join(line([(x,-44),(x*2.4,36)],1.8,WHITE) for x in (-2,2))),
    'needleTips': lifted(''.join(put(line([(-34,34),(28,-28)],4.4,WHITE) + poly([(20,-34),(42,-42),(34,-20)], RED, SW), x, x*.9) for x in (-9,9))),
    'spikedPlate': lifted(star(8,30,46,WHITE,S) + dot(0,0,26,'#777',S) + dot(0,0,9,RED,S)),
    'redCharm': lifted(curve([(-24,-42),(0,-12),(24,-42)],4,WHITE) + blob([(0,42),(-25,14),(-23,-7),(-9,-11),(0,0),(9,-11),(23,-7),(25,14)], RED, SW)),
    'lastSpark': lifted(skull(-1,20,2) + blob([(-16,-16),(-14,-34),(-5,-28),(3,-48),(9,-30),(17,-36),(17,-14),(0,-22)], RED, SW)),
    'chainFuse': lifted(dot(-6,12,29,'#555',SW) + curve([(10,-14),(20,-32),(34,-26)],5,WHITE) + put(star(6,5,13,RED), 36, -25) + dot(-16,3,6,WHITE)),
    'echoBell': lifted(blob([(-9,-34),(-16,2),(-34,28),(34,28),(16,2),(9,-34)], RED, SW) + dot(0,34,8,WHITE,S) + line([(0,-34),(0,-46)],7,WHITE)),
    'sharpCup': lifted(blob([(-28,-36),(-22,-2),(-5,10),(-5,30),(-20,40),(20,40),(5,30),(5,10),(22,-2),(28,-36)], '#999', SW) + poly([(-24,-30),(24,-30),(19,-10),(-19,-10)], RED)),
    'bannerPin': lifted(line([(-24,44),(-24,-44)],6,WHITE) + poly([(-21,-42),(36,-36),(20,-16),(36,4),(-21,2)], RED, SW) + skull(-2,-14,.8)),
    'smallBand': lifted(''.join(skull(x, y, 1.25) for x, y in ((-24,-2),(23,-2),(-1,34)))),
    'hotCoals': lifted(poly([(-34,8),(34,8),(24,38),(-24,38)], '#666', SW) + ''.join(blob([(x-10,8),(x-8,-14),(x,-10-h),(x+8,-12),(x+10,8)], RED, SW) for x, h in ((-19,16),(19,16),(0,34)))),
    'quickReel': lifted(''.join(put(line([(-14,24),(-14,-26),(20,-34),(20,14)],6,c) + line([(-14,-23),(20,-31)],11,c) + dot(-23,25,11,c,'',8.5) + dot(11,15,11,c,'',8.5), 0, 0, 1) for c in (WHITE,))),
    'longLamp': lifted(poly([(-19,-18),(19,-18),(24,30),(-24,30)], RED, SW) + poly([(-24,-18),(24,-18),(0,-38)], '#999', SW) + poly([(-28,30),(28,30),(28,40),(-28,40)], '#999', SW) + curve([(-10,-34),(0,-50),(10,-34)],4,WHITE) + blob([(0,24),(-8,12),(0,-8),(8,12)], WHITE)),
    'oldSigil': lifted(dot(0,0,40,'#444',SW) + star(5,17,37,WHITE) + dot(0,0,9,RED)),
    'march': lifted(dot(0,6,33,RED,SW,28) + dot(0,1,26,'#ccc',S,18) + line([(-38,-40),(-7,-2)],6,WHITE) + line([(38,-40),(9,-2)],6,WHITE) + dot(-6,0,5,BLACK) + dot(9,0,5,BLACK)),
    'reel': lifted(put(line([(-14,26),(-14,-26),(20,-34),(20,16)],7,RED) + line([(-14,-23),(20,-31)],13,RED) + dot(-23,27,12,RED,'',9) + dot(11,17,12,RED,'',9), 0, 0) + ''.join(line([(-44,y),(-30-i*3,y)],4,WHITE) for i, y in enumerate((-24,-8,8)))),
    'lament': lifted(blob([(-40,44),(-26,30),(0,26),(26,30),(40,44)], '#666', SW) + put(bone([(0,0),(2,-34)],7) + ''.join(bone([(2,-36),(x,y)],4.4) for x, y in ((-18,-48),(-8,-62),(3,-66),(14,-60),(24,-44))), 0, 30, 1.02)),
}

# ---------------------------------------------------------------- the sheet

TIERED = dict(guard=guard, ward=ward, blade=blade, breaker=breaker, torch=torch, bow=bow, lobber=lobber, chill=chill, mender=mender, caller=caller)
PLAIN = dict(wisp=wisp, hulk=hulk, captain=captain, grunt=grunt, runner=runner, spitter=spitter, brute=brute)
THINGS = dict(chest=chest, cache=coins, recruit=recruit, shrine=shrine, exit=gate)
DECOR = dict(decor0=gravestone, decor1=slab, decor2=cross, decor3=urn, decor4=tree, decor5=fence)
# icon crops: centre x, centre y, zoom
CROP = {'guard': (0,-50,1.35), 'ward': (6,-54,1.35), 'blade': (6,-80,1.4), 'breaker': (10,-82,1.35), 'torch': (0,-82,1.28), 'bow': (18,-62,1.35), 'lobber': (1,-92,1.3), 'chill': (1,-62,1.4), 'mender': (0,-66,1.6), 'caller': (4,-82,1.3), 'captain': (4,-88,1.35)}
BOX = 230        # art units of room for each figure

def main():
    figures = []  # name, svg, anchor in the box, extra scale
    for n, f in TIERED.items(): figures += [(f'{n}{t}{"ab"[p]}', f(p, t)) for t in (1,2,3) for p in (0,1)]
    for n, f in PLAIN.items(): figures += [(f'{n}1{"ab"[p]}', f(p, 1)) for p in (0,1)]
    for n, f in {**THINGS, **DECOR}.items(): figures.append((n, f()))
    figures += [(n, put(s, 0, -60)) for n, s in FX.items()]
    sprites = render(figures, BOX, K, (BOX/2, BOX-40))
    for n in FX: sprites[n]['pivot'] = (sprites[n]['pivot'][0], sprites[n]['pivot'][1] - 60*K)
    sprites.update(render([(f'colossus1{"ab"[p]}', colossus(p, 1)) for p in (0,1)], 440, 1.15, (220, 410)))
    icons = [(f'icon_{n}', put(TIERED[n](0,1) if n in TIERED else captain(0,1), -x*z, -(y+50)*z, z)) for n, (x, y, z) in CROP.items()] + [(f'icon_{n}', s) for n, s in LOOT.items()]
    sprites.update(render(icons, 100, 1.28, (50, 100), trim=False))
    pack(sprites)
    title()

def render(figures, box, k, anchor, trim=True):
    cols = 10
    rows = math.ceil(len(figures) / cols)
    body = ''.join(f'<svg x="{i%cols*box}" y="{i//cols*box}" width="{box}" height="{box}">{put(s, *anchor)}</svg>' for i, (_, s) in enumerate(figures))
    a = rasterize(body, cols*box, rows*box, k)
    px, out = round(box*k), {}
    for i, (name, _) in enumerate(figures):
        x, y = round(i%cols*box*k), round(i//cols*box*k)
        c = carve_sprite(a[y:y+px, x:x+px], k, seed=i, pitch=6.5 if trim else 5)
        ax, ay = anchor[0]*k, anchor[1]*k
        if trim:
            ys, xs = np.nonzero(c[..., 3] > .02)
            x0, x1, y0, y1 = xs.min(), xs.max()+1, ys.min(), ys.max()+1
            assert x0 > 0 and y0 > 0 and x1 < px and y1 < px, f'{name} does not fit its box'
            c, ax, ay = c[y0:y1, x0:x1], ax-x0, ay-y0
        out[name] = dict(img=c, pivot=(ax, ay), k=k)
    return out

def pack(sprites):
    sheet, frames = np.zeros((SHEET, SHEET, 4)), {}
    x = y = shelf = 0
    for name, s in sorted(sprites.items(), key=lambda kv: -kv[1]['img'].shape[0]):
        h, w = s['img'].shape[:2]
        if x + w + 4 > SHEET: x, y, shelf = 0, y + shelf, 0
        if shelf == 0: shelf = h + 4
        assert y + h <= SHEET, 'the sheet is full'
        sheet[y:y+h, x:x+w] = s['img']
        frames[name] = dict(frame=dict(x=x, y=y, w=w, h=h), pivot=dict(x=round(s['pivot'][0]/w, 4), y=round(s['pivot'][1]/h, 4)), k=s['k'])
        x += w + 4
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray((sheet*255).astype(np.uint8)).save(f'{OUT}/sheet.webp', quality=88, method=6, exact=False)
    with open(f'{OUT}/sheet.json', 'w') as f: json.dump(dict(frames=dict(sorted(frames.items()))), f, separators=(',', ':'))
    print(f'{len(frames)} frames, sheet used to row {y+shelf} of {SHEET}, {os.path.getsize(f"{OUT}/sheet.webp")//1024} KB')

def title():
    at = lambda s, x, y, z, flip=False: (y, put(s, x, y, z, flip))
    F = [at((gravestone, slab, cross)[i%3](), x, y, 1.15) for i, (x, y) in enumerate(((70,330),(210,292),(1010,280),(60,560),(170,660),(1210,640),(1090,690),(760,276),(1230,470)))]
    F += [at(tree(), 130, 300, 1.7), at(tree(), 1190, 300, 1.4, True)]
    F += [at(captain(0,1), 640, 560, 1.75), at(guard(0,1), 440, 560, 1.4, True), at(blade(1,1), 850, 540, 1.4), at(bow(0,1), 960, 640, 1.35), at(mender(0,1), 330, 640, 1.35), at(torch(0,1), 760, 670, 1.35), at(lobber(1,1), 530, 690, 1.35, True), at(chill(1,1), 240, 540, 1.3), at(caller(0,1), 1060, 540, 1.3)]
    a = rasterize(''.join(c for _, c in sorted(F)), 1280, 720, 1.25)
    o = carve_scene(a, 1.25, 640, 520, (640, 130, 96, 262))
    Image.fromarray((o*255).astype(np.uint8)).save(f'{OUT}/title.webp', quality=72, method=6)
    print(f'title {os.path.getsize(f"{OUT}/title.webp")//1024} KB')

main()
