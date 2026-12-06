"""Half-timbered farm building. The origin stays under the footprint centre."""
from math import cos, pi, radians, sin, tan
from mathutils import Matrix, Vector

from clay import Clay, tint
from geometry import empty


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


def opening_window(dressed):
    m = Clay()
    panel(m,0,-.023,.35,.62,.70,.062,"FFFFFF")
    panel(m,0,-.059,.35,.50,.58,.014,"8FD0E3",.011)
    m.add([(-.25,-.070,.34),(-.25,-.070,.42),(.06,-.070,.64),(.16,-.070,.64)],
          [(3,2,1,0)],"B8E5ED")
    face_rect(m,0,-.074,.35,.034,.59,"FFFFFF")
    face_rect(m,0,-.075,.35,.51,.034,"FFFFFF")
    if dressed:
        for side in (-1,1):
            panel(m,side*.478,-.018,.35,.32,.68,.052,"6FB5C9")
        panel(m,0,-.094,-.081,.70,.16,.16,"A8643A",.017)
        for j in range(5):
            x = (j-2)*.123
            m.oval((x,-.093,.002),(.087,.073,.073),"5FAE3A",7,3)
            m.oval((x+.014*(-1)**j,-.136,.058+.022*(j%2)),
                   (.055,.045,.046),("FF7FA3","FFD447","FFFFFF")[j%3],7,3)
    return m


def plinth(m):
    for sign in (-1,1):
        m.soft_box((sign*1.505,-1.77,.11),(1.47,.14,.22),"B9B4AA",.024)
        m.soft_box((sign*2.185,0,.11),(.11,3.66,.22),"B9B4AA",.022)
    m.soft_box((0,1.79,.11),(4.45,.10,.22),"B9B4AA",.022)
    # Fine mortar joints with a half-stone stagger in the two courses.
    for side in (-1,1):
        for j in range(7):
            y = -1.68+j*.51
            m.box((side*2.241,y,.060+(j%2)*.092),(.004,.012,.095),"AAA69E")
        for j in range(3):
            x = side*(.91+j*.48)
            face_rect(m,x,-1.842,.062+(j%2)*.10,.013,.10,"AAA69E")


def roof(m):
    for side in (-1,1):
        def point(x,y,z):
            return (side*x,y,RIDGE-x*tan(PITCH)+z)
        m.box(point(1.275,0,.012),(2.55/cos(PITCH),4.20,.14),
              "C9503A",.035,(0,side*PITCH,0))
        for row in range(7):
            x0,x1 = row*2.55/7,(row+1)*2.55/7+.008
            # Only the upper skin and the exposed rolled edge are visible.
            # A shallow notch on either end of a tile cuts the vertical groove.
            cut = [-2.10]
            y = -2.10+(.15 if row%2 else .30)
            while y<2.099:
                cut.append(y)
                y += .30
            cut.append(2.10)
            color = tint("E2603F",1+(-.035,.015,.031,-.012,.04,-.024,.004)[row])
            for ya,yb in zip(cut,cut[1:]):
                lo,hi = ya+.004,yb-.004
                points = [point(x0,lo,.085),point(x1-.032,lo,.145),point(x1-.032,hi,.145),point(x0,hi,.085),
                          point(x1,lo+.014,.130),point(x1,hi-.014,.130),
                          point(x1,lo+.014,.062),point(x1,hi-.014,.062),point(x1-.02,lo,.047),
                          point(x1-.02,hi,.047),point(x0,lo,-.015),point(x0,hi,-.015)]
                faces = [(0,1,2,3),(1,4,5,2),(4,6,7,5),(1,8,6,4),(2,5,7,9),
                         (0,10,8,1),(3,2,9,11)]
                m.add(points,faces if side==1 else [f[::-1] for f in faces],color,True)
        for y in (-2.11,2.11):
            m.stick(point(.005,y,.018),point(2.56,y,.018),.155,.115,"8A5230",.018)
    # An actual half-round ridge with its axis along Y.
    semi = [(cos(pi*j/16)*.12,RIDGE+.135+sin(pi*j/16)*.12) for j in range(17)]
    n = len(semi)
    verts = [(x,y,z) for y in (-2.12,2.12) for x,z in semi]
    m.add(verts,[(i,n+i,n+i+1,i+1) for i in range(n-1)]+[tuple(range(n)),tuple(reversed(range(n,2*n)))],
          "C9503A",True)


def make_farmhouse():
    m = Clay()
    plinth(m)
    for side in (-1,1):
        m.box((side*1.4875,FRONT+.062,1.25),(1.425,.124,2.10),"FFF1D8")
        m.box((side*2.14,0,1.25),(.12,3.60,2.10),"FFF1D8")
        for z in (.25,1.15,2.30):
            m.box((side*1.535,FRONT-.017,z),(1.35,.046,.14),"7E4A2B")
            m.box((side*2.212,0,z),(.052,3.60,.14),"7E4A2B")
        for y in (-1.735,-.59,.59,1.735):
            m.box((side*2.211,y,1.26),(.054,.14,2.08),"7E4A2B")
        for x in (.865,2.12):
            m.box((side*x,FRONT-.018,1.27),(.14,.046,2.10),"7E4A2B")
        for sign in (-1,1):
            m.stick((side*2.225,sign*.54,1.23),(side*2.225,-sign*.54,2.21),
                    .09,.096,"7E4A2B",.012)
    m.box((0,1.74,1.26),(4.3,.12,2.12),"FFF1D8")
    m.box((0,FRONT+.065,2.07),(1.55,.13,.44),"FFF1D8")
    for y in (-1.80,1.80):
        verts = [(x,y+offset,z) for offset in (0,.06) for x,z in [(-2.2,2.30),(2.2,2.30),(0,RIDGE)]]
        m.add(verts,[(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)],"FFF1D8")
    m.box((0,FRONT-.024,2.30),(4.35,.06,.14),"7E4A2B")
    m.box((0,FRONT-.024,(2.30+RIDGE)/2),(.14,.06,RIDGE-2.30),"7E4A2B")
    for side in (-1,1):
        m.stick((side*.16,FRONT-.036,2.35),(side*1.20,FRONT-.036,3.16),.13,.055,"7E4A2B",.010)
        m.soft_box((side*.836,FRONT-.034,.925),(.12,.11,1.85),"7E4A2B",.013)
    m.soft_box((0,FRONT-.042,1.91),(1.79,.12,.12),"7E4A2B",.013)
    m.box((0,FRONT+1.21,.96),(1.56,.05,1.92),"34261C")
    m.box((0,FRONT+.60,.027),(1.55,1.2,.044),"34261C")
    m.box((0,FRONT+.60,1.866),(1.55,1.20,.03),"34261C")
    for sign in (-1,1):
        m.box((sign*.786,FRONT+.6,.928),(.025,1.2,1.85),"34261C")
    for x,y,z in [(-.48,-.95,.085),(-.35,-.88,.066),(.49,-.79,.077)]:
        m.oval((x,y,z),(.16,.095,.061),"E9B848",8,4)
    for side in (-1,1):
        m.append(opening_window(True),Matrix.Translation((side*1.55,FRONT-.036,1.05)))
    for y in (-.95,.93):
        m.append(opening_window(True),Matrix.Translation((2.226,y,1.05))@Matrix.Rotation(pi/2,4,'Z'))
    m.append(opening_window(False),Matrix.Translation((-2.226,0,1.05))@Matrix.Rotation(-pi/2,4,'Z'))
    for y,r,role in [(FRONT-.052,.25,"FFFFFF"),(FRONT-.083,.196,"8FD0E3")]:
        m.lathe((0,y,3.20),[(-.015,r,r),(.015,r,r)],role,24,True,(pi/2,0,0))
    m.box((-1.045,FRONT-.093,2.05),(.048,.23,.044),"362B26",.008)
    m.soft_box((-1.045,FRONT-.19,1.885),(.13,.13,.20),"FFD978",.016)
    for z in (1.776,1.998):
        m.soft_box((-1.045,FRONT-.19,z),(.17,.17,.035),"302720",.009)
    for x in (-1.11,-.98):
        for y in (FRONT-.255,FRONT-.126):
            m.box((x,y,1.89),(.016,.016,.20),"302720")
    roof(m)
    base = RIDGE-tan(PITCH)
    m.soft_box((1,.90,base+.39),(.50,.50,1.22),"F2EDE6",.024)
    m.soft_box((1,.90,base+1.06),(.62,.62,.12),"C9553A",.025)
    m.box((1,.90,CHIMNEY_TOP+.002),(.385,.385,.009),"34261C")
    house = m.finish("farmhouse")
    empty("door",(0,FRONT,0),house)
    empty("chimney_top",(1,.90,CHIMNEY_TOP+.008),house)
    for side,name in [(-1,"door_left"),(1,"door_right")]:
        leaf = Clay()
        for j in range(5):
            panel(leaf,-side*(j+.5)*.152,0,.91,.149,1.82,.078,"C47A3E",.010)
        for z in (.24,1.59):
            panel(leaf,-side*.38,-.046,z,.70,.122,.045,"A9622F")
            panel(leaf,-side*.074,.05,z,.12,.060,.025,"312622",.008)
        leaf.stick((-side*.082,-.054,.30),(-side*.674,-.054,1.53),.104,.045,"A9622F",.009)
        obj = leaf.finish(name,parent=house)
        obj.location = (side*.765,FRONT-.068,0)
        obj.rotation_euler.z = radians(side*100)
    return house
