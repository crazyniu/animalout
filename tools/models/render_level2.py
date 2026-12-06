"""Portrait art comparison scene built from the files consumed by the game."""
from math import cos, pi, radians, sin, tan
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))
from catalog import ART, ASSETS, PREVIEWS
from game_camera import FOV, game_camera
from geometry import Mesh, material
from studio import Library, aim, camera_direction, daylight, render, setup


def rounded_rect(width,height,r):
    points=[]
    for sx,sy,start in [(1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)]:
        cx,cy=sx*(width/2-r),sy*(height/2-r)
        for i in range(13):
            a=radians(start+i*90/12)
            points.append((cx+r*cos(a),cy+r*sin(a)))
    return points


def field():
    terrain=Mesh()
    terrain.add([(-80,-80,-.055),(80,-80,-.055),(80,80,-.055),(-80,80,-.055)],
                [(0,1,2,3)],"meadow")
    def surface(points,height,role):
        terrain.add([(x,y,height) for x,y in points],[tuple(range(len(points)))],role)
    surface(rounded_rect(14.46,17.46,1.82),-.035,"road_edge")
    surface(rounded_rect(14.40,17.40,1.79),-.030,"road")
    radius=.59
    surface(rounded_rect(12,15,radius),-.011,"paddock_a")
    # Clip only the tile corners cut by the curved edge of the field.
    for i in range(12):
        for j in range(15):
            if (i+j)%2==0:
                continue
            x,y=i-6,j-7.5
            corners=[]
            for dx,dy,start in [(0,0,180),(1,0,270),(1,1,0),(0,1,90)]:
                px,py=x+dx,y+dy
                if abs(px)==6 and abs(py)==7.5:
                    cx,cy=px+(1-2*dx)*radius,py+(1-2*dy)*radius
                    for k in range(13):
                        a=radians(start+90*k/12)
                        corners.append((cx+radius*cos(a),cy+radius*sin(a)))
                else:
                    corners.append((px,py))
            surface(corners,-.009,"paddock_b")
    # The approach follows the local doorway normal into the recessed threshold.
    barn_x,barn_y,barn_yaw=4.12,11.12,-12
    a=radians(barn_yaw)
    drive=[(barn_x+x*cos(a)-y*sin(a),barn_y+x*sin(a)+y*cos(a))
           for x,y in [(-.78,-3.10),(.78,-3.10),(.74,-1.40),(-.74,-1.40)]]
    surface(drive,-.025,"road")
    terrain.finish("Meadow and paddock")
    # Fine color variation on the scene's ground only. The GLBs use solid paints.
    for role,frequency,dark,light in [
        ("meadow",2.8,.77,1.05),("paddock_a",3.5,.91,1.04),
        ("paddock_b",3.5,.91,1.04),("road",7.0,.87,1.04)]:
        tree=material(role).node_tree
        surface_node=tree.nodes["Principled BSDF"]
        paint=surface_node.inputs["Base Color"].default_value[:3]
        coords=tree.nodes.new("ShaderNodeNewGeometry")
        noise=tree.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value=frequency
        noise.inputs["Detail"].default_value=3
        tree.links.new(coords.outputs["Position"],noise.inputs["Vector"])
        ramp=tree.nodes.new("ShaderNodeValToRGB")
        for stop,multiplier,position in zip(ramp.color_ramp.elements,(dark,light),(.22,.78)):
            stop.position=position
            stop.color=(*[min(c*multiplier,1) for c in paint],1)
        tree.links.new(noise.outputs["Fac"],ramp.inputs[0])
        tree.links.new(ramp.outputs["Color"],surface_node.inputs["Base Color"])
    library.place("farmhouse",barn_x,barn_y,-.028,barn_yaw)


def herd(size=1):
    rng=Random(42611)
    animals=["cow_holstein"]*36+["cow_black"]*8+["cow_brown"]*4+["calf"]*7
    rng.shuffle(animals)
    angles=[180]*19+[90]*14+[-90]*14+[0]*8
    rng.shuffle(angles)
    used=set()
    centers=[]
    for name,angle in zip(animals,angles):
        length=1 if name=="calf" else 2
        w,h=(length,1) if abs(angle)==90 else (1,length)
        options=[]
        for row in range(16-h):
            for col in range(13-w):
                cells={(col+i,row+j) for i in range(w) for j in range(h)}
                if cells & used:
                    continue
                x,y=col+w/2-6,row+h/2-7.5
                spacing=min(((x-u)**2+(y-v)**2 for u,v in centers),default=0)
                score=min(spacing,8)+rng.uniform(0,2.4)
                options.append((score,x,y,cells))
        _,x,y,cells=max(options,key=lambda option:option[0])
        used.update(cells)
        centers.append((x,y))
        library.place(name,x,y,-.007,angle,size)


def scenery():
    def prop(name,x,y,size=1,angle=0,z=-.05):
        return library.place(name,x,y,z,angle,size)

    # Little stands of trees form the background and the two banks of the lane.
    groves=[
        ("tree_round_a",-6.50,11.20,1.49),("pine_b",-3.42,12.47,1.35),
        ("pine_a",-4.34,11.24,1.07),("tree_round_b",-6.90,13.02,1.25),
        ("tree_round_a",.88,13.82,1.26),("tree_round_b",6.93,12.12,1.33),
        ("pine_b",-8.16,5.10,1.28),("pine_a",-7.92,3.80,.93),
        ("tree_round_a",7.99,6.02,1.36),("pine_a",8.45,2.45,1.01),
        ("tree_round_b",-8.14,-2.41,1.20),("pine_b",8.43,-4.93,1.10),
        ("pine_a",-7.62,-6.52,1.25),("tree_round_a",-7.41,-10.05,1.12),
        ("tree_round_b",-1.35,-11.52,1.16),("pine_b",1.80,-11.88,1.11),
        ("pine_a",2.69,-12.07,.93),("tree_round_a",6.88,-11.43,1.45),
        ("tree_round_b",-6.9,-13.75,1.44),("pine_a",-4.58,-15.58,1.45),
        ("pine_b",-3.80,-16.25,1.25),("tree_round_a",.32,-16.02,1.45),
        ("tree_round_b",5.83,-14.54,1.41),
    ]
    rng=Random(1304)
    for name,x,y,size in groves:
        prop(name,x,y,size,rng.uniform(-180,180))
    # Background orchard with a sunny opening directly behind the barn.
    for row,y in enumerate([16.5,19.3,22.3,25.4]):
        for j in range(8):
            x=-11.5+j*3.25+rng.uniform(-.76,.76)
            if row==0 and 2<x<5.8:
                continue
            name=rng.choice(["tree_round_a","tree_round_b","pine_a","pine_b"])
            prop(name,x,y+rng.uniform(-.72,.72),rng.uniform(1.15,1.68),rng.randrange(360))
    for x,y,a,n in [(-4.63,9.87,14,2),(-8.13,-.28,74,2),(8.35,-.34,75,2),
                    (-6.82,-8.73,-28,1),(4.71,-12.38,28,2),(-3.65,15.12,-35,3)]:
        for j in range(n):
            offset=(j-(n-1)/2)*1.84
            prop("fence_2m",x+offset*cos(radians(a)),y+offset*sin(radians(a)),1,a)
    # Two triangular haystacks and a pair of tied square bales.
    for x,y,a in [(-1.56,10.38,-49),(5.60,-9.48,43)]:
        for offset,z in [(-.35,-.05),(.35,-.05),(0,.585)]:
            prop("hay_round",x-offset*sin(radians(a)),y+offset*cos(radians(a)),1,a,z)
    prop("hay_square",6.69,10.00,.97,11)
    prop("hay_square",6.83,10.66,.94,-8)
    prop("pond",-4.61,-10.60,1.18,-14)
    for name,x,y,size in [("rock_b",-2.83,-10.69,.75),("rock_a",7.23,8.60,.89),
            ("rock_b",-.37,13.43,.83),("rock_a",-6.15,-12.62,.73),("rock_a",4.22,-13.31,.64),
            ("bush",1.07,10.66,1.05),("bush",6.72,8.91,1.15),("bush",-5.71,12.20,1.12),
            ("bush",-7.58,6.95,1.12),("bush",7.65,3.66,.94),("bush",-7.61,-4.31,.92),
            ("bush",7.76,-6.49,1.01),("bush",-.43,-11.63,.75),("bush",-6.52,-10.92,.78),
            ("bush",-4.43,-14.14,1.06),("bush",5.69,-14.29,.99)]:
        prop(name,x,y,size,rng.randrange(360))
    for x,y in [(-5.3,9.22),(-2.7,9.61),(.49,10.11),(6.74,9.53),(-7.53,6.66),
                (7.77,5.01),(-7.69,1.81),(7.74,-1.46),(-7.48,-5.63),(7.54,-6.88),
                (-5.37,-9.40),(-3.37,-11.65),(-.55,-9.88),(2.38,-10.21),
                (4.83,-10.73),(-2.82,-14.12),(2.94,-14.06),(-4.54,14.41),
                (-1.67,15.36),(6.06,14.15),(-6.62,16.30),(.71,17.52)]:
        for j in range(rng.randint(2,5)):
            a=rng.uniform(0,2*pi)
            d=rng.uniform(.15,.68)
            prop("flowers_pink" if rng.random()<.16 else "flowers_white",
                 x+d*cos(a),y+d*sin(a),rng.uniform(.83,1.19),rng.randrange(360))

    # Sparse groups of folded grass blades add a second scale to the meadow.
    grass=Mesh()
    for _ in range(560):
        x,y=rng.uniform(-12,12),rng.uniform(-20,25)
        if abs(x)<7.47 and abs(y)<9.02 or (x+4.61)**2/4+(y+10.60)**2/1.8<1:
            continue
        for j in range(rng.randint(3,6)):
            a=rng.uniform(0,2*pi)
            xx,yy=x+rng.uniform(-.12,.12),y+rng.uniform(-.11,.11)
            h=rng.uniform(.115,.255)
            dx,dy=.13*cos(a),.13*sin(a)
            px,py=-.28*dy,.28*dx
            z=-.054
            grass.add([(xx-px,yy-py,z),(xx+px,yy+py,z),
                       (xx+dx*.38,yy+dy*.38,z+h*.63),(xx+dx,yy+dy,z+h)],
                      [(0,1,2),(0,2,3),(2,1,3)],"grass")
    grass.finish("Meadow grass")


bpy.ops.wm.read_factory_settings(use_empty=True)
wear_board = "--wear-board" in sys.argv
library=Library(name for name in ASSETS if not name.startswith("wear_") or
                (wear_board and name == "wear_straw_hat"))
scene=setup(1080,1920)
scene.eevee.taa_render_samples=56
daylight(-6,3)
field()
if wear_board:
    from wear_previews import dress
    for animal in ("cow_holstein","cow_black","cow_brown","calf"):
        dress(library,animal,"wear_straw_hat")
herd(.84 if wear_board else 1)
scenery()
camera=scene.camera
camera.data.type="PERSP"
camera.data.sensor_fit="HORIZONTAL"
camera.data.sensor_width=36
distance=64
camera.data.clip_start=8
camera.data.lens=36*distance/16.12
aim(camera,(0,-1.50,.03),camera_direction(180,53.5),distance)
if wear_board:
    eye,look = game_camera(12,15)
    ray = Vector(eye)-Vector(look)
    aim(camera,Vector(look)+Vector((-6,7.5,0)),ray.normalized(),ray.length)
    camera.data.sensor_fit="VERTICAL"
    camera.data.lens=camera.data.sensor_height/(2*tan(radians(FOV/2)))
    scene.render.resolution_y=2340
    render(PREVIEWS/"wear_board.png")
else:
    render(ART/"scene_level2.png")
