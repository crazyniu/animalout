from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))
from catalog import ART, ASSETS, PREVIEWS, ROOT
from game_camera import game_camera
from geometry import Mesh, PALETTE, material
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


def herd_sizes():
    sizes = [("calf",1,1), ("cow_holstein",1,2), ("horse",1,3), ("bull",2,3)]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    library = Library(name for name, _, _ in sizes)
    scene = setup(1280,640)
    daylight(-5,-4)
    PALETTE.update(herd_floor="CFD9C9", herd_seam="74A24B", herd_light="ACCF72",
                   herd_dark="9EC665", herd_label="455944")
    floor = Mesh()

    def rectangle(x, y, width, height, z, role):
        floor.add([(x,y,z),(x+width,y,z),(x+width,y+height,z),(x,y+height,z)], [(0,1,2,3)], role)

    rectangle(-50,-50,100,100,-.016,"herd_floor")
    x = 0
    for name, width, height in sizes:
        y = -height / 2
        rectangle(x,y,width,height,-.008,"herd_seam")
        for i in range(width):
            for j in range(height):
                color = "herd_light" if (i+j)%2 == 0 else "herd_dark"
                rectangle(x+i+.018,y+j+.018,.964,.964,-.004,color)
        library.place(name,x+width/2,0,angle=180,size=.84)
        bpy.ops.object.text_add(location=(x+width/2,-1.95,-.009))
        label = bpy.context.object.data
        label.body = f"{width} × {height}"
        label.align_x = "CENTER"
        label.size = .24
        label.materials.append(material("herd_label"))
        x += width + .74
    floor.finish("Herd footprints")
    width = x-.74
    position, target = game_camera(9,4)
    ray = Vector(position)-Vector(target)
    camera = scene.camera
    aim(camera, (width/2,0,.20), ray.normalized(), ray.length)
    camera.data.sensor_fit = "HORIZONTAL"
    camera.data.lens = camera.data.sensor_width * ray.length / (width+1.45)
    render(PREVIEWS/"herd_sizes.png")


bpy.ops.wm.read_factory_settings(use_empty=True)
PREVIEWS.mkdir(parents=True,exist_ok=True)
args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
names = [name for name in args if name != "--herd-sizes"] if args else ASSETS
library=Library(names)
scene=setup(560,560)
daylight(6,2)
PALETTE["studio_floor"]="CFD9C9"
floor=Mesh()
floor.add([(-100,-100,-.004),(100,-100,-.004),(100,100,-.004),(-100,100,-.004)],
          [(0,1,2,3)],"studio_floor")
floor.finish("Studio floor")
camera=scene.camera
camera.data.type="ORTHO"
for name in names:
    model=library.place(name,0,0)
    # Turn the barn to its front; roll the other props to show their construction.
    angle=-155 if name=="farmhouse" else 52
    if name in ("hay_round","fence_2m"):
        angle=51 if name=="hay_round" else 23
    direction=camera_direction(angle, 34 if name=="horse" else 40 if name=="bull" else 50)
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
if not args:
    contact_sheet()
if not args or "--herd-sizes" in args:
    herd_sizes()
