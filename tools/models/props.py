from math import cos, pi, sin

from clay import Clay
from geometry import Mesh, empty, material


def hay_square():
    m = Clay()
    def section(x,r):
        ring = []
        for j in range(24):
            a = j*pi/12
            u,v = cos(a),sin(a)
            ring.append((x,.305*r*(1 if u>=0 else -1)*abs(u)**.57,
                         .252+.247*r*(1 if v>=0 else -1)*abs(v)**.57))
        return ring
    profile = [(-.405,.76),(-.395,.90),(-.365,.97)]
    for j in range(1,18):
        x = -.365+.73*j/18
        profile.append((x,.953+.048*(j%2)-.04*max(0,1-abs(abs(x)-.215)/.043)))
    profile += [(.365,.97),(.395,.90),(.405,.76)]
    rings = [section(x,r) for x,r in profile]
    m.rings(rings,"F1BE4D",True)
    for x in (-.215,.215):
        m.rings([section(x+d,r) for d,r in
                 [(-.025,.926),(-.022,.988),(-.014,1.022),(.014,1.022),(.022,.988),(.025,.926)]],
                "AA7034",True,caps=False)
    for side in (-1,1):
        for y,z,width in [(-.09,.15,.086),(.075,.193,.093),(-.04,.285,.134),(.092,.36,.071)]:
            pts = []
            for i in range(9):
                t = i/8
                mid = z+.013*sin(1.4*pi*t)
                half = .010*sin(pi*t)
                for edge in (-1,1):
                    pts.append((side*.406,y+width*(2*t-1),mid+edge*half))
            faces = [(2*j,2*j+2,2*j+3,2*j+1) for j in range(8)]
            m.add(pts,faces if side>0 else [f[::-1] for f in faces],"D59D41")
    return m.finish("hay_square",paint=lambda role,p,c:
                    c*(1+.055*cos((p.x+.365)*18*pi/.73)) if role=="F1BE4D" else c)


def blossom(m,center,radius,petal,pollen,count=8,tilt=0):
    """A daisy head with cupped spoon petals and a distinct little pollen dome."""
    x,y,z = center
    def point(u,v,h):
        return (x+radius*u,y+radius*(v*cos(tilt)-h*sin(tilt)),z+radius*(v*sin(tilt)+h*cos(tilt)))
    for j in range(count):
        a = 2*pi*j/count+.17
        outline = [(.15,-.080,.05),(.54,-.21,.11),(.87,-.23,.19),(1,-.10,.24),
                   (1,.11,.25),(.88,.22,.21),(.55,.21,.12),(.15,.08,.05),(.63,0,.21)]
        verts = [point(u*cos(a)-v*sin(a),u*sin(a)+v*cos(a),h) for u,v,h in outline]
        m.add(verts,[(k,(k+1)%8,8) for k in range(8)],petal,True)
    verts = [point(.29*cos(k*pi/5),.29*sin(k*pi/5),.11) for k in range(10)]
    verts += [point(.18*cos(k*pi/5),.18*sin(k*pi/5),.25) for k in range(10)]+[point(0,0,.29)]
    m.add(verts,[(k,(k+1)%10,10+(k+1)%10,10+k) for k in range(10)]+
          [(10+k,10+(k+1)%10,20) for k in range(10)],pollen,True)


def flowers(name):
    m=Mesh()
    petal = {"flowers_white":"petal", "flowers_yellow":"petal_yellow", "flowers_pink":"petal_pink"}[name]
    for x,y,z,r in [(-.169,.003,.160,.138),(.065,.115,.239,.155),(.170,-.110,.131,.114)]:
        m.tube([(x-.015,y,0),(x,y,z)],[.012,.009],"leaf_deep",5)
        for sign in (-1,1):
            m.oval((x+sign*.039,y-.003,z*.38),(.065,.034,.017),"leaf",6,2,
                   rotation=(0,-sign*.52,sign*.42))
        blossom(m,(x,y,z),r,petal,"pollen",tilt=.16+x)
    return m.finish(name)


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
