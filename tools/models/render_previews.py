from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))
from catalog import ART, ASSETS, PREVIEWS, ROOT
from geometry import Mesh, PALETTE
from studio import Library, aim, camera_direction, daylight, render, setup


def contact_sheet():
    tile, space, label = 342, 12, 40
    col_count=4
    row_count=(len(ASSETS)+col_count-1)//col_count
    width=col_count*(tile+space)+space
    height=row_count*(tile+label+space)+space
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sheet=setup(width,height)
    sheet.eevee.use_raytracing=False
    sheet.world.node_tree.nodes["Background"].inputs["Color"].default_value=(.895,.914,.838,1)
    sheet.world.node_tree.nodes["Background"].inputs["Strength"].default_value=1
    sheet.camera.data.type="ORTHO"
    sheet.camera.data.ortho_scale=height/100
    sheet.camera.location=(width/200,height/200,10)
    sheet.camera.rotation_euler=(0,0,0)
    font=bpy.data.fonts.load(str(ROOT/"client/assets/boot/game.ttf"))
    ink=bpy.data.materials.new("Label ink")
    ink.use_nodes=True
    shader=ink.node_tree.nodes.new("ShaderNodeEmission")
    shader.inputs[0].default_value=(.038,.062,.041,1)
    ink.node_tree.links.new(shader.outputs[0],ink.node_tree.nodes["Material Output"].inputs[0])
    for i,name in enumerate(ASSETS):
        row,col=divmod(i,col_count)
        x=space+col*(tile+space)
        if row==row_count-1:
            x+=(col_count*row_count-len(ASSETS))*(tile+space)//2
        y=height-space-row*(tile+label+space)
        bpy.ops.mesh.primitive_plane_add(size=tile/100,location=((x+tile/2)/100,(y-tile/2)/100,0))
        card=bpy.context.object
        mat=bpy.data.materials.new(name)
        mat.use_nodes=True
        nodes=mat.node_tree.nodes
        photo=nodes.new("ShaderNodeTexImage")
        photo.image=bpy.data.images.load(str(PREVIEWS/(name+".png")))
        emission=nodes.new("ShaderNodeEmission")
        mat.node_tree.links.new(photo.outputs["Color"],emission.inputs[0])
        mat.node_tree.links.new(emission.outputs[0],nodes["Material Output"].inputs[0])
        card.data.materials.append(mat)
        bpy.ops.object.text_add(location=((x+tile/2)/100,(y-tile-23)/100,.001))
        text=bpy.context.object.data
        text.body=name
        text.align_x="CENTER"
        text.font=font
        text.size=.203
        text.materials.append(ink)
    render(ART/"contact.png")


bpy.ops.wm.read_factory_settings(use_empty=True)
PREVIEWS.mkdir(parents=True,exist_ok=True)
library=Library()
scene=setup(560,560)
daylight(6,2)
PALETTE["studio_floor"]="CFD9C9"
floor=Mesh()
floor.add([(-100,-100,-.004),(100,-100,-.004),(100,100,-.004),(-100,100,-.004)],
          [(0,1,2,3)],"studio_floor")
floor.finish("Studio floor")
camera=scene.camera
camera.data.type="ORTHO"
for name in ASSETS:
    model=library.place(name,0,0)
    # Turn the barn to its front; roll the other props to show their construction.
    angle=-155 if name=="farmhouse" else 52
    if name in ("hay_round","fence_2m"):
        angle=51 if name=="hay_round" else 23
    direction=camera_direction(angle)
    for lamp,offset in (("Warm afternoon",-25),("Sky fill",155)):
        incident=camera_direction(angle+90+offset,53 if lamp=="Warm afternoon" else 48)
        bpy.data.objects[lamp].rotation_euler=(-incident).to_track_quat("-Z","Y").to_euler()
    aim(camera,(0,0,0),direction,12)
    rot=camera.rotation_euler.to_matrix()
    right,up = rot @ Vector((1,0,0)), rot @ Vector((0,1,0))
    points=library.points[name]
    u,v=[p.dot(right) for p in points],[p.dot(up) for p in points]
    center=right*((max(u)+min(u))/2)+up*((max(v)+min(v))/2)
    aim(camera,center,direction,12)
    camera.data.ortho_scale=max(max(u)-min(u),max(v)-min(v))*1.37
    render(PREVIEWS/(name+".png"))
    bpy.data.objects.remove(model,do_unlink=True)
contact_sheet()
