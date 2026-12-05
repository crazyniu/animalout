from math import cos, pi, sin
from random import Random

from geometry import Mesh, empty, material


def crown(m, center, size, role, seed, sides=10):
    """Lobed, slightly asymmetric mass with a broad base and domed top."""
    rng = Random(seed)
    cx,cy,cz = center
    rx,ry,rz = size
    bumps = [rng.uniform(.86,1.08) for _ in range(sides)]
    rings = []
    for height,radius in [(-.94,.39),(-.69,.77),(-.09,1),(.49,.87),(.85,.54),(.99,.18)]:
        ring = []
        for j,bump in enumerate(bumps):
            a = 2*pi*j/sides + seed*.28 + height*.12
            r = radius*bump
            ring.append((cx + rx*(r*cos(a)+height*.045),cy + ry*r*sin(a),
                         cz+rz*(height+.036*cos(3*a))))
        rings.append(ring)
    m.rings(rings,role,True)


def trunk(m, height, radius):
    m.lathe((0,0,0),[(0,radius*1.37,radius*1.33),(.10,radius*1.15,radius*1.20),
            (.24,radius,radius),(.80*height,.80*radius,.81*radius),(height,radius*.58,radius*.57)],
            "bark",9,True)
    for i in range(3):
        a = .45+i*2*pi/3
        x,y = radius*cos(a),radius*sin(a)
        m.tube([(1.24*x,1.24*y,.030),(1.10*x,1.10*y,.118),(.75*x,.75*y,.265)],
               [radius*.46,radius*.44,radius*.31],"bark",6)


def round_tree(name):
    m = Mesh()
    tall = name.endswith("b")
    trunk(m,1.35 if tall else 1.05,.15)
    clusters = [((-.07,.02,1.43),(.66,.59,.67),"leaf",2),
                ((-.39,-.09,1.30),(.40,.43,.41),"leaf_deep",4),
                ((.38,-.04,1.36),(.42,.42,.46),"leaf",7),
                ((.05,-.31,1.44),(.49,.37,.47),"leaf",6),
                ((.21,.14,1.67),(.38,.36,.38),"leaf_sun",11)]
    if tall:
        m.tube([(-.02,0,.70),(-.11,.01,.96),(-.35,.06,1.22)],[.11,.09,.05],"bark",8)
        clusters = [((.12,.04,1.72),(.57,.51,.655),"leaf_sun",13),
                    ((-.34,.08,1.52),(.45,.44,.48),"leaf",4),
                    ((.32,-.17,1.51),(.39,.40,.46),"leaf",8),
                    ((-.09,-.27,1.62),(.43,.39,.50),"leaf",7)]
    for pos,size,role,seed in clusters:
        crown(m,pos,size,role,seed,9)
    return m.finish(name)


def pine(name):
    m = Mesh()
    tall = name.endswith("b")
    top = 2.52 if tall else 2.17
    trunk(m,.80,.134)
    for i,(h,r) in enumerate([(.24,.63),(.42,.53),(.60,.40),(.75,.28)]):
        z = top*h
        height = top*(.42 if i<2 else .31 if i==2 else .25)
        sides = 12
        rings = []
        for s,rr in [(0,.80),(.06,.99),(.19,.91),(.60,.52),(.90,.185),(1,.034)]:
            ring = []
            for j in range(sides):
                a = 2*pi*j/sides+i*.49
                scallop = (j%2)*.1
                radius = r*rr*(1-scallop*(1-s))*(.9 if tall else 1)
                ring.append((radius*cos(a)+(.07 if tall else -.03)*h,
                             radius*sin(a),z+height*s+scallop*(1-s)**3))
            rings.append(ring)
        m.rings(rings,("pine_dark","pine","pine","pine_tip")[i],True)
    return m.finish(name)


def bush():
    m = Mesh()
    for pos,size,role,s in [((0,.025,.32),(.40,.32,.32),"leaf",7),
            ((-.29,-.035,.22),(.27,.26,.22),"leaf_deep",11),
            ((.29,.025,.255),(.28,.27,.255),"leaf_sun",4),
            ((.10,-.15,.21),(.24,.22,.20),"leaf",14)]:
        crown(m,pos,size,role,s,8)
    return m.finish("bush")


def fence():
    m = Mesh()
    for z in (.275,.575):
        m.box((0,.026,z),(1.95,.088,.109),"fence",.012)
    for x,h in [(-.907,.79),(0,.83),(.907,.81)]:
        m.lathe((x,0,0),[(0,.088,.092),(h-.065,.091,.096),(h-.025,.088,.091),
                          (h,.065,.068)],"fence_post",8,False,phase=pi/8)
        for z in (.275,.575):
            m.oval((x,-.089,z),(.023,.012,.023),"iron",6,3)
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
    center=(0,0,.37)
    rot=(0,pi/2,0)
    m.lathe(center,[(-.422,.308,.309),(-.397,.354,.356),(-.331,.369,.370),
                    (.322,.370,.370),(.396,.351,.354),(.422,.309,.310)],
            "straw",20,True,rot)
    for d in (-.235,.235):
        m.lathe(center,[(d-.016,.370,.371),(d-.011,.376,.377),
                        (d+.011,.376,.377),(d+.016,.370,.371)],"straw_dark",20,True,rot)
    for s in (-1,1):
        verts=[]
        for i in range(46):
            a = .5 + i*.235
            radius=.027+i*.00555
            for r in (radius-.010,radius+.010):
                verts.append((s*.423,r*cos(a),.37+r*sin(a)))
        m.add(verts,[(2*i,2*i+1,2*i+3,2*i+2)[::s] for i in range(45)],"straw_dark")
    return m.finish("hay_round")


def stone(m, center, radius, seed, role="stone"):
    cx,cy,cz = center
    rx,ry,rz = radius
    rng = Random(seed)
    sides=7
    angles=[2*pi*(i+rng.uniform(-.16,.16))/sides+seed*.38 for i in range(sides)]
    radial=[rng.uniform(.82,1.08) for _ in angles]
    tops=[rng.uniform(.83,1.10) for _ in angles]
    rings=[]
    for h,r in [(0,.71),(.25,1),(.74,.81),(1,.49)]:
        rings.append([(cx+rx*(r*f*cos(a)+.12*h),cy+ry*(r*f*sin(a)-.09*h),
                       cz+rz*h*t) for a,f,t in zip(angles,radial,tops)])
    m.rings(rings,role)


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
            u=(.53+.47*cos(b))*radius
            v=.36*sin(b)*radius
            verts.append((x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a),z+u*.22))
        # Two-sided geometry for the thin, cupped petals.
        verts.append((verts[0][0],verts[0][1],z-.012))
        m.add(verts,[(0,1+j,1+(j+1)%8) for j in range(8)] +
                    [(9,1+(j+1)%8,1+j) for j in range(8)],role,True)
    m.oval((x,y,z+.027),(radius*.27,radius*.27,radius*.17),"pollen",8,4)


def flowers(name):
    m=Mesh()
    for x,y,z,r in [(-.147,.003,.22,.112),(.055,.090,.29,.132),(.15,-.110,.17,.092)]:
        m.tube([(x-.019,y,0),(x-.018,y+.01,z*.55),(x,y,z)],[.011,.010,.009],"leaf_deep",6)
        for s in (-1,1):
            m.oval((x+s*.044,y-.003,z*.36),(.070,.030,.021),"leaf",7,3,
                   rotation=(0,-s*.55,s*.42))
        bloom(m,(x,y,z),r,"petal" if name.endswith("white") else "petal_pink")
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
    for x,y,r,a in [(-.33,.17,.228,.4),(.26,-.17,.172,2.40)]:
        angles=[a+.22+j*(2*pi-.44)/19 for j in range(20)]
        verts=[(x,y,.066)]+[(x+r*cos(t),y+r*.83*sin(t),.074) for t in angles]
        m.add(verts,[(0,j,j+1) for j in range(1,20)],"lily")
        m.add([(x,y,.073),(x+r*.71*cos(a+pi-.09),y+r*.56*sin(a+pi-.09),.077),
               (x+r*.8*cos(a+pi+.09),y+r*.64*sin(a+pi+.09),.077)],[(0,1,2)],"lily_light")
    bloom(m,(-.41,.21,.105),.13,"petal")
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
