"""Render the seven shipped GLBs and a 60 px/tile strip with the game camera."""
from math import pi
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from catalog import MODELS, PREVIEWS
from clay import Clay
from game_camera import game_camera
from mechanic_props import MECHANIC_PROPS, MOUNTS, ROPE_Y
from meadow_bake import daylight_camera
from studio import Library, aim, render


def new_studio():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = daylight_camera(12,19)
    scene.cycles.samples = 48
    return scene


def floor_quad(mesh, x, y, width, depth, height, color):
    mesh.add([(x,y,height), (x+width,y,height), (x+width,y+depth,height),
              (x,y+depth,height)], [(0,1,2,3)], color)


def individual_strip():
    scene = new_studio()
    assets = Library(MECHANIC_PROPS)
    floor = Clay()
    floor_quad(floor,-50,-50,100,100,-.004,"C6D1BB")
    floor.finish("Studio plinth")
    direction = Vector((-.31,.71,.77)).normalized()
    right = Vector((-direction.y,direction.x,0)).normalized()
    for i,name in enumerate(MECHANIC_PROPS):
        points = assets.points[name]
        mid = (min(p.dot(right) for p in points)+max(p.dot(right) for p in points))/2
        pos = right*((i-3)*1.26-mid)
        assets.place(name,pos.x,pos.y,-min(p.z for p in points))
    cam = scene.camera
    aim(cam,(0,0,.38),direction,20)
    cam.data.type = "ORTHO"
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.ortho_scale = 8.90
    scene.render.resolution_x,scene.render.resolution_y = 1820,310
    render(PREVIEWS/"mechanic_props.png")


def on_cow_strip():
    scene = new_studio()
    assets = Library(MECHANIC_PROPS)
    board = Clay()
    floor_quad(board,-40,-40,80,80,-.006,"70AE2C")
    for x in range(-7,7):
        for y in range(-4,5):
            floor_quad(board,x+.018,y+.018,.964,.964,0,
                       "A0D347" if (x+y)%2 else "8BC437")
    board.finish("Pasture grid")
    for i,name in enumerate(("padlock","scissors","rope_loop","bomb","timebomb","nightcap")):
        bpy.ops.import_scene.gltf(filepath=str(MODELS/"cow_holstein.glb"))
        cow = next(obj for obj in bpy.context.selected_objects if obj.parent is None)
        cow.location = (i-2.5,0,.002)
        cow.rotation_mode = "XYZ"
        cow.rotation_euler.z = pi
        cow.scale = (.84,)*3
        if name == "nightcap":
            head = next(obj for obj in cow.children if obj.name.split(".")[0]=="head")
            hat = assets.place(name,0,0,0)
            hat.parent = head
            hat.location = Vector(MOUNTS[name])-head.location
        else:
            offsets = [(0,y,0) for y in ROPE_Y] if name=="rope_loop" else [MOUNTS[name]]
            for xyz in offsets:
                prop = assets.place(name,*xyz)
                prop.parent = cow
    # Take a central strip of the board camera, retaining its perspective,
    # tilt and camera distance. Set its horizontal framing to 60 px per tile.
    eye,look = game_camera(12,19)
    direction = Vector(eye)-Vector(look)
    cam = scene.camera
    aim(cam,(0,0,.36),direction.normalized(),direction.length)
    width = 432
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.lens = cam.data.sensor_width*60*direction.length/width
    scene.render.resolution_x,scene.render.resolution_y = width,160
    render(PREVIEWS/"mechanic_on_cow.png")


if __name__=="__main__":
    individual_strip()
    on_cow_strip()
