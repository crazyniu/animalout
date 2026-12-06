"""Shared crown geometry for the Blender models and the road clearance check."""
from math import cos, pi, radians, sin

# Broad masses and the smaller shoots tucked into their shoulders.
ROUND = (
    ((.14,.48,1.64),(.62,.55,.67),"9DBE21"),
    ((-.47,-.10,1.71),(.60,.58,.59),"A8CA26"),
    ((.49,-.09,1.78),(.58,.57,.62),"ACCA20"),
    ((-.06,-.45,1.62),(.65,.54,.59),"9FC418"),
    ((.01,.09,2.08),(.69,.67,.69),"B3D029"),
    ((-.47,.36,2.07),(.42,.41,.39),"AECF28"),
    ((.47,.33,2.04),(.41,.45,.40),"A6C526"),
    ((.26,-.44,2.14),(.39,.40,.39),"B5D02B"),
    ((-.37,-.31,2.33),(.37,.39,.34),"B4CF29"),
)
TALL = (
    ((.055,-.16,1.59),(.62,.53,.60),"9DBE1E"),
    ((.14,.205,1.92),(.59,.50,.70),"A8CA23"),
    ((-.30,-.08,1.9),(.47,.55,.62),"A7C822"),
    ((-.07,.08,2.44),(.55,.55,.63),"B4CF2B"),
    ((-.36,.25,2.22),(.35,.35,.42),"A9CA26"),
    ((.30,-.19,2.32),(.37,.36,.42),"ACCA20"),
    ((-.23,-.32,2.57),(.30,.28,.31),"B7D22D"),
)
BUSH = (
    ((-.24,-.035,.245),(.265,.27,.235),"81AA20"),
    ((.23,.065,.268),(.27,.265,.253),"90B824"),
    ((.005,-.16,.250),(.26,.207,.228),"92B523"),
    ((-.016,.06,.415),(.30,.29,.27),"A5C62B"),
    ((-.26,.13,.391),(.195,.165,.164),"9CC028"),
    ((.19,-.10,.427),(.176,.180,.166),"A9C829"),
)

def lobes(name):
    if name.startswith("bush"):
        return BUSH
    if name=="tree_round_b":
        return TALL
    if name=="tree_round_c":
        return [(tuple(v*.75 for v in c),tuple(v*.75 for v in r),shade) for c,r,shade in ROUND]
    return ROUND


def crown_surface(center,radii,index,a,t):
    # Finger-sized depressions between the shoots. They fade at the poles.
    belt = cos(t)
    phase = index*1.82
    swell = 1 + belt*(.060*cos(3*a+phase+.8*t)+.036*cos(5*a-phase-2*t))
    x,y,z = center
    rx,ry,rz = radii
    return (x+rx*cos(a)*belt*swell, y+ry*sin(a)*belt*swell,
            z+rz*(sin(t)+.041*belt*belt*cos(3*a+phase)))


def crown_rings(name):
    bush = name.startswith("bush")
    for i,(center,radii,shade) in enumerate(lobes(name)):
        large = i < (4 if bush or name=="tree_round_b" else 5)
        sides,levels = ((12,5) if large else (12,4)) if bush else ((20,8) if large else (14,6))
        rings = [[crown_surface(center,radii,i,2*pi*j/sides,pi*k/levels-pi/2)
                  for j in range(sides)] for k in range(1,levels)]
        x,y,z = center
        yield (rings,(x,y,z-radii[2]),(x,y,z+radii[2]),shade)


# Attachment point on a particular clump, longitude / latitude in degrees.
BLOOM_SITES = ((3,56,53),(2,208,49),(5,-24,32),(6,196,62))
BUSH_SITES = ((0,202,47),(1,40,38),(2,272,56),(3,94,71),
              (4,132,42),(5,330,48),(3,6,35))
APPLE_SITES = ((0,84,45),(1,199,35),(2,1,43),(3,273,29),(8,165,63))


def ornaments(name):
    flowering = name in ("tree_round_b","bush_flowering")
    sites = {"tree_round_c": APPLE_SITES[:4], "tree_round_b": BLOOM_SITES,
             "bush_berries": BUSH_SITES[:5], "bush_flowering": BUSH_SITES}.get(name,())
    for j,(i,lon,lat) in enumerate(sites):
        center,radii,_ = lobes(name)[i]
        a,t = radians(lon),radians(lat)
        p = crown_surface(center,radii,i,a,t)
        normal = (cos(a)*cos(t),sin(a)*cos(t),sin(t))
        if flowering:
            radius = .145 if name=="tree_round_b" else .106
        else:
            radius = .059 if name=="bush_berries" else .122
        yield p,normal,radius*(1+.10*sin(j*2))


def leaf_sprays(name):
    """Pairs of embossed leaves, including the corners the clearance check projects."""
    import numpy as np
    if name=="bush_flowering":
        return
    sites = ((3,43,63),(0,163,48)) if name.startswith("bush") else ((4,80,58),(1,199,60),(2,15,54))
    if name=="tree_round_b":
        sites = ((5,305,52),(1,146,42))
    if name in ("bush_berries","tree_round_c"):
        sites = sites[:1]
    for i,lon,lat in sites:
        c,r,_ = lobes(name)[i]
        a,t = radians(lon),radians(lat)
        p = np.array(crown_surface(c,r,i,a,t))
        normal = np.array((cos(a)*cos(t),sin(a)*cos(t),sin(t)))
        side = np.array((-sin(a),cos(a),0))
        uphill = np.cross(normal,side)
        size = min(r)*.60
        for sign in (-1,1):
            forward = uphill*.54+sign*side*.84
            across = np.cross(normal,forward)
            verts = []
            for d,w,z in [(-.12,.06,0),(.14,.24,.09),(.56,.27,.105),(.88,.14,.075),(1,.035,.02)]:
                for l in (-1,0,1):
                    verts.append(p+size*(d*forward+w*l*across+(z+.11*(1-abs(l))-.22*d*d)*normal))
            yield verts,"B4CB32" if sign==1 else "A7C12A"


def pine_tiers(name):
    if name=="pine_b":
        return ((.76,.75,.79),(.64,.75,1.25),(.49,.72,1.77),(.35,.74,2.18))
    return ((.86,.68,.86),(.68,.71,1.28),(.45,.68,1.65))


def pine_rings(tier,radius,height,z):
    # Lobed skirt folds back underneath before the next tier emerges.
    profile = [(0,.69),(.023,.88),(.078,.988),(.145,.975),(.36,.76),
               (.66,.45),(.90,.20),(.981,.074)]
    rings = []
    for t,r in profile:
        ring = []
        for j in range(36):
            a = 2*pi*j/36
            wave = cos(5*a+1.42*tier+.36*sin(2*a))+.27*cos(3*a-tier)
            edge = (1-t)**2
            rr = radius*r*(.964+.053*wave*edge)
            ring.append((rr*cos(a)+.07*radius*t*t,rr*sin(a),
                         z+height*(t-.080*wave*edge)))
        rings.append(ring)
    return rings
