import json
from pathlib import Path
import struct
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from catalog import ART, ASSETS, MODELS


def export(name, builder):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = builder(name)
    bpy.context.view_layer.update()
    children = list(root.children_recursive)
    coords = [obj.matrix_world @ vertex.co for obj in [root,*children] if obj.type == "MESH"
              for vertex in obj.data.vertices]
    low = Vector([min(v[i] for v in coords) for i in range(3)])
    high = Vector([max(v[i] for v in coords) for i in range(3)])
    extent = high-low
    shift = Vector((-(low.x+high.x)/2,-(low.y+high.y)/2,-low.z))
    if name == "farmhouse":
        shift = Vector((0,0,0))
    if root.type == "MESH":
        root.data.transform(Matrix.Translation(shift))
    for child in root.children:
        child.location += shift
    glb = MODELS/(name+".glb")
    bpy.ops.export_scene.gltf(filepath=str(glb),export_format="GLB",export_cameras=False,
                              export_lights=False,export_texcoords=False,export_animations=False)
    with glb.open("rb") as stream:
        stream.seek(12)
        json_length, _ = struct.unpack("<II",stream.read(8))
        doc = json.loads(stream.read(json_length))
    triangles = sum(doc["accessors"][p["indices"]]["count"]//3 for m in doc["meshes"] for p in m["primitives"])
    nodes = root.name
    if children:
        nodes += " → " + "、".join(sorted(o.name for o in children))
    direction = "头朝 +Y" if root.name=="cow" else "门朝 −Y" if name=="farmhouse" else (
        "横杆沿 X" if name=="fence_2m" else "光束向下" if name=="ufo" else "—")
    print(f"{name}: {triangles} tris, {extent[0]:.2f} × {extent[1]:.2f} × {extent[2]:.2f}",flush=True)
    return f"| {name} | {triangles} | {extent[0]:.2f} × {extent[1]:.2f} | {extent[2]:.2f} | {direction} | {nodes} |"


MODELS.mkdir(parents=True,exist_ok=True)
ART.mkdir(parents=True,exist_ok=True)
if "--scenery-only" in sys.argv:
    for name, builder in ASSETS.items():
        if name not in {"cow_holstein", "cow_black", "cow_brown", "calf", "ufo"}:
            export(name, builder)
    sys.exit(0)
rows = [export(name, builder) for name,builder in ASSETS.items()]
(ART/"README.md").write_text(
    "# Animal Out 模型\n\n"
    "1 Blender 单位为 1 格，表内占地和高度按实际网格外接尺寸计算。"
    "原点在地面、占格中心。GLB 使用 glTF 默认 Y 向上，牛在 Cocos 局部坐标中朝 −Z，农舍入口朝 +Z。\n\n"
    "| 资源 | GLB 三角面 | 占地 X × Y | 高度 Z | Blender 朝向 | 节点 |\n"
    "| --- | ---: | --- | ---: | --- | --- |\n" + "\n".join(rows) +
    "\n\n牛的头部原点在颈部，尾巴原点在尾根。农舍的 `door` 在门槛中点，"
    "开口宽 1.55 格。飞碟的 `beam` 可独立显隐，锥底接地。\n\n"
    "用 Blender 5.2 运行 `tools/models/build_all.sh` 重建 GLB、单件预览、总览和样景。"
    "可用环境变量 `BLENDER_BIN` 指定可执行文件。"
    "样景按美术需求放置 12 × 15 格和 55 头牛，使用导出的 GLB 实例。\n",
    encoding="utf-8")
