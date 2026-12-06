"""Render the field-object lineup and a 12-cell pasture from the exported GLBs."""
from math import radians
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from catalog import PREVIEWS
from clay import Clay
from field_objects import FIELD_OBJECTS
from game_camera import game_camera
from meadow_bake import daylight_camera
from studio import Library, aim, render


def quad(mesh, x, y, w, h, z, color):
    mesh.add([(x,y,z),(x+w,y,z),(x+w,y+h,z),(x,y+h,z)], [(0,1,2,3)], color)


def studio(width,height):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = daylight_camera(12,12)
    scene.cycles.samples = 48
    scene.render.resolution_x,scene.render.resolution_y = width,height
    return scene


def lineup():
    scene = studio(1760,440)
    lib = Library(FIELD_OBJECTS)
    floor = Clay()
    quad(floor,-80,-80,160,160,-.006,"CCD6C1")
    floor.finish("Studio floor")
    direction = Vector((.48,-.82,.77)).normalized()
    right = Vector((-direction.y,direction.x,0)).normalized()
    up = direction.cross(right)
    # Independent framing keeps the peg and the tractor readable beside five-cell pens.
    for i,(name,scale,angle) in enumerate((("pen_wood",.52,0),("pen_hedge",.52,0),
                                           ("stake",4.25,0),("tractor",2.64,-105))):
        rotation = Matrix.Rotation(radians(angle),3,"Z")
        points = [rotation @ p * scale for p in lib.points[name]]
        xs, ys = [p.dot(right) for p in points], [p.dot(up) for p in points]
        pos = right*((i-1.5)*3.94-(max(xs)+min(xs))/2)
        # Shift along the ground to centre each silhouette vertically in the image.
        along_ground = Vector((up.x,up.y,0))
        pos -= along_ground*((max(ys)+min(ys))*.5/along_ground.length_squared)
        lib.place(name,pos.x,pos.y,angle=angle,size=scale)
    cam = scene.camera
    cam.data.type = "ORTHO"
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.ortho_scale = 15.95
    aim(cam,(0,0,0),direction,25)
    render(PREVIEWS/"field_objects.png")


def game_board():
    width = 840
    scene = studio(width,774)
    lib = Library((*FIELD_OBJECTS,"cow_holstein"))
    board = Clay()
    quad(board,-80,-80,160,160,-.091,"CBD8B8")
    board.soft_box((0,0,-.046),(12.10,12.10,.080),"78A337",.024)
    quad(board,-6,-6,12,12,-.002,"70AE2C")
    for x in range(-6,6):
        for y in range(-6,6):
            quad(board,x+.018,y+.018,.964,.964,0,"A0D347" if (x+y)%2 else "8BC437")
    board.finish("12 by 12 pasture")
    pens = (
        ("pen_wood", -2.5, 3.5, ((-1,-1.5,180),(1.5,-1,-90),(-1.5,1,90),(0,1.5,0),(2,1.5,180))),
        ("pen_hedge", 2.5,-2.5, ((-1.5,-1,-90),(1,-1.5,0),(-2,1.5,180),(0,1.5,0),(1.5,1,90))),
    )
    for name,x,y,cows in pens:
        lib.place(name,x,y)
        for dx,dy,angle in cows:
            lib.place("cow_holstein",x+dx,y+dy,angle=angle,size=.84)
    lib.place("cow_holstein",-3.5,-2,angle=180,size=.84)
    lib.place("stake",-2.75,-2.60)
    lib.place("tractor",3.5,3.5,angle=-90)
    eye,look = game_camera(12,12)
    cam = scene.camera
    direction = Vector(eye)-Vector(look)
    # Centre the crop on the board while keeping the game camera's perspective.
    aim(cam,(0,0,.02),direction.normalized(),direction.length)
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.lens = cam.data.sensor_width*60*direction.length/width
    render(PREVIEWS/"field_objects_game.png")


if __name__ == "__main__":
    lineup()
    game_board()
