"""Timber-frame cow barn, with individually lapped clay tiles and a recessed entry."""
from math import atan, cos, pi, radians, sin

from geometry import Mesh, empty


def extrude_xz(mesh, contour, front, back, role):
    # CCW in the X/Z plane when seen from the front.
    n = len(contour)
    verts = [(x,y,z) for y in (front,back) for x,z in contour]
    faces = [tuple(range(n)), tuple(reversed(range(n,2*n)))]
    faces += [(i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n)]
    mesh.add(verts, faces, role)


def tile(mesh, sign, x0, x1, y0, y1, role):
    # The exposed lower edge is rounded in plan and thickens towards the eave.
    center = (y1+y0)/2
    points = [(x0,y0),(x1-.045,y0),(x1,y0+.045),(x1+.015,center),
              (x1,y1-.045),(x1-.045,y1),(x0,y1)]
    verts = []
    for upper in (False, True):
        for x,y in points:
            lip = .035 + .036*(x-x0)/(x1-x0) + .014*(1-abs(y-center)/((y1-y0)/2))
            verts.append((sign*x,y,3.45-.6*x + (lip if upper else .002)))
    n = len(points)
    faces = [tuple(range(n,2*n))] + [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    mesh.add(verts, faces if sign==1 else [p[::-1] for p in faces], role)


def window(mesh, x, y, z, w, h, flowers):
    mesh.box((x,y,z), (w,.08,h), "timber")
    mesh.box((x,y-.048,z), (w-.115,.035,h-.115), "glass")
    mesh.box((x,y-.073,z), (.045,.035,h-.08), "timber_light")
    mesh.box((x,y-.075,z+.025), (w-.07,.036,.047), "timber_light")
    mesh.box((x,y-.045,z-h/2-.025), (w+.10,.18,.085), "timber_light", .012)
    if flowers:
        mesh.box((x,y-.07,z-h/2-.126), (w+.01,.20,.17), "clay", .018)
        for i in range(5):
            px = x+(i-2)*w*.16
            pz = z-h/2+.028+.028*(i%2)
            mesh.oval((px,y-.12,pz), (.10,.088,.082), "leaf_deep" if i%2 else "leaf",8,4)
            mesh.oval((px-.026,y-.166,pz+.047), (.051,.037,.045),
                      ("petal","pollen","petal_pink")[i%3],7,3)


def make_farmhouse():
    m = Mesh()
    front = -1.47
    for s in (-1,1):
        m.box((s*1.99,.13,1.05), (.16,3.36,2.10), "plaster")
        m.box((s*1.39,front,1.05), (1.35,.16,2.10), "plaster")
        m.box((s*1.4,front-.075,.115), (1.32,.13,.23), "timber_light")
        m.box((s*2.05,.12,.115), (.10,3.36,.23), "timber_light")
        for x in (.87,1.97):
            m.box((s*x,front-.09,1.07), (.125,.12,2.14), "timber")
        for y in (.25,1.69):
            m.box((s*2.06,y,1.04), (.095,.14,2.08), "timber")
        m.box((s*2.07,.12,2.02), (.12,3.40,.15), "timber")
        # An extra small blue-glazed window on each long elevation.
        m.box((s*2.09,.87,1.20), (.095,.78,.77), "timber")
        m.box((s*2.14,.87,1.20), (.035,.63,.63), "glass")
        m.box((s*2.16,.87,1.20), (.035,.060,.65), "timber_light")
        m.box((s*2.16,.87,1.20), (.035,.65,.060), "timber_light")
        window(m,s*1.415,front-.102,1.13,.65,.67,True)
    m.box((0,1.74,1.05),(4.10,.12,2.1),"plaster")
    for y in (front,1.74):
        extrude_xz(m,[(-2.07,2.07),(2.07,2.07),(0,3.34)],y-.08,y+.08,"plaster")
        m.box((0,y-.09 if y==front else y+.09,2.09),(4.22,.15,.155),"timber")
    for s in (-1,1):
        m.stick((s*.13,front-.12,2.13),(s*1.00,front-.12,2.70),.104,.09,"timber")
    m.box((0,front-.13,2.66),(.145,.14,1.08),"timber")
    window(m,0,front-.19,2.66,.48,.43,False)

    # Spring line of the arched opening. Keep the physical passage open to the back wall.
    arch = [(.717*cos(i*pi/12),1.32+.35*sin(i*pi/12)) for i in range(13)]
    for i in range(12):
        x0,z0 = arch[i]
        x1,z1 = arch[i+1]
        extrude_xz(m,[(x1,z1),(x0,z0),(x0,2.10),(x1,2.10)],front-.08,front+.08,"plaster")
        outer0 = (.824*cos(i*pi/12),1.32+.48*sin(i*pi/12))
        outer1 = (.824*cos((i+1)*pi/12),1.32+.48*sin((i+1)*pi/12))
        extrude_xz(m,[(x1,z1),(x0,z0),outer0,outer1],front-.17,front-.077,"timber")
    m.box((0,-.14,.99),(1.59,.10,1.98),"interior")
    m.box((0,-.81,1.67),(1.46,1.35,.10),"interior")
    m.box((0,-.81,.018),(1.46,1.36,.036),"interior")
    for s in (-1,1):
        m.box((s*.754,-.81,.81),(.08,1.35,1.62),"interior")
        m.box((s*.774,front-.13,.66),(.11,.09,1.32),"timber")
    for s in (-1,1):
        pitch = s*atan(.60)
        m.box((s*1.14,0,3.405-.60*1.14),(2.28/cos(pitch),3.94,.105),
              "roof_dark",rotation=(0,pitch,0))
        for row in range(5):
            x0,x1 = .455*row,.455*(row+1)+.02
            boundaries = [-1.96]
            y = -1.96 + (.255 if row%2 else .495)
            while y < 1.81:
                boundaries.append(y)
                y += .495
            boundaries.append(1.96)
            for col,(y0,y1) in enumerate(zip(boundaries,boundaries[1:])):
                role = ("roof","roof","roof_light","roof","roof_dark","roof","roof_light")[(col*3+row*2+s)%7]
                tile(m,s,x0,x1,y0+.008,y1-.008,role)
        for y in (-1.96,1.96):
            m.stick((0,y,3.405),(s*2.30,y,2.025),.16,.14,"timber")
    for i in range(9):
        y = -1.97+i*.438
        m.tube([(0,y,3.465),(0,min(y+.429,1.97),3.465)],[.103,.110],"roof_ridge",8,False)
    cx, cy = -1.02, .61
    m.box((cx,cy,3.27),(.37,.44,1.06),"limewash",.024)
    m.box((cx,cy,3.80),(.48,.54,.14),"limewash",.026)
    m.box((cx,cy,3.872),(.301,.355,.012),"interior")
    for z,dx in ((3.22,-.08),(3.40,.08),(3.57,-.04)):
        m.box((cx+dx,cy-.225,z),(.115,.018,.052),"clay")
    root = m.finish("farmhouse")
    empty("door",(0,front-.081,0),root)
    empty("chimney_top",(cx,cy,3.88),root)
    # Mesh coordinates describe closed doors. The node rotations alone swing
    # them outward; adding the opposite angle takes each back to local zero.
    for sign, name in [(-1,"door_left"),(1,"door_right")]:
        leaf = Mesh()
        for i in range(4):
            d = .094 + .187*i
            high = 1.36+.17*(i/3)
            leaf.box((-sign*d,0,high/2),(.181,.080,high),
                     "door_wood" if i%3 else "timber_light",.018)
        for z in (.30,1.06):
            leaf.box((-sign*.35,-.053,z),(.60,.046,.063),"timber",.014)
            leaf.oval((-sign*.57,-.083,z),(.026,.012,.025),"iron",8,3)
        leaf.stick((-sign*.12,.050,.26),(-sign*.62,.050,1.11),.072,.046,"timber_light",.01)
        obj = leaf.finish(name,parent=root)
        obj.location = (sign*.751,front-.17,0)
        obj.rotation_euler.z = radians(sign*100)
    return root
