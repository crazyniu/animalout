"""Dress-up clay sculpts. +Y faces the muzzle, +Z points above the head."""
from math import cos, pi, sin, tau

from mathutils import Vector

from clay import Clay


def courses(mesh, rings, colors, caps=False):
    """Paint each strip on a continuous surface, including its turned edges."""
    n = len(rings[0])
    paint = [color for color in colors for _ in range(n)]
    if caps:
        paint.extend((colors[0], colors[-1]))
    mesh.rings(rings, paint, True, caps)


def angles(n):
    return [tau * i / n for i in range(n)]


def collar_point(a, radius=1, drop=0):
    # A collar sits obliquely from the high nape to the base of the throat.
    rear = (1-sin(a))/2
    return Vector((.445*radius*cos(a), .298*radius*sin(a)+rear*.86*drop,
                   -.200*sin(a) + drop))


def strap(mesh, profiles, colors):
    courses(mesh, [[collar_point(a, r, z) for a in angles(24)] for r, z in profiles], colors)


def bell(name):
    m = Clay()
    strap(m, [(.95,-.041),(1,-.045),(1.025,-.034),(1.025,.032),(1,.046),
              (.95,.041),(.95,-.041)],
          ["79442F","A5633C","B97545","CF9057","A66743","79442F"])
    # Flared, rounded-square mouth. The hem returns inside to a dark recess.
    rings = []
    outline = [(1,.52),(.88,.85),(.55,1),(-.55,1),(-.88,.85),(-1,.52),
               (-1,-.52),(-.88,-.85),(-.55,-1),(.55,-1),(.88,-.85),(1,-.52)]
    for z, w, d in [(-.340,.109,.075),(-.410,.133,.088),(-.427,.160,.109),
                    (-.418,.174,.116),(-.390,.170,.114),(-.374,.156,.104),
                    (-.275,.124,.082),(-.223,.088,.065),(-.213,.060,.055)]:
        rings.append([(x*w,.317+y*d,z) for x,y in outline])
    courses(m, rings, ["92602A","BD7729","F5B63D","FFD676","FFC149",
                        "EEA52D","FEC74C","FFE09A"], True)
    m.tube([(-.054,.313,-.226),(-.058,.310,-.180),(-.034,.307,-.154),
            (.034,.307,-.154),(.058,.310,-.180),(.054,.313,-.226)],
           [.019]*6, "DEA340", 8)
    m.oval((0,.323,-.423),(.051,.047,.047),"CE8734",10,5)
    for a in (.40, pi-.40):
        m.oval(collar_point(a,1.025),(.026,.024,.026),"FFCF76",8,3)
    # A broad brass buckle at the nape remains visible over the cow's shoulders.
    corner = [(1,.65),(.83,1),(-.83,1),(-1,.65),(-1,-.65),(-.83,-1),(.83,-1),(1,-.65)]
    rings = []
    for w,h,d in ((.073,.029,0),(.111,.055,0),(.105,.056,.018),(.073,.029,.022)):
        rings.append([(w*x,-.294+.58*h*y-.82*d,.223+.82*h*y+.58*d) for x,y in corner])
    courses(m,rings,["B07A3E","E3A34C","FFCD68"])
    return m.finish(name)


def scarf_point(a, t):
    # A continuous folded kerchief. Its lower edge becomes a single chest point.
    front = max(0, 1-abs((a-pi/2+pi) % tau-pi)/1.28)
    point = collar_point(a, 1.045-.045*t, .048-.103*t-.218*t*front)
    point.y += .052*t*front
    return point


def bandana(name):
    m = Clay()
    theta = angles(32)
    rings = [[scarf_point(a, t) for a in theta] for t in (1,.90,.15,.09,0)]
    # Roll the fabric hem around the inside so the scarf reads from below too.
    rings += [[scarf_point(a,t)-Vector((.017*cos(a),.014*sin(a),.006)) for a in theta]
              for t in (0,1)]
    rings.append(rings[0])
    courses(m, rings, ["F67060","E44445","FF7863","FF6357","BD3944","C93E45","D34846"])
    for a, t, rad in [(a,.39,.029) for a in angles(12)] + [
            (pi/2,.78,.025),(pi/2-.43,.68,.024),(pi/2+.43,.68,.024)]:
        p = scarf_point(a,t)
        along = (scarf_point(a+.01,t)-scarf_point(a-.01,t)).normalized()
        normal = along.cross(scarf_point(a,0)-scarf_point(a,1)).normalized()
        up = normal.cross(along)
        m.add([p+normal*.006]+[p+rad*(along*cos(b)+up*sin(b))+normal*.003 for b in angles(10)],
              [(0,1+i,1+(i+1)%10) for i in range(10)],"FFF0D9",True)
    for s in (-1,1):
        # Two folds spread over the nape. Each free end has a little fishtail.
        pts = [(s*x,y,z) for x,y,z in [(.020,-.285,.235),(.083,-.282,.263),
               (.149,-.310,.254),(.210,-.340,.225),(.166,-.360,.217),
               (.178,-.405,.210),(.099,-.376,.244),(.047,-.333,.256)]]
        crease = (s*.114,-.331,.269)
        m.add(pts+[crease],[(i,8,(i+1)%8) if s>0 else (i,(i+1)%8,8)
                            for i in range(8)],"F15A53",True)
        under = [(x,y,z-.014) for x,y,z in pts]
        m.rings([under,pts] if s<0 else [pts,under],"CF4243",True,caps=False)
        m.add(under,[tuple(range(8)) if s>0 else tuple(reversed(range(8)))],"C83B41")
    m.oval((0,-.307,.243),(.078,.064,.064),"D64546",10,5)
    for s in (-1,1):
        m.oval((s*.118,-.329,.271),(.026,.020,.010),"FFE9D1",6,2)
    return m.finish(name)


def straw_hat(name):
    m = Clay()
    # The short rear brim leaves room for the bases of the horns. The lip and
    # two woven courses have real relief, even with a single untextured material.
    profiles = [
        (.193,.154,-.027),(.298,.236,-.026),(.360,.289,-.050),(.375,.303,-.043),
        (.374,.303,-.025),(.352,.282,-.014),(.299,.242,-.008),(.290,.234,-.007),
        (.218,.184,.009),(.209,.170,.024),(.210,.170,.036),(.199,.166,.094),
        (.195,.162,.105),(.185,.154,.160),(.172,.143,.183),(.147,.128,.199),
        (.112,.101,.208),(.050,.046,.213)]
    colors = ["CB8B39","DAA047","E7AB51","FFD17A","EDB353","F9C967","E6AC51",
              "F9C867","E3A94C","AD413A","E65145","C9443C","EAB454","F8C96C",
              "FFD780","EDB558","FFD37A"]
    rings = []
    for rx,ry,z in profiles:
        ring = []
        for a in angles(20):
            brim = max(0,(rx-.218)/.157)
            ring.append((rx*cos(a), ry*sin(a)*(1+.11*brim*sin(a)),
                         z+brim*(.014*cos(2*a+.55)+.007*sin(3*a))))
        rings.append(ring)
    courses(m,rings,colors,True)
    return m.finish(name)


def flower_crown(name):
    m = Clay()
    courses(m, [[(rx*cos(a),ry*sin(a),z+.014*cos(2*a)) for a in angles(14)]
                for rx,ry,z in [(.23,.17,-.024),(.272,.213,-.043),(.284,.222,-.012),
                                (.255,.191,.013),(.23,.17,-.024)]],
            ["46783F","568B49","84A953","628B48"])
    # Each five-petal outline closes as one scalloped corolla. The pistil
    # shares its inner ring, leaving room in the budget for seven full blooms.
    petals = ["FFF1D9","F48AA2","FFD473","FAD1CE","FFF6E3","F486A8","FFD879"]
    for i,color in enumerate(petals):
        a = pi/2 + tau*i/7
        r = [.105,.090,.094,.084,.098,.091,.096][i]
        center = Vector((.263*cos(a),.201*sin(a),.010+.014*cos(2*a)))
        normal = Vector((.60*cos(a),.87*sin(a),1)).normalized()
        across = Vector((-sin(a),cos(a),0))
        up = normal.cross(across)
        def point(radius, angle, height):
            return center + radius*r*(across*cos(angle)+up*sin(angle)) + normal*height
        # Six outline samples per petal give it a rounded end and a deep cleft.
        # The ten-sided pollen disc rises above the five concave petal cups.
        twist = .32*i-pi/5
        verts = [point(rad,twist+(j+step)*tau/5,h) for j in range(5)
                 for step,rad,h in [(0,.36,.012),(.12,.84,.023),(.27,.99,.028),
                                    (.50,1.02,.024),(.73,.99,.026),(.88,.84,.022)]]
        verts += [point(.286,twist+u,.024) for u in angles(10)]
        verts += [point(.64,twist+(j+.5)*tau/5,.012) for j in range(5)]
        verts += [center-normal*.010,center+normal*.040]
        faces = [(45,(j+1)%30,j) for j in range(30)]
        for j in range(5):
            edge = [(6*j+k)%30 for k in range(7)] + [30+(2*j+k)%10 for k in (2,1,0)]
            faces += [(40+j,v,edge[(k+1)%len(edge)]) for k,v in enumerate(edge)]
        faces += [(46,30+j,30+(j+1)%10) for j in range(10)]
        pollen = "DA9038" if i in (2,6) else "FFB947"
        m.add(verts,faces,[color]*80+[pollen]*10,True)
    for i in (0,2,4,6):
        a = pi/2+tau*(i+.48)/7
        center = Vector((.272*cos(a),.209*sin(a),-.003))
        along = Vector((.063*cos(a)-.047*sin(a),.063*sin(a)+.047*cos(a),.037))
        wide = Vector((-.034*sin(a),.034*cos(a),.005))
        m.add([center-along, center+wide,center+along,center-wide,center+Vector((0,0,.031))],
              [(0,4,1),(1,4,2),(2,4,3),(3,4,0),(3,2,1,0)],"83AE59",True)
    return m.finish(name)


def cowboy_hat(name):
    m = Clay()
    theta = angles(24)
    profiles = [
        (.199,.165,-.046),(.312,.247,-.045),(.382,.289,-.028),(.394,.299,-.014),
        (.391,.298,.010),(.372,.282,.019),(.302,.236,.012),(.207,.174,.014),
        (.208,.169,.029),(.203,.163,.080),(.199,.159,.093),(.192,.158,.184),
        (.175,.144,.220),(.149,.121,.233),(.100,.087,.222),(.042,.043,.202)]
    rings = []
    for rx,ry,z in profiles:
        ring = []
        for a in theta:
            brim = max(0,(rx-.207)/.187)
            high = max(0,(z-.09)/.143)
            # Swept-up wings and a central cattleman's crease, proud on each side.
            ring.append((rx*cos(a)*(1-.09*high*max(0,sin(a))),
                         ry*sin(a)*(1+.10*brim*sin(a)),
                         z+brim**1.7*(.126*abs(cos(a))**3-.033*sin(a))
                         +high*.034*(2*cos(a)**2-1)))
        rings.append(ring)
    courses(m,rings,["955432","A8663D","C18050","DB9B64","C58350","B66F43",
                     "C18350","754739","674238","F1AB62","B77B4A","BF824F",
                     "C68B58","C38855","B67C4F"],True)
    center = Vector((0,.166,.083))
    outline = [Vector((sin(-j*pi/5),0,cos(j*pi/5)))*(.081 if j%2==0 else .043)
               for j in range(10)]
    m.add([center+v for v in outline]+[center+Vector((0,.034,0))],
          [(j,10,(j+1)%10) for j in range(10)],"FFD264")
    return m.finish(name)


def sunglasses(name):
    m = Clay()
    for s in (-1,1):
        center = Vector((s*.205,0,0))
        normal = Vector((s*.41,.76,.50)).normalized()
        across = Vector((-normal.y,normal.x,0)).normalized()
        up = normal.cross(across)
        rings = []
        for radius,h in ((.84,-.033),(1,-.019),(1.02,.009),(.96,.026),
                         (.81,.029),(.786,.020),(.54,.033),(.18,.039)):
            rings.append([center+.174*radius*cos(a)*across
                          +.151*radius*sin(a)*(1+.07*sin(a))*up+normal*h for a in angles(18)])
        courses(m,rings,["181D2B","282B3B","44485B","302F41","171D30",
                         "323B52","37425B"],True)
        # A single oblique white reflection, rolled into the top of each lens.
        p = center+across*.035+up*.044+normal*.039
        m.add([p + across*(x+.30*y)+up*y for x,y in
               [(-.039,-.009),(.019,-.009),(.040,.010),(.031,.020),(-.018,.020),(-.042,.001)]],
              [(0,1,2,3,4,5)],"FFF9E8")
        m.tube([(s*.336,-.056,-.033),(s*.373,-.087,-.022),(s*.393,-.163,-.027),
                (s*.397,-.238,-.051),(s*.384,-.271,-.077)],
               [.027,.029,.025,.024,.019],"272A39",7)
    m.tube([(-.085,.042,.029),(-.052,.051,.052),(0,.058,.058),
            (.052,.051,.052),(.085,.042,.029)],[.025]*5,"302F40",8)
    return m.finish(name)


def party_hat(name):
    m = Clay()
    rings = []
    for z,rx,ry in [(-.026,.178,.158),(-.024,.209,.174),(-.005,.219,.181),
                     (.028,.217,.181),(.041,.200,.168),(.120,.167,.140),
                     (.192,.137,.115),(.264,.105,.090),(.331,.076,.065),
                     (.400,.046,.040),(.456,.020,.019)]:
        ring = []
        for a in angles(18):
            # The stripes dip around the cone and the whole cap leans toward one ear.
            wave = .022*(rx/.2)*sin(a+.56) if .045 < z < .4 else 0
            ring.append((rx*cos(a)+.26*max(0,z), ry*sin(a)-.07*max(0,z), z+wave))
        rings.append(ring)
    courses(m,rings,["8C509C","F29ABB","FFBFCA","BA609E","9965C5","FFC95A",
                     "EC7EAE","A571CF","FFD060","EF91B5"],True)
    m.oval((.122,-.035,.474),(.078,.074,.076),"FFB2CA",14,6)
    return m.finish(name)


def crown(name):
    m = Clay()
    theta = [pi/2+a for a in angles(30)]
    rings = []
    for rx,ry,z,spike in [
            (.177,.149,-.030,0),(.211,.175,-.037,0),(.224,.185,-.024,0),
            (.225,.185,.001,0),(.214,.178,.016,0),(.225,.187,.097,.032),
            (.246,.204,.137,.112),(.237,.197,.146,.117),(.210,.174,.140,.110),
            (.183,.148,.026,0),(.177,.149,-.030,0)]:
        ring = []
        for j,a in enumerate(theta):
            point = [.98,.62,.11,0,.11,.62][j%6]*(.85+.15*sin(a))
            ring.append((rx*cos(a),ry*sin(a),z+spike*point))
        rings.append(ring)
    courses(m,rings,["D78B30","EFA63C","FFD369","ECAB3B","F5B740",
                     "FFCB53","FFE291","FFDC71","D29539","AD6D30"])
    # Low-poly cushion-cut ruby in a raised gold bezel.
    gem = [(0,.080),(.054,.048),(.068,0),(.044,-.039),(0,-.062),
           (-.044,-.039),(-.068,0),(-.054,.048)]
    rings = [[(x*s,.190+d-.10*z,.085+s*z) for x,z in gem]
             for s,d in ((1.27,-.016),(1.27,.006),(1.06,.015),(.82,.029),(.45,.045))]
    courses(m,rings,["D39840","FFE291","BF3B4D","ED485E"],True)
    m.shading[-1] = ("FF8791",False)
    return m.finish(name)


WEARABLES = {"wear_"+f.__name__: f for f in
             (bell,bandana,straw_hat,flower_crown,cowboy_hat,sunglasses,party_hat,crown)}
