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
    if name in {"farmhouse", "mascot_cow"}:
        shift = Vector((0,0,0))
    if root.type == "MESH":
        root.data.transform(Matrix.Translation(shift))
    for child in root.children:
        child.location += shift
    glb = MODELS/(name+".glb")
    bpy.ops.export_scene.gltf(filepath=str(glb),export_format="GLB",export_cameras=False,
                              export_lights=False,export_texcoords=root.name in {"cow","mascot","horse","bull"},export_animations=False)
    with glb.open("rb") as stream:
        stream.seek(12)
        json_length, _ = struct.unpack("<II",stream.read(8))
        doc = json.loads(stream.read(json_length))
    triangles = sum(doc["accessors"][p["indices"]]["count"]//3 for m in doc["meshes"] for p in m["primitives"])
    nodes = root.name
    if children:
        nodes += " → " + "、".join(sorted(o.name for o in children))
    direction = "头朝 +Y" if root.name in {"cow","horse","bull"} else "门朝 −Y" if name=="farmhouse" else (
        "横杆沿 X" if name=="fence_2m" else "光束向下" if name=="ufo" else "—")
    if name == "mascot_cow":
        direction = "脸朝 −Y"
        nodes = "mascot → body<br>body → head、leg_fl、leg_fr、leg_bl、leg_br、tail<br>head → ear_l、ear_r、eyes_happy、eyes_open、mouth"
    print(f"{name}: {triangles} tris, {extent[0]:.2f} × {extent[1]:.2f} × {extent[2]:.2f}",flush=True)
    return f"| {name} | {triangles} | {glb.stat().st_size:,} | {extent[0]:.2f} × {extent[1]:.2f} | {extent[2]:.2f} | {direction} | {nodes} |"


MODELS.mkdir(parents=True,exist_ok=True)
ART.mkdir(parents=True,exist_ok=True)
if "--mascot-only" in sys.argv:
    print(export("mascot_cow", ASSETS["mascot_cow"]))
    sys.exit(0)
if "--scenery-only" in sys.argv:
    for name, builder in ASSETS.items():
        if name not in {"cow_holstein", "cow_black", "cow_brown", "calf", "horse", "bull", "mascot_cow", "ufo"}:
            export(name, builder)
    sys.exit(0)
if "--" in sys.argv and (names := sys.argv[sys.argv.index("--")+1:]):
    for name in names:
        print(export(name, ASSETS[name]))
    sys.exit(0)
rows = [export(name, builder) for name,builder in ASSETS.items()]
(ART/"README.md").write_text(
    "# Animal Out 模型\n\n"
    "1 Blender 单位为 1 格，表内占地和高度按实际网格外接尺寸计算。"
    "原点在地面、占格中心。GLB 使用 glTF 默认 Y 向上，局内牛在 Cocos 局部坐标中朝 −Z，吉祥物和牛棚入口朝 +Z。\n\n"
    "| 资源 | GLB 三角面 | GLB 字节 | 占地 X × Y | 高度 Z | Blender 朝向 | 节点 |\n"
    "| --- | ---: | ---: | --- | ---: | --- | --- |\n" + "\n".join(rows) +
    "\n\n牛的头部原点在颈部，尾巴原点在尾根。牛棚的 `door` 在门槛中点，"
    "开口宽 1.55 格，`path_start` 在门外小路起点。飞碟的 `beam` 可独立显隐，锥底接地。\n\n"
    "吉祥物用 `mascot` 做整体跳跃和转圈，用 `body` 做呼吸。"
    "`leg_fl/fr/bl/br` 在腿根绕局部 X 轴摆动，l/r 按牛自身左右。"
    "`ear_l/r` 在耳根扇动。默认显示 `eyes_happy`，`eyes_open` 的初始缩放为零。"
    "切换到睁眼时将其缩放设为 (1, 1, 1)，同时隐藏笑眼。"
    "单独导出此模型时，在导出命令末尾加 `-- --mascot-only`。"
    "`tools/models/mascot_previews.py` 从 GLB 渲染[动作图](previews/mascot_poses.png)和[设计对照](previews/mascot_vs_design.png)。\n\n"
    "单件由 Blender 5.2 运行 `tools/models/export_models.py` 导出。三种整景分别用 `scene_meadow.py` 的 `--width` 和 `--height` 生成。\n\n"
    "茅草牛棚预览：[单件](previews/barn_thatch.png) · [游戏相机](previews/barn_thatch_game.png) · "
    "[开门与关门](previews/barn_thatch_doors.png)。\n\n"
    "圆树 A 保留素冠，B 开白花，C 结红苹果。浆果灌木、蘑菇丛、草簇、向日葵、木水槽和树桩为独立模型。见[植被与道具改前改后](previews/foliage_before_after.png)和[12 × 19 整景预览](previews/foliage_meadow_12x19.png)。\n\n"
    "早期牛群、农舍与牧场的设计对照见[模型打磨报告](model-polish.md)。\n",
    encoding="utf-8")
