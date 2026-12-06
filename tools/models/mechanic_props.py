"""Clay accessories in Blender coordinates. One unit is one unscaled cow tile."""
from math import cos, pi, radians, sin, tau

from mathutils import Vector

from clay import Clay


def skin(mesh, rings, bands, bottom, top):
    """Rolled edge bands with a level, individually painted top face."""
    n = len(rings[0])
    mesh.rings(rings, [color for color in bands for _ in range(n)] + [bottom, top], True)
    mesh.shading[-2:] = [(bottom, False), (top, False)]


def rounded_rect(width, depth, radius, y, z):
    ring = []
    for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for j in range(5):
            a = (i + j / 4) * pi / 2
            ring.append((sx * (width / 2 - radius) + radius * cos(a),
                         y + sy * (depth / 2 - radius) + radius * sin(a), z))
    return ring


def dial(mesh, profile, colors, n=24):
    rings = [[(rx*cos(tau*j/n), ry*sin(tau*j/n), z) for j in range(n)]
             for z, rx, ry in profile]
    skin(mesh, rings, colors[:-1], colors[0], colors[-1])


def padlock(name):
    gold, ochre, brass, ivory = "FFB72D", "E99420", "F8C452", "FFF1BF"
    m = Clay()
    # Shoulders and broad inset face are one continuous shell. The plate
    # sits toward the front so both shackle sockets clear the number.
    outline = [(.53,.44,.105,0,0), (.63,.54,.126,0,.037),
               (.67,.59,.138,0,.086), (.67,.59,.14,0,.154),
               (.645,.565,.131,0,.199), (.598,.523,.11,.002,.218),
               (.520,.481,.081,.021,.222), (.505,.465,.074,.021,.230)]
    skin(m, [rounded_rect(*row) for row in outline],
         [ochre, ochre, gold, gold, gold, brass, ivory], ochre, ivory)

    r, leg = .196, .212
    # A swept U leans toward the tail, leaving daylight inside the bow
    # when seen from above. On release it pivots around its left socket.
    section = [(-r,-.075), (-r,.025), (-r,leg)]
    section += [(-r*cos(j*pi/12), leg+r*sin(j*pi/12)) for j in range(1,13)]
    section += [(r,.025), (r,-.075)]
    points = []
    for x, h in section:
        y, z = -.237 - .588*h, .207 + .809*h
        if name == "padlock_open":
            a = radians(-44)
            dx, dy = x+r, y+.237
            x, y = -r+dx*cos(a)-dy*sin(a), -.237+dx*sin(a)+dy*cos(a)
            z += .052 + .062*dx/(2*r)
        points.append((x,y,z))
    m.tube(points, [.059]*len(points), "919FAD", 10)
    for x in (-r,r):
        m.oval((x,-.235,.191), (.079,.068,.039), "BC791E", 12, 4)
    return m.finish(name)


def closed_sweep(mesh, rings, colors):
    n = len(rings[0])
    faces = []
    for row in range(len(rings)):
        a, b = row*n, (row+1)%len(rings)*n
        for j in range(n):
            k = (j+1)%n
            faces.append((a+j, a+k, b+k, b+j))
    mesh.add([v for ring in rings for v in ring], faces, colors, True)


def scissors(name):
    m = Clay()
    for sign in (-1,1):
        along = Vector((sign*.434,.901,0))
        across = Vector((along.y,-along.x,0))
        def p(x, y, z):
            return across*x + along*y + Vector((0,0,z))

        # The almost-parallel inner cutting edge and rounded outer belly
        # keep the nose blunt. Both halves continue under the hinge.
        z = .052 if sign == -1 else .087
        blade = [(-.045,-.135),(.043,-.135),(.061,.08),(.054,.28),
                 (.038,.403),(.029,.426),(.009,.435),(-.011,.430),
                 (-.023,.41),(-.041,.20)]
        rings = [[p(x*s, .15+(y-.15)*t, z+dz) for x,y in blade]
                 for s,t,dz in ((.78,.97,-.019),(1,1,-.003),(.97,.998,.014),(.72,.970,.026))]
        skin(m, rings, ["718393","91A4B4","D7E1E1"], "8396A2", "9EB2C0")
        m.tube([p(0,-.185,.052),p(0,-.105,.057),p(0,-.039,z)],
               [.045,.046,.038], "C84939", 8)

        rings = []
        for i in range(20):
            a = tau*i/20
            mid = p(.091*cos(a), -.279+.117*sin(a), .047)
            outward = (across*(cos(a)/.091) + along*(sin(a)/.117)).normalized()
            rings.append([mid + outward*(.047*cos(tau*j/8))
                          - Vector((0,0,.047*sin(tau*j/8))) for j in range(8)])
        closed_sweep(m, rings, "EE5947")
    m.lathe((0,0,0), [(.105,.052,.052),(.117,.061,.061),(.137,.050,.050),
                       (.142,.032,.032)], "FABB42", 14)
    return m.finish(name)


def rope_loop(name):
    m = Clay()
    # The middle Holstein slice reaches x=±.524 and z=.105–.885.
    # A three-lobed rope section rotates around a single closed path.
    rings, paint = [], []
    count, sides = 54, 9
    for i in range(count):
        a = tau*i/count
        mid = Vector((.558*cos(a),0,.495+.423*sin(a)))
        outward = Vector((cos(a)/.558,0,sin(a)/.423)).normalized()
        ring = []
        for j in range(sides):
            b = tau*j/sides
            twist = b + 5*a
            radius = .0415 + .006*cos(3*b)
            ring.append(mid + outward*(radius*cos(twist)) + Vector((0,radius*sin(twist),0)))
            paint.append(("DDA651","E9B665","D79D4E")[j%3])
        rings.append(ring)
    closed_sweep(m, rings, paint)

    # A short overhand knot on the upper flank; its loose ends hug the wrap.
    knot = Vector((.371,0,.809))
    m.oval(knot,(.065,.065,.072),"DCA14E",10,5,rotation=(.36,-.64,.20))
    m.tube([(.319,-.021,.824),(.341,-.060,.838),(.377,-.063,.835),
            (.399,-.044,.805),(.409,-.017,.785)], [.024,.028,.028,.026,.021], "F2BD65", 7)
    m.tube([(.389,.020,.801),(.416,.052,.774),(.443,.062,.766),(.461,.065,.753)],
           [.029,.026,.025,.017], "C58C41", 6)
    return m.finish(name)


def bomb(name):
    m = Clay()
    # Squashed at the base and cropped at the crown for a level enamel disk.
    dial(m, [(0,.105,.103),(.025,.176,.170),(.087,.246,.238),(.184,.301,.291),
             (.286,.319,.308),(.372,.296,.286),(.439,.249,.241),
             (.452,.210,.210),(.462,.201,.201),(.469,.193,.193)],
         ["39445C"]*6 + ["465169","8292A5","F7E5B9","FFF0C9"])
    m.oval((.091,-.210,.418),(.082,.067,.061),"53607A",12,5,rotation=(.40,.14,-.20))
    m.tube([(.09,-.210,.439),(.105,-.237,.479),(.122,-.260,.517),
            (.166,-.292,.547),(.212,-.306,.564)], [.036,.033,.031,.030,.027], "D79A51", 8)
    root = m.finish(name)
    spark = Clay()
    n = 32
    rings = []
    for size,z in ((.70,-.026),(1,0),(.86,.026),(.43,.045)):
        ring = []
        for i in range(n):
            a = tau*i/n
            r = (.053 + .080*((1+cos(4*a+.55))/2)**2)*size
            ring.append((r*cos(a),r*sin(a),z))
        rings.append(ring)
    skin(spark,rings,["FA852E","FFAD37","FFD74E"],"F78330","FFE776")
    node = spark.finish("spark", parent=root)
    node.location = (.228,-.313,.597)
    return root


def timebomb(name):
    m = Clay()
    dial(m, [(0,.142,.130),(.025,.195,.18),(.095,.260,.248),(.212,.307,.292),
             (.316,.311,.303),(.392,.296,.293),(.434,.278,.278),
             (.448,.259,.259),(.450,.242,.242),(.455,.234,.234)],
         ["E95846"]*6 + ["BA4B3B","F8C453","FFEBBC","FFF8E5"], 20)
    for side in (-1,1):
        m.oval((side*.169,.226,.164),(.058,.137,.072),"D78436",10,4,
               rotation=(.15,side*.18,-side*.49))
        axis = Vector((side*.57,-.57,.59)).normalized()
        center = Vector((side*.220,-.223,.438))
        m.tube([center-axis*.106, center+axis*.034], [.034,.031], "815957", 8)
        # Mushroom-shaped bell, with the rolled red rim facing the dial.
        m.lathe(center, [(.006,.116,.116),(.016,.135,.135),(.042,.135,.135),
                         (.070,.121,.121),(.115,.086,.086),(.139,.038,.038)],
                "ED5345", 14, rotation=axis.to_track_quat("Z","Y").to_euler())
        m.oval(center+axis*.142,(.034,.034,.027),"FFBF4A",10,4)
    m.tube([(0,-.252,.353),(0,-.282,.432),(0,-.328,.518),(0,-.340,.581)],
           [.029,.026,.024,.022],"8C6554",8)
    m.oval((0,-.340,.605),(.073,.051,.060),"F8B83B",12,5)
    return m.finish(name)


def nightcap(name):
    m = Clay()
    # Cross-sections turn with the fabric as the tip falls over the right ear.
    # The cuff envelops both horn bases and opens on the underside.
    rows = [
        # x, y, z, cross-sectional radii, tilt away from vertical
        (0,0,-.080,.276,.205,0), (0,0,-.095,.293,.222,0),
        (0,0,-.083,.311,.234,0), (0,0,-.044,.321,.239,0),
        (0,0,-.012,.312,.233,0), (0,0,.002,.299,.218,0),
        (0,-.006,.038,.308,.223,3), (.012,-.016,.105,.291,.208,9),
        (.032,-.030,.181,.263,.180,17), (.068,-.044,.238,.227,.149,30),
        (.115,-.060,.281,.187,.127,45), (.173,-.073,.310,.150,.101,62),
        (.244,-.090,.325,.116,.081,86), (.325,-.109,.314,.095,.066,109),
        (.399,-.128,.278,.079,.054,129), (.453,-.147,.232,.060,.043,147),
        (.487,-.153,.167,.035,.029,156), (.500,-.153,.126,.018,.017,160)]
    bands = ["567FA4","9DC4D3","FFEED5","FFF2D9","9ABCCE",
             "467DAF","498BC4","4B91CB","FFF1D9","FFF1D9",
             "478DC7","478DC7","FFF1D9","FFF1D9","4C90C7","4C90C7","8EB6CD"]
    rings = []
    for x,y,z,rx,ry,tilt in rows:
        b = radians(tilt)
        rings.append([(x+rx*cos(a)*cos(b),y+ry*sin(a),z-rx*cos(a)*sin(b))
                      for a in (tau*j/24 for j in range(24))])
    m.rings(rings, [c for c in bands for _ in range(24)], True, caps=False)
    m.oval((.505,-.154,.066),(.102,.097,.104),"FFF3E2",16,8,
           rotation=(.1,-.18,.1))
    return m.finish(name)


MECHANIC_PROPS = {"padlock": padlock, "padlock_open": padlock, "scissors": scissors,
                  "rope_loop": rope_loop, "bomb": bomb, "timebomb": timebomb, "nightcap": nightcap}

# Positions in the exported cow's local Blender space, before the shared .84 scale.
MOUNTS = {"padlock": (0,-.28,.861), "padlock_open": (0,-.28,.861),
          "scissors": (0,-.26,.868), "bomb": (0,-.28,.860),
          "timebomb": (0,-.28,.860), "nightcap": (0,.413367,1.010)}
ROPE_Y = (-.55,-.20,.15)
ORIENTATION = {"padlock": "面朝 +Z，锁底中心", "padlock_open": "面朝 +Z，锁底中心",
               "scissors": "刃朝 +Y，铰轴底面", "rope_loop": "XZ 面，圈下地面",
               "bomb": "面朝 +Z，底面中心", "timebomb": "面朝 +Z，底面中心",
               "nightcap": "头朝 +Y，双角间头顶"}
