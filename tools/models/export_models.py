import json
from pathlib import Path
import struct
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from catalog import ART, ASSETS, MODELS
from mechanic_props import MECHANIC_PROPS, ORIENTATION
from field_objects import FIELD_OBJECTS
from wearables import WEARABLES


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
    if name in {"farmhouse", "mascot_cow", "pen_wood", "pen_hedge", "stake"} or name in MECHANIC_PROPS or name in WEARABLES:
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
    if name.startswith("pen_"):
        nodes = f"{name} → side_n、side_e、side_s、side_w<br>side_s → sign"
    direction = "头朝 +Y" if root.name in {"cow","horse","bull"} else "门朝 −Y" if name=="farmhouse" else (
        "横杆沿 X" if name=="fence_2m" else "光束向下" if name=="ufo" else "—")
    if name in FIELD_OBJECTS:
        direction = {"pen_wood":"牌朝 −Y 斜上，5 × 5 中心地面", "pen_hedge":"牌朝 −Y 斜上，5 × 5 中心地面",
                     "stake":"桩顶朝 +Z，桩底中心", "tractor":"车头朝 +Y，占地中心地面"}[name]
    if name == "mascot_cow":
        direction = "脸朝 −Y"
        nodes = "mascot → body<br>body → head、leg_fl、leg_fr、leg_bl、leg_br、tail<br>head → ear_l、ear_r、eyes_happy、eyes_open、mouth"
    if name in MECHANIC_PROPS:
        direction = ORIENTATION[name]
    if name in WEARABLES:
        direction = "正面朝 +Y，" + ("颈圈中心" if name in {"wear_bell","wear_bandana"}
                                 else "镜片之间" if name == "wear_sunglasses" else "头饰底部中心")
    print(f"{name}: {triangles} tris, {extent[0]:.2f} × {extent[1]:.2f} × {extent[2]:.2f}",flush=True)
    return f"| {name} | {triangles} | {glb.stat().st_size:,} | {extent[0]:.2f} × {extent[1]:.2f} | {extent[2]:.2f} | {direction} | {nodes} |"


MODELS.mkdir(parents=True,exist_ok=True)
ART.mkdir(parents=True,exist_ok=True)
if "--mechanic-only" in sys.argv or "--wear-only" in sys.argv:
    for name, builder in (WEARABLES if "--wear-only" in sys.argv else MECHANIC_PROPS).items():
        print(export(name, builder))
    sys.exit(0)
if "--field-only" in sys.argv:
    for name,builder in FIELD_OBJECTS.items():
        print(export(name,builder))
    sys.exit(0)
if "--mascot-only" in sys.argv:
    print(export("mascot_cow", ASSETS["mascot_cow"]))
    sys.exit(0)
if "--scenery-only" in sys.argv:
    for name, builder in ASSETS.items():
        if name not in {"cow_holstein", "cow_black", "cow_brown", "calf", "horse", "bull", "mascot_cow", "ufo"} and name not in MECHANIC_PROPS and name not in FIELD_OBJECTS and name not in WEARABLES:
            export(name, builder)
    sys.exit(0)
if "--" in sys.argv and (names := sys.argv[sys.argv.index("--")+1:]):
    for name in names:
        print(export(name, ASSETS[name]))
    sys.exit(0)
rows = [export(name, builder) for name,builder in ASSETS.items()]
# Keep authored mounting instructions and preview links alongside the measured rows.
readme = ART/"README.md"
lines = readme.read_text(encoding="utf-8").splitlines(keepends=True)
start = next(i for i, line in enumerate(lines) if line.startswith("| 资源 |")) + 2
end = next(i for i in range(start, len(lines)) if not lines[i].startswith("|"))
lines[start:end] = [row+"\n" for row in rows]
readme.write_text("".join(lines), encoding="utf-8")
