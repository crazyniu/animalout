"""Articulated field props. One unit is one board cell, Blender Z is up."""
from math import atan2, cos, pi, radians, sin
from random import Random

from mathutils import Matrix, Vector

from clay import Clay
from game_camera import TILT
from geometry import empty


HALF_PEN = 2.5
SIGN_CENTER = (0, -.27, .49)  # Relative to the south hinge.
TIE = (.112, -.064, .388)
EXHAUST = (-.136, .215, .785)


def rounded_slab(mesh, layers, color, center=(0, 0, 0), rotation=None, steps=2):
    """Rounded rectangular contours, specified by (height, half X, half Y, corner radius)."""
    rings = []
    for z, x, y, r in layers:
        ring = []
        for k, (cx, cy) in enumerate(((x-r, y-r), (-x+r, y-r), (-x+r, -y+r), (x-r, -y+r))):
            for j in range(steps+1):
                a = (k + j/steps)*pi/2
                p = Vector((cx + r*cos(a), cy + r*sin(a), z))
                ring.append(Vector(center) + (rotation @ p if rotation else p))
        rings.append(ring)
    mesh.rings(rings, color, True)
    mesh.shading[-2:] = [(color, False)]*2


def log_post(mesh, x, radius, height, color):
    rings = []
    for z, scale in ((0,.89), (.08,.98), (.66,.90), (.84,1), (.94,.98), (.985,.79)):
        ring = []
        for j in range(12):
            a = j*pi/6
            r = scale*radius*(1 + .037*cos(3*a+.4) - .03*cos(4*a))
            ring.append((x + r*cos(a), r*sin(a), height*z))
        rings.append(ring)
    mesh.rings(rings[:-1], color, True, caps=False)
    mesh.add(rings[0], [tuple(reversed(range(12)))], color)
    mesh.domed_rings(rings[-2:], (x,0,height), "DCAB6A")


def wood_side():
    mesh = Clay()
    xs = [-HALF_PEN, -1.25, 0, 1.25, HALF_PEN]
    # Own the starting corner. The neighbouring hinge owns the other corner.
    for i, x in enumerate(xs[:-1]):
        h = (.55, .492, .52, .485)[i]
        r = .135 if i == 0 else .091
        log_post(mesh, x, r, h, "B77B43" if i%2 else "BD8248")
        mesh.oval((x, -r*.91, .352), (.024,.012,.024), "94633A", 7, 3)
    for h, shade in ((.163,"AD7540"), (.367,"C78D50")):
        stations = [(-2.5,.55,0),(-2.46,1,0)]
        for i,(left,right) in enumerate(zip(xs, xs[1:])):
            stations.append(((left+right)/2,1,.012 if i%2 else -.011))
            if right < HALF_PEN:
                stations.append((right,1,0))
        stations.extend(((2.46,1,0),(2.5,.55,0)))
        mesh.rings([[(x, .062*s*cos(j*pi/4), h+bow+.069*s*sin(j*pi/4)) for j in range(8)]
                    for x,s,bow in stations],shade,True)
    return mesh


LEAF_COLORS = ("488344", "59983F", "6CA547", "54963D", "75A942")


def blossom(mesh, center, size, color, lean):
    # A single shallow, cupped five-petal corolla. The open underside sits in the leaves.
    flower = Clay()
    rings = []
    for scale, z in ((1,.08), (.75,.25), (.20,.08)):
        ring = []
        for j in range(5):
            for offset, radius in ((-.43,.59),(-.27,.91),(0,1),(.27,.91),(.43,.59)):
                a = (j+offset)*2*pi/5
                r = scale*size*radius
                ring.append((r*cos(a), r*sin(a), size*(z+.08*scale*cos(5*a))))
        rings.append(ring)
    flower.rings(rings, color, True, caps=False)
    flower.oval((0,0,size*.17), (size*.28,size*.28,size*.22), "F6AF38", 8, 3)
    transform = Matrix.Rotation(lean, 4, "X")
    transform.translation = center
    mesh.append(flower, transform)


def hedge_side(side):
    mesh = Clay()
    rng = Random(241 + side)
    # The masses overlap along the grid line. Paired smaller offshoots break up the outline.
    for j,x in enumerate((-HALF_PEN,-1.84,-1.11,-.37,.37,1.11,1.84)):
        h = rng.uniform(.48,.60)
        y = rng.uniform(-.035,.035)
        if side == 0 and abs(x)<.65:
            h = .398  # A low notch behind the timber sign.
        spread = .292 if j==0 else rng.uniform(.48,.55)
        mesh.oval((x,0,h*.50), (spread,rng.uniform(.24,.285),h*.50),
                  LEAF_COLORS[(j+side)%len(LEAF_COLORS)], 10, 4,
                  rotation=(0,0,rng.uniform(-.12,.12)))
        dy = (.13 if (side+j)%2 else -.13)
        mesh.oval((x+.24, y+dy, h*.45), (.29,.165,h*.35),
                  LEAF_COLORS[(j+side+2)%len(LEAF_COLORS)], 8, 3)
        if j in (1,3,6) and not (side==0 and j==3):
            blossom(mesh, (x-.065,y-.07,h*.934), .153 if j==3 else .136,
                    "FFB497" if (j+side)%3==0 else "FFF0CD", radians(18))
        if j in (0,2,5):
            for dx, turn in ((-.024,-.58),(.071,.68)):
                # Face the light with a folded blade laid against the crown.
                blade = ((0,-.10,0),(.055,-.034,.022),(.051,.043,.026),(0,.12,.016),
                         (-.05,.04,.023),(-.053,-.036,.019),(0,.003,.048))
                leaf = Clay()
                leaf.add(blade,[(k,(k+1)%6,6) for k in range(6)],"A2BF5F",True)
                sprig = Matrix.Rotation(turn,4,"Z") @ Matrix.Rotation(radians(-28),4,"X")
                sprig.translation = (x+.095+dx,y+.115,h*.93)
                mesh.append(leaf,sprig)
    return mesh


def leaf_paint(color, position, rgb):
    if color in LEAF_COLORS:
        return rgb * (.72 + .39*position.z/.58)
    return rgb


def sign(south):
    board = Clay()
    # Local origin is in the middle of the blank face. The lip is behind that face.
    rounded_slab(board, [(-.101,.448,.265,.082),(-.081,.506,.309,.108),
                         (-.041,.515,.317,.111),(-.019,.501,.302,.103)], "A86C37", steps=3)
    rounded_slab(board, [(-.031,.493,.299,.099),(-.017,.491,.297,.099),
                         (0,.468,.276,.087)], "FFE8AF", steps=3)
    for x in (-.429,.429):
        board.oval((x,0,.002),(.021,.021,.008),"C18C4F",8,3)
    obj = board.finish("sign", parent=south)
    obj.location = SIGN_CENTER
    obj.rotation_euler.x = radians(90-TILT)


def make_pen(name):
    root = empty(name)
    sides = (("s",0,-HALF_PEN), ("e",HALF_PEN,0), ("n",0,HALF_PEN), ("w",-HALF_PEN,0))
    for i,(label,x,y) in enumerate(sides):
        hedge = name == "pen_hedge"
        mesh = hedge_side(i) if hedge else wood_side()
        if label=="s":
            for peg in (-.31,.31):
                mesh.tube([(peg,.015,.11),(peg,-.043,.361),(peg,-.18,.453)],
                          [.045,.044,.041],"AC7640",10)
        edge = mesh.finish("side_"+label, parent=root, paint=leaf_paint if hedge else None)
        edge.location = (x,y,0)
        edge.rotation_euler.z = i*pi/2
        if label=="s":
            sign(edge)
    return root


def stake(name):
    mesh = Clay()
    layers = []
    for z,r in ((0,.13),(.026,.151),(.09,.148),(.232,.141),(.324,.119),
                (.365,.125),(.402,.148),(.422,.146),(.440,.114)):
        ring = []
        for j in range(14):
            a = j*2*pi/14
            radius = r*(1+.047*cos(5*a+.3))
            ring.append((radius*cos(a), radius*sin(a), z))
        layers.append(ring)
    mesh.rings(layers, "BE844A", True, caps=False)
    mesh.add(layers[0], [tuple(reversed(range(14)))], "AA713B")
    # Slightly off-centre growth rings, flush with the cut end.
    last = layers[-1]
    for scale,z,shade in ((.73,.448,"E4B475"),(.65,.449,"C89356"),(.29,.450,"EABE83")):
        inner = [(scale*x-.014*(1-scale),scale*y,z) for x,y,_ in layers[-1]]
        mesh.rings([last,inner],shade,True,caps=False)
        last = inner
    mesh.add(last,[tuple(range(14))],"DAAA6E")
    # Build the cord in radial cross-sections so it stays round on both turns.
    rings = []
    for j in range(21):
        t = j/20
        a = 1.17 + 2*pi*1.72*t
        r = .130
        z = .297+.074*t
        rings.append([((r+.022*cos(k*2*pi/5))*cos(a),(r+.022*cos(k*2*pi/5))*sin(a),
                       z+.022*sin(k*2*pi/5)) for k in range(5)])
    # Around the post the outward face winding runs clockwise around the cord.
    mesh.rings([list(reversed(ring)) for ring in rings], "EBC36D", True)
    mesh.oval(TIE,(.036,.032,.025),"E8BD68",8,3,rotation=(0,.26,-.41))
    def bark_paint(color,p,rgb):
        if color=="BE844A":
            a = atan2(p.y,p.x)
            return rgb*(.91+.105*cos(4*a+5*p.z)+.045*cos(7*a-3*p.z)+.10*p.z)
        return rgb
    root = mesh.finish(name,paint=bark_paint)
    empty("tie", TIE, root)
    return root


def tyre(x,y,r,width,name,parent):
    mesh = Clay()
    # One continuous surface from the inside wall over the tread to the axle cap.
    # Offset the centre ring fore/aft to give each moulded lug its V.
    segments = 20 if r>.17 else 16
    outward = 1 if x>0 else -1
    profile = ((-.46,.69,0,0),(-.34,.87,.075,0),(0,.965,.039,.15),
               (.34,.87,.075,0),(.49,.76,0,0),(.50,.57,0,0),
               (.54,.50,0,0),(.54,.22,0,0),(.57,.17,0,0))
    rings = []
    for dx,radius,lug,offset in profile:
        ring = []
        for j in range(segments):
            a = j*2*pi/segments+offset
            rr = r*(radius+lug*(j%2))
            ring.append((dx*width*outward,rr*cos(a)*outward,rr*sin(a)))
        rings.append(ring)
    rubber = "403A3B"
    mesh.rings(rings,rubber,True)
    for row,shade in enumerate((rubber,rubber,rubber,rubber,rubber,"D6A053","F2BF63","D49449")):
        for j in range(segments):
            color = "554C4D" if row in (1,2) and j%2 else shade
            mesh.shading[row*segments+j] = (color,True)
    mesh.shading[-1] = ("D89D50",False)
    obj = mesh.finish(name,parent=parent)
    obj.location = (x,y,r*1.004)


def fender(mesh,x,y):
    # Roll a broad red mudguard over each back tyre, leaving the outer hub exposed.
    sections = []
    for i in range(9):
        t = i/8
        a = radians(-75+143*t)
        width = .079*(.72+.28*sin(pi*t)**.5)
        sections.append([(x+side*width,(.243+dr)*sin(a)+y,.224+(.243+dr)*cos(a))
                         for side,dr in ((-.86,-.014),(.86,-.014),(1,-.003),(.91,.011),
                                         (.66,.017),(-.66,.017),(-.91,.011),(-1,-.003))])
    mesh.rings([list(reversed(r)) for r in sections],"D64B39",True)


def steering(mesh):
    center = Vector((0,-.05,.495))
    tilt = Matrix.Rotation(radians(-24),3,"X")
    mesh.tube([(0,.015,.349),center],[.018,.014],"59464A",9)
    rings = []
    for j in range(13):
        a = j*pi/6
        rings.append([center+tilt @ Vector(((.081+.011*cos(k*2*pi/5))*cos(a),
                                             (.081+.011*cos(k*2*pi/5))*sin(a),.011*sin(k*2*pi/5)))
                      for k in range(5)])
    mesh.rings([list(reversed(r)) for r in rings],"523E38",True,caps=False)
    for j in range(3):
        a = j*2*pi/3
        end = center+tilt @ Vector((.077*cos(a),.077*sin(a),0))
        mesh.tube([center,end],[.010,.007],"806343",6)


def tractor(name):
    mesh = Clay()
    red = "DD503C"
    rounded_slab(mesh,[(.109,.185,.31,.076),(.15,.215,.353,.086),(.26,.202,.337,.080)],"655859")
    rounded_slab(mesh,[(.215,.260,.251,.060),(.253,.272,.265,.070)],"BB4637",(0,-.08,0))
    # The lower grille and upper bonnet share the same rounded nose.
    rounded_slab(mesh,[(.231,.148,.203,.065),(.256,.182,.214,.079),(.454,.181,.211,.078)],
                 "C44635",(0,.207,0))
    rounded_slab(mesh,[(.418,.179,.211,.072),(.443,.196,.217,.081),
                       (.486,.190,.215,.091),(.518,.163,.192,.089),
                       (.530,.123,.157,.072)],red,(0,.207,0))
    front = Matrix.Rotation(-pi/2,3,"X")
    rounded_slab(mesh,[(-.005,.131,.084,.035),(.009,.115,.072,.026)],
                 "59494A",(0,.416,.336),front)
    for x in (-.074,-.025,.025,.074):
        mesh.oval((x,.429,.338),(.010,.008,.055),"E9CC9B",6,3)
    for x in (-.147,.147):
        mesh.oval((x,.397,.441),(.039,.034,.042),"B88348",8,3)
        mesh.oval((x,.419,.444),(.031,.020,.031),"FFE9B1",8,3)
    rounded_slab(mesh,[(.177,.193,.04,.028),(.207,.217,.046,.030),
                       (.23,.187,.032,.023)],"8F8580",(0,.41,0))
    for x in (-.19,.19):
        mesh.oval((x,.173,.445),(.008,.103,.012),"FAC77B",7,3)
    mesh.lathe((EXHAUST[0],EXHAUST[1],0),[(.494,.035,.035),(.522,.044,.044),
               (.556,.042,.042),(.576,.025,.025),(.719,.024,.024),(.739,.035,.035),
               (.769,.035,.035),(.785,.028,.028),(.783,.018,.018)],"63565A",9)
    mesh.shading[-1] = ("372F34",False)
    # Saddle, raised back cushion and small steering wheel keep the open cab legible from above.
    mesh.lathe((0,-.22,0),[(.246,.056,.062),(.388,.044,.047)],"68514A",10)
    rounded_slab(mesh,[(.363,.106,.083,.060),(.386,.142,.111,.077),
                       (.418,.145,.115,.079),(.436,.123,.099,.073)],"DEAA67",(0,-.234,0))
    back = Matrix.Rotation(radians(-13),3,"X")
    rounded_slab(mesh,[(-.071,.114,.031,.025),(-.053,.139,.038,.034),
                       (.043,.137,.038,.034),(.070,.115,.029,.026)],"C1884E",(0,-.338,.466),back)
    steering(mesh)
    for x in (-.305,.305):
        fender(mesh,x,-.236)
    root = mesh.finish(name)
    for side,sign_x in (("l",-1),("r",1)):
        tyre(sign_x*.305,-.236,.222,.155,"wheel_rear_"+side,root)
        tyre(sign_x*.266,.294,.151,.119,"wheel_front_"+side,root)
    empty("exhaust",EXHAUST,root)
    return root


FIELD_OBJECTS = {"pen_wood":make_pen, "pen_hedge":make_pen, "stake":stake, "tractor":tractor}
