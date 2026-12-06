"""Four-footed, camera-facing mascot. The sculpt is authored in Blender world space."""
from math import cos, pi, sin, sqrt
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
import OpenImageIO as oiio
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from cattle import soft_power
from geometry import Mesh, empty


MILK = "FFF9F3"
INK = "49413E"
HOOF = "4D4440"
PINK = "FFA18B"
PEACH = "F7A691"
EYE = "342C2A"
CHIPS = (MILK, INK, HOOF, PINK, PEACH, EYE, "FFE5AB", "FFF8EB",
         "EB947E", "BB6352", "8E493E", "A54F45", "702D30", "EF7C79")
CHART = {"head": (.016, .34), "body": (.365, .675)}
MUZZLE_UV = (.696, .895)
BODY_PIVOT = (0, .084, .181)
NECK = (0, -.27, .83)
SKULL = (0, -.44, 1.055)
SKULL_RADII = (.418, .35, .421)


def haunch_paint(y, z):
    h = (z-.415)/.163
    d = (y-.347)/.191-.16*h
    edge = 1+.065*np.cos(3*np.arctan2(h,d)+.7)
    return np.clip((edge-np.hypot(d,h))*42+.5,0,1)


def coat():
    # Both cylindrical charts and the colour chips live in one embedded base-colour map.
    size = 512
    v, u = (np.indices((size, size)) + .5) / size
    angle = (u-.5)*2*pi
    v = 1-v
    pixels = np.full((size, size, 3), tuple(bytes.fromhex(MILK)), dtype=float)

    def dab(center, scale, tilt, phase, color, feather):
        longitude, height = center
        delta = angle-longitude
        dot = np.sin(latitude)*sin(height) + np.cos(latitude)*cos(height)*np.cos(delta)
        arc = np.arccos(np.clip(dot,-1,1))
        factor = arc/np.maximum(np.sin(arc), 1e-5)
        dy = (np.sin(latitude)*cos(height)-np.cos(latitude)*sin(height)*np.cos(delta))*factor/scale[1]
        dx = np.cos(latitude)*np.sin(delta)*factor/scale[0] + tilt*dy
        a = np.arctan2(dy, dx)
        edge = 1 + .12*np.cos(3*a+phase) + .055*np.sin(5*a-phase)
        alpha = np.clip((edge-np.hypot(dx, dy))/feather+.5, 0, 1)
        alpha *= strip
        pixels[:] += alpha[..., None]*(tuple(bytes.fromhex(color))-pixels)

    for region, (lo, hi) in CHART.items():
        latitude = ((v-lo)/(hi-lo)-.5)*pi
        strip = (v > lo-.012) & (v < hi+.012)
        underside = .46*np.clip(.32-.63*np.sin(latitude), 0, 1)*strip
        pixels[:] += underside[...,None]*((239,211,192)-pixels)
        if region == "head":
            for side in (-1, 1):
                dab((side*.98, -.11), (.26, .14), 0, .3, "F9B9A9", .90)
            dab((1.12, .72), (.45, .77), .38, .35, INK, .022)
            dab((-2.16, .40), (.56, .70), -.2, .7, INK, .025)
        else:
            dab((.98, .88), (.56, .74), -.18, .6, INK, .022)
            c = np.clip(np.cos(latitude),0,1)
            y = .084-.623*c**.83*np.cos(angle)
            z = .566+.385*np.sin(latitude)-.035*np.cos(angle)*c
            ink = strip*(np.sin(angle)>0)*haunch_paint(y,z)
            pixels[:] += ink[...,None]*(tuple(bytes.fromhex(INK))-pixels)
            dab((-1.20, .17), (.76, .71), .22, 2.0, INK, .022)
            dab((-2.68, .68), (.57, .56), -.22, .3, INK, .025)
    lo, hi = MUZZLE_UV
    z = np.clip(2*(v-lo)/(hi-lo)-1, -1, 1)
    x = (u-.25)/.221
    lip = np.clip((x*x+z*z-.70)/.30,0,1)
    blush = np.clip(.49-.38*z+.13*lip,0,1)[...,None]
    coral = np.array([243,140,116])
    peach = np.array([255,183,166])
    band = (v > lo-.008) & (v < hi+.008)
    pixels[band & (u<.5)] = ((1-blush)*peach+blush*coral)[band & (u<.5)]
    # Paint the leg and flank in the same side projection at their resting joint.
    y = .07+(u-.515)*.56/.47
    height = .08+(v-lo)*.60/(hi-lo)
    ink = haunch_paint(y,height)[...,None]
    flank = (1-ink)*tuple(bytes.fromhex(MILK)) + ink*tuple(bytes.fromhex(INK))
    pixels[band & (u>=.5)] = flank[band & (u>=.5)]
    for i, chip in enumerate(CHIPS):
        pixels[(v > .91) & (u >= i/len(CHIPS)) & (u < (i+1)/len(CHIPS))] = tuple(bytes.fromhex(chip))
    with TemporaryDirectory() as folder:
        path = str(Path(folder)/"mascot_paint.png")
        out = oiio.ImageOutput.create(path)
        out.open(path, oiio.ImageSpec(size, size, 3, oiio.UINT8))
        out.write_image(np.rint(pixels).astype(np.uint8))
        out.close()
        image = bpy.data.images.load(path)
        image.pack()
    mat = bpy.data.materials.new("mascot_clay")
    mat.use_nodes = True
    shader = mat.node_tree.nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = .76
    shader.inputs["Specular IOR Level"].default_value = .33
    paint = mat.node_tree.nodes.new("ShaderNodeTexImage")
    paint.image = image
    mat.node_tree.links.new(paint.outputs["Color"], shader.inputs["Base Color"])
    return mat


class Part(Mesh):
    def __init__(self):
        super().__init__()
        self.uvs = {}

    def skin(self, region, center, radii, sides, layers):
        rx, ry, rz = radii
        lo, hi = CHART[region]
        verts, faces = [], []
        for j in range(layers+1):
            lat = pi*(j/layers-.5)
            s, c = sin(lat), cos(lat)
            for i in range(1 if j in (0, layers) else sides):
                a = 2*pi*i/sides-pi
                # A fuller jaw and gently tucked crown; rounded belly and level withers.
                if region == "head":
                    p = (rx*c**.80*sin(a)*(1-.055*s), -ry*c*cos(a)+.035*s, rz*s)
                else:
                    p = (rx*c**.85*sin(a), -ry*c**.83*cos(a), rz*s-.035*cos(a)*c)
                verts.append(Vector(center)+Vector(p))
        for j in range(layers):
            for i in range(sides):
                k = (i+1) % sides
                u0, u1 = i/sides, (i+1)/sides
                v0, v1 = (lo+(hi-lo)*n/layers for n in (j, j+1))
                b = 1+(j-1)*sides
                if j == 0:
                    face, uv = (0, 1+k, 1+i), [((u0+u1)/2,v0), (u1,v1), (u0,v1)]
                elif j == layers-1:
                    face, uv = (b+i, b+k, len(verts)-1), [(u0,v0), (u1,v0), ((u0+u1)/2,v1)]
                else:
                    face = (b+i, b+k, b+sides+k, b+sides+i)
                    uv = [(u0,v0), (u1,v0), (u1,v1), (u0,v1)]
                self.uvs[len(self.faces)+len(faces)] = uv
                faces.append(face)
        self.add(verts, faces, MILK, True)

    def attach(self, name, pivot, parent, parent_pivot, mat):
        if name == "head" or parent.name == "head":
            def head_fit(p):
                return Vector((p[0]*1.045, p[1], 1.58+(p[2]-1.58)*1.13))
            self.vertices = [head_fit(p) for p in self.vertices]
            pivot = head_fit(pivot)
            if parent.name == "head":
                parent_pivot = head_fit(parent_pivot)
        # The front, back and holes of the muzzle share normals across their curved rims.
        coords = [tuple(round(v,6) for v in p) for p in self.vertices]
        indices = {p:i for i,p in enumerate(dict.fromkeys(coords))}
        mapped = [indices[p] for p in coords]
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([Vector(p)-Vector(pivot) for p in indices], [],
                         [tuple(mapped[i] for i in face) for face in self.faces])
        mesh.update()
        mesh.materials.append(mat)
        uv = mesh.uv_layers.new(name="Paint")
        for poly, (color, smooth) in zip(mesh.polygons, self.shading):
            poly.use_smooth = smooth
            chip = ((CHIPS.index(color)+.5)/len(CHIPS), .955)
            for i, coord in zip(poly.loop_indices, self.uvs.get(poly.index, [chip]*len(poly.vertices))):
                uv.uv[i].vector = coord
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = parent
        obj.location = Vector(pivot)-Vector(parent_pivot)
        return obj


def face_y(x, z):
    s = (z-SKULL[2])/SKULL_RADII[2]
    c = sqrt(1-s*s)
    a = x/(SKULL_RADII[0]*c**.80*(1-.055*s))
    return SKULL[1] - SKULL_RADII[1]*c*sqrt(1-a*a) + .035*s


def eyes(happy, opened):
    for side in (-1, 1):
        arc, radii = [], []
        for i in range(13):
            t = pi*i/12
            x = side*(.165+.064*cos(t))
            z = 1.216+.061*sin(t)-.007*cos(t)
            arc.append(Vector((x, face_y(x,z)-.007, z)))
            radii.append(.015+.001*sin(t))
        start = (arc[0]-arc[1]).normalized()
        end = (arc[-1]-arc[-2]).normalized()
        happy.tube([arc[0]+.0145*start, arc[0]+.0105*start, *arc,
                    arc[-1]+.0105*end, arc[-1]+.0145*end],
                   [.003,.011, *radii, .011,.003], EYE, 9)
        x, z = side*.166, 1.243
        y = face_y(x,z)-.008
        opened.oval((x,y,z), (.039,.017,.055), EYE, 18, 9, (-.34,0,side*.37))
        opened.oval((x-.008,y-.016,z+.023), (.011,.008,.013), "FFF8EB", 10, 5)


def ear(part, side):
    # The broad base of this little scoop stays inside the temple as the ear flaps.
    rings = []
    for width, height, depth in [(.38,.36,.066), (.80,.77,.055), (.97,.94,.027),
                                 (1,1,0), (.94,.91,-.021), (.76,.64,-.028),
                                 (.64,.51,-.017), (.44,.32,.005), (.17,.14,.016)]:
        ring = []
        for i in range(24):
            a = side*2*pi*i/24
            d = width*cos(a)
            ring.append((side*(.493+.167*d), -.365+.054*d+depth,
                         1.285+.019*d+.094*height*sin(a)*(1+.18*d)))
        rings.append(ring)
    roles = [MILK]*24*5 + [PEACH]*24*3 + [MILK, PEACH]
    part.rings(rings, roles, True)


def smile_outline():
    # Four cubics describe the curled corners, shallow upper lip and round lower lip.
    halves = [((0,-.205), (.15,-.205), (.285,-.125), (.303,-.163)),
              ((.303,-.163), (.332,-.26), (.237,-.61), (0,-.61))]
    points = []
    for a,b,c,d in halves:
        for i in range(9):
            t = i/9
            points.append(tuple((1-t)**3*a[k]+3*t*(1-t)**2*b[k]+3*t*t*(1-t)*c[k]+t**3*d[k] for k in (0,1)))
    points.append((0,-.61))
    return points + [(-x,z) for x,z in points[-2:0:-1]]


def circle(cx, cz, rx, rz, sides):
    return [(cx+rx*cos(i*2*pi/sides), cz+rz*sin(i*2*pi/sides)) for i in range(sides)]


def nose_surface(x, z, depth=0):
    px, pz = .346*x, .947+.247*z
    return (px, face_y(px,pz)-.030-.151*sqrt(max(0, 1-x*x-z*z))+depth, pz)


def inside_loop(x, z, loop):
    inside = False
    for (a,b),(c,d) in zip(loop, loop[1:]+loop[:1]):
        if (b>z) != (d>z) and x < a+(z-b)*(c-a)/(d-b):
            inside = not inside
    return inside


def muzzle(head, mouth):
    # Constrained triangles follow all three openings. Each lip rolls inward into a real cavity.
    outline = circle(0,0,1,1,48)
    holes = [circle(s*.40,.25,.094,.138,20) for s in (-1,1)] + [list(reversed(smile_outline()))]
    points, contours = [], []
    for loop in [outline]+holes:
        contours.append(list(range(len(points), len(points)+len(loop))))
        points.extend(loop)
    # Surface rings near the silhouette keep the pad round in profile.
    for j,r in enumerate((.22,.41,.59,.75,.87,.96,.993)):
        for i in range(40):
            theta = (i+.5*(j%2))*2*pi/40
            x,z = r*cos(theta),r*sin(theta)
            if not any(inside_loop(x,z,loop) for loop in holes):
                points.append((x,z))
    verts, _, faces, _, _, origins = delaunay_2d_cdt([Vector(p) for p in points], [], contours, 1, 1e-6)
    first_face = len(head.faces)
    head.add([nose_surface(*p) for p in verts], [f for f, src in zip(faces,origins) if src == [0]], PINK, True)
    # Back hemisphere meets the face; the front of the pad remains uninterrupted.
    rings = []
    for a in (1.36,1.01,.65,.36,.15,0):
        ring = []
        for x,z in outline:
            px, pz = .346*cos(a)*x, .947+.247*cos(a)*z
            ring.append((px, face_y(px,pz)-.030+.101*sin(a), pz))
        rings.append(ring)
    head.rings(rings, PINK, True, caps=False)
    lo,hi = MUZZLE_UV
    for i in range(first_face, len(head.faces)):
        points = [head.vertices[j] for j in head.faces[i]]
        head.uvs[i] = [(.25+.221*x/.346, (lo+hi)/2 + (hi-lo)*.5*(z-.947)/.247) for x,_,z in points]
    for loop, (cx,cz), is_mouth in zip(holes, [(-.40,.25),(.40,.25),(0,-.36)], [False,False,True]):
        if is_mouth:
            profile = [(1,0,PINK), (.97,.004,"EB947E"), (.91,.014,"A54F45"),
                       (.77,.032,"702D30"), (.49,.043,"702D30"), (.08,.050,"702D30")]
            target = mouth
        else:
            profile = [(1,0,PINK), (.92,.003,"EB947E"), (.83,.012,"BB6352"),
                       (.65,.025,"8E493E"), (.33,.028,"8E493E")]
            target = head
        # Cavity faces look out toward the viewer, with a solid inner floor.
        rings = [[nose_surface(cx+(x-cx)*scale, cz+(z-cz)*scale, depth) for x,z in loop]
                 for scale,depth,_ in profile]
        colors = [color for _,_,color in profile[1:] for _ in loop]
        target.rings(rings, colors, True, caps=False)
        target.add(rings[-1], [tuple(range(len(loop)))], profile[-1][2], True)
    # Tongue rises from the back of the bowl and disappears under its lower rim.
    mouth.oval(nose_surface(0,-.49,.034), (.077,.019,.035), "EF7C79", 22, 9, (.52,0,0))


def horn(head, side):
    profile = [(.229,1.334,.064),(.251,1.390,.082),(.276,1.431,.084),
               (.299,1.469,.080),(.314,1.507,.072),(.317,1.538,.063),
               (.312,1.564,.052),(.303,1.583,.038),(.297,1.594,.022),(.294,1.598,.006)]
    rings = []
    for x,z,r in profile:
        y = -.410+.20*(z-1.334)
        rings.append([(side*x+r*cos(i*pi/8),y+.93*r*sin(i*pi/8),z) for i in range(16)])
    head.rings(rings,"FFE5AB",True)


def leg(part, side, front):
    x, y = side*.251, -.335 if front else .335
    rings = []
    # The hoof and shin share a silhouette and a continuous rounded heel.
    profile = [(0,.083,.090,-.018),(.008,.100,.105,-.018),(.034,.116,.121,-.018),
               (.093,.127,.130,-.014),(.123,.129,.130,-.011),
               (.39,.138,.145,0),(.51,.140,.147,0),(.59,.113,.113,0),(.64,.060,.059,0)]
    for z,rx,ry,offset in profile:
        rings.append([(x+rx*soft_power(cos(a*2*pi/16),.91),
                       y+offset+ry*soft_power(sin(a*2*pi/16),.91), z) for a in range(16)])
    colors = [HOOF]*(4*16)+[MILK]*((len(profile)-5)*16)+[HOOF,MILK]
    part.rings(rings, colors, True)
    if side == 1 and not front:
        lo,hi = MUZZLE_UV
        for i, (color, _) in enumerate(part.shading):
            if color == MILK:
                points = [part.vertices[k] for k in part.faces[i]]
                part.uvs[i] = [(.515+.47*(y-.07)/.56, lo+(hi-lo)*(z-.08)/.60) for _,y,z in points]
    return (x,y,.48)


def make_mascot(_):
    mat = coat()
    root = empty("mascot")
    torso = Part()
    torso.skin("body", (0,.084,.566), (.452,.623,.385), 32, 16)
    body = torso.attach("body", BODY_PIVOT, root, (0,0,0), mat)
    skull, happy, opened, smile = Part(), Part(), Part(), Part()
    skull.skin("head", SKULL, SKULL_RADII, 36, 19)
    for s in (-1,1):
        horn(skull, s)
    muzzle(skull, smile)
    head = skull.attach("head", NECK, body, BODY_PIVOT, mat)
    eyes(happy, opened)
    happy.attach("eyes_happy", NECK, head, NECK, mat)
    # glTF core has no per-node visibility flag. Keep the whole alternative in the file.
    open_node = opened.attach("eyes_open", NECK, head, NECK, mat)
    open_node.scale = (0,0,0)
    smile.attach("mouth", (0,-.84,.867), head, NECK, mat)
    for side, label in ((1,"l"),(-1,"r")):
        shell = Part()
        ear(shell, side)
        shell.attach("ear_"+label, (side*.353,-.397,1.271), head, NECK, mat)
        for front, end in ((True,"f"),(False,"b")):
            limb = Part()
            pivot = leg(limb, side, front)
            limb.attach("leg_"+end+label, pivot, body, BODY_PIVOT, mat)
    tail = Part()
    dock = (.13,.592,.693)
    tail.tube([dock,(.183,.653,.68),(.228,.707,.633),(.263,.744,.565),
               (.282,.772,.494),(.298,.797,.438),(.306,.810,.418)],
              [.053,.042,.035,.028,.025,.024,.023], INK, 14)
    tail.oval((.317,.813,.391), (.062,.060,.085), INK, 18, 9, (.10,-.27,0))
    tail.attach("tail", dock, body, BODY_PIVOT, mat)
    return root
