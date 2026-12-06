from math import cos, radians, sin

import bpy
from mathutils import Vector

from catalog import ASSETS, MODELS
from geometry import empty


class Library:
    def __init__(self, names=ASSETS):
        self.collections = {}
        self.points = {}
        for name in names:
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=str(MODELS/(name+".glb")))
            bpy.context.view_layer.update()
            objects = set(bpy.data.objects)-before
            self.points[name] = [obj.matrix_world @ v.co for obj in objects if obj.type=="MESH"
                                 for v in obj.data.vertices]
            group = bpy.data.collections.new("asset_"+name)
            for obj in objects:
                for old in list(obj.users_collection):
                    old.objects.unlink(obj)
                group.objects.link(obj)
            self.collections[name]=group

    def place(self,name,x,y,z=0,angle=0,size=1):
        instance = empty(name+"_instance",(x,y,z))
        instance.instance_type="COLLECTION"
        instance.instance_collection=self.collections[name]
        instance.rotation_euler.z=radians(angle)
        instance.scale=(size,)*3
        return instance


def setup(width,height):
    scene=bpy.context.scene
    scene.render.engine="BLENDER_EEVEE"
    scene.render.resolution_x=width
    scene.render.resolution_y=height
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format="PNG"
    scene.render.image_settings.color_mode="RGB"
    scene.render.image_settings.compression=45
    scene.view_settings.view_transform="Standard"
    scene.eevee.taa_render_samples=40
    scene.eevee.shadow_ray_count=3
    scene.eevee.use_raytracing=True
    scene.eevee.use_fast_gi=True
    scene.eevee.fast_gi_method="AMBIENT_OCCLUSION_ONLY"
    scene.eevee.ray_tracing_options.trace_max_roughness=.25
    scene.eevee.fast_gi_distance=1.25
    scene.eevee.fast_gi_ray_count=4
    world=bpy.data.worlds.new("Daylight")
    world.use_nodes=True
    sky=world.node_tree.nodes.get("Background")
    sky.inputs["Color"].default_value=(.85,.92,1,1)
    sky.inputs["Strength"].default_value=.30
    scene.world=world
    camera=bpy.data.cameras.new("Camera")
    obj=bpy.data.objects.new("Camera",camera)
    scene.collection.objects.link(obj)
    camera.clip_start=1
    camera.clip_end=240
    scene.camera=obj
    return scene


def sun(name, source, energy, color, softness):
    light=bpy.data.lights.new(name,"SUN")
    light.energy=energy
    light.color=color
    light.angle=radians(softness)
    light.use_shadow_jitter=True
    obj=bpy.data.objects.new(name,light)
    bpy.context.scene.collection.objects.link(obj)
    obj.location=source
    obj.rotation_euler=(-Vector(source)).to_track_quat("-Z","Y").to_euler()
    return obj


def daylight(left,depth):
    sun("Warm afternoon", (left,depth,11), 2.10, (1,.934,.82), 12)
    fill=sun("Sky fill", (-left*.7,-depth,6), .72, (.87,.94,1), 20)
    fill.data.use_shadow=False


def camera_direction(azimuth,elevation=50):
    a,e=radians(azimuth),radians(elevation)
    return Vector((sin(a)*cos(e),cos(a)*cos(e),sin(e)))


def aim(camera,target,direction,distance):
    camera.location=Vector(target)+direction*distance
    camera.rotation_euler=(-direction).to_track_quat("-Z","Y").to_euler()


def render(path):
    bpy.context.scene.render.filepath=str(path)
    bpy.ops.render.render(write_still=True)
