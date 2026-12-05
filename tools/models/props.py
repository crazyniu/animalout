from math import cos, pi, sin, sqrt
from random import Random

from geometry import Mesh, empty, material


def cloud(m, center, size, lobes, role, sides=32, layers=17):
    """Skin smoothly overlapping balls as one continuous, rounded clay surface."""
    cx, cy, cz = center
    rx, ry, rz = size
    rings = []
    for j in range(layers+1):
        latitude = -.499*pi + .998*pi*j/layers
        ring = []
        for i in range(sides):
            a = 2*pi*i/sides
            x, y, z = cos(latitude)*cos(a), cos(latitude)*sin(a), sin(latitude)
            radius = 0
            for ox, oy, oz, r in lobes:
                along = x*ox+y*oy+z*oz
                reach = r*r - ox*ox-oy*oy-oz*oz + along*along
                if reach > 0:
                    far = along+sqrt(reach)
                    blend = max(0, .19-abs(radius-far))
                    radius = max(radius, far) + blend*blend/.76
            ring.append((cx+rx*radius*x, cy+ry*radius*y, cz+rz*radius*z))
        rings.append(ring)
    m.rings(rings, role, True)


def trunk(m, height, radius):
    m.lathe((0,0,0), [(0,radius*1.36,radius*1.29), (.035,radius*1.48,radius*1.39),
            (.12,radius*1.16,radius*1.09), (.46*height,radius,radius),
            (.82*height,radius*.83,radius*.87), (height,radius*.65,radius*.61)],
            "bark", 16, True)
    for a in (.6, 2.7, 4.9):
        x, y = radius*cos(a), radius*sin(a)
        m.tube([(1.16*x,1.16*y,.05), (1.02*x,1.02*y,.14), (.68*x,.68*y,.34)],
               [.083,.078,.054], "bark", 8)


def round_tree(name):
    m = Mesh()
    tall = name.endswith("b")
    trunk(m, 1.63, .225)
    lobes = [(0,0,.02,.71), (-.56,-.03,-.15,.48), (.48,.10,-.10,.58),
             (-.21,.49,.05,.53), (.11,-.47,.03,.58), (-.24,-.13,.52,.56),
             (.27,.19,.43,.43)]
    cloud(m, (0,0,1.76 if tall else 1.69), (1.03,1.01,1.09) if tall else (1.12,1.02,1.03),
          lobes, "leaf_sun" if tall else "leaf")
    return m.finish(name)


def pine(name):
    m = Mesh()
    high = name.endswith("b")
    scale = 1.10 if high else 1
    trunk(m, .99, .174)
    for i,(base,radius,height) in enumerate([(.52,.82,1.31),(1.22,.64,1.21),(1.91,.43,1.18)]):
        rings = []
        for h,r in [(0,.47),(.015,.79),(.060,.95),(.12,1),(.22,.93),
                    (.49,.59),(.77,.29),(.96,.095),(1,.023)]:
            ring = []
            for j in range(24):
                a = 2*pi*j/24+i*.42
                scallop = cos(6*a+i*.66)
                rad = radius*r*(1+.041*scallop*(1-h)**3)
                z = (base+height*h + .085*(1-scallop)*(1-h)**3)*scale
                ring.append((rad*cos(a)+.045*h,rad*sin(a),z))
            rings.append(ring)
        m.rings(rings, ("pine_dark","pine","pine_tip")[i], True)
    return m.finish(name)


def bush():
    m = Mesh()
    cloud(m,(0,0,.35),(.68,.54,.56),[(0,0,.11,.70),(-.51,0,-.10,.56),
          (.47,.06,-.13,.54),(.11,-.36,-.06,.51)],"leaf_deep",24,12)
    return m.finish("bush")


def fence():
    m = Mesh()
    for z in (.29,.61):
        m.box((0,.025,z),(1.88,.125,.155),"fence",.032)
    for x,h in [(-.90,.87),(0,.91),(.90,.88)]:
        m.lathe((x,0,0),[(0,.092,.103),(.025,.115,.119),(h-.095,.115,.119),
                         (h-.044,.107,.113),(h-.016,.088,.094),(h,.043,.048)],
                "fence_post",14,True)
    return m.finish("fence_2m")


def hay_square():
    m = Mesh()
    m.box((0,0,.25),(.80,.60,.50),"straw",.055)
    for x in (-.22,.22):
        m.box((x,0,.251),(.026,.606,.502),"twine",.005)
    # A few cut sheaves break up the broad sides.
    for side in (-1,1):
        for i,(x,z,w) in enumerate([(-.26,.15,.13),(.04,.29,.24),(.28,.36,.11),
                                     (-.10,.40,.13),(.19,.12,.17)]):
            m.box((x,side*.3005,z),(w,.011,.013),"straw_light" if i%2 else "straw_dark",
                  rotation=(0,(-.07,.045)[i%2],0))
    return m.finish("hay_square")


def hay_round():
    m = Mesh()
    center = (0,0,.47)
    rot = (0,pi/2,0)
    profile = [(-.47,.385,.385),(-.455,.426,.426),(-.417,.457,.457),
               (-.36,.469,.469),(.36,.469,.469),(.417,.457,.457),
               (.455,.426,.426),(.47,.385,.385)]
    m.lathe(center,profile,"straw",32,True,rot)
    for d in (-.26,.26):
        m.lathe(center,[(d-.014,.469,.469),(d-.006,.475,.475),
                        (d+.006,.475,.475),(d+.014,.469,.469)],"straw_binding",28,True,rot)
    for sign in (-1,1):
        verts = []
        for i in range(65):
            a = .35+i*.204
            r = .023+i*.00522
            for v in (r-.013,r+.013):
                verts.append((sign*.472, v*cos(a), .47+v*sin(a)))
        m.add(verts,[(2*i,2*i+1,2*i+3,2*i+2)[::sign] for i in range(64)],"straw_dark")
    return m.finish("hay_round")


def stone(m, center, radius, seed, role="stone"):
    x,y,z = center
    rx,ry,rz = radius
    m.lathe((x,y,z),[(0,.74*rx,.74*ry),(.10*rz,.91*rx,.91*ry),
            (.38*rz,rx,ry),(.68*rz,.94*rx,.94*ry),(.89*rz,.75*rx,.75*ry),
            (rz,.43*rx,.42*ry)], role, 12, True, rotation=(0,0,seed*.63))


def rock(name):
    m=Mesh()
    if name.endswith("a"):
        stone(m,(-.12,0,0),(.35,.34,.35),11)
        stone(m,(.23,.02,0),(.21,.22,.19),8,"stone_light")
    else:
        stone(m,(.07,.02,0),(.42,.27,.25),22,"stone_cool")
        stone(m,(-.31,-.04,0),(.15,.15,.13),16)
    return m.finish(name)


def bloom(m,center,radius,role):
    x,y,z=center
    for i in range(5):
        a=2*pi*i/5+.12
        verts=[(x+radius*.58*cos(a),y+radius*.58*sin(a),z+.024)]
        for j in range(8):
            b=2*pi*j/8
            u=(.51+.49*cos(b))*radius
            v=.42*sin(b)*radius
            verts.append((x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a),z+u*.22))
        m.add(verts,[(0,1+j,1+(j+1)%8) for j in range(8)],role,True)
    m.oval((x,y,z+.024),(radius*.30,radius*.30,radius*.22),"pollen",8,3)


def flowers(name):
    m=Mesh()
    petal = {"flowers_white":"petal", "flowers_yellow":"petal_yellow", "flowers_pink":"petal_pink"}[name]
    for x,y,z,r in [(-.169,.003,.165,.120),(.065,.105,.221,.142),(.17,-.110,.137,.103)]:
        m.tube([(x-.015,y,0),(x,y,z)],[.012,.009],"leaf_deep",5)
        for sign in (-1,1):
            m.oval((x+sign*.039,y-.003,z*.38),(.065,.034,.017),"leaf",6,2,
                   rotation=(0,-sign*.52,sign*.42))
        bloom(m,(x,y,z),r,petal)
    return m.finish(name)


def pond():
    m=Mesh()
    sides=40
    rim=[]
    for i in range(sides):
        a=2*pi*i/sides
        r=1+.105*cos(3*a+.1)+.060*sin(2*a+.5)+.035*cos(5*a)
        rim.append((1.33*r*cos(a)-.07,.885*r*sin(a)))
    m.rings([[(x*.97,y*.97,0) for x,y in rim],[(x,y,.045) for x,y in rim],
             [(x*.958,y*.945,.046) for x,y in rim]],"water_edge",caps=False)
    m.add([(x*.958,y*.945,.046) for x,y in rim],[tuple(range(sides))],"water")
    for n,i in enumerate([0,3,6,10,13,16,19,22,24,27,31,34,37]):
        x,y=rim[i]
        r=(.16,.22,.182,.127)[n%4]
        stone(m,(x,y,.0),(r*1.29,r,r*.86),n+25,("stone","stone_cool","stone_light")[n%3])
    for x,y,r,a in [(-.33,.17,.228,.4),(.31,-.27,.195,2.40),(-.54,.49,.147,1.61)]:
        angles=[a+.22+j*(2*pi-.44)/19 for j in range(20)]
        verts=[(x,y,.066)]+[(x+r*cos(t),y+r*.83*sin(t),.074) for t in angles]
        m.add(verts,[(0,j,j+1) for j in range(1,20)],"lily")
        m.add([(x,y,.073),(x+r*.71*cos(a+pi-.09),y+r*.56*sin(a+pi-.09),.077),
               (x+r*.8*cos(a+pi+.09),y+r*.64*sin(a+pi+.09),.077)],[(0,1,2)],"lily_light")
    bloom(m,(-.33,.17,.097),.203,"petal")
    return m.finish("pond")


def ufo():
    m=Mesh()
    root=empty("ufo")
    z=.95
    # One continuous spun shell, with paint bands sharing their boundary rings.
    profile=[(.0,.20),(.05,.37),(.13,.55),(.19,.67),(.21,.692),
             (.249,.70),(.274,.67),(.31,.61),(.393,.36),(.416,.381),
             (.437,.341),(.49,.317),(.585,.252),(.649,.152),(.674,.033)]
    bands=["saucer_base"]*3+["saucer_rim"]*3+["saucer"]*2+["saucer_base"]*2+["canopy"]*4
    sides=18
    m.rings([[(r*cos(2*pi*j/sides),r*sin(2*pi*j/sides),z+h) for j in range(sides)]
             for h,r in profile],[role for role in bands for _ in range(sides)]+["saucer_base","canopy"],True)
    for i in range(8):
        a=i*pi/4+.10
        m.oval((.525*cos(a),.525*sin(a),z+.348),(.048,.048,.025),"lamp",6,3)
    m.finish("saucer",parent=root)
    ray=Mesh()
    ray.lathe((0,0,0),[(0,.47,.47),(.94,.117,.117)],"beam_light",16)
    ray.finish("beam",parent=root)
    mat=material("beam_light")
    mat.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value=.32
    mat.surface_render_method="BLENDED"
    return root
