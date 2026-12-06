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
    """设计图那种圆滚滚的黏土牛：身子胖、头大且抬得高（游戏相机从上往下斜看也看得到脸）、
    粉色大鼻头、圆点花斑；黑牛也是粉鼻头。尺寸：大牛占 1 x 2 格（y 从 -0.9 到 1），小牛 1 x 1。"""
    calf = name == "calf"
    holstein = name in ("cow_holstein", "calf")
    base = "cow_white" if holstein else name
    muzzle = "muzzle_pink"
    body, head, tail = Mesh(), Mesh(), Mesh()
    # 花斑在皮的 (绕身子的角度 a：0 是背脊、正的往右, 顺着身子 t：-pi/2 屁股到 pi/2 前胸) 上画圆斑
    if holstein:
        patches = [
            (.30, -.78, .62, .38, 0, .3, "cow_black"),     # 屁股上一大块
            (-.62, .25, .55, .42, .05, 1.5, "cow_black"),  # 左边背上
            (1.25, .55, .48, .34, -.05, .8, "cow_black"),  # 右肩
            (-1.65, -.62, .44, .30, 0, 2.1, "cow_black"),  # 左后腰下
            (.15, .98, .30, .22, 0, 2.6, "cow_black"),     # 脖子后面一小点
        ]
        face_patches = [(-1.0, .55, .50, .42, 0, .7, "cow_black")]
    elif name == "cow_brown":
        patches = [(-.95, -.35, .58, .42, 0, .4, "cow_white"), (1.15, .45, .45, .34, 0, 1.1, "cow_white"),
                   (.25, -.95, .36, .26, 0, 2.2, "cow_white")]
        face_patches = [(0, .45, .30, .80, 0, .45, "cow_white")]
    else:
        patches, face_patches = [], []
    skin(body, (0,-.17,.43), (.44,.63,.37), base, patches, small=calf)
    skin(head, (0,.56,.60), (.35,.31,.31), base, face_patches, face=True, small=calf)

    for sign in (-1, 1):
        for y in (-.56,.17):
            x = sign*.24
            body.lathe((x,y,0), [(.000,.083,.101),(.026,.091,.110),(.075,.092,.108)],
                       "hoof", 8)
            body.lathe((x,y,0), [(.066,.093,.109),(.099,.101,.117),(.204,.107,.115),(.30,.090,.094)],
                       base, 8)

        ear_center = (.385*sign,.50,.78)
        ear_rotation = (-.10, -.31*sign, -.30*sign)
        ear_role = "cow_black" if holstein else base
        if calf:
            ear_center = (.40*sign,.50,.78)
        head.oval(ear_center, (.15 if calf else .13,.075,.068), ear_role, 10, 5, ear_rotation)
        head.oval((ear_center[0]+sign*.01,ear_center[1]+.04,ear_center[2]+.02),
                  (.09 if calf else .08,.047,.036), "ear_inner", 8, 4, ear_rotation)
        if not calf:
            head.tube([(sign*.17,.49,.84),(sign*.195,.48,.90),(sign*.22,.475,.96),
                       (sign*.232,.48,1.0),(sign*.226,.49,1.015)],
                      [.066,.062,.045,.026,.008], "horn", 9)
        angle = (.62, -.04*sign, -.62*sign)
        eye_x = sign*(.19 if not calf else .20)
        if name == "cow_black":
            head.oval((eye_x,.772,.735), (.06,.03,.072), "cow_white", 9, 5, angle)
        head.oval((eye_x,.782,.74), (.054 if calf else .05,.03,.064 if calf else .06),
                  "eye", 10, 5, angle)
        head.oval((eye_x-.01*sign,.80,.775), (.011,.007,.012), "cow_white", 6, 3, angle)

    head.oval((0,.80,.53), (.29,.19,.18), muzzle, 16 if not calf else 12, 8 if not calf else 6,
              rotation=(.12,0,0))
    for sign in (-1, 1):
        head.oval((sign*.11,.955,.60), (.03,.018,.03), "nostril", 9 if not calf else 8, 4,
                  rotation=(.70,0,-sign*.30))
    tail.tube([(-.09,-.79,.56),(-.15,-.845,.60),(-.205,-.885,.55),
               (-.222,-.90,.46),(-.25,-.905,.40)],
              [.044,.040,.030,.024,.024], base, 8)
    tail.oval((-.264,-.909,.375), (.056,.038,.075), "cow_black" if holstein else "hoof",
              9,5, rotation=(-.13,.46,.02))

    def fitted(p, part):
        x,y,z = p
        if calf:
            # Compress the torso while retaining the face and widening the ears.
            if part == "head":
                return (x*.91, .190+(y-.56)*.64, z*.754)
            return (x*.84, -.115+(y+.17)*.475, z*.754)
        return x, y, z

    root = empty("cow")
    for part, mesh, pivot in (("body",body,(0,0,0)), ("head",head,(0,.36,.52)),
                              ("tail",tail,(-.09,-.79,.56))):
        mesh.vertices = [fitted(v,part) for v in mesh.vertices]
        pivot = (0,0,0) if part == "body" else fitted(pivot,part)
        mesh.finish(part, pivot, root)
    return root
