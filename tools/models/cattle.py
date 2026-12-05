"""Toy cattle. Coat boundaries are part of the skin's triangulation."""
from math import copysign, cos, pi, sin

from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from geometry import Mesh, empty


def soft_power(x, exponent):
    return copysign(abs(x)**exponent, x)


def skin(mesh, center, radii, base, patches, face=False, small=False):
    # A barrel with slightly squared flanks. Its UV seam runs down the belly
    # (or back of the skull). Delaunay constraints sew each marking into it.
    sides, levels = (14, 8) if small else (18, 10)
    points = [Vector((-pi + 2*pi*i/sides, -pi/2 + pi*j/levels))
              for j in range(levels+1) for i in range(sides+1)]
    outlines = []
    for a, t, w, h, slant, phase, _ in patches:
        outline = []
        samples = 20 if small else 30
        for i in range(samples):
            s = 2*pi*i/samples
            wave = 1 + .075*cos(3*s+phase) + .055*sin(2*s-.8)
            du, dv = w*cos(s)*wave, h*sin(s)*wave
            outline.append(len(points))
            points.append(Vector((a + du + slant*dv, t + dv)))
        outlines.append(outline)
    uv, _, triangles, _, _, regions = delaunay_2d_cdt(points, [], outlines, 0, 1e-6)
    rx, ry, rz = radii
    verts, ids, lookup = [], [], {}
    for angle, t in uv:
        # Weld the mapped seam and polar fans before calculating smooth normals.
        along = soft_power(sin(t), .86 if face else .79)
        width = soft_power(cos(t), .88 if face else .69)
        s, c = soft_power(sin(angle), .88), soft_power(cos(angle), .88)
        if face:
            pos = (-rx*width*s*(1-.11*along), ry*width*c, rz*along)
        else:
            pos = (rx*width*s, ry*along, rz*width*c)
        key = tuple(round(v, 5) for v in pos)
        if key not in lookup:
            lookup[key] = len(verts)
            verts.append(Vector(center)+Vector(key))
        ids.append(lookup[key])
    faces, roles = [], []
    for order, region in zip(triangles, regions):
        mapped = [ids[i] for i in order]
        if len(set(mapped)) == 3:
            faces.append(mapped)
            roles.append(patches[region[0]][-1] if region else base)
    mesh.add(verts, faces, roles, True)


def make_cow(name):
    calf = name == "calf"
    holstein = name in ("cow_holstein", "calf")
    base = "cow_white" if holstein else name
    muzzle = "muzzle_smoke" if name == "cow_black" else "muzzle_pink"
    body, head, tail = Mesh(), Mesh(), Mesh()
    if holstein:
        patches = [
            (-.45, -.36, .95, .45, -.28, .3, "cow_black"),
            (1.35, .30, .73, .37, .54, 1.5, "cow_black"),
            (-1.65, .70, .49, .34, .20, .8, "cow_black"),
        ]
        face_patches = [(-1.34, .70, .74, .49, -.24, .7, "cow_black")]
    elif name == "cow_brown":
        patches = [(-.76, -.47, 1.11, .44, .26, .4, "cow_white")]
        face_patches = [(0, .45, .28, .82, -.11, .45, "cow_white")]
    else:
        patches, face_patches = [], []
    skin(body, (0,-.20,.395), (.417,.645,.331), base, patches, small=calf)
    skin(head, (0,.528,.52), (.314,.29,.276), base, face_patches, face=True, small=calf)

    for sign in (-1, 1):
        for y in (-.56,.17):
            x = sign*.232
            body.lathe((x,y,0), [(.000,.083,.101),(.026,.091,.110),(.075,.092,.108)],
                       "hoof", 8)
            body.lathe((x,y,0), [(.066,.093,.109),(.099,.101,.117),(.204,.107,.115),(.26,.088,.092)],
                       base, 8)

        ear_center = (.334*sign,.454,.680)
        ear_rotation = (-.10, -.31*sign, -.27*sign)
        ear_role = "cow_black" if holstein else base
        if calf:
            ear_center = (.36*sign,.465,.681)
        head.oval(ear_center, (.141 if calf else .117,.070,.063), ear_role, 10, 5, ear_rotation)
        head.oval((ear_center[0]+sign*.009,ear_center[1]+.037,.698),
                  (.086 if calf else .069,.044,.035), "ear_inner", 8, 4, ear_rotation)
        if not calf:
            head.tube([(sign*.160,.458,.722),(sign*.180,.450,.773),(sign*.202,.445,.827),
                       (sign*.210,.453,.864),(sign*.204,.462,.877)],
                      [.061,.061,.043,.024,.007], "horn", 9)
        angle = (.65, -.04*sign, -.45*sign)
        eye_x = sign*(.140 if not calf else .149)
        if name == "cow_black":
            head.oval((eye_x,.747,.675), (.054,.027,.065), "cow_white", 9, 5, angle)
        head.oval((eye_x,.755,.681), (.048 if calf else .043,.027,.058 if calf else .052),
                  "eye", 10, 5, angle)
        head.oval((eye_x-.008,.770,.710), (.009,.006,.010), "cow_white", 6, 3, angle)

    head.oval((0,.764,.473), (.258,.170,.153), muzzle, 16 if not calf else 12, 8 if not calf else 6,
              rotation=(.08,0,0))
    for sign in (-1, 1):
        head.oval((sign*.100,.895,.532), (.026,.015,.026), "nostril", 9 if not calf else 8, 4,
                  rotation=(.54,0,-sign*.30))
    tail.tube([(-.09,-.783,.48),(-.146,-.835,.520),(-.20,-.875,.469),
               (-.217,-.889,.380),(-.247,-.895,.325)],
              [.042,.038,.029,.023,.023], base, 8)
    tail.oval((-.261,-.899,.302), (.054,.036,.072), "cow_black" if holstein else "hoof",
              9,5, rotation=(-.13,.46,.02))

    def fitted(p, part):
        x,y,z = p
        if calf:
            # Compress the torso while retaining the face and widening the ears.
            if part == "head":
                return (x*.91, .190+(y-.528)*.64, z*.754)
            return (x*.84, -.115+(y+.20)*.475, z*.754)
        return x, y, z

    root = empty("cow")
    for part, mesh, pivot in (("body",body,(0,0,0)), ("head",head,(0,.320,.490)),
                              ("tail",tail,(-.09,-.783,.48))):
        mesh.vertices = [fitted(v,part) for v in mesh.vertices]
        pivot = (0,0,0) if part == "body" else fitted(pivot,part)
        mesh.finish(part, pivot, root)
    return root
