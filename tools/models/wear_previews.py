"""Render the dress-up icons and the paired board/mascot contact sheet from GLB."""
import json
from math import atan2, degrees, radians
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import blf
import bpy
import imbuf
import numpy as np
import OpenImageIO as oiio
from mathutils import Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from catalog import PREVIEWS, ROOT
from game_camera import game_camera
from studio import Library, aim, camera_direction, daylight, render, setup
from wearables import WEARABLES


RES = ROOT/"client/assets/resources"
MOUNTS = json.loads((RES/"config/wear_mounts.json").read_text())


def dress(library, animal, name):
    """Attach a shared GLB mesh to the rig inside its instanced collection."""
    rig = library.collections[animal]
    key = "cow" if animal.startswith("cow_") else "mascot" if animal=="mascot_cow" else animal
    mount = MOUNTS[key][name.removeprefix("wear_")]
    parent = next(obj for obj in rig.objects if obj.name.split(".")[0] == mount["node"])
    prop = library.collections[name].objects[0].copy()
    rig.objects.link(prop)
    prop.parent = parent
    x,y,z = mount["pos"]
    prop.location = (x,-z,y)
    rx,ry,rz = map(radians,mount["rot"])
    # Cocos Quat.fromEuler composes Y, Z, X. Its +Z points toward Blender -Y.
    prop.rotation_mode = "QUATERNION"
    prop.rotation_quaternion = (Quaternion((0,0,1),ry) @ Quaternion((0,-1,0),rz)
                                @ Quaternion((1,0,0),rx))
    prop.scale = (mount["scale"],)*3
    return prop


def studio_shot(library, model, direction, size=None, target=None):
    scene = bpy.context.scene
    camera = scene.camera
    aim(camera,(0,0,0),direction,18)
    if target is None:
        rot = camera.rotation_euler.to_matrix()
        right,up = rot @ Vector((1,0,0)),rot @ Vector((0,1,0))
        u,v = [[p.dot(axis) for p in library.points[model]] for axis in (right,up)]
        target = right*((max(u)+min(u))/2) + up*((max(v)+min(v))/2)
        size = max(max(u)-min(u),max(v)-min(v))/.81
    aim(camera,target,direction,18)
    camera.data.ortho_scale = size
    # Keep the preview studio's warm key and cool fill on the camera side.
    azimuth = degrees(atan2(direction.x,direction.y))
    for lamp,offset,elevation in (("Warm afternoon",65,53),("Sky fill",245,48)):
        incident = camera_direction(azimuth+offset,elevation)
        bpy.data.objects[lamp].rotation_euler = (-incident).to_track_quat("-Z","Y").to_euler()


def sheet(tiles):
    width, tile_w, tile_h, header, gap = 1632, 390, 286, 102, 12
    canvas = np.full((header+2*tile_h+34,width,3),(245,241,229),dtype=np.uint8)
    labels = []
    for i,(name, photos) in enumerate(tiles):
        x = 18+(i%4)*(tile_w+gap)
        y = header+(i//4)*(tile_h+gap)
        canvas[y:y+tile_h,x:x+tile_w] = (235,231,217)
        for j,pixels in enumerate(photos):
            h,w = pixels.shape[:2]
            px,py = x+j*(w+2), y+51
            paper = canvas[py:py+h,px:px+w]
            # PNG is read with straight alpha for compositing onto warm paper.
            alpha = pixels[:,:,3:4].astype(float)/255
            paper[:] = (pixels[:,:,:3]*alpha+paper*(1-alpha)).round().astype(np.uint8)
        labels.append((x+18,y+34,25,name.removeprefix("wear_").replace("_"," ").title()))
    path = PREVIEWS/"wear_sheet.png"
    oiio.ImageBuf(canvas).write(str(path))
    buf = imbuf.load(str(path))
    for x,y,size,label in [(20,45,33,"Animal Out  /  Wearables"),
                           (21,78,19,"Holstein from the board camera   /   Home mascot from the front"),*labels]:
        blf.size(0,size)
        blf.color(0,.16,.19,.15,1)
        with blf.bind_imbuf(0,buf):
            blf.position(0,x,canvas.shape[0]-y,0)
            blf.draw_buffer(0,label)
    imbuf.write(buf,filepath=str(path))


def render_wearables():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    library = Library([*WEARABLES,"cow_holstein","mascot_cow"])
    scene = setup(256,256)
    daylight(6,2)
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    scene.camera.data.type = "ORTHO"
    for name in WEARABLES:
        prop = library.place(name,0,0)
        elevation = 16 if name in ("wear_bandana","wear_bell","wear_sunglasses") else 28
        studio_shot(library,name,camera_direction(-26,elevation))
        render(RES/"ui/herd2"/(name+".png"))
        bpy.data.objects.remove(prop,do_unlink=True)
    eye,look = game_camera(12,19)
    # The Holstein is facing down the board, with the same elevation as the game.
    direction = (Vector(eye)-Vector(look)).normalized()
    direction.x,direction.y = -direction.x,-direction.y
    scene.render.resolution_x,scene.render.resolution_y = 194,224
    tiles = []
    input_config = oiio.ImageSpec()
    input_config.attribute("oiio:UnassociatedAlpha",1)
    with TemporaryDirectory() as tmp:
        path = Path(tmp)/"shot.png"
        for name in WEARABLES:
            photos = []
            for animal,view,size,target in [
                    ("cow_holstein",direction,2.08,(0,-.02,.58)),
                    ("mascot_cow",camera_direction(180,12),2.32,(0,-.14,.89))]:
                prop = dress(library,animal,name)
                instance = library.place(animal,0,0)
                studio_shot(library,animal,view,size,target)
                render(path)
                source = oiio.ImageInput.open(str(path),input_config)
                photos.append(source.read_image(oiio.UINT8))
                source.close()
                bpy.data.objects.remove(instance,do_unlink=True)
                bpy.data.objects.remove(prop,do_unlink=True)
            tiles.append((name,photos))
    sheet(tiles)


if __name__ == "__main__":
    render_wearables()
