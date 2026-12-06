"""Small mesh-building tools. Pieces are authored in Blender world coordinates."""
from math import cos, pi, sin

import bpy
from mathutils import Euler, Vector


PALETTE = {
    "cow_white": "FFFAEF", "cow_black": "2E2E36", "cow_coal": "474755", "cow_brown": "D9822B",
    "muzzle_pink": "FFACA7", "muzzle_smoke": "CEABB6", "ear_inner": "F3948E",
    "eye": "201C22", "nostril": "824C52", "hoof": "4A393A", "horn": "FFE4A6",
    "timber": "784527", "timber_light": "AC713C", "plaster": "FFE4AC",
    "roof": "D95D3D", "roof_light": "EA754A", "roof_dark": "BC5038",
    "roof_ridge": "EF8054", "door_wood": "CB8C47", "interior": "362321",
    "glass": "7BCAD4", "limewash": "FFF1D8", "stone": "AAA19A", "stone_light": "CEBFAA",
    "stone_cool": "A2ACAB", "clay": "BA6140",
    "bark": "A16931", "bark_light": "B2783C", "leaf": "A8D02C",
    "leaf_sun": "B0D635", "leaf_deep": "8BB62F", "pine": "438E36",
    "pine_tip": "5CA642", "pine_dark": "3E8537", "grass": "93B52C",
    "fence": "B07A3A", "fence_post": "C08A46", "iron": "644D3A",
    "straw": "F6C93B", "straw_light": "FFD669", "straw_dark": "DCA732", "straw_binding": "E9B83E",
    "twine": "AD7733", "petal": "FFFAE2", "petal_pink": "FFABB2", "petal_yellow": "FFE06B",
    "pollen": "FFC03A", "water": "46BDDA", "water_edge": "87DDD9",
    "lily": "9CC74D", "lily_light": "B9D758", "saucer": "73C6BE",
    "saucer_rim": "B5ECE1", "saucer_base": "457D83", "canopy": "88DFE6",
    "beam_light": "FFED9B", "lamp": "FFD876",
    "meadow": "A5CC44", "paddock_a": "B3D94A", "paddock_b": "ACD545",
    "road": "F7CD8B", "road_edge": "E6BC78", "grass_shadow": "8EBB3A",
}


def linear_color(hex_value):
    srgb = [int(hex_value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)


def material(role):
    mat = bpy.data.materials.get(role)
    if mat:
        return mat
    mat = bpy.data.materials.new(role)
    mat.use_nodes = True
    color = (*linear_color(PALETTE[role]), 1)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = 0.8
    bsdf.inputs["Metallic"].default_value = 0
    mat.diffuse_color = color
    return mat


def empty(name, location=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = location
    return obj


class Mesh:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.shading = []

    def add(self, vertices, faces, role, smooth=False):
        start = len(self.vertices)
        self.vertices.extend(vertices)
        for i, face in enumerate(faces):
            self.faces.append(tuple(start + j for j in face))
            self.shading.append((role if isinstance(role, str) else role[i], smooth))

    def finish(self, name, pivot=(0, 0, 0), parent=None):
        data = bpy.data.meshes.new(name)
        pivot = Vector(pivot)
        data.from_pydata([Vector(v) - pivot for v in self.vertices], [], self.faces)
        roles = list(dict.fromkeys(role for role, _ in self.shading))
        for role in roles:
            data.materials.append(material(role))
        for poly, (role, smooth) in zip(data.polygons, self.shading):
            poly.material_index = roles.index(role)
            poly.use_smooth = smooth
        data.update()
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        obj.parent = parent
        obj.location = pivot
        return obj

    def rings(self, rings, role, smooth=False, caps=True):
        count = len(rings[0])
        faces = []
        for row in range(len(rings) - 1):
            for i in range(count):
                j = (i + 1) % count
                a = row * count
                faces.append((a + i, a + j, a + count + j, a + count + i))
        if caps:
            faces.extend([tuple(reversed(range(count))), tuple(range((len(rings) - 1) * count, len(rings) * count))])
        self.add([v for ring in rings for v in ring], faces, role, smooth)

    def lathe(self, center, profile, role, sides=12, smooth=True, rotation=(0, 0, 0), phase=0):
        # Profile is listed bottom to top as (z, x radius, y radius).
        matrix = Euler(rotation).to_matrix()
        base = Vector(center)
        rings = []
        for z, rx, ry in profile:
            rings.append([base + matrix @ Vector((rx * cos(2*pi*i/sides + phase),
                                                   ry * sin(2*pi*i/sides + phase), z)) for i in range(sides)])
        self.rings(rings, role, smooth)

    def oval(self, center, radii, role, sides=10, layers=6, rotation=(0, 0, 0), smooth=True):
        # Single vertices at both poles keep tiny details inexpensive.
        rx, ry, rz = radii
        rot = Euler(rotation).to_matrix()
        verts = [(0, 0, -rz)]
        for j in range(1, layers):
            angle = pi*j/layers - pi/2
            for i in range(sides):
                a = 2*pi*i/sides
                verts.append((rx*cos(angle)*cos(a), ry*cos(angle)*sin(a), rz*sin(angle)))
        top = len(verts)
        verts.append((0, 0, rz))
        faces = []
        for i in range(sides):
            j = (i+1) % sides
            faces.append((0, 1+j, 1+i))
            for k in range(layers-2):
                a = 1 + k*sides
                faces.append((a+i, a+j, a+sides+j, a+sides+i))
            faces.append((top, top-sides+i, top-sides+j))
        self.add([Vector(center) + rot @ Vector(v) for v in verts], faces, role, smooth)

    def box(self, center, size, role, bevel=0, rotation=(0, 0, 0)):
        x, y, z = [d/2 for d in size]
        b = min(bevel, x*.65, y*.65, z*.65)
        rot = Euler(rotation).to_matrix()
        if b:
            ring = [(-x+b,-y),(x-b,-y),(x,-y+b),(x,y-b),
                    (x-b,y),(-x+b,y),(-x,y-b),(-x,-y+b)]
            levels = [(-z, 1-b/x, 1-b/y),(-z+b, 1, 1),(z-b, 1, 1),(z, 1-b/x, 1-b/y)]
        else:
            ring = [(-x,-y),(x,-y),(x,y),(-x,y)]
            levels = [(-z,1,1),(z,1,1)]
        self.rings([[Vector(center) + rot @ Vector((px*sx, py*sy, h)) for px, py in ring]
                    for h,sx,sy in levels], role)

    def stick(self, a, b, width, depth, role, bevel=0):
        a, b = Vector(a), Vector(b)
        rotation = (b-a).to_track_quat("Z", "Y").to_euler()
        self.box((a+b)/2, (width,depth,(b-a).length), role, bevel, rotation)

    def tube(self, points, radii, role, sides=8, smooth=True):
        points = [Vector(p) for p in points]
        axis = (points[-1]-points[0]).normalized()
        reference = Vector((1,0,0)) if abs(axis.x) < .8 else Vector((0,1,0))
        rings = []
        for i, (p, r) in enumerate(zip(points, radii)):
            tangent = (points[min(i+1,len(points)-1)]-points[max(i-1,0)]).normalized()
            u = tangent.cross(reference).normalized()
            v = tangent.cross(u)
            rings.append([p + r*(u*cos(2*pi*j/sides) + v*sin(2*pi*j/sides)) for j in range(sides)])
        self.rings(rings, role, smooth)
