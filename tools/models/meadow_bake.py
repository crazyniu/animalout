"""Unique lightmap UVs and Cycles texture baking for the static meadow."""
from math import radians, tan
import subprocess

import bpy
import numpy as np
from mathutils import Vector

from geometry import material
from studio import sun


ATLAS = 2048


def select(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def daylight_camera(width, height):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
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
    scene.render.dither_intensity = .4
    sky = bpy.data.worlds.new("Open sky")
    sky.use_nodes = True
    sky.node_tree.nodes["Background"].inputs["Color"].default_value = (.89, .95, 1, 1)
    sky.node_tree.nodes["Background"].inputs["Strength"].default_value = .55
    scene.world = sky
    sun("Morning sun", (-4.6, 3.4, 12), 1.84, (1, .965, .87), 7.5)
    camera = bpy.data.cameras.new("Portrait 30 degrees")
    camera.type = "PERSP"
    camera.sensor_fit = "VERTICAL"
    camera.lens = camera.sensor_height / (2 * tan(radians(15)))
    obj = bpy.data.objects.new("Game camera", camera)
    scene.collection.objects.link(obj)
    offset = Vector(((width - 12) / 2, 19 - height, 0))
    obj.location = Vector((6, -37.262, 59.127)) + offset
    target = Vector((6, -10.937, 0)) + offset
    obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = obj
    return scene


def unwrap_template(obj, ratio, tile_pixels):
    select([obj])
    if ratio < 1:
        mod = obj.modifiers.new("Distance detail", "DECIMATE")
        mod.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=radians(67), island_margin=1.6/tile_pixels,
                             margin_method="FRACTION", scale_to_bounds=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.data.uv_layers.active.name = "BakeUV"


def atlas_squares(tiles, atlas_size):
    """Pack each instance's unwrapped chart into its own square, with a gutter."""
    order = sorted(range(len(tiles)), key=lambda i: -tiles[i])

    def arrange(scale):
        shelves, squares = [], {}
        for i in order:
            size = max(12, int(tiles[i] * scale)) + 4
            for shelf in shelves:
                x, y, height = shelf
                if size <= height and x + size <= atlas_size:
                    shelf[0] += size
                    break
            else:
                x = 0
                y = sum(shelf[2] for shelf in shelves)
                if y + size > atlas_size or size > atlas_size:
                    return None
                shelves.append([size, y, size])
            squares[i] = (x + 2, y + 2, size - 4)
        return squares

    low, high = .05, 4.
    for _ in range(16):
        mid = (low + high) / 2
        if arrange(mid) is None:
            high = mid
        else:
            low = mid
    return arrange(low)


def layout(instances, atlas_size=ATLAS):
    squares = atlas_squares([size for _, size in instances], atlas_size)
    for i, (obj, _) in enumerate(instances):
        x, y, size = squares[i]
        uv = obj.data.uv_layers.active.uv
        coords = np.empty(len(uv) * 2, dtype=np.float32)
        uv.foreach_get("vector", coords)
        coords = coords.reshape(-1, 2)
        coords *= size
        coords += (x, y)
        coords /= atlas_size
        uv.foreach_set("vector", coords.ravel())


def join_meshes(objects, name):
    select(objects)
    bpy.ops.object.join()
    obj = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.name = obj.data.name = name
    return obj


def bake(objects, name, directory, size=ATLAS, supersample=1):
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
    target = bpy.data.images.new(name + "_target",size*supersample,size*supersample,alpha=False)
    for mat in obj.data.materials:
        tree = mat.node_tree
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = target
        tree.nodes.active = node
    # Include local sky occlusion, penumbrae and diffuse bounce; specular
    # highlights are painted on the matte toys where they belong.
    bpy.ops.object.bake(type="COMBINED",pass_filter={"DIRECT","INDIRECT","DIFFUSE"},
                        margin=3*supersample,margin_type="EXTEND")
    bpy.data.objects.remove(obj,do_unlink=True)
    for original in objects:
        original.hide_render = False
    raw = directory / (name + "_rgb.png")
    target.filepath_raw = str(raw)
    target.file_format = "PNG"
    target.save()
    indexed = directory / (name + ".png")
    palette = (f"scale={size}:{size}:flags=lanczos,split[a][b];[a]palettegen=reserve_transparent=0[p];"
               "[b][p]paletteuse=dither=sierra2_4a")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-vf", palette,
                    "-frames:v", "1", str(indexed)], check=True)
    image = bpy.data.images.load(str(indexed))
    image.pack()
    return image


def apply_unlit(objects, image):
    mat = bpy.data.materials.new(image.name.removesuffix(".png"))
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.remove(tree.nodes["Principled BSDF"])
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    # Blender exports a color connected directly to Surface as
    # KHR_materials_unlit with this same image as baseColorTexture.
    tree.links.new(tex.outputs["Color"], tree.nodes["Material Output"].inputs["Surface"])
    for obj in objects:
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        for face in obj.data.polygons:
            face.material_index = 0


def cow_collection(name, models):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(models / (name + ".glb")))
    coll = bpy.data.collections.new(name + " comparison")
    for obj in set(bpy.data.objects) - before:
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
    ground.data.materials.append(material("paddock_a"))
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
