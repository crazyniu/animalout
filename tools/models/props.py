from math import cos, pi, sin

from geometry import Mesh, empty, material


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
