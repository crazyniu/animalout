"""A plank cattle shed with a hand-laid thatch roof. The doors face local -Y."""
from math import atan2, copysign, cos, hypot, pi, radians, sin

from mathutils import Matrix, Vector

from clay import Clay
from geometry import empty
from meadow_layout import HOUSE_SCALE, entrance


FRONT = -1.80
HALF_WALL = 1.975
SAWN_PINE = ("CB9058", "D99D63", "D3985F", "C78A54", "DDA26C")
FIELDSTONE = ("AF9C85", "CBB89C", "BCA996", "B2AAA0", "CAB19A")


def roof_height(x):
    return 4.00 - .46 * abs(x) - .112 * x*x


def thatch_course(mesh, straw_shades, side, course, inner, outer, color):
    # A continuous blanket of straw. Each cross section curls back under its
    # free edge; the next course tucks underneath that lip.
    profile = [(0, -.23), (.18, -.10), (.39, .082), (.58, .165), (.75, .198),
               (.90, .193), (.968, .153), (.998, .08), (1, -.014),
               (.970, -.103), (.902, -.169), (.71, -.184), (0, -.28)]
    rings = []
    # Sample the two shoulders of each thumb-width furrow as part of the
    # surface, so its tapered mark survives both vertex export and scene baking.
    stations = [(-1, .76, .62, 0), (-.993, .88, .84, 0), (-.97, .97, .98, 0)]
    for j in range(8):
        for v, mark in [(0, 0), (.18, 0), (.25, 1), (.32, -.30), (.57, 0),
                        (.71, .70 if j%3 else 0), (.78, 0)]:
            step = (j+v)/8
            t = -.94 + 1.88*step + .023*sin(2*pi*step)*sin(1.7*j+course)
            stations.append((t, 1, 1, mark))
    stations += [(.94, 1, 1, 0), (.97, .97, .98, 0), (.993, .88, .84, 0), (1, .76, .62, 0)]
    for t, width, thickness, mark in stations:
        ring = []
        for u, lift in profile:
            x = inner + (.5 + (u-.5)*width) * (outer-inner)
            # The gable overhang is longest in the middle of the pitch; the
            # corners and the crown draw in, softening the outline from above.
            end = 2.10 - .09*((x-1.12)/1.45)**2 - .026*course
            y = t*end - .026 + (1-t*t)*(.095*sin(7*t+course)+.11*sin(3*t+side))*(u-.5)
            phase = 2*pi*(1.36*y + .14*sin(2.6*y+side) + .16*u + .26*course)
            sheaf = .68*cos(phase) + .32*cos(1.72*phase+.8*u)
            x += u*u*(.064*sheaf + .025*sin(2.8*y+course))
            center = .64 + .21*sin(7.1*y+course)
            length = .23 + .12*(.5+.5*sin(4.7*y-side))
            groove = mark * max(0, 1-((u-center)/length)**2) if lift > 0 else 0
            z = roof_height(x) + .17 - .072*course + lift*thickness
            z += (.013+.027*u)*sheaf - .035*t*t - .037*groove
            point = Vector((side*x, y, z))
            ring.append(point)
            edge = min(1, max(0, (.14-lift)/.31))
            straw_shades[tuple(point)] = (1-.20*edge-.28*groove+.025*sheaf,
                                          1-.30*edge-.38*groove+.030*sheaf,
                                          1-.38*edge-.45*groove+.034*sheaf)
        rings.append(ring if side == 1 else ring[::-1])
    mesh.rings(rings, color, True)


def ridge_roll(mesh):
    # The bindings sink into the bundle. The reed tips fan out between ties.
    ties = (-1.40, -.02, 1.32)
    sections = [(-2.115, .25), (-2.11, .60), (-2.09, .84), (-2.055, .94), (-2.0, 1)]
    sections += [(j*.32, 1) for j in range(-6, 7) if min(abs(j*.32-y) for y in ties) > .16]
    sections += [(y+d, scale) for y in ties for d, scale in
                 [(-.16, 1), (-.045, .91), (.045, .91), (.16, 1)]]
    sections += [(2.0, 1), (2.055, .94), (2.09, .84), (2.11, .60), (2.115, .25)]

    def section(y, size):
        ring = []
        for j in range(24):
            a = -j*2*pi/24
            flute = size*(1+.033*cos(8*a+.80*y))
            ring.append((.35*flute*cos(a), y, 4.18 + .244*flute*sin(a) - .039*(y/2)**2))
        return ring

    mesh.rings([section(y, size) for y, size in sorted(sections)], "EDBF53", True)
    for y in ties:
        mesh.rings([section(y+d, size) for d, size in
                    [(-.051, .922), (-.044, .970), (-.030, .990),
                     (.030, .990), (.044, .970), (.051, .922)]], "B38243", True, caps=False)
    # The tucked end appears as a curl pressed into the face of the ridge roll.
    for end in (-1, 1):
        spiral = []
        for j in range(39):
            t = j/38
            a = .8 + 2*pi*1.54*t
            r = .06 + .69*t
            for k in (-1, 1):
                s = r+k*.028*sin(pi*t)**.38
                spiral.append((.35*s*cos(a), end*(2.118-.023*s**3),
                               4.14+.244*s*sin(a)))
        faces = [(2*i, 2*i+1, 2*i+3, 2*i+2) for i in range(38)]
        mesh.add(spiral, faces if end < 0 else [f[::-1] for f in faces], "CB9946", True)


def board(mesh, left, right, bottom, top_l, top_r, color):
    # Narrow rounded arrises leave a seam of shadow even when the boards touch.
    w = right-left
    outline = [(0, .039), (.011, .014), (.031, .001), (w-.030, 0),
               (w-.010, .011), (w, .036), (w, .12), (0, .12)]
    low = [(left+s, d, bottom) for s, d in outline]
    high = [(left+s, d, top_l+(top_r-top_l)*s/w) for s, d in outline]
    mesh.rings([low, high], color, True)


def wood_knot(mesh, x, z):
    # A tapered loop in the face of the sawn timber.
    rings = []
    for size in (1, .68):
        ring = []
        for j in range(18):
            a = 2*pi*j/18
            h = .14*sin(a)
            ring.append((x+size*(.043*cos(a)*(1-.46*abs(sin(a)))+.23*h),
                         -.003, z+size*h))
        rings.append(ring)
    mesh.rings(rings, "BA8153", caps=False)
    mesh.oval((x-.004, -.003, z-.027), (.017, .004, .039), "AF784D", 10, 4, (0, .22, 0))


def wall_faces(mesh):
    # Four boards between the jambs; the middle two are interrupted by the loft hatch.
    bounds = [-HALF_WALL, -1.575, -1.175, -.775, -.3875, 0,
              .3875, .775, 1.175, 1.575, HALF_WALL]
    for back in (False, True):
        wall = Clay()
        for i, (l, r) in enumerate(zip(bounds, bounds[1:])):
            color = SAWN_PINE[(i*3+int(back)) % len(SAWN_PINE)]
            base = 1.86 if not back and 3 <= i <= 6 else .22
            if not back and i in (4, 5):
                board(wall, l, r, base, 2.43, 2.43, color)
                base = 3.10
            board(wall, l, r, base, roof_height(l)-.09, roof_height(r)-.09, color)
        if not back:
            wood_knot(wall, -1.41, 1.16)
        angle = pi if back else 0
        mesh.append(wall, Matrix.Translation((0, -FRONT if back else FRONT, 0)) @
                    Matrix.Rotation(angle, 4, "Z"))
    for side in (-1, 1):
        wall = Clay()
        top = roof_height(HALF_WALL)-.07
        for i in range(9):
            l = FRONT + i*.40
            board(wall, l, l+.40, .22, top, top, SAWN_PINE[(i+2*side) % len(SAWN_PINE)])
        wood_knot(wall, .41, 1.47)
        mesh.append(wall, Matrix.Translation((side*HALF_WALL, 0, 0)) @
                    Matrix.Rotation(side*pi/2, 4, "Z"))


def stone_run(mesh, start, end, count, index):
    # Slightly irregular rounded fieldstones, with a continuous mortar bed behind.
    width = (end-start)/count
    mesh.soft_box(((start+end)/2, .03, .14), (end-start, .16, .28), "998F81", .055)
    for j in range(count):
        k = j+index
        length = width-.012
        h = .30 + .03*sin(k*4.9)
        corners = [(-.50, -.39), (-.40, -.50), (.34, -.50), (.49, -.33),
                   (.50, .22), (.36, .45), (-.29, .49), (-.48, .31)]
        rings = []
        for t, scale in [(0, .77), (.08, .92), (.25, 1), (.75, 1), (.94, .90), (1, .72)]:
            rings.append([(start+(j+.5)*width + u*length*scale + .021*(t-.5)*sin(k),
                           v*.38*scale, t*h) for u, v in corners])
        mesh.rings(rings, FIELDSTONE[k % len(FIELDSTONE)], True)


def foundation(mesh):
    for rear in (False, True):
        run = Clay()
        if rear:
            stone_run(run, -HALF_WALL, HALF_WALL, 8, 3)
        else:
            stone_run(run, -HALF_WALL, -.775, 3, 0)
            stone_run(run, .775, HALF_WALL, 3, 2)
        mesh.append(run, Matrix.Translation((0, -FRONT if rear else FRONT, 0)) @
                    Matrix.Rotation(pi if rear else 0, 4, "Z"))
    for side in (-1, 1):
        run = Clay()
        stone_run(run, FRONT+.09, -FRONT-.09, 7, side+2)
        mesh.append(run, Matrix.Translation((side*HALF_WALL, 0, 0)) @
                    Matrix.Rotation(side*pi/2, 4, "Z"))


def entrance_and_loft(mesh):
    # Floor, reveals and back wall make a recessed, shadowed doorway.
    mesh.box((0, FRONT+.55, .025), (1.56, 1.10, .05), "62412E")
    mesh.box((0, FRONT+1.10, .96), (1.57, .10, 1.92), "3B302A")
    mesh.box((0, FRONT+.55, 1.89), (1.59, 1.1, .07), "6B4731")
    for side in (-1, 1):
        mesh.box((side*.80, FRONT+.55, .94), (.055, 1.1, 1.88), "694B37")
        mesh.soft_box((side*.864, FRONT-.010, .96), (.178, .23, 1.92), "A86F43", .046)
    lintel = []
    for x, size in [(-1, .67), (-.988, .86), (-.958, .98), (-.89, 1),
                    (0, 1), (.89, 1), (.958, .98), (.988, .86), (1, .67)]:
        rise = .025*(1-x*x)
        ring = []
        for j in range(16):
            a = 2*pi*j/16
            cy, sz = cos(a), sin(a)
            ring.append((x, FRONT-.021+.138*size*copysign(abs(cy)**.56, cy),
                         1.96+rise+(.106+rise)*size*copysign(abs(sz)**.56, sz)))
        lintel.append(ring)
    mesh.rings(lintel, "AF784C", True)
    # A small tied bale sits just inside the loft opening.
    mesh.box((0, FRONT+.22, 2.77), (.84, .10, .77), "624633")
    for side in (-1, 1):
        mesh.soft_box((side*.392, FRONT+.075, 2.77), (.079, .31, .73), "B67D4D", .030)
    mesh.soft_box((0, FRONT+.065, 3.11), (.85, .28, .083), "BD8351", .030)
    mesh.soft_box((0, FRONT-.039, 2.43), (.90, .31, .13), "AE7849", .045)
    def bale_ring(x, size):
        ring = []
        for j in range(16):
            a = 2*pi*j/16
            cy, sz = cos(a), sin(a)
            ring.append((x, FRONT+.070+.149*size*copysign(abs(cy)**.71, cy),
                         2.594+.10*x+.147*size*copysign(abs(sz)**.71, sz)))
        return ring

    mesh.rings([bale_ring(x, size) for x, size in
                [(-.31, .74), (-.294, .91), (-.25, 1), (.22, 1), (.279, .94), (.31, .71)]],
               "EFC255", True)
    for x in (-.143, .126):
        mesh.rings([bale_ring(x+d, size) for d, size in [(-.017, 1), (-.011, 1.045),
                                                         (.011, 1.045), (.017, 1)]],
                   "B58A49", True, caps=False)


def trough(mesh):
    # A small hollowed timber trough tucked under the right eave.
    x, y = 2.23, -.72
    for dy in (-.44, .44):
        mesh.soft_box((x, y+dy, .091), (.47, .17, .18), "95704E", .042)
    mesh.soft_box((x, y, .18), (.39, 1.16, .17), "AF7F50", .043)
    for side in (-1, 1):
        mesh.soft_box((x+.197*side, y, .335), (.092, 1.24, .31), "BC8D5D", .037,
                      (0, side*.14, 0))
        mesh.soft_box((x, y+.57*side, .335), (.40, .10, .31), "AC7E53", .038)
    mesh.soft_box((x, y, .382), (.34, 1.07, .063), "87BDB3", .022)


def door_leaf(house, side, name):
    leaf = Clay()
    width = .775/4
    for j in range(4):
        # The pivot sits 0.01 inside the jamb. Closed leaves meet at x = 0.
        center = -side*((j+.5)*width-.010)
        leaf.soft_box((center, 0, .924), (width-.004, .12, 1.848),
                      ("BD8050", "C58953", "B77A4B", "C68B58")[j], .025)
    for face in (-1, 1):
        y = face*.070
        for z in (.23, 1.60):
            leaf.soft_box((-side*.376, y, z), (.73, .061, .143), "DEAA73", .025)
        for lean in (-1, 1):
            angle = lean*atan2(.58, 1.25)
            brace_y = face*(.074 + lean*.009)
            leaf.soft_box((-side*.376, brace_y, .916), (.090, .056, hypot(.58, 1.25)),
                          "D59C65", .019, (0, angle, 0))
    for z in (.23, 1.60):
        leaf.soft_box((-side*.11, -.108, z), (.235, .045, .085), "6E6351", .017)
        leaf.oval((-side*.186, -.136, z), (.029, .012, .029), "C5A16F", 8, 4)
    obj = leaf.finish(name, parent=house)
    obj.location = (side*.765, FRONT-.068, 0)
    obj.rotation_euler.z = radians(side*100)


def make_farmhouse(standalone=False):
    mesh = Clay()
    wall_faces(mesh)
    foundation(mesh)
    entrance_and_loft(mesh)
    trough(mesh)
    straw_shades = {}
    for side in (-1, 1):
        for i, (inner, outer, color) in enumerate([
            (0, 1.09, "F0C45A"), (.76, 1.85, "EBBC51"), (1.53, 2.49, "E7B449"),
        ]):
            thatch_course(mesh, straw_shades, side, i, inner, outer, color)
    ridge_roll(mesh)

    def paint(role, pos, color):
        shade = straw_shades.get(tuple(pos))
        return color * Vector(shade) if shade else color

    house = mesh.finish("farmhouse", paint=paint)
    empty("door", (0, FRONT, 0), house)
    if standalone:
        path, door = entrance(12)
        distance = hypot(path[0]-door[0], path[1]-door[1])/HOUSE_SCALE
        empty("path_start", (0, FRONT-distance, 0), house)
    door_leaf(house, -1, "door_left")
    door_leaf(house, 1, "door_right")
    return house
