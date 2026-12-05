"""Build the static paddock GLB and its two game-camera portraits in Blender.

blender -b --factory-startup -P scene_meadow.py -- --width 12 --height 19
"""
import argparse
import json
from math import cos, hypot, pi, radians, sin
from pathlib import Path
from random import Random
import struct
import sys
from tempfile import TemporaryDirectory

import bpy
import numpy as np
import subprocess
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from catalog import ASSETS, MODELS, ROOT
from geometry import Mesh, empty, linear_color
from meadow_bake import (ATLAS, apply_unlit, bake, daylight_camera, herd_render,
                         join_meshes, layout, select, unwrap_template)
from studio import render


ROAD = 1.35
PATH_ANGLE = radians(37)
PATH_LENGTH = 2.40
HALF_PATH = .65
HOUSE_SCALE = 1.29


def entrance(width):
    start = Vector((width-1.36, ROAD/2))
    forward = Vector((sin(PATH_ANGLE), cos(PATH_ANGLE)))
    across = Vector((forward.y, -forward.x))
    return start, start+forward*PATH_LENGTH, forward, across

PAINT = {k: Vector(linear_color(v)) for k, v in {
    "meadow": "AFD02D", "field_a": "B2D42E", "field_b": "BEDB36",
    "sand": "FDCE80", "wheel": "FFD389", "verge": "E6B974",
}.items()}


def clamp01(x):
    return max(0, min(1, x))


def terrain(w, h, scene):
    corners = [Vector((w, 0)), Vector((0, 0)), Vector((0, -h)), Vector((w, -h))]
    start, door, forward, across = entrance(w)

    def junction(offset):
        return start.x + (ROAD-start.y)*forward.x/forward.y + offset/forward.y
    camera = scene.camera
    bpy.context.view_layer.update()
    rays = [camera.matrix_world.to_quaternion() @ v for v in camera.data.view_frame(scene=scene)]
    footprint = [camera.location - v * (camera.location.z / v.z) for v in rays]
    xmin, xmax = min(v.x for v in footprint), max(v.x for v in footprint)
    ymin, ymax = min(v.y for v in footprint), max(v.y for v in footprint)
    padx, pady = (xmax - xmin) / 4, (ymax - ymin) / 4
    xmin, xmax = min(xmin - padx, -ROAD), max(xmax + padx, w + ROAD)
    ymin, ymax = min(ymin - pady, -h - ROAD), max(ymax + pady, door.y+HALF_PATH)

    vertices, faces, colors = [], [], []

    def patch(points, z, color):
        start = len(vertices)
        for x, y in points:
            vertices.append((x, y, z))
            colors.append((*color(x, y), 1))
        faces.append(tuple(range(start, len(vertices))))

    def rect(x0, y0, x1, y1, z, color):
        patch([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z, color)

    def field(x, y):
        dx, dy = min(x,w-x), min(-y,h+y)
        radius = .32
        inset = min(dx,dy)
        if dx < radius and dy < radius:
            inset = radius-hypot(radius-dx,radius-dy)
        edge = clamp01(inset/.14)
        turf = tile*(.84+.16*edge*(2-edge))
        return PAINT["sand"].lerp(turf, clamp01((inset+.018)/.045))

    def sand(x, y):
        dx, dy = max(0,-x,x-w), max(0,y,-y-h)
        distance = hypot(dx,dy)
        outer = ROAD-distance
        if y > 0:
            outer = max(outer, HALF_PATH-abs((Vector((x,y))-start).dot(across)))
        edge = clamp01(min(distance,outer)/.12)
        middle = clamp01(min(distance,outer)/.65)
        base = PAINT["verge"].lerp(PAINT["sand"], .46+.54*edge)
        return base.lerp(PAINT["wheel"], middle*.32)

    def lawn(x, y):
        return PAINT["meadow"]

    for col in range(w):
        for row in range(h):
            tile = PAINT["field_a" if (col+row) % 2 == 0 else "field_b"]
            xs, ys = [col, col+1], [-row-1, -row]
            if col == 0:
                xs += [.045, .14, .32]
            if col == w-1:
                xs += [w-.32, w-.14, w-.045]
            if row == 0:
                ys += [-.32, -.14, -.045]
            if row == h-1:
                ys += [-h+.045, -h+.14, -h+.32]
            if col in (0,w-1) and row in (0,h-1):
                xs += [d if col == 0 else w-d for d in (.035,.08,.11,.18,.22,.26,.30)]
                ys += [-d if row == 0 else -h+d for d in (.035,.08,.11,.18,.22,.26,.30)]
            xs.sort()
            ys.sort()
            for x0, x1 in zip(xs, xs[1:]):
                for y0, y1 in zip(ys, ys[1:]):
                    rect(x0, y0, x1, y1, .03, field)

    widths = [0, .055, .16, .37, .675, .98, 1.19, 1.295, ROAD]
    offsets = [-HALF_PATH, -.59, -.49, -.28, 0, .28, .49, .59, HALF_PATH]
    xcuts = sorted({0,w,*(junction(offset) for offset in offsets)})
    for a, b in zip(widths, widths[1:]):
        rect(-b, -h, -a, 0, .015, sand)
        rect(w+a, -h, w+b, 0, .015, sand)
        rect(0, -h-b, w, -h-a, .015, sand)
        for x0, x1 in zip(xcuts, xcuts[1:]):
            rect(x0, a, x1, b, .015, sand)

    for n, center in enumerate(corners):
        # Fill the four quarter-discs and the meadow outside each arc.
        angles = [(n+j/16)*pi/2 for j in range(17)]
        directions = [Vector((cos(a), sin(a))) for a in angles]
        far = center + ROAD * (directions[0] + directions[-1])
        for u, v in zip(directions, directions[1:]):
            patch([center, center+u*widths[1], center+v*widths[1]], .015, sand)
            for a, b in zip(widths[1:], widths[2:]):
                patch([center+u*a, center+u*b, center+v*b, center+v*a], .015, sand)
            patch([center+v*ROAD, center+u*ROAD, far], 0, lawn)

    # Ground outside the loop is cut around the approach to the barn.
    rect(xmin, ymin, xmax, -h-ROAD, 0, lawn)
    rect(xmin, -h-ROAD, -ROAD, ROAD, 0, lawn)
    rect(w+ROAD, -h-ROAD, xmax, ROAD, 0, lawn)
    left, right = door-across*HALF_PATH, door+across*HALF_PATH
    patch([(xmin,ROAD),(junction(-HALF_PATH),ROAD),left,right,(junction(HALF_PATH),ROAD),
           (xmax,ROAD),(xmax,ymax),(xmin,ymax)],0,lawn)
    for a, b in zip(offsets, offsets[1:]):
        patch([(junction(a),ROAD),(junction(b),ROAD),door+across*b,door+across*a],.015,sand)

    # Under the millimetre-high changes in surface elevation, continue the
    # same ground colour on a thin vertical face. This closes the silhouettes.
    def skirt(a,b,top,base,paint):
        first = len(vertices)
        for (x,y),z in [(a,top),(b,top),(b,base),(a,base)]:
            vertices.append((x,y,z))
            colors.append((*paint(x,y),1))
        faces.append(tuple(range(first,first+4)))
    for i, a in enumerate(corners):
        b = corners[(i+1)%4]
        # Very thin risers reuse the pixels on the adjoining face.
        skirt(a,b,.03,.015,field)
    for a,b in [((0,-h-ROAD),(w,-h-ROAD)),((-ROAD,-h),(-ROAD,0)),
                ((w+ROAD,-h),(w+ROAD,0)),((0,ROAD),(junction(-HALF_PATH),ROAD)),
                ((junction(HALF_PATH),ROAD),(w,ROAD)),((junction(-HALF_PATH),ROAD),left),
                ((junction(HALF_PATH),ROAD),right),(left,right)]:
        skirt(a,b,.015,0,sand)
    for i, center in enumerate(corners):
        arc = [center+ROAD*Vector((cos((i+j/16)*pi/2),sin((i+j/16)*pi/2))) for j in range(17)]
        for a,b in zip(arc,arc[1:]):
            skirt(a,b,.015,0,sand)

    mesh = bpy.data.meshes.new("Meadow surface")
    mesh.from_pydata(vertices, [], faces)
    uv = mesh.uv_layers.new(name="BakeUV")
    color = mesh.color_attributes.new(name="Ground paint", type="FLOAT_COLOR", domain="POINT")
    color.data.foreach_set("color", [value for rgba in colors for value in rgba])
    for loop in mesh.loops:
        x, y, _ = vertices[loop.vertex_index]
        uv.uv[loop.index].vector = ((x-xmin)/(xmax-xmin), (y-ymin)/(ymax-ymin))
    mesh.update()
    obj = bpy.data.objects.new("Meadow surface", mesh)
    scene.collection.objects.link(obj)
    mat = bpy.data.materials.new("Hand-painted turf and dirt")
    mat.use_nodes = True
    mesh.materials.append(mat)
    tree = mat.node_tree
    paint = tree.nodes.new("ShaderNodeVertexColor")
    paint.layer_name = color.name
    position = tree.nodes.new("ShaderNodeNewGeometry").outputs["Position"]
    for scale, amount in [(1.6, .15), (29., .09)]:
        noise = tree.nodes.new("ShaderNodeTexNoise")
        tree.links.new(position, noise.inputs["Vector"])
        noise.inputs["Scale"].default_value = scale
        noise.inputs["Detail"].default_value = 2.4
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "OVERLAY"
        mix.inputs[0].default_value = amount
        tree.links.new(paint.outputs["Color"], mix.inputs[1])
        tree.links.new(noise.outputs["Fac"], mix.inputs[2])
        paint = mix
    # A seamless field of tapered brush marks sits over the larger mottling.
    strokes = grass_strokes()
    stamp = tree.nodes.new("ShaderNodeTexImage")
    stamp.image = strokes
    scale = tree.nodes.new("ShaderNodeVectorMath")
    scale.operation = "SCALE"
    scale.inputs["Scale"].default_value = .19
    tree.links.new(position, scale.inputs[0])
    tree.links.new(scale.outputs["Vector"], stamp.inputs["Vector"])
    separate = tree.nodes.new("ShaderNodeSeparateColor")
    tree.links.new(paint.outputs["Color"], separate.inputs[0])
    turf = tree.nodes.new("ShaderNodeMath")
    turf.operation = "GREATER_THAN"
    tree.links.new(separate.outputs["Green"], turf.inputs[0])
    tree.links.new(separate.outputs["Red"], turf.inputs[1])
    grain = tree.nodes.new("ShaderNodeMixRGB")
    grain.blend_type = "MULTIPLY"
    tree.links.new(turf.outputs[0], grain.inputs[0])
    tree.links.new(paint.outputs["Color"], grain.inputs[1])
    tree.links.new(stamp.outputs["Color"], grain.inputs[2])
    paint = grain
    bsdf = tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 1
    bsdf.inputs["Specular IOR Level"].default_value = 0
    tree.links.new(paint.outputs["Color"], bsdf.inputs["Base Color"])
    return obj


def grass_strokes():
    side = 512
    rng = Random(143)
    stamp = np.ones((side,side), dtype=np.float32)
    for _ in range(3600):
        x,y = rng.randrange(side),rng.randrange(side)
        length,w = rng.uniform(3,10),rng.uniform(.6,1.7)
        angle = rng.uniform(.28,1.32) + (pi/2 if rng.random()<.28 else 0)
        shade = rng.uniform(.80,.98)
        for j in range(1,int(length)):
            radius = w*(1-j/length)
            px,py = round(x+j*cos(angle)),round(y+j*sin(angle))
            stamp[py%side,px%side] = shade
            if radius>.7:
                stamp[py%side,(px+1)%side] = (1+shade)/2
    rgba = np.ones((side,side,4), dtype=np.float32)
    rgba[:,:,:3] = stamp[:,:,None]
    image = bpy.data.images.new("Painted blades",side,side,float_buffer=True)
    image.pixels.foreach_set(rgba.ravel())
    return image


def sprig():
    mesh = Mesh()
    for x, y, h, a in [(-.03,.005,.18,2.77),(.012,.016,.25,1.3),(.03,-.015,.16,.31)]:
        dx,dy = cos(a),sin(a)
        rings = []
        for t,w in [(0,.032),(.20,.045),(.62,.034),(.85,.019),(1,.002)]:
            d = .135*t*t
            rings.append([(x+dx*d-dy*w,y+dy*d+dx*w,h*t),
                          (x+dx*(d+.017),y+dy*(d+.017),h*t),
                          (x+dx*d+dy*w,y+dy*d-dx*w,h*t)])
        mesh.rings(rings,"grass",True)
    return mesh.finish("Sprig")


# Nominal UV tile sizes scale together to fill the atlas. Only tiny round
# details and the dense foliage get a lower-detail mesh at this camera distance.
DETAIL = {
    "tree_round_a": (.54, 184), "tree_round_b": (.54, 184),
    "pine_a": (.40, 164), "pine_b": (.40, 164), "bush": (.46, 80),
    "fence_2m": (.61, 116), "hay_round": (.58, 116), "hay_square": (.84, 88),
    "pond": (.65, 280), "rock_a": (.63, 62), "rock_b": (.63, 62),
    "flowers_white": (.84, 64), "flowers_yellow": (.84, 64), "sprig": (.28, 29),
}


def scenery(w, h):
    rng = Random(812)
    templates, instances, sway = {}, [], {}
    for name, (ratio, tile) in DETAIL.items():
        obj = sprig() if name == "sprig" else ASSETS[name](name)
        unwrap_template(obj, ratio, tile)
        templates[name] = obj
        for coll in list(obj.users_collection):
            coll.objects.unlink(obj)

    def place(name, x, y, size=1, angle=None, z=0, stretch=None):
        obj = templates[name].copy()
        obj.data = obj.data.copy()
        bpy.context.scene.collection.objects.link(obj)
        obj.location = (x, y, z)
        obj.scale = stretch or (size,)*3
        obj.rotation_euler.z = radians(rng.uniform(0, 360) if angle is None else angle)
        family = "tree" if name.startswith("tree_round") else "pine" if name.startswith("pine") else name
        if family in {"tree","pine","bush"}:
            group = sway.setdefault(family,[])
            group.append(obj)
            obj.name = f"sway_{family}_{len(group):02d}"
        instances.append((obj, DETAIL[name][1] * (max(obj.scale) ** .8)))
        return obj

    start, destination, forward, across = entrance(w)
    path_start = empty("path_start", (*start,0))
    house = ASSETS["farmhouse"]("farmhouse")
    house.rotation_euler.z = -PATH_ANGLE
    house.scale = (HOUSE_SCALE,)*3
    marker = bpy.data.objects["door"]
    offset = house.rotation_euler.to_matrix() @ (marker.location*HOUSE_SCALE)
    house.location = Vector((*destination,0)) - offset
    house_meshes = [house,bpy.data.objects["door_left"],bpy.data.objects["door_right"]]
    weights = [830,175,175]
    for mesh, size in zip(house_meshes,weights):
        unwrap_template(mesh,1,size)
    layout(list(zip(house_meshes,weights)),1024)
    # Coordinates in the upper and lower borders follow the paddock width.
    def north(name, x, y, size=1, angle=None, z=0):
        place(name, x*w/12, y, size, angle, z)

    def south(name, x, y, size=1, angle=None, z=0):
        place(name, x*w/12, y-h, size, angle, z)

    for name, x, y, size in [
        ("tree_round_a", -2.24, 3.27, 1.26), ("pine_a", 2.20, 4.12, .96),
        ("pine_b", 3.32, 5.39, 1.11), ("tree_round_b", 7.28, 7.44, 1.15),
        ("tree_round_a", 8.34, 8.65, .95), ("tree_round_b", 15.03, 4.68, 1.62),
        ("pine_b", -2.76, 8.64, 1.22), ("tree_round_b", -.74, 7.94, 1.16),
        ("tree_round_a", 4.72, 9.1, 1.19), ("pine_a", 3.83, 9.88, 1.02),
        ("tree_round_b", 10.17, 10.12, 1.31), ("pine_b", 13.99, 9.11, 1.42),
        ("bush", -.43, 4.61, .99), ("bush", 1.08, 3.29, .79),
        ("bush", 6.63, 5.31, .80), ("bush", 8.19, 3.08, 1.13),
        ("bush", 8.65, 2.50, .73), ("bush", 14.15, 2.22, 1.12),
        ("rock_a", 14.11, 2.82, .81), ("rock_b", 4.53, 6.60, .65),
    ]:
        north(name, x, y, size)

    for name, x, y, size in [
        ("pond", .24, -3.04, 1.29), ("rock_b", 2.82, -3.18, .68),
        ("tree_round_a", 4.28, -3.85, 1.04), ("pine_b", 7.96, -5.05, 1.00),
        ("pine_a", 9.02, -5.18, .87), ("tree_round_b", 13.00, -4.05, 1.24),
        ("tree_round_b", -.91, -6.95, 1.34), ("pine_b", 1.36, -8.63, 1.47),
        ("pine_a", 2.32, -8.91, 1.04), ("tree_round_b", 6.25, -10.22, 1.31),
        ("tree_round_a", 10.06, -8.92, 1.56), ("tree_round_b", 12.76, -8.28, 1.23),
        ("bush", 2.81, -4.26, .74), ("bush", 5.29, -4.69, .74),
        ("bush", 11.01, -7.60, .88), ("bush", -.85, -4.81, 1.04),
        ("rock_a", 3.72, -7.11, .84), ("rock_b", 11.35, -4.63, .84),
    ]:
        south(name, x, y, size, -13 if name == "pond" else None)

    # Alternating breaks in the side planting keep the lane distinct.
    for side, edge in [(-1, 0), (1, w)]:
        row = [("pine_b", .19, 1.12), ("pine_a", .26, .89), ("bush", .41, 1.10),
               ("tree_round_b", .58, 1.16), ("bush", .74, .91), ("pine_a", .88, 1.07)]
        if side > 0:
            row = [("tree_round_a", .10, 1.12), ("bush", .22, .90), ("pine_a", .32, 1.13),
                   ("bush", .48, .98), ("tree_round_b", .64, 1.22), ("pine_b", .82, 1.14)]
        for name, depth, size in row:
            gap = 1.99 if name == "bush" else 2.64 if name.startswith("tree") else 2.33
            place(name, edge+side*gap, -depth*h, size)

    for x, y in [(0.38, 2.12), (2.15, 2.57)]:
        north("fence_2m", x, y, 1, 14)
    for x, y, yaw in [(-.78,-2.08,-27),(10.70,-5.04,24),(12.35,-4.31,24)]:
        south("fence_2m",x,y,1,yaw)
    for x,y,yaw in [(-1.77,-h*.405,84),(-1.96,-h*.50,84),(w+1.83,-h*.49,97),
                    (w+1.59,-h*.58,97)]:
        place("fence_2m",x,y,.95,yaw)
    yaw = -39
    for step,z in [(-.42,0),(.42,0),(0,.725)]:
        north("hay_round",4.89-step*sin(radians(yaw))*1.31,
              3.35+step*cos(radians(yaw))*1.31,1.31,yaw,z*1.31)
    for step in (-.43,.43):
        south("hay_round",11.05-step*sin(radians(39))*1.15,
              -2.57+step*cos(radians(39))*1.15,1.15,39)
    # Patches have a dominant flower colour and occasional butter-yellow companions.
    for border, patches in [
        (north, [(-1.57,1.65), (.78,1.66), (3.65,2.08), (7.28,2.41),
                 (8.68,3.89), (13.61,1.82), (2.56,6.76), (5.33,7.78), (8.18,8.52)]),
        (south, [(.33,-1.83), (2.66,-4.02), (3.24,-2.04), (6.40,-2.68),
                 (8.79,-2.17), (11.34,-3.84), (2.69,-6.68), (7.04,-7.05), (10.93,-8.43)])]:
        for i, (x, y) in enumerate(patches):
            for j in range(2 if i%4 else 1):
                border("flowers_yellow" if i%5 == 2 and j != 0 else "flowers_white",
                       x+.35*j+rng.uniform(-.12,.12), y+.21*(j%2),
                       rng.uniform(1.04, 1.37))
    for edge, sign, rows in [(0, -1, [.09,.32,.50,.78]), (w, 1, [.15,.39,.57,.76,.94])]:
        for i, row in enumerate(rows):
            place("flowers_yellow" if i == 2 else "flowers_white", edge+sign*1.68,
                  -h*row, rng.uniform(.92,1.22))

    for _ in range(260):
        x, y = rng.uniform(-3.6, w+3.6), rng.uniform(-h-10.0, 11.2)
        if -1.72 < x < w+1.72 and -h-1.72 < y < 1.72:
            continue
        if abs(x-(w+.55)) < 2.85 and 1.35 < y < 8.1:
            continue
        if ((x-w*.02)/2.14)**2 + ((y+h+3.12)/1.52)**2 < 1:
            continue
        place("sprig", x, y, rng.uniform(.65, 1.30))
    layout(instances)
    moving = [obj for family in sway.values() for obj in family]
    others = [obj for obj,_ in instances if obj not in moving]
    return [join_meshes(others,"Farm scenery"),*moving], house_meshes, path_start


def comparison(cows, output):
    design = ROOT / "art/approved/design/ingame_a.jpg"
    subprocess.run(["ffmpeg","-v","error","-y","-i",str(design),"-i",str(cows),
                    "-filter_complex","[1:v]scale=-2:1536:flags=lanczos,setsar=1[r];[0:v][r]hstack",
                    "-frames:v","1",str(output)],check=True)


def write_notes(path, glb, level, name):
    with glb.open("rb") as stream:
        stream.seek(12)
        length, _ = struct.unpack("<II", stream.read(8))
        doc = json.loads(stream.read(length))
        binary = stream.tell()+8
        maps = []
        for img in doc["images"]:
            view = doc["bufferViews"][img["bufferView"]]
            stream.seek(binary+view.get("byteOffset",0)+16)
            w,h = struct.unpack(">II", stream.read(8))
            maps.append((img["name"],w,h,view["byteLength"]))
    triangles = sum(doc["accessors"][p["indices"]]["count"]//3
                    for mesh in doc["meshes"] for p in mesh["primitives"])
    total = sum(size for _,_,_,size in maps)
    start, door, _, _ = entrance(level["w"])
    notes = [
        f"# {name} 牧场", "",
        f"静态 GLB 含 {triangles:,} 个三角面、{len(doc['materials'])} 个无光照材质，"
        f"文件大小 {glb.stat().st_size/1048576:.2f} MiB。", "",
        "| 内嵌 PNG | 尺寸 | 压缩大小 |", "| --- | --- | ---: |",
        *(f"| {image} | {w} × {h} | {size:,} 字节 |" for image,w,h,size in maps),
        "", f"贴图合计 {total/1048576:.2f} MiB。Cycles 将暖阳、天空光、"
        "接触阴影与漫反射间接光烘入底色，GLB 使用 KHR_materials_unlit。", "",
        "| 节点 | Blender 世界坐标 | glTF / Cocos 世界坐标 |", "| --- | --- | --- |",
        *(f"| `{label}` | ({point.x:.3f}, {point.y:.3f}, 0) | ({point.x:.3f}, 0, {-point.y:.3f}) |"
          for label,point in [("door",door),("path_start",start)]), "",
        "`farmhouse` 的原点在屋底中央，门槛 `door` 随屋体缩放。`path_start` 固定在环道中心线。"
        "门前小路宽 1.30 格，两点间距 2.40 格。", "",
        "| 动画节点 | 原点与局部运动 |", "| --- | --- |",
        *(f"| `sway_{family}_01` … `sway_{family}_{sum(n.get('name','').startswith('sway_'+family+'_') for n in doc['nodes']):02d}` | 各自的树干或灌木基部中心，地面 Z = 0 |"
          for family in ("tree","pine","bush")),
        "| `farmhouse` | 房屋底面中央，入口、烟囱和门扇随屋体运动 |",
        "| `door_left` / `door_right` | 左右门铰链底部，均为农舍子节点。"
        "初始局部偏航分别为 −100° 和 +100°。闭合时左扇加 100°、右扇减 100°，两扇回到零偏航 |",
        "| `chimney_top` | 农舍局部 (−1.02, 0.61, 3.88)，位于烟囱开口中央 |", "",
        f"两张 1080 × 2340 出图使用同一台游戏相机。对照图按第 2 关配置放置 {len(level['units'])} 头牛，"
        "牛及其阴影只出现在带牛图里。左右拼图将设计图与带牛图等高并列。", "",
        "用 Blender 5.2 和 FFmpeg 运行 `tools/models/build_all.sh` 可重建。", "",
    ]
    path.write_text("\n".join(notes), encoding="utf-8")
    print(f"{triangles:,} triangles, {total:,} embedded PNG bytes", flush=True)


def build(w, h):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = daylight_camera(w, h)
    ground = terrain(w, h, scene)
    props, house_meshes, path_start = scenery(w, h)
    house = house_meshes[0]
    name = f"meadow_{w}x{h}"
    out = ROOT / "art/approved/scenes"
    glb = ROOT / "client/assets/resources/scenes3d" / (name + ".glb")
    out.mkdir(parents=True, exist_ok=True)
    glb.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix="animalout_meadow_") as scratch:
        ground_map = bake([ground], "meadow_ground", Path(scratch))
        house_map = bake(house_meshes, "meadow_farmhouse", Path(scratch), 1024, supersample=2)
        props_map = bake(props, "meadow_scenery", Path(scratch), supersample=2)
        apply_unlit(house_meshes, house_map)
        apply_unlit([ground], ground_map)
        apply_unlit(props, props_map)
        ground.data.color_attributes.remove(ground.data.color_attributes["Ground paint"])
        root = empty(name)
        for obj in [ground,*props,house,path_start]:
            obj.parent = root
        select([root,ground,*props,house,*house.children,path_start])
        bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", use_selection=True,
                                  export_image_format="AUTO", export_animations=False,
                                  export_cameras=False, export_lights=False)
        bare = out / (name + ".png")
        scene.cycles.samples = 4
        scene.cycles.use_denoising = False
        render(bare)
        level = json.loads((ROOT / "client/assets/resources/config/levels/level_0002.json").read_text())
        if (w, h) == (level["w"], level["h"]):
            scene.cycles.samples = 48
            scene.cycles.use_denoising = True
            cows = out / (name + "_cows.png")
            herd_render(scene, level, MODELS, bare, cows, ground, [*props,*house_meshes])
            comparison(cows, out / (name + "_vs_design.png"))
            write_notes(out / "README.md", glb, level, name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--width", type=int, default=12)
    parser.add_argument("--height", type=int, default=19)
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    build(args.width, args.height)
