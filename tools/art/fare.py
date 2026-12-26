"""Art for Dead Fare and the cab between worlds: python3 tools/art/fare.py
Needs numpy, scipy, Pillow and Playwright. Writes src/theme/worlds/fare/art/. PREVIEW=path also writes an overview."""
import json, sys
from comic import *

OUT = os.path.join(HERE, '../../src/theme/worlds/fare/art')
K, SHEET = 1.42, 2048
B_, Y_, P_, W_, D_ = INKK, YEL, PINK, PAPER, DEAD
S = edge(B_, 2.4)
RED, WOOD, STEEL = '#e0203a', '#8a5a2a', '#7f8cb8'

# ---------------------------------------------------------------- pieces

def legs(p, w=10, spread=10, c=B_, shoe=B_, hip=-40):
    """Two steps of a walk."""
    if p == 0: q = [[(-5,hip),(-spread,hip/2),(-spread-3,-2)], [(5,hip),(spread+3,hip/2),(spread+6,-2)]]
    else: q = [[(-5,hip),(-spread+4,hip/2),(-spread+7,-2)], [(5,hip),(spread-1,hip/2-3),(spread-6,-8)]]
    s = ''
    for l in q:
        x, y = l[2]
        s += line(l, w, c) + poly([(x-w*.6,y+3),(x+w*1.15,y+3),(x+w*.8,y-4),(x-w*.5,y-4)], shoe)
    return s
def hand(x, y, r=4.4): return dot(x, y, r, D_, edge(B_, 1.6))
def arm(q, w=8, c=B_, h=4.4): return curve(q, w, c) + hand(*q[-1], h)
def face(x=0, y=-94, r=10): return dot(x, y, r, D_, edge(B_, 2))
def eyes(x, y, gap=5, r=1.6, c=B_):
    """Crossed out: they are dead, after all."""
    d = r * 1.25
    return ''.join(line([(q-d,y-d),(q+d,y+d)],1.7,c) + line([(q-d,y+d),(q+d,y-d)],1.7,c) for q in (x-1, x+gap+1))
def hollow(x, y, gap, r): return ''.join(dot(q, y, r, B_, '', r*1.25) + dot(q+.6, y+r*.3, r*.36, P_) for q in (x, x+gap))
def star(n, r1, r2, f, x='', cx=0, cy=0, a0=0): return poly([(cx + math.cos(a0+i*math.pi/n)*(r1 if i % 2 else r2), cy + math.sin(a0+i*math.pi/n)*(r1 if i % 2 else r2)) for i in range(2*n)], f, x)
def flame(x, y, s=1.0): return put(blob([(-8,0),(-9,-12),(-3,-10),(0,-26),(5,-13),(10,-15),(8,0),(0,4)], '#ff7a1f', S) + blob([(-4,0),(-4,-7),(0,-14),(4,-7),(4,0)], Y_), x, y, s)
def sway(s, p, a=3): return f'<g transform="rotate({(-a, a)[p]})">{s}</g>'

def legend(s, t, top=-108):
    """Three passengers step out as one: the other two show behind, and a legend gets a crown and a splash."""
    if t == 1: return s
    ghosts = lambda c, d, z: put(flat(s, c), -d, 0, z) + put(flat(s, c), d, 0, z)
    if t == 2: return ghosts('#3552d6', 13, .94) + s
    crown = poly([(-12,top+4),(-15,top-13),(-6,top-5),(0,top-18),(6,top-5),(15,top-13),(12,top+4)], Y_, S) + dot(0, top-2, 2.4, P_)
    return star(13, 46, 66, Y_, edge(B_, 3), 0, -54, .12) + ghosts('#ff8a1f', 15, .95) + s + crown

# ---------------------------------------------------------------- the driver and the passengers

def captain(p, t):
    coat = poly([(-15,-84),(14,-84),(19,-36),(25,-18),(-24,-18),(-19,-40)], Y_, S)
    checks = ''.join(poly([(-20+i*5.6,-27+(i%2)*4),(-14.4+i*5.6,-27+(i%2)*4),(-14.4+i*5.6,-23+(i%2)*4),(-20+i*5.6,-23+(i%2)*4)], B_) for i in range(7))
    r = (0, -5)[p]
    ticket = put(poly([(-8,-9),(9,-12),(12,10),(-5,13)], W_, S) + line([(-3,-4),(5,-5)],2,P_) + line([(-2,2),(6,1)],2,B_), 44, -80+r)
    return (legs(p) + coat + checks + poly([(-6,-84),(6,-84),(0,-52)], W_) + poly([(-2,-80),(2,-80),(3,-60),(0,-55),(-3,-60)], P_)
        + arm([(-14,-78),(-25,-60),(-18,-44)],8,Y_) + face(0,-94,10) + poly([(-11,-96),(11,-96),(9,-90),(3,-90),(1,-93),(-1,-90),(-8,-90)], B_)
        + poly([(-13,-98),(15,-98),(26,-93),(11,-94)], B_) + blob([(-13,-98),(-15,-110),(0,-115),(14,-110),(13,-98)], Y_, S) + line([(-12,-101),(13,-101)],3.4,B_)
        + arm([(13,-78),(28,-68),(39,-76+r)],8,Y_) + ticket)

def guard(p, t):  # Bouncer
    s = legs(p, 14, 15) + blob([(-40,-84),(-34,-38),(0,-30),(34,-38),(40,-84),(22,-103),(-22,-103)], B_)
    a, b = ((-46,-40),(48,-44)) if p else ((-48,-44),(46,-38))
    s += arm([(-35,-86),(-51,-62),a],17,B_,8) + arm([(35,-86),(52,-64),b],17,B_,8) + poly([(-11,-99),(11,-99),(0,-58)], W_) + poly([(-7,-93),(7,-93),(4,-88),(7,-83),(-7,-83),(-4,-88)], P_)
    return legend(s + dot(1,-109,12.5,D_,S) + poly([(-10,-114),(13,-114),(11,-107),(3,-107),(1,-111),(-2,-107),(-9,-107)], B_) + curve([(-4,-101),(5,-102)],1.8,B_) + curve([(-14,-96),(-24,-76)],1.8,'#5e6fb0') + dot(-24,-74,4,W_), t, -121)

def ward(p, t):  # Crossing guard with a STOP sign
    r = (-7, 9)[p]
    sign = put(line([(0,34),(0,-26)],4.4,W_) + poly([(math.cos(math.pi/8+i*math.pi/4)*19, -40+math.sin(math.pi/8+i*math.pi/4)*19) for i in range(8)], RED, edge(W_, 3)) + ''.join(line([(x,-36),(x*1.15,h)],4,W_) for x, h in ((-6,-49),(-2,-53),(2.4,-52),(6.6,-48))) + blob([(-8,-38),(8,-39),(6,-28),(-5,-28)], W_) + line([(-6,-32),(-11,-39)],3.6,W_), 29, -72, 1.1, rot=r)
    s = legs(p, 9) + poly([(-17,-84),(17,-84),(24,-18),(-24,-18)], '#ff8a1f', S) + line([(-19,-46),(20,-46)],5,W_) + line([(-22,-30),(22,-30)],5,W_) + poly([(-6,-84),(6,-84),(0,-66)], W_)
    s += arm([(-15,-78),(-27,-62),(-22,-46)],8,'#ff8a1f') + face() + blob([(-12,-90),(-13,-104),(12,-104),(13,-92),(9,-98),(-8,-98)], W_, edge(B_,1.8)) + poly([(-15,-101),(16,-101),(11,-106),(9,-114),(-9,-114),(-11,-106)], B_) + line([(-10,-107),(10,-107)],3,Y_) + eyes(-2,-92)
    return legend(s + sign + arm([(15,-78),(25,-66),(29,-58)],8,'#ff8a1f'), t, -114)

def blade(p, t):  # Bride with a cake knife
    r = (0, 16)[p]
    knife = put(poly([(-3.5,0),(4,0),(10,-36),(1,-44),(-3,-34)], W_, S) + line([(0,8),(0,-2)],5,B_), 34, -86, 1.05, rot=r)
    veil = blob([(-4,-106),(-22,-98),(-34,-62),(-46,-34),(-28,-42),(-14,-74)], '#c9d2f2', edge(B_,2))
    hem = (0, 5)[p]
    s = veil + poly([(-9,-76),(9,-76),(12,-50),(33+hem,0),(18,-5),(7,2),(-6,-4),(-19,2),(-33+hem,-2),(-12,-50)], W_, S) + ''.join(line([(x*.3,-50),(x+hem,-5)],1.8,B_) for x in (-22,-8,7,22))
    s += line([(-12,-51),(12,-51)],4.4,P_) + curve([(-8,-72),(-20,-60),(-12,-50)],6,D_) + face(1,-88,9.6) + blob([(-11,-82),(-13,-101),(2,-108),(15,-97),(9,-94),(-2,-97),(-6,-82)], B_) + eyes(2,-88,6) + curve([(3,-82),(8,-83)],1.8,P_)
    s += ''.join(dot(x, y, 2.8, P_) for x, y in ((-8,-104),(-1,-108),(6,-106)))
    return legend(s + knife + arm([(9,-72),(25,-74),(33,-84)],6,D_), t, -110)

def breaker(p, t):  # Boxer
    a, b = (((-20,-62),(40,-82)), ((-30,-74),(26,-60)))[p]
    glove = lambda x, y: blob([(x-10,y+6),(x-11,y-7),(x+2,y-12),(x+12,y-4),(x+9,y+8),(x-2,y+10)], RED, S) + line([(x-6,y+7),(x+4,y+9)],3,W_)
    s = legs(p, 11, 13, D_, B_) + poly([(-17,-50),(17,-50),(22,-24),(3,-26),(0,-34),(-3,-26),(-22,-24)], P_, S) + line([(-17,-49),(17,-49)],5,Y_) + blob([(-20,-84),(-16,-50),(0,-47),(16,-50),(20,-84),(0,-90)], D_, S)
    s += curve([(-13,-74),(0,-69),(13,-74)],2,B_) + line([(0,-68),(0,-54)],1.8,B_) + curve([(-17,-80),(-29,-68),a],9,D_) + face(1,-98,11) + eyes(-1,-99,7,2) + line([(-6,-104),(2,-101)],2.2,B_) + line([(5,-101),(12,-104)],2.2,B_) + curve([(-1,-91),(7,-91)],2.2,B_) + poly([(-10,-104),(-6,-111),(8,-111),(12,-105)], B_)
    return legend(s + glove(*a) + curve([(17,-80),(27,-72),b],9,D_) + glove(*b), t, -112)

def torch(p, t):  # Grill cook with a burning pan
    r = (-8, 10)[p]
    pan = put(line([(-4,2),(-22,8)],4.4,B_) + poly([(-4,-3),(28,-6),(24,6),(0,8)], '#3a3f5e', S) + flame(6,-4,1.05) + flame(19,-5,.85), 36, -58, 1, rot=r)
    s = legs(p) + poly([(-17,-82),(17,-82),(21,-20),(-21,-20)], W_, S) + poly([(-11,-66),(11,-66),(17,-20),(-17,-20)], P_, S) + blob([(-8,-45),(-3,-49),(0,-47),(3,-49),(8,-45),(0,-39)], W_) + line([(-7,-45),(7,-45)],1.4,P_) + line([(-6,-32),(6,-32)],2,W_)
    s += arm([(-15,-76),(-27,-60),(-20,-46)],8,W_) + face(0,-93,10.5) + curve([(-8,-89),(0,-86),(8,-89)],4.2,B_) + eyes(-2,-96) + blob([(-12,-102),(-18,-114),(-7,-120),(0,-125),(8,-120),(19,-113),(12,-102)], W_, S)
    return legend(s + pan + arm([(15,-76),(22,-62),(19,-50)],8,W_), t, -122)

def bow(p, t):  # Hitman
    s = legs(p, 9) + poly([(-15,-84),(14,-84),(20,-40),(29,-13),(4,-22),(-27,-11),(-19,-44)], '#2a3358', S) + line([(-7,-82),(4,-28)],2.4,BLUE) + poly([(-6,-84),(7,-84),(1,-68)], W_) + poly([(-1,-82),(3,-82),(2,-68)], B_)
    s += arm([(-13,-78),(-24,-62),(-17,-46)],8,'#2a3358') + face(0,-93,9.4) + poly([(-20,-97),(23,-101),(20,-96),(11,-97),(9,-113),(-9,-112),(-11,-96)], B_) + poly([(-10.5,-98),(11,-100),(10.5,-104),(-10,-102)], BLUE) + dot(4,-92,1.8,B_) + line([(6,-87),(14,-85)],2,W_)
    y = (0, -3)[p]
    return legend(s + curve([(12,-77),(26,-74),(36,-75+y)],8,'#2a3358') + poly([(33,-82+y),(68,-84+y),(68,-77+y),(43,-74+y),(41,-64+y),(34,-65+y)], B_, edge(STEEL,1.6)) + hand(37,-74+y), t, -113)

def lobber(p, t):  # Bartender with a burning cocktail
    y = (-4, 5)[p]
    drink = put(poly([(-6,0),(6,0),(7,-20),(3,-26),(3,-34),(-3,-34),(-3,-26),(-7,-20)], '#3fae7a', S) + line([(-6,-10),(6,-10)],6,W_) + flame(0,-34,.8), 33, -92+y, 1, rot=(-10,12)[p])
    s = legs(p) + poly([(-16,-84),(16,-84),(19,-20),(-19,-20)], W_, S) + poly([(-16,-84),(-5,-84),(-1,-52),(-18,-46)], '#7a2bd0', S) + poly([(16,-84),(5,-84),(1,-52),(18,-46)], '#7a2bd0', S) + poly([(-7,-82),(7,-76),(7,-82),(-7,-76)], P_, S)
    s += curve([(-14,-78),(-27,-66),(-24,-54)],8,W_) + poly([(-37,-52),(-13,-55),(-13,-50),(-37,-47)], STEEL, S) + poly([(-31,-52),(-23,-53),(-22,-66),(-33,-65)], Y_, S) + face() + poly([(-10,-99),(-9,-106),(6,-109),(12,-101),(3,-103)], B_) + eyes(-1,-95) + curve([(-6,-89),(1,-91),(3,-91),(10,-89)],2.6,B_)
    return legend(s + drink + arm([(14,-78),(27,-74),(33,-90+y)],8,W_), t, -109)

def chill(p, t):  # Ice cream man
    cone = lambda x, y, z=1.0, r=0: put(poly([(-7,0),(7,0),(0,18)], '#e0a45a', S) + dot(0,-5,8.6,'#9fe8ff',S) + dot(-1,-16,6.6,W_,S) + dot(1,-24,3,P_), x, y, z, rot=r)
    stripes = ''.join(line([(x,-81),(x*1.24,-22)],3.6,'#59b8e8') for x in (-12,-4,4,12))
    s = legs(p, 9, 10, W_) + poly([(-16,-84),(16,-84),(20,-20),(-20,-20)], W_, S) + stripes + poly([(-7,-83),(7,-77),(7,-83),(-7,-77)], P_, S) + face() + eyes(-1,-94) + curve([(-3,-88),(2,-86),(7,-88)],2,B_) + blob([(-12,-99),(-10,-109),(10,-110),(13,-100)], W_, S) + line([(-12,-100),(14,-101)],3.4,'#59b8e8')
    a = (-5, 4)[p]
    return legend(s + cone(-30,-62-a,1.05,-10) + arm([(-14,-78),(-27,-66),(-30,-54-a)],7.6,W_) + cone(33,-76+a,1.25,12) + arm([(14,-78),(27,-70),(31,-66+a)],7.6,W_), t, -111)

def mender(p, t):  # Nurse
    y = (0, -4)[p]
    s = legs(p, 7, 8, D_, W_) + poly([(-11,-78),(11,-78),(10,-54),(20,-24),(-20,-24),(-10,-54)], W_, S) + poly([(-2,-72),(2,-72),(2,-68),(6,-68),(6,-64),(2,-64),(2,-60),(-2,-60),(-2,-64),(-6,-64),(-6,-68),(-2,-68)], P_) + line([(-10,-53),(10,-53)],3,P_)
    s += curve([(-10,-73),(-22,-62),(-12,-50)],6,D_) + face(0,-88,9.6) + blob([(-12,-74),(-13,-98),(3,-102),(13,-94),(11,-88),(4,-95),(-6,-92),(-8,-80)], B_) + eyes(2,-87,5) + curve([(3,-82),(7,-82)],1.8,P_) + poly([(-11,-96),(11,-98),(13,-108),(-12,-106)], W_, S) + poly([(-1.6,-106),(1.6,-106),(1.6,-98),(-1.6,-98)], P_) + poly([(-4,-103.4),(4,-103.4),(4,-100.4),(-4,-100.4)], P_)
    bag = poly([(27,-86+y),(43,-86+y),(43,-62+y),(27,-62+y)], P_, S) + poly([(30,-83+y),(40,-83+y),(40,-78+y),(30,-78+y)], W_) + curve([(35,-62+y),(33,-48),(20,-42)],2,P_)
    return legend(s + bag + arm([(10,-73),(22,-66),(30,-69+y)],6,D_), t, -108)

def caller(p, t):  # Medium with a crystal ball
    y = (0, -4)[p]
    s = blob([(-14,-80),(-26,-10),(-12,-2),(0,-6),(12,-2),(26,-10),(14,-80),(0,-86)], '#7a2bd0', S) + ''.join(star(5,1.6,4,Y_,'',x,z) for x, z in ((-12,-24),(12,-18),(-2,-40))) + curve([(-12,-76),(0,-64),(12,-76)],3,Y_) + dot(0,-62,3.4,P_)
    s += blob([(-15,-78),(-16,-100),(0,-112),(16,-100),(15,-78),(0,-72)], '#4a1a86', S) + face(0,-92,10) + hollow(-4,-91,8,3) + poly([(-13,-94),(13,-96),(15,-106),(2,-114),(-14,-106)], P_, S) + dot(0,-103,3.6,Y_,edge(B_,1.4)) + dot(-13,-86,2.8,Y_) + dot(12,-87,2.8,Y_)
    ball = dot(0,-46+y,14,'#9fe8ff',S) + blob([(-6,-42+y),(-5,-53+y),(3,-55+y),(7,-47+y),(3,-39+y)], W_) + eyes(-1,-49+y,4,1.3)
    return legend(s + ball + arm([(-13,-74),(-27,-56),(-17,-42+y)],7.4,'#7a2bd0') + arm([(13,-74),(27,-56),(17,-42+y)],7.4,'#7a2bd0'), t, -113)

def wisp(p, t):  # Ghost of a passenger
    d = (0, 4)[p]
    return put(blob([(-14,-34),(0,-50),(14,-34),(16,-12),(20-d,-1),(10,-6),(4+d,2),(-3,-6),(-10-d,1),(-15,-10)], '#cfe0ff', S) + hollow(-4,-34,10,3.8) + poly([(-5,-24),(-1,-27),(3,-24),(7,-27),(6,-17),(2,-20),(-2,-17)], B_), 0, -8)

def hulk(p, t):  # Poltergeist: a haunted heap of furniture
    a = (6, -6)[p]
    s = blob([(-30,-20),(-40,-66),(-22,-100),(0,-108),(24,-100),(42,-64),(30,-18),(16,-6),(0,-14),(-16,-4)], '#cfe0ff', S)
    s += put(poly([(-13,-12),(13,-12),(13,12),(-13,12)], WOOD, S) + line([(-13,-1),(13,-1)],2,B_) + dot(0,-6,1.8,Y_) + dot(0,6,1.8,Y_), -42, -56+a, 1.25, rot=-18) + put(line([(-9,18),(-9,-22),(9,-22),(9,18)],5,WOOD) + line([(-11,2),(11,2)],6,WOOD), 46, -62-a, 1.2, rot=20)
    return s + put(poly([(-12,0),(12,0),(8,-20),(-8,-20)], Y_, S) + line([(0,0),(0,10)],3,B_), 0, -106, 1.15, rot=-8) + dot(-10,-76,7,B_) + dot(13,-76,7,B_) + dot(-9,-77,2.4,P_) + dot(14,-77,2.4,P_) + blob([(-12,-52),(0,-60),(14,-52),(9,-36),(-7,-36)], B_)

# ---------------------------------------------------------------- hell

def horns(x, y, s=1.0): return put(curve([(-6,0),(-16,-4),(-19,-14),(-13,-20)],5.4,W_) + curve([(6,0),(16,-4),(19,-14),(13,-20)],5.4,W_), x, y, s)
def grunt(p, t):  # Repo man
    case = poly([(18,-40),(45,-40),(45,-19),(18,-19)], B_, edge(P_,2)) + poly([(27,-34),(36,-34),(36,-28),(27,-28)], P_)
    return (legs(p, 8) + poly([(-20,-84),(20,-84),(14,-34),(-14,-34)], B_) + poly([(-6,-84),(6,-84),(0,-58)], W_) + poly([(-1.6,-82),(1.6,-82),(2.4,-64),(0,-59),(-2.4,-64)], P_) + horns(0,-105) + poly([(-7,-85),(7,-85),(11,-98),(8,-109),(-8,-109),(-11,-98)], B_)
        + dot(-4,-99,2.7,Y_) + dot(5,-99,2.7,Y_) + line([(-4,-90),(5,-90)],2.2,W_) + curve([(-18,-80),(-27,-58),(-23,-38)],7.4,B_) + case + curve([(18,-80),(27,-58),(31,-41)],7.4,B_))
def runner(p, t):  # Process server, always late
    q = ([[(-4,-38),(-22,-30),(-36,-38)],[(4,-38),(22,-26),(30,-4)]], [[(-4,-38),(-10,-18),(-24,-6)],[(4,-38),(16,-30),(8,-12)]])[p]
    s = ''.join(line(l, 8, B_) + poly([(l[2][0]-4,l[2][1]+3),(l[2][0]+10,l[2][1]+2),(l[2][0]+7,l[2][1]-5),(l[2][0]-4,l[2][1]-4)], P_) for l in q)
    s += poly([(-13,-38),(9,-34),(28,-72),(4,-80)], B_) + poly([(12,-76),(22,-73),(10,-56)], W_) + curve([(8,-74),(-14,-70),(-24,-82)],6.4,B_) + horns(24,-93,.85) + poly([(16,-76),(28,-74),(35,-84),(31,-95),(18,-97),(12,-86)], B_) + dot(23,-87,2.6,Y_) + dot(31,-86,2.4,Y_) + poly([(22,-81),(32,-80),(27,-77)], W_)
    page = lambda x, y, r: put(poly([(-8,-10),(8,-10),(8,10),(-8,10)], W_, S) + line([(-4,-5),(4,-5)],1.6,B_) + line([(-4,0),(4,0)],1.6,B_) + line([(-4,5),(1,5)],1.6,P_), x, y, 1, rot=r)
    return s + curve([(22,-70),(36,-62),(48,-70)],6.4,B_) + page(52,-74,(10,24)[p]) + page(-34,-92+p*6,-20) + page(-46,-66-p*5,30)
def spitter(p, t):  # The devil's advocate
    r = (0, 10)[p]
    wig = ''.join(dot(x, y, 5.2, W_, edge(B_,1.6)) for x, y in ((-11,-84),(11,-84),(-12,-93),(12,-93),(-10,-102),(10,-102),(-4,-107),(4,-107)))
    scroll = put(poly([(-9,-14),(9,-14),(9,14),(-9,14)], W_, S) + dot(0,-14,4,W_,S,3) + ''.join(line([(-5,y),(5,y)],1.6,B_) for y in (-7,-2,3)) + dot(3,9,3,P_), 36, -76, 1.1, rot=r)
    return (legs(p, 7) + poly([(-15,-82),(15,-82),(26,-12),(9,-17),(0,-11),(-9,-17),(-26,-12)], B_) + line([(-6,-62),(-10,-18)],2,P_) + line([(6,-62),(10,-18)],2,P_) + poly([(-6,-82),(6,-82),(5,-62),(0,-66),(-5,-62)], W_) + horns(0,-107,.9) + wig
        + dot(0,-93,9.6,B_) + dot(-4,-94,3.8,Y_,edge(W_,1.4)) + dot(5,-94,3.8,Y_,edge(W_,1.4)) + line([(-3,-86),(5,-87)],2.2,W_) + curve([(-14,-76),(-25,-58),(-18,-46)],7.4,B_) + scroll + curve([(14,-76),(26,-62),(34,-68)],7.4,B_))
def brute(p, t):  # Bailiff
    r = (12, 38)[p]
    sign = put(line([(0,40),(0,-20)],6,WOOD) + poly([(-27,-20),(27,-20),(27,-54),(-27,-54)], W_, edge(B_,3)) + poly([(-13,-23),(-13,-38),(0,-50),(13,-38),(13,-23)], B_) + line([(-20,-24),(20,-50)],5,P_) + line([(-20,-50),(20,-24)],5,P_), 42, -76, 1.05, rot=r)
    s = legs(p, 15, 16) + blob([(-42,-90),(-36,-40),(0,-28),(36,-40),(42,-90),(20,-104),(-20,-104)], B_) + poly([(-10,-100),(10,-100),(0,-56)], W_) + poly([(-3,-98),(3,-98),(4,-70),(0,-62),(-4,-70)], P_) + sign
    s += curve([(-36,-88),(-54,-64),(-46,-42)],18,B_) + dot(-46,-38,8.4,'#5a2338',S) + curve([(36,-88),(50,-72),(42,-60)],18,B_) + dot(43,-58,8.4,'#5a2338',S) + horns(0,-120,1.55)
    return s + blob([(-15,-104),(-17,-122),(0,-129),(17,-122),(15,-104),(8,-94),(-8,-94)], B_) + dot(-6,-114,3.4,Y_) + dot(7,-114,3.4,Y_) + blob([(-9,-104),(9,-104),(7,-95),(-7,-95)], '#5a2338') + curve([(-3,-98),(0,-92),(4,-98)],2.4,Y_)

def colossus(p, t):  # The Landlord
    a = (0, 12)[p]
    s = ''
    for x, d in ((-44, 0 if p else -10), (44, -10 if p else 0)):
        s += line([(x*.8,-90),(x,-40),(x,-8+d)],44,B_) + poly([(x-26,4+d),(x+38,4+d),(x+28,-20+d),(x-22,-20+d)], B_, edge(P_,3))
    s += blob([(-92,-70),(-106,-150),(-116,-232),(-60,-276),(60,-276),(116,-232),(106,-150),(92,-70),(0,-56)], B_)
    s += curve([(-102,-230),(-158,-160),(-140,-86-a)],46,B_) + curve([(102,-230),(162,-196),(184,-244-a)],46,B_) + dot(0,-296,43,B_)
    s += poly([(-26,-260),(26,-260),(0,-130)], W_) + poly([(-7,-254),(7,-254),(11,-162),(0,-142),(-11,-162)], P_) + ''.join(dot(0,-116+i*18,4,Y_) for i in range(3)) + curve([(-54,-120),(-20,-96),(16,-104)],4,Y_)
    s += poly([(-94,-314),(94,-314),(60,-327),(53,-392),(-53,-392),(-60,-327)], B_, edge('#2a2a4a',2)) + poly([(-59,-327),(59,-327),(57,-341),(-57,-341)], P_)
    s += poly([(-36,-312),(-7,-302),(-30,-291)], Y_) + poly([(36,-312),(7,-302),(30,-291)], Y_) + poly([(-32,-281),(32,-281),(22,-264),(-22,-264)], W_) + ''.join(line([(x,-281),(x*.8,-264)],2.4,B_) for x in (-20,-10,0,10,20))
    s += dot(186,-256-a,24,D_,edge(B_,4)) + line([(190,-270-a),(202,-322-a)],8,WOOD) + dot(204,-330-a,7,Y_,edge(P_,3)) + dot(-140,-76-a,24,D_,edge(B_,4))
    ring = ''.join(line([(-140+x*.6,-32-a),(-140+x,2-a)],6,Y_) + dot(-140+x,8-a,6.4,Y_,edge(B_,2)) for x in (-24,-8,8,24))
    return s + dot(-140,-42-a,17,'none',f'stroke="{Y_}" stroke-width="5"') + ring

# ---------------------------------------------------------------- the street

def cab(beam=True):
    s = blob([(150,-46),(240,-70),(260,-10),(156,-22)], '#fff2a8', 'opacity="0.45"') if beam else ''
    s += poly([(-150,-34),(-160,-8),(160,-8),(156,-44),(110,-56),(74,-100),(-60,-100),(-98,-56),(-140,-50)], Y_, edge(B_,6)) + poly([(-50,-92),(4,-92),(4,-58),(-80,-58)], B_) + poly([(14,-92),(68,-92),(96,-58),(14,-58)], B_)
    s += poly([(24,-88),(40,-88),(28,-62),(18,-62)], '#5a78c8') + poly([(-44,-88),(-30,-88),(-52,-62),(-66,-62)], '#5a78c8')
    for i in range(14):
        for j in range(2):
            x, y = -140+i*20+j*10, -42+((i*0+j)%2)*8
            s += poly([(x,y),(x+10,y),(x+10,y+8),(x,y+8)], B_)
    s += ''.join(dot(x,-8,24,B_) + dot(x,-8,10,W_) + dot(x,-8,4,B_) for x in (-98,98)) + poly([(-34,-100),(38,-100),(33,-124),(-29,-124)], W_, edge(B_,5)) + text('TAXI',2,-104.5,21,P_)
    return s + dot(152,-34,8,W_,edge(B_,3)) + line([(-152,-40),(-152,-30)],8,P_)

def chest():  # lost luggage
    s = poly([(-30,0),(-30,-32),(30,-32),(30,0)], '#a5462a', S) + ''.join(line([(x,-31),(x,-1)],5,Y_) for x in (-17,17)) + curve([(-9,-33),(-8,-42),(8,-42),(9,-33)],5,B_) + poly([(-7,-20),(7,-20),(7,-10),(-7,-10)], W_, S)
    return s + put(poly([(-21,0),(-21,-20),(21,-20),(21,0)], '#2f6fae', S) + curve([(-6,-21),(-5,-28),(5,-28),(6,-21)],4,B_) + dot(-10,-10,4.4,P_) + dot(6,-11,3.6,Y_), 3, -34, .94, rot=-4)
def coins():
    s = ''.join(put(poly([(-19,-7),(19,-7),(19,7),(-19,7)], '#6fcf7a', S) + dot(0,0,5,W_,edge(B_,1.4)) + line([(-14,0),(-10,0)],2,B_) + line([(10,0),(14,0)],2,B_), x, y, 1, rot=r) for x, y, r in ((-4,-7,4),(4,-15,-7),(-1,-23,3)))
    return s + ''.join(dot(x,y,7,Y_,S,5) for x, y in ((-24,-5),(24,-6),(20,-13)))
def recruit():  # a soul waiting at the stop
    s = line([(24,0),(24,-104)],6,STEEL) + dot(24,-106,15,Y_,S) + text('BUS',24,-101,14,B_) + poly([(-34,-18),(12,-18),(12,-24),(-34,-24)], WOOD, S) + line([(-28,-18),(-28,0)],4,B_) + line([(6,-18),(6,0)],4,B_)
    s += curve([(-8,-28),(-2,-22),(8,-22)],9,'#8fa8e8') + line([(8,-22),(8,-2)],8,'#8fa8e8') + blob([(-20,-60),(-20,-26),(2,-26),(2,-60),(-9,-66)], '#8fa8e8', S) + dot(-9,-73,9.4,'#dfe8ff',S) + eyes(-10,-73,6) + curve([(-2,-54),(12,-54),(16,-66)],6,'#8fa8e8') + dot(16,-69,4,'#dfe8ff',S)
    return s + dot(-9,-88,9,'none',f'stroke="{Y_}" stroke-width="3"',3)
def shrine():  # hell's payphone
    s = poly([(-24,0),(-24,-96),(24,-96),(24,0)], RED, edge(B_,3)) + poly([(-17,-8),(-17,-78),(17,-78),(17,-8)], '#3a0f22', S) + poly([(-27,-96),(27,-96),(20,-108),(-20,-108)], RED, edge(B_,3)) + text('CALL HELL',0,-83,11.5,W_)
    s += poly([(-9,-30),(-9,-62),(11,-62),(11,-30)], STEEL, S) + ''.join(dot(x,y,1.8,B_) for x in (-3,2,7) for y in (-50,-44,-38)) + curve([(-13,-60),(-15,-48),(-13,-36)],5.4,B_) + curve([(-13,-36),(-8,-20),(2,-28)],2,B_)
    return s + put(horns(0,0,.95),0,-106)
def dumpster(): return poly([(-30,0),(-34,-32),(34,-32),(30,0)], '#23634d', S) + poly([(-36,-32),(-32,-44),(30,-47),(36,-34)], '#2f8063', S) + ''.join(line([(x,-28),(x*.92,-5)],3,'#173f31') for x in (-18,0,18)) + blob([(8,-42),(12,-54),(22,-55),(27,-44)], B_, edge('#3a3f5e',1.6))
def hydrant(): return poly([(-8,0),(-7,-24),(7,-24),(8,0)], RED, S) + blob([(-8,-24),(-6,-32),(6,-32),(8,-24)], RED, S) + dot(-10,-16,4,Y_,S) + dot(10,-16,4,Y_,S)
def trash(): return poly([(-11,0),(-13,-28),(13,-28),(11,0)], '#59638f', S) + poly([(-15,-28),(15,-28),(12,-34),(-12,-34)], '#7f8cb8', S) + ''.join(line([(x,-24),(x*.9,-4)],2.4,B_) for x in (-6,0,6))
def lamp(): return line([(0,0),(0,-112)],5,'#59638f') + curve([(0,-110),(6,-124),(24,-124)],5,'#59638f') + poly([(14,-122),(36,-122),(31,-112),(19,-112)], Y_, S) + poly([(-7,0),(7,0),(4,-12),(-4,-12)], '#59638f', S)
def kiosk():
    s = poly([(-36,0),(-36,-46),(36,-46),(36,0)], '#2f4a9a', S) + poly([(-29,-14),(-29,-42),(29,-42),(29,-14)], '#ffe89a', S) + ''.join(poly([(x,-15),(x+9,-15),(x+9,-27),(x,-27)], c, edge(B_,1.4)) for x, c in ((-26,P_),(-14,W_),(-2,'#59b8e8'),(10,W_)))
    return s + ''.join(poly([(-42+i*12,-46),(-30+i*12,-46),(-31+i*10.6,-60),(-41.5+i*10.6,-60)], (P_, W_)[i%2], edge(B_,1.4)) for i in range(7)) + text('NEWS',0,-49.5,0.1,B_)
def neon(word, c, w): return poly([(-w,0),(-w,-26),(w,-26),(w,0)], B_, edge(c,3)) + text(word,0,-5,23,c)

# ---------------------------------------------------------------- effects and shots (drawn pointing right, centred)

def shout(word, f, c, size=30): return star(11, 27, 46, f, edge(B_,3), 0, 0, .2) + put(text(word,0,size*.35,size,c,f'stroke="{B_}" stroke-width="5" paint-order="stroke" stroke-linejoin="round"'), 0, 0, 1, rot=-9)
FX = {
    'burst': star(9, 20, 46, '#ffffff'),
    'bones': put(blob([(-13,-6),(0,-22),(13,-6),(14,12),(16,22),(7,17),(0,24),(-7,17),(-16,22),(-14,12)], '#cfe0ff', S) + eyes(-5,-4,10,2.6) + dot(0,6,3,B_) + dot(0,-30,12,'none',f'stroke="{Y_}" stroke-width="4"',4), 0, 4),
    'note': put(poly([(-13,-8),(13,-8),(13,8),(-13,8)], Y_, S) + line([(-6,-3),(6,-3)],2.6,B_) + line([(-6,3),(2,3)],2.6,P_), 0, 0, 1, rot=-12),
    'heal': poly([(-5,-14),(5,-14),(5,-5),(14,-5),(14,5),(5,5),(5,14),(-5,14),(-5,5),(-14,5),(-14,-5),(-5,-5)], P_, edge(W_,3)),
    'arrow': poly([(-30,-1.5),(8,-5),(20,0),(8,5),(-30,1.5)], Y_, edge(B_,1.6)) + poly([(6,-4),(20,0),(6,4)], W_),
    'fireskull': put(poly([(-10,-7),(8,-7),(14,-3),(22,-3),(22,3),(14,3),(8,7),(-10,7)], '#3fae7a', S), 0, 0, 1) + put(flame(0,0,.9), 26, 0, 1, rot=-70),
    'ember': put(poly([(-10,-12),(10,-12),(10,12),(-10,12)], W_, edge(P_,3)) + line([(-5,-5),(5,-5)],2.4,P_) + line([(-5,1),(5,1)],2.4,B_), 0, 0, 1, rot=14),
    'wham': shout('WHAM', Y_, P_), 'pow': shout('POW', P_, W_, 36), 'blam': shout('BLAM', W_, P_), 'krak': shout('KRAK', '#59b8ff', Y_),
}

# ---------------------------------------------------------------- icons: 100 by 100, centred at (0, -50)

def lifted(s): return put(s, 0, -50)
def die(x, y, z, r, n):
    return put(poly([(-16,-16),(16,-16),(16,16),(-16,16)], W_, S) + ''.join(dot(a, b, 3.4, P_) for a, b in ([(0,0),(-8,-8),(8,8)], [(-8,-8),(8,8),(-8,8),(8,-8)])[n]), x, y, z, rot=r)
LOOT = {
    'twinString': lifted(put(blob([(-44,2),(-14,-8),(-10,4),(-24,10),(-42,24)], WOOD, S) + ''.join(poly([(-14,y),(42,y),(42,y+9),(-14,y+9)], '#4a5688', S) + dot(42,y+4.5,3,B_,'',4.5) for y in (-11,-1)) + line([(-10,-6),(36,-6)],2,D_), 0, 0, 1.05, rot=-24)),
    'needleTips': lifted(''.join(put(line([(-36,34),(24,-24)],4,W_) + dot(28,-28,9,c,S), x, x*.8) for x, c in ((-9,P_),(9,Y_)))),
    'spikedPlate': lifted(''.join(dot(-27+i*18,-4,12,'none',f'stroke="{B_}" stroke-width="13"') for i in range(4)) + ''.join(dot(-27+i*18,-4,12,'none',f'stroke="{Y_}" stroke-width="8"') for i in range(4)) + poly([(-36,12),(36,12),(28,28),(-28,28)], Y_, S)),
    'redCharm': lifted(blob([(0,38),(-34,6),(-32,-22),(-14,-28),(0,-12),(14,-28),(32,-22),(34,6)], P_, edge(B_,3)) + line([(-42,20),(42,-24)],5,W_) + poly([(34,-32),(50,-28),(40,-14)], W_, S)),
    'lastSpark': lifted(blob([(-32,30),(-40,-2),(-24,-32),(4,-38),(32,-28),(40,2),(28,30),(0,38)], W_, edge(B_,3)) + star(9,10,22,P_,S) + curve([(-26,20),(0,28),(24,20)],3,D_)),
    'chainFuse': lifted(put(poly([(-38,-8),(22,-8),(22,8),(-38,8)], WOOD, S) + poly([(-20,-8),(-10,-8),(-10,8),(-20,8)], Y_, S) + star(8,8,19,P_,S,28,0) + star(8,4,10,Y_,'',28,0), 0, 8, 1.05, rot=-24)),
    'echoBell': lifted(put(poly([(-42,-26),(42,-26),(42,26),(-42,26)], WOOD, edge(B_,3)) + text('YES',-24,-8,14,Y_) + text('NO',25,-8,14,Y_) + line([(-28,6),(-18,2)],3,W_) + line([(28,6),(18,2)],3,W_) + blob([(-10,24),(0,2),(10,24),(0,30)], W_, S) + dot(0,20,3.6,B_), 0, 0, 1, rot=-6)),
    'sharpCup': lifted(poly([(-24,-22),(24,-22),(18,36),(-18,36)], W_, edge(B_,3)) + poly([(-28,-22),(28,-22),(24,-32),(-24,-32)], B_) + poly([(-22,-6),(22,-6),(20,16),(-20,16)], P_) + dot(-6,4,3,W_) + dot(7,4,3,W_) + line([(-6,11),(7,11)],2.4,W_) + ''.join(curve([(x,-36),(x+4,-42),(x-2,-47)],3,D_) for x in (-9,7))),
    'bannerPin': lifted(poly([(-40,22),(40,22),(32,-18),(-32,-18)], Y_, edge(B_,3)) + text('TAXI',0,14,30,B_) + ''.join(line([(x,-24),(x*1.25,-40)],4,Y_) for x in (-24,0,24))),
    'smallBand': lifted(''.join(dot(x,y,13,D_,S) + eyes(x-3,y-1,7,2) for x, y in ((-24,-10),(24,-10),(0,-18))) + poly([(-44,8),(44,8),(38,34),(-38,34)], Y_, S) + ''.join(poly([(-40+i*16,16),(-32+i*16,16),(-32+i*16,24),(-40+i*16,24)], B_) for i in range(5))),
    'hotCoals': lifted(poly([(-24,38),(-24,-16),(8,-16),(26,2),(26,38)], RED, edge(B_,3)) + curve([(-18,-18),(-14,-30),(2,-30),(6,-18)],6,B_) + line([(16,-10),(32,-28)],8,B_) + flame(1,30,1.35)),
    'quickReel': lifted(''.join(put(blob([(-22,8),(-24,-16),(-10,-14),(4,0),(24,4),(24,12)], RED, S) + line([(-20,8),(-20,22)],5,B_), x, y) for x, y in ((-6,-14),(8,14)))),
    'longLamp': lifted(poly([(-13,38),(-13,-6),(13,-6),(13,38)], W_, S) + curve([(-12,-4),(-14,12),(-9,16)],5,W_) + flame(0,-8,1.5) + poly([(-26,42),(26,42),(22,34),(-22,34)], Y_, S)),
    'oldSigil': lifted(line([(-14,-30),(0,-46),(16,-24)],3,W_) + die(-15,2,1.15,-14,0) + die(17,10,1.15,16,1)),
    'meter': lifted(poly([(-36,34),(-36,-24),(36,-24),(36,34)], '#3a4470', edge(B_,3)) + poly([(-28,14),(-28,-14),(28,-14),(28,14)], B_) + text('$9.99',0,10,24,P_) + poly([(-6,-24),(30,-24),(30,-42),(-6,-42)], Y_, S) + ''.join(dot(x,24,3.4,Y_) for x in (-20,0,20))),
}

# ---------------------------------------------------------------- the sheet

TIERED = dict(guard=guard, ward=ward, blade=blade, breaker=breaker, torch=torch, bow=bow, lobber=lobber, chill=chill, mender=mender, caller=caller)
ALLIES = dict(wisp=wisp, hulk=hulk, captain=captain)
HELL = dict(grunt=grunt, runner=runner, spitter=spitter, brute=brute)
THINGS = dict(chest=chest, cache=coins, recruit=recruit, shrine=shrine)
DECOR = dict(dumpster=dumpster, hydrant=hydrant, trash=trash, lamp=lamp, kiosk=kiosk,
    neon0=lambda: neon('MOTEL', P_, 34), neon1=lambda: neon('BAR', '#59b8ff', 22), neon2=lambda: neon('PAWN', Y_, 30), neon3=lambda: neon('24H', '#7dffb0', 22), neon4=lambda: neon('EATS', '#ff8a1f', 29))
CROP = {'guard': (0,-92,1.2), 'ward': (12,-92,1.05), 'blade': (4,-92,1.2), 'breaker': (4,-88,1.25), 'torch': (10,-90,1.15), 'bow': (18,-88,1.2), 'lobber': (4,-96,1.1), 'chill': (4,-84,1.2), 'mender': (8,-84,1.4), 'caller': (0,-78,1.25), 'captain': (8,-88,1.2)}
BOX = 240

def main():
    os.makedirs(OUT, exist_ok=True)
    fig = [(f'{n}{t}{"ab"[p]}', f(p, t), {1: BLUE, 2: BLUE, 3: W_}[t]) for n, f in TIERED.items() for t in (1,2,3) for p in (0,1)]
    fig += [(f'{n}1{"ab"[p]}', f(p, 1), Y_ if n == 'captain' else BLUE) for n, f in ALLIES.items() for p in (0,1)]
    fig += [(f'{n}1{"ab"[p]}', f(p, 1), P_) for n, f in HELL.items() for p in (0,1)]
    fig += [(n, f(), W_) for n, f in THINGS.items()] + [(n, f(), None) for n, f in DECOR.items()]
    sprites = render(fig, BOX, K, (BOX/2, BOX-44))
    fx = render([(n, put(s, 0, -70), None) for n, s in FX.items()], BOX, K, (BOX/2, BOX-44))
    for s in fx.values(): s['pivot'] = (s['pivot'][0], s['pivot'][1] - 70*K)
    sprites.update(fx)
    sprites.update(render([(f'colossus1{"ab"[p]}', colossus(p, 1), P_) for p in (0,1)] + [('exit', put(cab(), 0, 0, .8), W_)], 460, .95, (230, 430)))
    icons = [(f'icon_{n}', put((TIERED.get(n) or captain)(0,1), -x*z, -(y+50)*z, z), BLUE if n in TIERED else Y_) for n, (x, y, z) in CROP.items()] + [(f'icon_{n}', put(s, 0, -4, .92), W_) for n, s in LOOT.items()]
    sprites.update(render(icons, 100, 1.28, (50, 100), trim=False))
    pack(sprites)
    title(); hub()

def render(figures, box, k, anchor, trim=True):
    cols = 10
    rows = math.ceil(len(figures) / cols)
    body = font_face() + ''.join(f'<svg x="{i%cols*box}" y="{i//cols*box}" width="{box}" height="{box}">{put(s, *anchor)}</svg>' for i, (_, s, _) in enumerate(figures))
    a = rasterize(body, cols*box, rows*box, k)
    px, out = round(box*k), {}
    for i, (name, _, rim) in enumerate(figures):
        x, y = round(i%cols*box*k), round(i//cols*box*k)
        c = finish(a[y:y+px, x:x+px], k, rim, dots=name != 'burst')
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
        assert y + h <= SHEET, f'the sheet is full at {name}'
        sheet[y:y+h, x:x+w] = s['img']
        frames[name] = dict(frame=dict(x=x, y=y, w=w, h=h), pivot=dict(x=round(s['pivot'][0]/w, 4), y=round(s['pivot'][1]/h, 4)), k=s['k'])
        x += w + 4
    Image.fromarray((sheet*255).astype(np.uint8)).save(f'{OUT}/sheet.webp', quality=88, method=6, exact=False)
    with open(f'{OUT}/sheet.json', 'w') as f: json.dump(dict(frames=dict(sorted(frames.items()))), f, separators=(',', ':'))
    print(f'{len(frames)} frames, sheet used to row {y+shelf} of {SHEET}, {os.path.getsize(f"{OUT}/sheet.webp")//1024} KB')
    if os.environ.get('PREVIEW'):
        bg = np.ones((SHEET, SHEET, 3)) * rgb('#24243f')
        Image.fromarray(((bg*(1-sheet[..., 3:]) + sheet[..., :3]*sheet[..., 3:])*255).astype(np.uint8)).save(os.environ['PREVIEW'])

# ---------------------------------------------------------------- pictures

def city(horizon=215, seed=3):
    s, r, x = f'<rect width="1280" height="720" fill="#14142b"/>', np.random.default_rng(seed), 0
    while x < 1280:
        w, h = int(r.integers(90,170)), int(r.integers(140,horizon))
        s += poly([(x,horizon),(x,horizon-h),(x+w,horizon-h),(x+w,horizon)], ['#1e1e3f','#19193a','#24204a'][r.integers(3)], edge(B_,4))
        for i in range(x+14, x+w-18, 24):
            for j in range(horizon-h+18, horizon-24, 34):
                q = r.random(); s += poly([(i,j),(i+13,j),(i+13,j+20),(i,j+20)], Y_ if q < .14 else P_ if q < .2 else '#101026')
        x += w
    s += poly([(0,horizon),(1280,horizon),(1280,horizon+35),(0,horizon+35)], '#3a3a66', edge(B_,5)) + poly([(0,horizon+37),(1280,horizon+37),(1280,720),(0,720)], '#1c1c3c')
    return s
def rimmed(s, c, d=3): return put(flat(s, c), -d, -d*.5) + s

def title():
    s = city() + ''.join(poly([(90+i*190,470),(190+i*190,470),(176+i*190,482),(74+i*190,482)], '#4a4a7a') for i in range(7))
    s += put(neon('MOTEL', P_, 34), 640, 150, 2.4)
    at = lambda f, x, y, z, c, flip=False: (y, put(rimmed(f, c), x, y, z, flip))
    F = [at(cab(), 690, 400, 1.1, '#fff2a8'), at(captain(0,1), 640, 560, 1.55, W_), at(guard(0,1), 500, 610, 1.4, BLUE, True), at(blade(0,1), 780, 520, 1.4, BLUE), at(bow(0,1), 790, 690, 1.4, BLUE), at(mender(0,1), 650, 690, 1.35, BLUE), at(caller(0,1), 560, 470, 1.15, BLUE), at(torch(1,1), 440, 690, 1.3, BLUE),
        at(colossus(0,1), 1090, 520, 1.02, P_)] + [at(f(i%2,1), x, y, 1.25, P_, f is not brute) for i, (f, x, y) in enumerate(((grunt,940,470),(runner,935,640),(grunt,1030,690),(spitter,1120,660),(brute,1220,640),(grunt,930,360)))]
    a = rasterize(font_face() + s + ''.join(c for _, c in sorted(F, key=lambda q: q[0])) + put(shout('WHAM', Y_, P_), 880, 470, 1.25), 1280, 720, 1.25)
    save(night(a, 1.25, [(P_,560,190,560,.95,.35,9), (BLUE,1010,330,620,.85,.6,9), (Y_,650,540,360,.9,.2,8)]), 'title', 74)

def hub():
    """Seen from the driver's seat: wet street, mirror, dashboard."""
    s = city(300, 8) + ''.join(poly([(640+d*(60+i*50),340+i*44),(640+d*(78+i*62),340+i*44),(640+d*(96+i*78),372+i*50),(640+d*(70+i*62),372+i*50)], '#4a4a7a') for d in (-1,1) for i in range(4))
    s += put(neon('MOTEL', P_, 34), 170, 210, 2.1) + put(neon('BAR', '#59b8ff', 22), 1120, 190, 2.2) + put(rimmed(grunt(0,1), P_), 300, 420, 1.0) + put(rimmed(grunt(1,1), P_), 985, 430, 1.05, True) + put(rimmed(runner(0,1), P_), 860, 392, .8, True)
    w = '#26264a'
    dash = blob([(-60,760),(-40,560),(120,505),(640,492),(1160,505),(1320,560),(1340,760)], B_, edge('#3a3a66',5)) + blob([(-60,760),(-20,600),(140,552),(640,540),(1140,552),(1300,600),(1340,760)], '#17171c')
    pillars = poly([(0,0),(70,0),(0,470)], B_) + poly([(1280,0),(1210,0),(1280,470)], B_) + poly([(0,0),(1280,0),(1280,26),(640,40),(0,26)], B_)
    mirror = line([(640,20),(640,60)],10,B_) + blob([(500,60),(505,122),(640,132),(775,122),(780,60),(640,52)], '#2a2a55', edge(B_,8)) + ''.join(put(dot(0,0,18,D_,S) + poly([(-14,-6),(-3,-6),(-3,2),(-13,2)], B_) + poly([(3,-6),(14,-6),(13,2),(3,2)], B_), x, 96) for x in (560,)) + put(dot(0,0,16,D_,S) + eyes(-5,0,10,2.6) + blob([(-17,4),(-16,-16),(0,-22),(16,-16),(17,4),(8,-8),(-8,-8)], B_), 640, 98) + put(dot(0,0,16,D_,S) + eyes(-5,2,10,2.6) + poly([(-24,-6),(24,-8),(12,-12),(10,-22),(-10,-22),(-12,-10)], B_), 718, 98)
    wheel = dot(270,760,190,'none',f'stroke="{B_}" stroke-width="38"') + dot(270,760,190,'none',f'stroke="#33335c" stroke-width="22"') + blob([(200,720),(270,690),(340,720),(330,800),(210,800)], '#33335c', edge(B_,6)) + text('HONK',270,748,28,Y_)
    meter = put(LOOT['meter'], 1010, 690, 1.9)
    dice = curve([(770,122),(760,146),(752,168)],3,W_) + curve([(770,122),(786,144),(798,160)],3,W_) + die(750,184,.9,-12,0) + die(802,176,.9,14,1)
    wipers = line([(330,520),(520,400)],9,B_) + line([(760,515),(940,395)],9,B_)
    lamps = [(P_,200,190,520,.95,.35,9), (BLUE,1090,220,560,.9,.6,9), (Y_,640,560,420,.75,.2,8)]
    out = night(rasterize(font_face() + s, 1280, 720, 1.25), 1.25, lamps)
    cabin = rasterize(font_face() + wipers + pillars + mirror + dice + dash + wheel + meter, 1280, 720, 1.25)
    save(out * (1 - cabin[..., 3:]) + night(cabin, 1.25, lamps, rain=False) * cabin[..., 3:], 'hub', 74)

def save(o, name, q):
    Image.fromarray((o*255).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=q, method=6)
    print(f'{name} {os.path.getsize(f"{OUT}/{name}.webp")//1024} KB')

main()
