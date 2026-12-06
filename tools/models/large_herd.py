"""Clay horse and bull. The facial paint and the solid colours share one atlas per animal."""
from math import cos, pi, sin
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
import OpenImageIO as oiio
from mathutils import Vector

from geometry import Mesh, empty


HORSE = dict(coat="C56445", hair="633C37", lock="6F433B", hoof="573E3D",
             inner="E69681", cream="FFF0D5", muzzle="E9AE87", nostril="90574D", eye="2C2225")
BULL = dict(coat="794835", hair="56382F", lock="85543F", hoof="493733",
            inner="D98D78", cream="FFF0D5", muzzle="DEA780", nostril="835446", eye="292123",
            horn="F5D5A0", gold="EDAB46")


def atlas(name, palette):
    width, height = 256, 128
    row, column = np.indices((height, width))
    v, u = (row + .5) / height, (column + .5) / width
    angle = (u - .5) * 2 * pi
    along = (1 - v - .04) / .72
    colors = {role: np.array(list(bytes.fromhex(value))) for role, value in palette.items()}

    def blend(under, over, mask):
        return under + (over - under) * np.clip(mask, 0, 1)[..., None]

    if name == "horse":
        # The blaze swells into a star between the ears, then narrows over the bridge.
        stripe = .14 + .29 * np.exp(-((along - .34) / .10)**2)
        mid = .06 * np.sin(7 * along)
        mask = (stripe - abs(angle - mid)) * 30
        mask = np.minimum(mask, (along - .21) * 75)
        paint = blend(colors["coat"], colors["cream"], mask)
        paint = blend(paint, colors["muzzle"], (along - .735 + .023 * np.cos(2 * angle)) * 20)
        nose_y, nose_w = .875, .26
    else:
        paint = colors["muzzle"] * (1 + .035 * np.cos(angle)[..., None])
        nose_y, nose_w = .79, .18
    dy = (along - nose_y) / (.055 if name == "horse" else .087)
    dx = (abs(angle) - .72) / nose_w - .22 * dy
    paint = blend(paint, colors["nostril"], (1 - np.hypot(dx, dy)) * 6 + .48)
    chips = np.stack(list(colors.values()))[(u * len(colors)).astype(int)]
    # Chips are short ramps: warm upper surfaces and deeper, cooler clay at the feet.
    tone = np.clip(((u * len(colors)) % 1 - .1) / .8, 0, 1)[..., None]
    chips = np.clip(chips * (.90 + .15*tone) + (tone-.5)*[3,1,0], 0, 255)
    pixels = np.where((v < .19)[..., None], chips, paint).round().astype("uint8")

    with TemporaryDirectory(prefix="animalout_herd_") as tmp:
        path = str(Path(tmp) / (name + "_coat.png"))
        out = oiio.ImageOutput.create(path)
        out.open(path, oiio.ImageSpec(width, height, 3, oiio.UINT8))
        out.write_image(pixels)
        out.close()
        image = bpy.data.images.load(path)
        image.pack()
    mat = bpy.data.materials.new(name + "_clay")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = .86
    bsdf.inputs["Specular IOR Level"].default_value = .24
    texture = mat.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    mat.node_tree.links.new(texture.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


class Part(Mesh):
    def __init__(self):
        super().__init__()
        self.face_uv = {}

    def loft(self, profile, role, sides, painted=False):
        # Cross sections along +Y, each given as (Y, centre Z, half-width, half-height).
        rings = [[(rx * sin(a * 2*pi/sides - pi), y, z + rz * cos(a * 2*pi/sides - pi))
                  for a in range(sides)] for y, z, rx, rz in profile]
        start = len(self.faces)
        self.rings(rings, role, True)
        if painted:
            first, last = profile[0][0], profile[-1][0]
            v = [.04 + .72 * (y - first) / (last - first) for y, *_ in profile]
            for j in range(len(v) - 1):
                for i in range(sides):
                    u, un = i/sides, (i+1)/sides
                    self.face_uv[start + j*sides + i] = [(u,v[j]), (un,v[j]), (un,v[j+1]), (u,v[j+1])]
            self.face_uv[len(self.faces)-1] = [(.5, v[-1])] * sides

    def finish_part(self, name, pivot, parent, mat, palette):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([Vector(p) - Vector(pivot) for p in self.vertices], [], self.faces)
        mesh.update()
        mesh.materials.append(mat)
        uv = mesh.uv_layers.new(name="Coat")
        roles = list(palette)
        for face, (role, smooth) in zip(mesh.polygons, self.shading):
            face.use_smooth = smooth
            if face.index in self.face_uv:
                coords = self.face_uv[face.index]
            else:
                band = roles.index(role)
                coords = [((band + .13 + .74 * min(1, self.vertices[i][2]/1.6)) / len(roles), .91)
                          for i in face.vertices]
            for corner, coord in zip(face.loop_indices, coords):
                uv.uv[corner].vector = coord
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = parent
        obj.location = pivot


def finish(name, palette, body, head, neck, tail, dock):
    root = empty(name)
    coat = atlas(name, palette)
    for part, mesh, pivot in [("body", body, (0,0,0)), ("head", head, neck), ("tail", tail, dock)]:
        mesh.finish_part(part, pivot, root, coat, palette)
    return root


def eye(head, profile, row, angle, radius, rim=False):
    # Mount the eye dome flush with the cheek and point the glint up toward daylight.
    y, z, rx, rz = profile[row]
    centre = Vector((rx*sin(angle), y, z + rz*cos(angle)))
    before, after = profile[row-1], profile[row+1]
    dy, dz, dw, dh = (b-a for a,b in zip(before, after))
    normal = Vector((rx*cos(angle), 0, -rz*sin(angle))).cross(
        Vector((dw*sin(angle), dy, dz + dh*cos(angle)))).normalized()
    frame = normal.to_track_quat("Z", "Y")
    def dome(offset, radii, color, sides, layers):
        head.oval(centre + frame @ Vector(offset), radii, color, sides, layers, frame.to_euler())
    if rim:
        dome((0,0,-.012), (radius*1.12,radius*1.26,.022), "cream", 12, 5)
    dome((0,0,.002), (radius,radius*1.15,.025), "eye", 12, 6)
    dome((-.22*radius,.33*radius,.024), (radius*.24,radius*.24,.006), "cream", 8, 4)


def ear(head, centre, length, width):
    # A single pressed leaf with a rolled outer edge and a shallow pink hollow.
    long, wide = Vector(length), Vector(width)
    normal = wide.cross(long).normalized()
    if normal.y < 0:
        wide, normal = -wide, -normal
    n = 12
    rings = []
    for size, depth in [(.40,-.045), (.84,-.026), (1,0), (.85,.020), (.58,.011), (.20,-.003)]:
        ring = []
        for i in range(n):
            a = 2*pi*i/n
            ring.append(Vector(centre) + size*(long*sin(a) + wide*cos(a)*(1-.29*sin(a))) + normal*depth)
        rings.append(ring)
    head.rings(rings, ["coat"]*(3*n) + ["inner"]*(2*n) + ["coat","inner"], True)


def leg(body, x, y, profile, colors, sides=12):
    # Horizontal sections also describe the bend at the hock and the toe of the hoof.
    rings = [[(x + rx*cos(i*2*pi/sides), y + offset + ry*sin(i*2*pi/sides), z)
              for i in range(sides)] for z, offset, rx, ry in profile]
    body.rings(rings, [c for c in colors for _ in range(sides)] + [colors[0], colors[-1]], True)


def make_horse(name):
    body, head, tail = Part(), Part(), Part()
    body.loft([(-1.05,.75,.07,.08),(-1.02,.75,.19,.16),(-.96,.76,.295,.248),(-.85,.77,.402,.32),
               (-.66,.78,.475,.36),(-.39,.775,.465,.355),(-.10,.77,.421,.31),
               (.16,.78,.410,.315),(.34,.80,.37,.30),(.48,.81,.25,.23),(.54,.82,.10,.14)],
              "coat", 24)
    # Keep the underline above the knees, but give the back a lower, equine topline.
    body.vertices = [(x,y,.42 + (z-.42)*.83) for x,y,z in body.vertices]
    for side in (-1,1):
        for hind in (False,True):
            y = -.72 if hind else .26
            stance = .038*side
            hock = -.09 if hind else .006
            leg(body, side*(.292 if hind else .256), y, [
                (0,stance+.025,.079,.102),(.027,stance+.027,.100,.121),(.113,stance+.008,.094,.100),
                (.133,stance,.079,.084),(.242,stance+hock*.6,.068,.074),(.324,hock,.079,.086),
                (.485,hock*.48,.095,.110),(.67,0,.132,.155)],
                ["hoof","hoof","hoof","cream" if hind==(side>0) else "coat","coat","coat","coat"], sides=10)
    neck = (0,.29,.725)
    head.loft([(.15,.728,.17,.181),(.27,.760,.272,.248),(.40,.849,.284,.258),
               (.55,.971,.250,.259),(.69,1.097,.221,.209),(.84,1.179,.171,.147)], "coat", 18)
    face = [(.694,1.180,.080,.099),(.753,1.191,.192,.165),(.833,1.194,.255,.196),
            (.918,1.184,.268,.204),(1.010,1.151,.254,.190),(1.114,1.088,.212,.162),
            (1.225,1.022,.177,.135),(1.335,.972,.180,.127),(1.409,.960,.143,.105),
            (1.450,.953,.065,.055),(1.458,.951,.024,.021)]
    head.loft(face, "coat", 24, painted=True)
    for s in (-1,1):
        ear(head, (s*.187,.766,1.365), (s*.106,-.106,.137), (s*.079,.025,-.026))
        eye(head, face, 4, s*.98, .049)
    for y,z,roll in [(.325,1.034,.57),(.426,1.116,.59),(.528,1.202,.61),
                     (.638,1.272,.53),(.748,1.330,.35)]:
        head.oval((.057,y,z), (.115,.109,.100), "hair", 12, 5, rotation=(roll,.28,-.25))
    head.oval((.029,.877,1.365), (.091,.146,.063), "lock", 14, 6, rotation=(-.28,.20,-.59))
    dock = (.035,-.813,.919)
    # The heavy brush swings clear of the rump. Each slice has a shallow parting in the hair.
    sweep = [(.33,-1.417,.42,.021,.025),(.318,-1.384,.47,.084,.066),
             (.265,-1.325,.58,.153,.120),(.196,-1.273,.735,.191,.150),
             (.134,-1.212,.882,.184,.154),(.078,-1.127,.958,.146,.142),
             (.047,-1.037,.984,.129,.123),(.034,-.939,.973,.114,.105),(*dock,.077,.083)]
    rings = []
    for x,y,z,w,d in sweep:
        ring = []
        for i in range(16):
            a = 2*pi*i/16
            fold = 1 - .07*cos(3*a+.5)
            ring.append((x+w*cos(a)*fold,y+d*sin(a)*fold,z))
        rings.append(ring)
    tail.rings(rings, "hair", True)
    tail.tube([(.066,-.975,.968),(.169,-1.113,.958),(.279,-1.215,.877),
               (.353,-1.266,.752),(.386,-1.315,.620),(.354,-1.363,.520)],
              [.050,.057,.059,.055,.038,.017], "lock", 8)
    return finish(name, HORSE, body, head, neck, tail, dock)


def make_bull(name):
    body, head, tail = Part(), Part(), Part()
    body.loft([(-1.23,.76,.14,.14),(-1.185,.77,.39,.31),(-1.105,.78,.569,.411),(-.975,.78,.711,.49),
               (-.77,.79,.815,.53),(-.48,.79,.832,.53),(-.23,.826,.889,.554),
               (.035,.903,.969,.633),(.23,.955,.984,.657),(.41,.95,.934,.606),
               (.57,.91,.795,.496),(.72,.87,.597,.386),(.82,.855,.365,.27)], "coat", 28)
    for s in (-1,1):
        for y in (-.81,.36):
            leg(body, s*(.55 if y<0 else .635), y,
                [(0,.028,.131,.151),(.033,.036,.16,.174),(.116,.017,.163,.167),
                 (.16,0,.160,.158),(.30,-.015,.172,.185),(.52,-.009,.20,.225),
                 (.75,0,.234,.244)], ["hoof","hoof","coat","coat","coat","coat"])
    neck = (0,.47,.94)
    face = [(.399,.985,.32,.30),(.51,1.033,.475,.385),(.66,1.052,.562,.413),
            (.82,1.054,.592,.414),(.955,1.025,.563,.387),(1.068,.976,.48,.326),
            (1.152,.906,.368,.249),(1.218,.86,.208,.173)]
    head.loft(face, "coat", 26)
    head.loft([(.946,.857,.229,.156),(1.018,.865,.350,.198),(1.09,.877,.397,.211),
               (1.20,.887,.411,.203),(1.283,.895,.381,.174),(1.353,.904,.304,.140),
               (1.403,.908,.192,.096),(1.423,.910,.085,.044),(1.428,.91,.035,.021)],
              "muzzle", 24, painted=True)
    for s in (-1,1):
        ear(head, (s*.62,.923,1.132), (s*.175,.028,.067), (s*.01,-.083,.080))
        head.tube([(s*.385,.689,1.352),(s*.487,.657,1.387),(s*.614,.621,1.395),
                   (s*.737,.621,1.405),(s*.829,.662,1.434),(s*.889,.731,1.485),
                   (s*.915,.808,1.545),(s*.905,.877,1.590),(s*.891,.902,1.605)],
                  [.115,.134,.127,.113,.099,.081,.062,.037,.013], "horn", 12)
        eye(head, face, 5, s*.98, .065, rim=True)
    # A thumb-rolled curl folds over the two shorter locks underneath.
    head.oval((-.151,.823,1.427), (.119,.162,.073), "lock", 12, 6, rotation=(-.32,-.1,-.67))
    head.oval((.172,.835,1.421), (.109,.150,.071), "lock", 12, 6, rotation=(-.38,.1,.55))
    head.tube([(-.083,.746,1.441),(.022,.733,1.457),(.104,.767,1.467),
               (.123,.828,1.474),(.076,.900,1.478),(.002,.937,1.472),
               (-.060,.923,1.475),(-.086,.886,1.480),(-.066,.858,1.475)],
              [.086,.096,.095,.091,.081,.068,.058,.042,.022], "lock", 10)
    # Tip the hoop forward so its open centre reads from the overhead game camera.
    hoop = [(.116*cos(pi*i/12), 1.367 + .108*sin(pi*i/12), .901 - .145*sin(pi*i/12))
            for i in range(13)]
    head.tube(hoop, [.032]*len(hoop), "gold", 10)
    dock = (.06,-1.115,.961)
    tail.tube([dock,(.109,-1.215,.977),(.190,-1.309,.887),(.226,-1.357,.761),
               (.241,-1.370,.624)], [.082,.077,.061,.050,.044], "coat", 12)
    tail.oval((.25,-1.372,.561),(.091,.085,.142), "hair", 14, 7, rotation=(.1,.22,-.09))
    return finish(name, BULL, body, head, neck, tail, dock)
