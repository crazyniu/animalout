"""Unique lightmap UVs and Cycles texture baking for the static meadow."""
from math import cos, radians, sin, sqrt, tan

import bpy
import numpy as np
from mathutils import Vector

from game_camera import FOV, game_camera
from geometry import linear_color, material
from studio import sun


ATLAS = 2048


def select(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def sun_vector():
    a = radians(52)
    return Vector((-cos(a)/sqrt(2),cos(a)/sqrt(2),sin(a)))


def daylight_camera(width, height):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 256
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 2
    scene.cycles.use_denoising = True
    scene.cycles.seed = 318
    prefs = bpy.context.preferences.addons["cycles"].preferences
    # Bakery also runs on machines without a supported accelerator.
    for backend, *_ in prefs.get_device_types(bpy.context):
        if backend != "NONE" and prefs.get_devices_for_type(backend):
            devices = [d for d in prefs.get_devices_for_type(backend) if d.type == backend]
            if devices:
                prefs.compute_device_type = backend
                for device in devices:
                    device.use = True
                scene.cycles.device = "GPU"
                break
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 2340
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0
    scene.render.dither_intensity = .4
    sky = bpy.data.worlds.new("Open sky")
    sky.use_nodes = True
    # 天光偏暖的中性色：原来偏蓝（.80, .89, 1），背光面、树荫发蓝灰；设计图的暗面是暖的
    sky.node_tree.nodes["Background"].inputs["Color"].default_value = (.93, .95, 1, 1)
    sky.node_tree.nodes["Background"].inputs["Strength"].default_value = .60
    scene.world = sky
    # 太阳暖一点、影子边软一点（设计图的影子是柔的）
    sun("Morning sun", sun_vector(), 1.75, linear_color("FFEED4"), 9)
    camera = bpy.data.cameras.new(f"Portrait {FOV} degrees")
    camera.type = "PERSP"
    camera.sensor_fit = "VERTICAL"
    camera.lens = camera.sensor_height / (2 * tan(radians(FOV / 2)))
    obj = bpy.data.objects.new("Game camera", camera)
    scene.collection.objects.link(obj)
    # 和游戏里同一台相机（game_camera.py 复刻 world3d.ts 的取景）
    eye, look = game_camera(width, height)
    obj.location = Vector(eye)
    target = Vector(look)
    obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = obj
    return scene


def unwrap(obj,width,height):
    if obj.data.uv_layers.active:
        return
    select([obj])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    # Each prototype is packed at its actual pixel allocation. Crown
    # hemispheres already have their own continuous, widely separated charts.
    # 碎岛多的小件（开花的睡莲叶：八片花瓣）在边距大时会被挤成面积 0，整块烘不上、出来是黑的；
    # 量一下 UV 面积，挤没了就把边距缩小重展
    for margin in (6.5/min(width,height),.02,.004):
        bpy.ops.uv.smart_project(angle_limit=radians(67),island_margin=margin,
                                 margin_method="FRACTION",scale_to_bounds=True)
        bpy.ops.object.mode_set(mode="OBJECT")
        if uv_area(obj)>.05:
            break
        print(f"{obj.name}: UV collapsed at margin {margin:.3f}, retrying",flush=True)
        bpy.ops.object.mode_set(mode="EDIT")
    else:
        raise RuntimeError(f"{obj.name}: smart UV project left no area")
    obj.data.uv_layers.active.name = "BakeUV"


def uv_area(obj):
    uv = obj.data.uv_layers.active.uv
    coords = np.empty(len(uv)*2,dtype=np.float64)
    uv.foreach_get("vector",coords)
    coords = coords.reshape(-1,2)
    total = 0.
    for poly in obj.data.polygons:
        x,y = coords[poly.loop_start:poly.loop_start+poly.loop_total].T
        total += .5*abs(np.dot(x,np.roll(y,1))-np.dot(y,np.roll(x,1)))
    return total


def map_chart(obj,rect,sheet):
    x,y,w,h = rect
    unwrap(obj,w,h)
    uv = obj.data.uv_layers.active.uv
    coords = np.empty(len(uv)*2,dtype=np.float32)
    uv.foreach_get("vector",coords)
    coords = coords.reshape(-1,2)
    coords *= (w,h)
    coords += (x,y)
    coords /= sheet
    uv.foreach_set("vector",coords.ravel())


def layout(instances):
    order = sorted(range(len(instances)),key=lambda i:-instances[i][1])
    def pack(scale):
        shelves,boxes = [],{}
        for i in order:
            inner = int(instances[i][1]*scale)
            n = inner+18
            for shelf in shelves:
                x,y,h = shelf
                if n<=h and x+n<=ATLAS:
                    shelf[0] += n
                    break
            else:
                x,y = 0,sum(s[2] for s in shelves)
                if y+n>ATLAS:
                    return None
                shelves.append([n,y,n])
            boxes[i] = (x+9,y+9,inner,inner)
        return boxes
    lo,hi = .1,4.
    for _ in range(16):
        mid = (lo+hi)/2
        if pack(mid):
            lo=mid
        else:
            hi=mid
    boxes = pack(lo)
    for i,(obj,_) in enumerate(instances):
        map_chart(obj,boxes[i],(ATLAS,ATLAS))


def join_meshes(objects, name):
    select(objects)
    bpy.ops.object.join()
    obj = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.name = obj.data.name = name
    return obj


def bake(objects,name,directory,size,samples):
    scene = bpy.context.scene
    scene.cycles.samples = samples
    print(f"Baking {name} at {size} with {samples} samples",flush=True)
    # Bake the group in one Cycles pass. Originals retain their hinge/base
    # transforms and their individual atlas charts for runtime animation.
    bpy.context.view_layer.update()
    copies = []
    for original in objects:
        copy = original.copy()
        copy.data = original.data.copy()
        transform = original.matrix_world.copy()
        copy.parent = None
        bpy.context.scene.collection.objects.link(copy)
        copy.matrix_world = transform
        copies.append(copy)
        original.hide_render = True
    obj = join_meshes(copies, "Lightmap receiver") if len(copies)>1 else copies[0]
    select([obj])
    target = bpy.data.images.new(name+"_target",*size,alpha=False,float_buffer=True)
    for mat in obj.data.materials:
        tree = mat.node_tree
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = target
        tree.nodes.active = node
    # Include local sky occlusion, penumbrae and diffuse bounce; specular
    # highlights are painted on the matte toys where they belong.
    bpy.ops.object.bake(type="DIFFUSE",pass_filter={"DIRECT","INDIRECT","COLOR"},
                        margin=8,margin_type="EXTEND")
    bpy.data.objects.remove(obj,do_unlink=True)
    for original in objects:
        original.hide_render = False
    path = directory/(name+".jpg")
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 92
    target.save_render(str(path),scene=scene)
    scene.render.image_settings.file_format = "PNG"
    for mat in list(bpy.data.materials):
        if mat.use_nodes:
            for node in list(mat.node_tree.nodes):
                if node.type=="TEX_IMAGE" and node.image==target:
                    mat.node_tree.nodes.remove(node)
    bpy.data.images.remove(target)
    image = bpy.data.images.load(str(path))
    image.pack()
    return image


def apply_unlit(objects, image):
    mat = bpy.data.materials.new(image.name.removesuffix(".jpg"))
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.remove(tree.nodes["Principled BSDF"])
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    # Blender exports a color connected directly to Surface as
    # KHR_materials_unlit with this same image as baseColorTexture.
    tree.links.new(tex.outputs["Color"], tree.nodes["Material Output"].inputs["Surface"])
    for obj in objects:
        for attr in list(obj.data.color_attributes):
            obj.data.color_attributes.remove(attr)
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        for face in obj.data.polygons:
            face.material_index = 0


def cow_collection(name, models):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(models / (name + ".glb")))
    coll = bpy.data.collections.new(name + " comparison")
    for obj in set(bpy.data.objects) - before:
        for slot in obj.material_slots:
            bsdf = slot.material.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                bsdf.inputs["Roughness"].default_value = 1
                bsdf.inputs["Specular IOR Level"].default_value = 0
        for previous in list(obj.users_collection):
            previous.objects.unlink(obj)
        coll.objects.link(obj)
    return coll


def herd_render(scene, level, models, bare, output, ground, scenery):
    """Composite the live cows and their Cycles contact shadows over the exact GLB look."""
    for obj in scenery:
        obj.hide_render = True
    ground.is_shadow_catcher = True
    ground.data.materials.clear()
    from geometry import PALETTE
    PALETTE["Meadow bounce"] = "97CC3D"
    bounce = material("Meadow bounce")
    bsdf = bounce.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 1
    bsdf.inputs["Specular IOR Level"].default_value = 0
    ground.data.materials.append(bounce)
    scene.render.film_transparent = True
    groups = {}
    for x, y, direction, kind, skin in level["units"]:
        name = "calf" if kind == 1 else ("cow_holstein", "cow_black", "cow_brown")[skin]
        if name not in groups:
            groups[name] = cow_collection(name, models)
        length = 1 if kind == 1 else 2
        w, h = (length, 1) if direction % 2 else (1, length)
        cow = bpy.data.objects.new(name, None)
        scene.collection.objects.link(cow)
        cow.instance_type = "COLLECTION"
        cow.instance_collection = groups[name]
        cow.location = (x + w/2, -y - h/2, .03)
        cow.rotation_euler.z = radians(-90 * direction)
        # 和游戏里一样大（world3d.ts 的 COW_SCALE）
        cow.scale = (.84, .84, .84)

    group = bpy.data.node_groups.new("Herd comparison", "CompositorNodeTree")
    scene.compositing_node_group = group
    group.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    background = group.nodes.new("CompositorNodeImage")
    background.image = bpy.data.images.load(str(bare))
    animals = group.nodes.new("CompositorNodeRLayers")
    over = group.nodes.new("CompositorNodeAlphaOver")
    group.links.new(background.outputs["Image"], over.inputs["Background"])
    group.links.new(animals.outputs["Image"], over.inputs["Foreground"])
    group.links.new(over.outputs[0], group.nodes.new("NodeGroupOutput").inputs[0])
    scene.render.filepath = str(output)
    bpy.ops.render.render(write_still=True)
