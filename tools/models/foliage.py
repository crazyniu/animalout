"""Lobes of the clay crowns, in cells: centre, radii and paint (bottom to top)."""
from math import cos, pi, sin

ROUND = (
    ((.14,.48,1.61),(.64,.58,.70),"A3C524"),
    ((-.47,-.10,1.70),(.63,.61,.62),"A8CA26"),
    ((.49,-.09,1.77),(.61,.59,.64),"ACCA20"),
    ((-.06,-.45,1.61),(.69,.59,.62),"9FC418"),
    ((.01,.09,2.08),(.73,.70,.72),"B3D029"),
)
TALL = (
    ((.055,-.16,1.58),(.66,.57,.64),"9DC21E"),
    ((.14,.205,1.91),(.638,.535,.74),"A8CA23"),
    ((-.30,-.08,1.89),(.505,.58,.66),"A7C822"),
    ((-.07,.08,2.44),(.58,.59,.66),"B4CF2B"),
)
BUSH = (
    ((-.24,-.035,.245),(.275,.285,.235),"74AC25"),
    ((.23,.065,.268),(.285,.28,.254),"81B622"),
    ((.005,-.16,.250),(.27,.218,.228),"7EB51B"),
    ((-.016,.06,.417),(.315,.308,.282),"94C22D"),
)


def lobes(name):
    if name.startswith("bush"):
        return BUSH
    if name=="tree_round_b":
        return TALL
    if name=="tree_round_c":
        return [(tuple(v*.75 for v in c),tuple(v*.75 for v in r),shade) for c,r,shade in ROUND]
    return ROUND

# Radius, height and bottom of each overlapping soft cone.
def pine_tiers(name):
    if name=="pine_b":
        return ((.786,1.00,.40),(.675,.99,.98),(.51,.94,1.56),(.35,.88,2.02))
    return ((.95,.96,.40),(.72,.90,.91),(.47,.94,1.36))


def pine_rings(tier,radius,height,z):
    profile = [(0,.84),(.035,.945),(.105,1),(.18,.976),(.34,.80),(.57,.52),(.78,.29),(.94,.113)]
    rings = []
    for t,r in profile:
        ring = []
        for j in range(22):
            a = 2*pi*j/22
            wave = sin(a*3+tier*1.7)
            rr = radius*r*(1+.023*wave*(1-t))
            ring.append((rr*cos(a)+.07*radius*t*t,rr*sin(a),z+height*(t+.022*wave*(1-t))))
        rings.append(ring)
    return rings
