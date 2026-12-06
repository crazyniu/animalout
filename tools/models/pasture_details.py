"""Small freestanding pieces for dressing the pasture, in Blender cells."""
from math import atan2, cos, pi, sin

from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from clay import Clay
from props import blossom


def blade(m,base,angle,length,spread,width,color,leaf=False):
    # A thick leaf, pressed into a curved fold and rounded off at its tip.
    x,y,z = base
    rings = []
    profile = [(0,.33,.30),(.20,.82,.57),(.46,1,.65),(.74,.80,.59),(.93,.44,.43),(.982,.24,.28)]
    if leaf:
        profile = [profile[i] for i in (0,2,3,5)]
    sides = 6 if leaf else 8
    for t,w,d in profile:
        reach = spread*(.28*t+.72*t*t)
        ring = []
        for j in range(sides):
            a = 2*pi*j/sides
            side = width*w*cos(a)
            out = reach+width*.42*d*sin(a)-.20*width*w*cos(a)**2
            ring.append((x+out*cos(angle)-side*sin(angle),y+out*sin(angle)+side*cos(angle),z+t*length))
        rings.append(ring[::-1])
    m.domed_rings(rings,(x+spread*cos(angle),y+spread*sin(angle),z+length),color)


def grass_tuft(name):
    m = Clay()
    for a,h,s,w,color in [(0,.32,.22,.056,"96B82B"),(1.15,.49,.13,.074,"B1CA30"),
                           (2.42,.39,.21,.065,"85B02C"),(3.68,.29,.23,.069,"A8C72D"),
                           (4.8,.40,.18,.061,"98BC28"),(5.7,.23,.19,.053,"B9CC36")]:
        blade(m,(.045*cos(a),.045*sin(a),0),a,h,s,w,color)
    return m.finish(name)


def mushrooms(name):
    m = Clay()
    for x,y,k,tilt,n in [(-.18,.07,1.0,-.12,18),(.17,.11,.78,.20,14),(.04,-.17,.59,-.16,12)]:
        cap = Clay()
        profile = [(.118,.238),(.214,.252),(.240,.286),(.216,.337),(.148,.403),(.070,.436)]
        rings = [[(r*cos(2*pi*i/n),r*sin(2*pi*i/n),z) for i in range(n)] for r,z in profile]
        cap.domed_rings(rings,(0,0,.444),"E84934")
        cap.shading[:2*n] = [("FFDEAF",True)]*(2*n)
        hull = BVHTree.FromPolygons(cap.vertices,cap.faces)
        cap.lathe((0,0,0),[(0,.088,.081),(.06,.101,.095),(.28,.060,.058)],"FFE7BA",8)
        for a,d,r in [(.43,.176,.041),(2.22,.143,.035),(3.53,.161,.043),
                      (5.1,.095,.038),(.9,.041,.034)]:
            verts = []
            for j in range(9):
                step = 0 if j==8 else r
                px = d*cos(a)+step*cos(j*pi/4)
                py = d*sin(a)+step*sin(j*pi/4)
                surface,_,_,_ = hull.ray_cast((px,py,1),(0,0,-1))
                verts.append((px,py,surface.z+(.009 if j==8 else .005)))
            cap.add(verts,[(j,(j+1)%8,8) for j in range(8)],"FFF0CF",True)
        transform = Matrix.Translation((x,y,.007)) @ Matrix.Rotation(tilt,4,"Y") @ Matrix.Scale(k,4)
        m.append(cap,transform)
    return m.finish(name)


def sunflowers(name):
    m = Clay()
    for x,y,h,angle,tilt,r in [(-.16,-.035,.78,1.65,.49,.188),(.16,.045,.59,2.0,.38,.151)]:
        tip = (x+.04,y,h)
        m.tube([(x-.02,y,0),(x,y,.46*h),tip],[.026,.025,.021],"769C32",7)
        for j,a in enumerate((angle+.61,angle+3.3)):
            blade(m,(x,y,(.32+.2*j)*h),a,.13,.155,.055,"91B62A" if j else "77A735",leaf=True)
        head = Clay()
        head.oval((0,0,-.012),(r*.68,r*.68,.040),"749834",9,2)
        blossom(head,(0,0,0),r,"FFCD39","C17A2E",count=11)
        head.oval((0,0,.038),(r*.47,r*.47,.036),"86502B",12,4)
        for j in range(5):
            a = 2*pi*j/5
            d = .20*r
            pts = [(d*cos(a)+.010*cos(k*pi/3),d*sin(a)+.010*sin(k*pi/3),.071) for k in range(6)]
            head.add(pts,[tuple(range(6))],"B98543")
        transform = (Matrix.Translation(tip) @ Matrix.Rotation(angle,4,"Z") @ Matrix.Rotation(tilt,4,"X"))
        m.append(head,transform)
    return m.finish(name)


def trough(name):
    m = Clay()
    # A hollow hewn trough with a single continuous wall, rolled lip and inner bevel.
    def rim(x,y,r,z):
        points = []
        for cx,cy,a0 in [(x-r,y-r,0),(-x+r,y-r,pi/2),(-x+r,-y+r,pi),(x-r,-y+r,1.5*pi)]:
            for j in range(5):
                a = a0+j*pi/8
                points.append((cx+r*cos(a),cy+r*sin(a),z))
        return points
    rings = [rim(*v) for v in [(.57,.21,.12,.11),(.63,.25,.14,.20),(.67,.29,.15,.43),
             (.66,.29,.15,.455),(.60,.23,.12,.462),(.58,.21,.115,.435),(.54,.18,.09,.33)]]
    colors = ("A56335","B87842","CE9256","E8B776","CF9554","8B603A")
    m.rings(rings,[color for color in colors for _ in range(20)],True,caps=False)
    m.add(rings[0],[tuple(reversed(range(20)))],"95603A")
    water = rim(.563,.196,.103,.392)
    m.add(water,[tuple(range(len(water)))],"69CBDA")
    for x in (-.40,.40):
        m.soft_box((x,0,.078),(.185,.52,.156),"976138",.035)
        for side in (-1,1):
            m.soft_box((x,side*.254,.285),(.057,.036,.324),"865738",.013,
                       rotation=(-side*.185,0,0))
    for r,span in [(.083,3.85),(.143,2.39)]:
        verts = []
        for j in range(13):
            a = -.47+span*j/12
            half = .009*sin(pi*j/12)
            for width in (r-half,r+half):
                verts.append((.25+width*cos(a),-.025+.61*width*sin(a),.394))
        m.add(verts,[(2*j,2*j+1,2*j+3,2*j+2) for j in range(12)],"A7DFDA")
    return m.finish(name)


def stump(name):
    m = Clay()
    rings = []
    n = 32
    for z,r,flare in [(0,.308,.12),(.046,.314,.14),(.140,.276,.11),(.259,.244,.055),
                      (.395,.255,.036),(.421,.244,.024),(.432,.215,.010)]:
        ring = []
        for j in range(n):
            a = j*2*pi/n
            rr = r*(1+flare*(cos(4*a+.36+z)+.37*cos(3*a)))
            ring.append((rr*cos(a),rr*sin(a),z+.010*z/.43*cos(2*a-.5)))
        rings.append(ring)
    colors = ["A16B3F","A97143","B77B46","B77B46","CB965E","EAB978"]
    # Eccentric growth rings share vertices with the rim of the cut face.
    for radius,color in [(.175,"EDC587"),(.160,"CA985F"),(.110,"E9BD7D"),(.093,"C59257"),(.029,"EAC185")]:
        ring = []
        for j in range(n):
            a = j*2*pi/n
            r = radius*(1+.065*cos(3*a+radius*6))
            ring.append((.029*(1-radius/.215)+r*cos(a),r*.94*sin(a),.432+.010*r/.215*cos(2*a-.5)))
        rings.append(ring)
        colors.append(color)
    m.rings(rings,[color for color in colors for _ in range(n)],True,caps=False)
    m.add(rings[0],[tuple(reversed(range(n)))],"A16B3F")
    m.add(rings[-1],[tuple(range(n))],"CC9862")
    def grain(role,p,col):
        if role in colors[:4]:
            a = atan2(p.y,p.x)
            return col*(1+.10*cos(7*a+2*p.z)+.06*sin(4*a))
        return col
    return m.finish(name,paint=grain)
