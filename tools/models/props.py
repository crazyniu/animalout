from math import cos, pi, sin

from geometry import Mesh, empty, material


def hay_square():
    m = Mesh()
    m.box((0,0,.25),(.80,.60,.50),"straw",.076)
    for x in (-.22,.22):
        m.box((x,0,.251),(.034,.609,.506),"twine",.009)
    # A few cut sheaves break up the broad sides.
    for side in (-1,1):
        for i,(x,z,w) in enumerate([(-.26,.15,.13),(.04,.29,.24),(.28,.36,.11),
                                     (-.10,.40,.13),(.19,.12,.17)]):
            m.box((x,side*.3005,z),(w,.011,.013),"straw_light" if i%2 else "straw_dark",
                  rotation=(0,(-.07,.045)[i%2],0))
    return m.finish("hay_square")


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
