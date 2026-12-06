"""Render the released GLB and its posed joints, then pair it with our approved art."""
from math import cos, radians, sin
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import blf
import bpy
import imbuf
import numpy as np
import OpenImageIO as oiio
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from catalog import MODELS, PREVIEWS, ROOT
from geometry import linear_color
from studio import aim, render, sun


def area(name, location, energy, size, color):
    lamp = bpy.data.lights.new(name, "AREA")
    lamp.energy = energy
    lamp.shape = "DISK"
    lamp.size = size
    lamp.color = color
    obj = bpy.data.objects.new(name, lamp)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (Vector((0,0,.7))-obj.location).to_track_quat("-Z","Y").to_euler()


def studio():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(MODELS/"mascot_cow.glb"))
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 1
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = -.30
    scene.render.image_settings.color_mode = "RGB"
    scene.render.resolution_percentage = 100
    world = bpy.data.worlds.new("Softbox")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (.91,.94,1,1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = .29
    scene.world = world
    sun("Morning", (-4,-4,7), 2.5, (1,.95,.89), 16)
    area("Bounce", (2,-3,2.4), 72, 3.2, (.90,.96,1))
    area("Rim", (1.4,2.8,4.5), 155, 2.6, (1,.96,.90))
    bpy.ops.mesh.primitive_plane_add(size=200)
    ground = bpy.data.materials.new("Sage paper")
    ground.use_nodes = True
    tree = ground.node_tree
    paper = tree.nodes.new("ShaderNodeMixRGB")
    paper.inputs[1].default_value = (*linear_color("BCD19D"),1)
    paper.inputs[2].default_value = (*linear_color("D2C4AE"),1)
    tree.links.new(tree.nodes.new("ShaderNodeLightPath").outputs["Is Diffuse Ray"], paper.inputs[0])
    tree.links.new(paper.outputs[0], tree.nodes["Principled BSDF"].inputs["Base Color"])
    bpy.context.object.data.materials.append(ground)
    camera = bpy.data.cameras.new("Portrait")
    scene.camera = bpy.data.objects.new("Portrait",camera)
    bpy.context.collection.objects.link(scene.camera)
    return scene


def portrait(scene, path, yaw, elevation, pixels):
    a,e = radians(yaw),radians(elevation)
    direction = Vector((sin(a)*cos(e), -cos(a)*cos(e), sin(e)))
    camera = scene.camera
    target = Vector((0,0,.8))
    distance = 7.5
    aim(camera, target, direction, distance)
    bpy.context.view_layer.update()
    right,up = [camera.rotation_euler.to_matrix() @ Vector(v) for v in ((1,0,0),(0,1,0))]
    points = [obj.matrix_world @ v.co for obj in bpy.data.objects["mascot"].children_recursive
              if obj.type == "MESH" for v in obj.data.vertices]
    for _ in range(2):
        plane = [(p-target)*distance/(distance-(p-target).dot(direction)) for p in points]
        x,y = [[p.dot(axis) for p in plane] for axis in (right,up)]
        target += right*((max(x)+min(x))/2) + up*((max(y)+min(y))/2)
    aim(camera, target, direction, distance)
    camera.data.lens = camera.data.sensor_width*distance/(max(max(x)-min(x),max(y)-min(y))*1.23)
    scene.render.resolution_x = scene.render.resolution_y = pixels
    render(path)


def plate(images, labels, path):
    size = images[0].shape[0]
    gap, caption = 8, 54
    width = len(images)*size + (len(images)-1)*gap
    canvas = np.full((size+caption,width,3), (246,244,236), dtype=np.uint8)
    for i, pixels in enumerate(images):
        x = i*(size+gap)
        canvas[:size,x:x+size] = pixels
    oiio.ImageBuf(canvas).write(str(path))
    buf = imbuf.load(str(path))
    blf.size(0, 21)
    blf.color(0, .13, .15, .11, 1)
    for i, label in enumerate(labels):
        w, h = blf.dimensions(0, label)
        with blf.bind_imbuf(0, buf):
            blf.position(0, i*(size+gap)+(size-w)/2, (caption-h)/2, 0)
            blf.draw_buffer(0, label)
    imbuf.write(buf, filepath=str(path))


def comparison(front):
    image = oiio.ImageBuf(str(ROOT/"art/approved/design/home.jpg"))
    crop = oiio.ImageBufAlgo.cut(image, oiio.ROI(200,730,699,1229,0,1,0,3))
    front_pixels = oiio.ImageBuf(str(front)).get_pixels(oiio.UINT8)
    h,w = front_pixels.shape[:2]
    reference = oiio.ImageBufAlgo.resize(crop, roi=oiio.ROI(0,w,0,h,0,1,0,3))
    plate([front_pixels, reference.get_pixels(oiio.UINT8)], ["GLB  /  FRONT", "HOME  /  DESIGN"],
          PREVIEWS/"mascot_vs_design.png")


def pose_sheet(scene):
    poses = [
        ("Head tilt  15°", 0, 12, {"head": (0,15,0)}),
        ("Front left leg  30°", 55, 12, {"leg_fl": (-30,0,0)}),
        ("Ear flap  20°", 0, 12, {"ear_l": (0,-20,0), "ear_r": (0,20,0)}),
        ("Tail swish  30°", -134, 13, {"tail": (0,0,-30)}),
        ("Eyes open", 12, 12, {}),
    ]
    images = []
    with TemporaryDirectory() as tmp:
        for i, (label, yaw, elevation, rotations) in enumerate(poses):
            for name, angles in rotations.items():
                obj = bpy.data.objects[name]
                obj.rotation_mode = "XYZ"
                obj.rotation_euler = tuple(radians(v) for v in angles)
            if label == "Eyes open":
                bpy.data.objects["eyes_open"].scale = (1,1,1)
                bpy.data.objects["eyes_happy"].scale = (0,0,0)
            path = Path(tmp)/f"{i}.png"
            portrait(scene, path, yaw, elevation, 360)
            images.append(oiio.ImageBuf(str(path)).get_pixels(oiio.UINT8))
            for name in rotations:
                bpy.data.objects[name].rotation_euler = (0,0,0)
    plate(images, [p[0] for p in poses], PREVIEWS/"mascot_poses.png")


scene = studio()
front = PREVIEWS/"mascot_front.png"
portrait(scene, front, 0, 12, 640)
comparison(front)
head = bpy.data.objects["head"]
head.rotation_mode = "XYZ"
head.rotation_euler = (0,radians(5),radians(20))
portrait(scene, PREVIEWS/"mascot_34.png", 49, 12, 640)
head.rotation_euler = (0,0,0)
if "--compare-only" not in sys.argv:
    pose_sheet(scene)
