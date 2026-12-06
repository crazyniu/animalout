"""Half-timbered farm building. The origin stays under the footprint centre."""
from math import cos, hypot, pi, radians, sin, tan
from mathutils import Matrix, Vector

from clay import Clay, tint
from geometry import empty
from meadow_layout import HOUSE_SCALE, entrance


FRONT = -1.80
PITCH = radians(42)
RIDGE = 2.30+2.20*tan(PITCH)
CHIMNEY_TOP = RIDGE-tan(PITCH)+1.0+.12


def panel(m,x,y,z,w,h,depth,color,b=.018):
    # A chamfered perimeter gives the tight toy details a rounded outline.
    b = min(b,w*.22,h*.22)
    outline = [(-w/2+b,-h/2),(w/2-b,-h/2),(w/2,-h/2+b),(w/2,h/2-b),
               (w/2-b,h/2),(-w/2+b,h/2),(-w/2,h/2-b),(-w/2,-h/2+b)]
    n = len(outline)
    verts = [(x+u,v,z+t) for v in (y-depth/2,y+depth/2) for u,t in outline]
    m.add(verts,[tuple(range(n)),tuple(reversed(range(n,2*n)))],color)
    m.add(verts,[(i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n)],color,True)


def face_rect(m,x,y,z,w,h,color):
    m.add([(x-w/2,y,z-h/2),(x+w/2,y,z-h/2),(x+w/2,y,z+h/2),(x-w/2,y,z+h/2)],
          [(0,1,2,3)],color)


def window_flower(m,center,color):
    """One scalloped flower head, with two continuous charts for the lightmap."""
    n = 25
    uv = []
    for j in range(n):
        a = 2*pi*j/n
        r = .67+.33*cos(5*a)
        uv.append((r*cos(a),r*sin(a)))
    uv += [(.26*cos(2*pi*j/n),.26*sin(2*pi*j/n)) for j in range(n)]+[(0,0),(0,0)]
    x,y,z = center
    heights = [.009]*n+[.022]*n+[.030,-.014]
    verts = [(x+.102*u,y+.102*v*cos(.71)-h*sin(.71),z+.102*v*sin(.71)+h*cos(.71))
             for (u,v),h in zip(uv,heights)]
    faces = [(j,(j+1)%n,n+(j+1)%n,n+j) for j in range(n)]
    faces += [(n+j,n+(j+1)%n,2*n) for j in range(n)]
    faces += [((j+1)%n,j,2*n+1) for j in range(n)]
    start = len(m.faces)
    m.add(verts,faces,[color]*n+["F3BA4D"]*n+[color]*n,True)
    return [(start+i,i>=2*n,[uv[j] for j in face]) for i,face in enumerate(faces)]


def opening_window(dressed,charts):
    m = Clay()
    panel(m,0,-.028,.35,.69,.76,.095,"A46A3D",.035)
    panel(m,0,-.080,.35,.52,.59,.028,"96BAAD",.023)
    m.add([(-.25,-.099,.34),(-.25,-.099,.42),(.06,-.099,.64),(.16,-.099,.64)],
          [(3,2,1,0)],"B8E5ED")
    face_rect(m,0,-.105,.35,.047,.59,"A5794B")
    face_rect(m,0,-.106,.35,.52,.047,"A5794B")
    if dressed:
        panel(m,0,-.094,-.081,.70,.16,.16,"A8643A",.017)
        for j in range(5):
            x = (j-2)*.123
            m.oval((x,-.110,.010),(.087,.073,.077),"63A13B",7,3)
            if j%2==0:
                charts.append(window_flower(m,(x,-.163,.106+.028*(j==2)),
                                           ("F78DA4","E76054","FFFAE5")[j//2]))
    return m


def stone_face(m,x,y,z,w,h,d,color,r):
    front = [(x-w/2+r,y,z-h/2),(x+w/2-r,y,z-h/2),(x+w/2,y,z-h/2+r),
             (x+w/2,y,z+h/2-r),(x+w/2-r,y,z+h/2),(x-w/2+r,y,z+h/2),
             (x-w/2,y,z+h/2-r),(x-w/2,y,z-h/2+r)]
    # Slight crown catches light near the mortar joint.
    m.add([*front,(x,y-d/2,z)],[(j,(j+1)%8,8) for j in range(8)],color,True)


def plinth(m):
    for sign in (-1,1):
        m.soft_box((sign*1.505,-1.77,.11),(1.47,.14,.22),"B9B4AA",.024)
        m.soft_box((sign*2.185,0,.11),(.11,3.66,.22),"B9B4AA",.022)
    m.soft_box((0,1.79,.11),(4.45,.10,.22),"B9B4AA",.022)
    # Muted rounded fieldstones bedded into the narrow continuous sill.
    stone = ("CBAD8B","D9BD99","BFA388","DDC8AB")
    for side in (-1,1):
        for j in range(4):
            stone_face(m,side*(.965+j*.362),-1.850,.109,.345,.185,.036,stone[(j+1)%4],.040)
        for j in range(9):
            y = -1.59+j*.396
            block = Clay()
            stone_face(block,0,0,.106,.38,.18,.036,stone[j%4],.042)
            m.append(block,Matrix.Translation((side*2.245,y,0))@Matrix.Rotation(side*pi/2,4,'Z'))
        # Rear wall is visible from the opposite side of the standalone prop.
        for j in range(5):
            block = Clay()
            stone_face(block,0,0,.11,.42,.18,.028,stone[(j+2)%4],.035)
            m.append(block,Matrix.Translation((side*(.221+j*.441),1.845,0))@Matrix.Rotation(pi,4,'Z'))


def roof(m):
    for side in (-1,1):
        def point(x,y,z):
            return (side*x,y,RIDGE-x*tan(PITCH)+z)
        m.box(point(1.275,0,.012),(2.55/cos(PITCH),4.20,.14),
              "CD684A",.040,(0,side*PITCH,0))
        for row in range(6):
            x0,x1 = row*2.55/6,(row+1)*2.55/6+.018
            # Only the upper skin and the exposed rolled edge are visible.
            # A shallow notch on either end of a tile cuts the vertical groove.
            cut = [-2.10]
            y = -2.10+(.21 if row%2 else .42)
            while y<2.099:
                cut.append(y)
                y += .42
            cut.append(2.10)
            for tile,(ya,yb) in enumerate(zip(cut,cut[1:])):
                color = tint(("E8754E","DD6A49","E47650","DF714A")[(tile+row*3)%4],
                             1+.015*sin(row*21+tile*13))
                # A gently barrelled upper surface with a rolled, scalloped eave.
                points = []
                for x,z,lip in [(x0,.091,0),(x1-.055,.136,0),(x1,.128,1),(x1,.082,1)]:
                    for u in (0,.12,.5,.88,1):
                        dome = sin(pi*u)**.66
                        y = ya+.005+u*(yb-ya-.010)
                        points.append(point(x-lip*.043*(1-dome)**2,y,z+.029*dome))
                faces = [(5*r+j,5*(r+1)+j,5*(r+1)+j+1,5*r+j+1)
                         for r in range(3) for j in range(4)]
                m.add(points,faces if side==1 else [f[::-1] for f in faces],color,True)
        for y in (-2.11,2.11):
            m.stick(point(.005,y,.018),point(2.56,y,.018),.155,.115,"8A5230",.018)
    # Overlapping terracotta ridge caps, with a fired-clay edge on each joint.
    for j in range(7):
        y = -2.12+j*4.24/7
        verts = [(r*cos(pi*k/10),y+dy,RIDGE+.125+r*sin(pi*k/10))
                 for dy,r in [(0,.123),(.030,.138),(4.24/7,.124)] for k in range(11)]
        faces = [(i,11+i,12+i,i+1) for i in range(10)]
        m.add(verts,faces+[tuple(k+11 for k in f) for f in faces],
              ["CE6548"]*10+["E97C55"]*10,True)
        if j in (0,6):
            cap = 0 if j==0 else 22
            m.add(verts,[tuple(cap+k for k in (range(11) if j==0 else range(10,-1,-1)))],"CA6144")


def make_farmhouse(standalone=False):
    m = Clay()
    plinth(m)
    for side in (-1,1):
        m.box((side*1.4875,FRONT+.062,1.25),(1.425,.124,2.10),"FFDFAC")
        m.box((side*2.14,0,1.25),(.12,3.60,2.10),"FFDFAC")
        for z in (.25,1.15,2.30):
            m.box((side*1.535,FRONT-.017,z),(1.35,.046,.14),"88502E")
            m.box((side*2.212,0,z),(.052,3.60,.14),"88502E")
        for y in (-1.735,-.59,.59,1.735):
            m.box((side*2.211,y,1.26),(.054,.14,2.08),"88502E")
        for x in (.865,2.12):
            m.box((side*x,FRONT-.018,1.27),(.14,.046,2.10),"88502E")
        for sign in (-1,1):
            m.stick((side*2.225,sign*.54,1.23),(side*2.225,-sign*.54,2.21),
                    .09,.096,"88502E",.012)
    m.box((0,1.74,1.26),(4.3,.12,2.12),"FFDFAC")
    m.box((0,FRONT+.065,2.07),(1.55,.13,.44),"FFDFAC")
    for y in (-1.80,1.80):
        verts = [(x,y+offset,z) for offset in (0,.06) for x,z in [(-2.2,2.30),(2.2,2.30),(0,RIDGE)]]
        m.add(verts,[(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)],"FFDFAC")
    m.box((0,FRONT-.024,2.30),(4.35,.06,.14),"88502E")
    m.box((0,FRONT-.024,(2.30+RIDGE)/2),(.14,.06,RIDGE-2.30),"88502E")
    for side in (-1,1):
        m.stick((side*.16,FRONT-.036,2.35),(side*1.20,FRONT-.036,3.16),.13,.055,"88502E",.010)
        m.soft_box((side*.836,FRONT-.034,.925),(.12,.11,1.85),"88502E",.013)
    lintel = [(-.92,1.85),(.92,1.85),(.92,1.96),(.82,2.00),(.48,2.07),(0,2.09),
              (-.48,2.07),(-.82,2.00),(-.92,1.96)]
    n = len(lintel)
    verts = [(x,y,z) for y in (FRONT-.112,FRONT+.038) for x,z in lintel]
    m.add(verts,[tuple(range(n)),tuple(reversed(range(n,2*n)))],"925B34")
    m.add(verts,[(j,n+j,n+(j+1)%n,(j+1)%n) for j in range(n)],"A46A3D",True)
    m.box((0,FRONT+1.21,.96),(1.56,.05,1.92),"34261C")
    m.box((0,FRONT+.60,.027),(1.55,1.2,.044),"34261C")
    m.box((0,FRONT+.60,1.866),(1.55,1.20,.03),"34261C")
    for sign in (-1,1):
        m.box((sign*.786,FRONT+.6,.928),(.025,1.2,1.85),"34261C")
    for x,y,z in [(-.48,-.95,.085),(-.35,-.88,.066),(.49,-.79,.077)]:
        m.oval((x,y,z),(.16,.095,.061),"E9B848",8,4)
    blooms = []
    windows = [(Matrix.Translation((side*1.55,FRONT-.036,1.05)),True) for side in (-1,1)]
    windows += [(Matrix.Translation((2.226,y,1.05))@Matrix.Rotation(pi/2,4,'Z'),True) for y in (-.95,.93)]
    windows += [(Matrix.Translation((-2.226,0,1.05))@Matrix.Rotation(-pi/2,4,'Z'),False)]
    for transform,dressed in windows:
        local = []
        start = len(m.faces)
        m.append(opening_window(dressed,local),transform)
        blooms.extend((start,flower) for flower in local)
    roof(m)
    base = RIDGE-tan(PITCH)
    m.soft_box((1,.90,base+.39),(.50,.50,1.22),"CFA288",.024)
    for row in range(3):
        z = base+.42+row*.205
        for side in range(4):
            band = Clay()
            edges = [-.245,-.002,.245] if row%2==0 else [-.245,-.124,.124,.245]
            for j,(l,r) in enumerate(zip(edges,edges[1:])):
                stone_face(band,(l+r)/2,-.253,z,r-l-.018,.18,.016,
                           ("B67961","CB8B6C","AE705C")[(row+j+side)%3],.016)
            m.append(band,Matrix.Translation((1,.90,0))@Matrix.Rotation(side*pi/2,4,'Z'))
    m.soft_box((1,.90,base+1.06),(.62,.62,.12),"C9553A",.025)
    m.box((1,.90,CHIMNEY_TOP+.002),(.385,.385,.009),"34261C")
    house = m.finish("farmhouse")
    if not standalone:
        # Flower heads need more than a few isolated texels beneath the eaves.
        # Reserve two rows for their front/back projections on the existing house atlas.
        from meadow_bake import unwrap
        unwrap(house,1008,1760)
        uv = house.data.uv_layers.active.uv
        for loop in uv:
            loop.vector.y *= .90
        for slot,(start,flower) in enumerate(blooms):
            for index,back,coords in flower:
                face = house.data.polygons[start+index]
                for loop,(u,v) in zip(face.loop_indices,coords):
                    uv[loop].vector = ((slot+.5+.36*u)/len(blooms),.930+.045*back+.018*v)
    empty("door",(0,FRONT,0),house)
    if standalone:
        path,door = entrance(12)
        empty("path_start",(0,FRONT-hypot(path[0]-door[0],path[1]-door[1])/HOUSE_SCALE,0),house)
    empty("chimney_top",(1,.90,CHIMNEY_TOP+.008),house)
    for side,name in [(-1,"door_left"),(1,"door_right")]:
        leaf = Clay()
        for j in range(5):
            panel(leaf,-side*(j+.5)*.152,0,.91,.141,1.82,.078,("C98951","D4965C","C2824D")[j%3],.010)
        for z in (.24,1.59):
            panel(leaf,-side*.38,-.046,z,.70,.122,.045,"A9622F")
            panel(leaf,-side*.38,.046,z,.70,.095,.027,"AD7040")
            panel(leaf,-side*.074,.05,z,.12,.060,.025,"312622",.008)
        leaf.stick((-side*.082,-.054,.30),(-side*.674,-.054,1.53),.104,.045,"A9622F",.009)
        obj = leaf.finish(name,parent=house)
        obj.location = (side*.765,FRONT-.068,0)
        obj.rotation_euler.z = radians(side*100)
    return house
