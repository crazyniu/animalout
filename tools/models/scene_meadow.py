"""Build the static meadow GLB and the portraits from the live game camera."""
import argparse
import json
from math import radians, sin
from pathlib import Path
import struct
import subprocess
import sys
from tempfile import TemporaryDirectory

import bpy
import numpy as np
import OpenImageIO as oiio
from mathutils import Quaternion, Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))
from catalog import ASSETS,MODELS,ROOT
from farmhouse import make_farmhouse
from farm_props import fence_run,lily_pad,shore_stone
from game_camera import lean
from geometry import empty
from meadow_bake import (apply_unlit,bake,cow_collection,daylight_camera,herd_render,join_meshes,
                         layout,map_chart,select,sun_vector)
from meadow_layout import (HOUSE_YAW,entrance,fence_transform,house_origin,house_scale,
                           layout_for,pads,pond_frame,shore)
from meadow_paint import BAKE_HEIGHT,SIZE,bounds,ground_mesh,outer_sdf,paint,pond_sdf
from studio import render


def scenery(w,h,placements,fences):
    atlas,moving,prototypes = [],[],{}
    counts = {"tree":0,"pine":0,"bush":0}
    chart = {"tree":240,"pine":230,"bush":132,"hay":175,"rock":80,"milk":95,
             "trough":110,"sunflowers":90,"mushrooms":80,"grass":70,"stump":90}
    for name,x,y,z,s,rotation in placements:
        if name not in prototypes:
            obj = ASSETS[name](name)
            prototypes[name] = obj
            for coll in list(obj.users_collection):
                coll.objects.unlink(obj)
        obj = prototypes[name].copy()
        obj.data = obj.data.copy()
        bpy.context.collection.objects.link(obj)
        obj.location = (x,y,z)
        obj.scale = (s,)*3
        obj.rotation_euler.z = radians(rotation)
        family = name.split("_")[0]
        if family in ("tree","pine"):
            # 按位置往屏幕上方仰（game_camera.lean），往下沉一点免得树干背面翘起来
            (ux,uy),angle = lean(w,h,x,y)
            obj.rotation_mode = "QUATERNION"
            obj.rotation_quaternion = (Quaternion((-uy,ux,0),radians(angle))@
                                       Quaternion((0,0,1),radians(rotation)))
            obj.location.z = z-.25*s*sin(radians(angle))
        if family in counts:
            counts[family] += 1
            obj.name = f"sway_{family}_{counts[family]:02d}"
            moving.append(obj)
        atlas.append((obj,chart[family]*s**.75))
    for a,b,n,*rest in fences:
        # 别的尺寸的篱笆按一格在屏幕上的大小缩（meadow_compose），长度不变
        k = rest[0] if rest else 1
        x,y,length,angle = fence_transform(a,b)
        obj = fence_run(length/k,n,"Fence")
        obj.scale = (k,)*3
        obj.location = (x,y,0)
        obj.rotation_euler.z = radians(angle)
        atlas.append((obj,95*n**.5))
    _,stones = shore(h,w)
    stone_scale = pond_frame(h,w)[2]
    for i,point in enumerate(stones):
        obj = shore_stone(i)
        obj.location = (*point,0)
        obj.scale = (stone_scale,)*3
        obj.rotation_euler.z = i*2.399963
        atlas.append((obj,55))
    for i,(x,y,r) in enumerate(pads(h,w)):
        obj = lily_pad(r,flower=i==1)
        obj.location = (x,y,0)
        obj.rotation_euler.z = (.72,-.40,2.02)[i]
        atlas.append((obj,140 if i==1 else 65))
    layout(atlas)
    fixed = join_meshes([obj for obj,_ in atlas if obj not in moving],"Farm scenery")
    house = make_farmhouse()
    house.location = (*house_origin(w,h),0)
    house.rotation_euler.z = radians(HOUSE_YAW)
    house.scale = (house_scale(w,h),)*3
    left,right = bpy.data.objects["door_left"],bpy.data.objects["door_right"]
    for obj,rect in [(house,(8,8,1008,1760)),(left,(8,1784,496,256)),(right,(520,1784,496,256))]:
        map_chart(obj,rect,(1024,2048))
    return [fixed,*moving],[house,left,right],empty("path_start",(*entrance(w)[0],0))


def light_samples(w,h):
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    sun = sun_vector()
    targets = [sun,(sun+Vector((.045,0,0))).normalized(),(sun-Vector((.045,0,0))).normalized(),
               (sun+Vector((0,.045,0))).normalized(),(sun-Vector((0,.045,0))).normalized()]
    lit,shadow = [],[]
    xmin,xmax,ymin,ymax = bounds(w,h)
    for y in np.arange(ymin+.3,ymax-.3,.23):
        for x in np.arange(xmin+.3,xmax-.3,.23):
            if outer_sdf(x,y,w,h)<.38 or pond_sdf(x,y,h,w)<.3:
                continue
            p = Vector((x,y,.045))
            if scene.ray_cast(deps,p,Vector((0,0,1)),distance=8)[0]:
                continue
            hits = [scene.ray_cast(deps,p,t,distance=12)[0] for t in targets]
            uv = ((x-xmin)/(xmax-xmin),(y-ymin)/(ymax-ymin))
            if all(hits):
                shadow.append(uv)
            elif not any(hits):
                lit.append(uv)
    return np.asarray(lit),np.asarray(shadow)


def lighting_measurement(baked,albedo,samples):
    spec = oiio.ImageInput.open(baked.filepath)
    jpeg = spec.read_image(format=oiio.FLOAT)[::-1,:,:3]
    spec.close()
    def linear(v):
        return np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4)
    results = []
    for uv in samples:
        h,w = jpeg.shape[:2]
        x,y = (uv*[w,h*BAKE_HEIGHT]).astype(int).T
        px,py = (uv*SIZE).astype(int).T
        original = linear(albedo[py,px].astype('f')/255)
        result = linear(jpeg[y,x])
        ratio = result/original
        weights = [.2126,.7152,.0722]
        luminance = (result@weights)/(original@weights)
        # Each location is normalized by its own painted albedo so drift
        # colours, grain and mottling do not change the ratio.
        results.append([*np.median(ratio,axis=0),np.median(luminance)])
    return np.asarray(results)


def light_ground(ground,albedo,samples,dir):
    scene = bpy.context.scene
    sky = scene.world.node_tree.nodes["Background"].inputs["Strength"]
    sun = bpy.data.lights["Morning sun"]
    weights = np.array([.2126,.7152,.0722])
    probe = bake([ground],"exposure_probe",dir,(512,1024),64)
    ratios = lighting_measurement(probe,albedo,samples)
    lit,shade = ratios[:,3]
    print("Initial linear RGB ratios",ratios,flush=True)
    # 阴影比原来（.62）深一点：设计图的树荫、房檐下的影子更重，明暗对比更足
    if max(abs(ratios[0]-1))>.045 or abs(shade-.55)>.025:
        # The fully covered patch receives only sky and bounced light.
        # An open Lambertian patch receives the sky's cosine-weighted mean.
        sky_open = sky.default_value*np.dot(scene.world.node_tree.nodes["Background"].inputs["Color"].default_value[:3],weights)
        # The quarter-resolution exposure probe includes a little penumbra
        # in its fully covered samples. The final-resolution umbra is darker.
        factor = .56/shade
        sky.default_value *= factor
        # The warm key and cool sky converge at slightly different RGB
        # levels. Centre the three daylight channels inside the ±5% interval.
        sun.energy *= (1.030-sky_open*factor)/(lit-sky_open)
    bpy.data.images.remove(probe)
    result = bake([ground],"meadow_ground",dir,SIZE,128)
    final = lighting_measurement(result,albedo,samples)
    print("Final linear RGB ratios",final,"strengths",sun.energy,sky.default_value,flush=True)
    return result,final


def comparison(cows,output):
    design = ROOT/"art/approved/design/ingame_a.jpg"
    subprocess.run(["ffmpeg","-v","error","-y","-i",str(design),"-i",str(cows),
                    "-filter_complex","[1:v]scale=-2:1536:flags=lanczos,setsar=1[r];[0:v][r]hstack",
                    "-frames:v","1",str(output)],check=True)


def detail_renders(scene,out,name):
    r = scene.render
    r.resolution_x,r.resolution_y = 2160,4680
    r.use_border = r.use_crop_to_border = True
    for suffix,(x0,x1,y0,y1) in [("house",(.55,1,.73,1)),("left",(0,.59,.73,1))]:
        r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y = x0,x1,y0,y1
        render(out/(name+"_detail_"+suffix+".png"))
    r.use_border = r.use_crop_to_border = False
    r.resolution_x,r.resolution_y = 1080,2340


def write_notes(path,glb,scene,level,ratios,samples):
    with glb.open("rb") as f:
        f.seek(12)
        n,_ = struct.unpack("<II",f.read(8))
        doc = json.loads(f.read(n))
        binary = f.tell()+8
        maps = []
        for img in doc["images"]:
            view = doc["bufferViews"][img["bufferView"]]
            f.seek(binary+view.get("byteOffset",0))
            jpg = f.read(view["byteLength"])
            i = 2
            while jpg[i+1] not in (0xc0,0xc1,0xc2):
                i += 2+int.from_bytes(jpg[i+2:i+4],"big")
            h,w = struct.unpack(">HH",jpg[i+5:i+9])
            maps.append((img["name"],w,h,len(jpg)))
    triangles = sum(doc["accessors"][p["indices"]]["count"]//3 for mesh in doc["meshes"] for p in mesh["primitives"])
    tri_house = sum(doc["accessors"][p["indices"]]["count"]//3 for node in doc["nodes"]
                    if node["name"] in ("farmhouse","door_left","door_right")
                    for p in doc["meshes"][node["mesh"]]["primitives"])
    total = sum(n for _,_,_,n in maps)
    sky = scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value
    rows = ["# 12 × 19 牧场","",
            f"静态 GLB 共 {triangles:,} 个三角面，其中农舍与两扇门占 {tri_house:,} 个。"
            f"文件大小 {glb.stat().st_size:,} 字节。","",
            "| JPEG（质量 92） | 尺寸 | 内嵌字节数 |","| --- | --- | ---: |",
            *(f"| {image} | {w} × {h} | {n:,} |" for image,w,h,n in maps),"",
            f"贴图合计 {total:,} 字节（{total/1e6:.2f} MB）。三张漫反射贴图都含直射、间接光和底色，"
            "导出材质使用 KHR_materials_unlit。","",
            "## 光照测量","",
            f"太阳强度 {bpy.data.lights['Morning sun'].energy:.3f}，天空强度 {sky:.3f}。"
            "表中数值是 JPEG 解码至线性 RGB 后，相对于同一位置草甸底色的中位比值。"
            "阴影采样点的整片日轮被遮挡，正上方无遮挡。","",
            "| 采样 | 点数 | R | G | B | 相对亮度 |","| --- | ---: | ---: | ---: | ---: | ---: |",
            *(f"| {name} | {len(uv)} | {row[0]:.3f} | {row[1]:.3f} | {row[2]:.3f} | {row[3]:.3f} |"
              for name,uv,row in zip(("日照草甸","全阴草甸"),samples,ratios)),"",
            "## 游戏挂点","","坐标为世界位置。门扇绕农舍局部竖轴旋转，初始左 −100°、右 +100°，"
            "闭门时左加 100°、右减 100°。植被绕各自地面基点摆动。","",
            "| 节点 | Blender (X, Y, Z) | glTF / Cocos (X, Y, Z) |","| --- | --- | --- |"]
    names = ["farmhouse","door","path_start","door_left","door_right"]+sorted(
        n["name"] for n in doc["nodes"] if n["name"].startswith("sway_"))
    for name in names:
        x,y,z = bpy.data.objects[name].matrix_world.translation
        rows.append(f"| `{name}` | ({x:.3f}, {y:.3f}, {z:.3f}) | ({x:.3f}, {z:.3f}, {-y:.3f}) |")
    rows += ["",f"两张全景均为游戏相机的 1080 × 2340 出图，带牛图读取第 2 关的 {len(level['units'])} 头牛。"
             "两张细节图直接从 2160 × 4680 游戏相机裁切。","",
             "运行 `tools/models/build_all.sh` 可重建，使用 Blender 5.2 与 FFmpeg。",""]
    path.write_text("\n".join(rows),encoding="utf-8")
    print(f"{triangles} triangles ({tri_house} farmhouse), {total} JPEG bytes",flush=True)


def build(w,h):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = daylight_camera(w,h)
    objects,fences = layout_for(w,h)
    name = f"meadow_{w}x{h}"
    out = ROOT/"art/approved/scenes"
    glb = ROOT/"client/assets/resources/scenes3d"/(name+".glb")
    out.mkdir(parents=True,exist_ok=True)
    glb.parent.mkdir(parents=True,exist_ok=True)
    with TemporaryDirectory(prefix="animalout_meadow_") as scratch:
        directory = Path(scratch)
        image,pixels = paint(w,h,objects,fences,directory)
        ground = ground_mesh(w,h,image)
        props,house_meshes,marker = scenery(w,h,objects,fences)
        samples = light_samples(w,h)
        ground_map,ratios = light_ground(ground,pixels,samples,directory)
        house_map = bake(house_meshes,"meadow_farmhouse",directory,(1024,2048),256)
        prop_map = bake(props,"meadow_scenery",directory,(2048,2048),256)
        apply_unlit([ground],ground_map)
        ground.data.uv_layers.remove(ground.data.uv_layers["PaintUV"])
        apply_unlit(house_meshes,house_map)
        apply_unlit(props,prop_map)
        house = house_meshes[0]
        root = empty(name)
        for obj in [ground,*props,house,marker]:
            obj.parent = root
        select([root,ground,*props,house,*house.children,marker])
        bpy.ops.export_scene.gltf(filepath=str(glb),export_format="GLB",use_selection=True,
                                  export_image_format="JPEG",export_image_quality=92,
                                  export_animations=False,export_cameras=False,export_lights=False)
        scene.cycles.samples = 8
        scene.cycles.use_denoising = False
        bare = out/(name+".png")
        render(bare)
        detail_renders(scene,out,name)
        level = json.loads((ROOT/"client/assets/resources/config/levels/level_0002.json").read_text())
        if (w,h)==(level["w"],level["h"]):
            scene.cycles.samples = 64
            scene.cycles.use_denoising = True
            cows = out/(name+"_cows.png")
            herd_render(scene,level,MODELS,bare,cows,ground,[*props,*house_meshes])
            comparison(cows,out/(name+"_vs_design.png"))
            write_notes(out/"README.md",glb,scene,level,ratios,samples)


def level_of_size(w,h):
    for path in sorted((ROOT/"client/assets/resources/config/levels").glob("level_*.json")):
        level = json.loads(path.read_text())
        if (level["w"],level["h"])==(w,h):
            return level
    return None


def place_cows(scene,level):
    """把这一关的牛按游戏里的样子摆上（缩放和 world3d.ts 的 COW_SCALE 一样：宽 .70、长 .86（小牛 .80）、高 .80）"""
    groups = {}
    for x,y,direction,kind,skin in level["units"]:
        name = "calf" if kind==1 else ("cow_holstein","cow_black","cow_brown")[skin]
        if name not in groups:
            groups[name] = cow_collection(name,MODELS)
        length = 1 if kind==1 else 2
        cw,ch = (length,1) if direction%2 else (1,length)
        cow = bpy.data.objects.new(name,None)
        scene.collection.objects.link(cow)
        cow.instance_type = "COLLECTION"
        cow.instance_collection = groups[name]
        cow.location = (x+cw/2,-y-ch/2,.03)
        cow.rotation_euler.z = radians(-90*direction)
        cow.scale = (.70,.80 if kind==1 else .86,.80)


def preview(w,h,out,percent):
    """调构图用：不烘焙、不导出，直接从游戏相机用 Cycles 出一张带牛的图（几十秒）。
    光照用上次烘焙校准出来的强度（art/approved/scenes/README.md），和烘焙后的样子一致。"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = daylight_camera(w,h)
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = .872
    bpy.data.lights["Morning sun"].energy = 1.233
    objects,fences = layout_for(w,h)
    out.mkdir(parents=True,exist_ok=True)
    with TemporaryDirectory(prefix="animalout_preview_") as scratch:
        image,_ = paint(w,h,objects,fences,Path(scratch))
        ground_mesh(w,h,image)
        scenery(w,h,objects,fences)
        level = level_of_size(w,h)
        if level:
            place_cows(scene,level)
        scene.cycles.samples = 48
        scene.cycles.use_denoising = True
        scene.render.resolution_percentage = percent
        render(out/f"preview_{w}x{h}.png")


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--width",type=int,default=12)
    parser.add_argument("--height",type=int,default=19)
    parser.add_argument("--preview",type=Path,help="只出预览图到这个目录（不烘焙、不导出）")
    parser.add_argument("--percent",type=int,default=50)
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    if args.preview:
        preview(args.width,args.height,args.preview,args.percent)
    else:
        build(args.width,args.height)
