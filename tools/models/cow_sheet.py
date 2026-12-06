"""调牛的样子用：四种牛（白底黑花、黑牛、棕牛、小牛）各朝四个方向，摆在场地格子上，
从游戏里那台相机的角度（game_camera）出一张图，再按游戏里的大小缩一张，看小了还认不认得出。

    blender -b --factory-startup --python-exit-code 1 -P tools/models/cow_sheet.py -- --out DIR

朝向和游戏一样：0 朝上（背对镜头）、1 朝右、2 朝下（脸朝镜头）、3 朝左。
"""
import argparse
from math import radians
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cattle import make_cow  # noqa: E402
from geometry import PALETTE, Mesh  # noqa: E402
from meadow_bake import daylight_camera  # noqa: E402
from studio import render  # noqa: E402

KINDS = ("cow_holstein", "cow_black", "cow_brown", "calf")
SIZE = 8


def board():
    PALETTE["tile_a"], PALETTE["tile_b"] = "86C23A", "92CA44"
    m = Mesh()
    for i in range(SIZE):
        for j in range(SIZE):
            m.add([(i, -j, 0), (i + 1, -j, 0), (i + 1, -j - 1, 0), (i, -j - 1, 0)], [(3, 2, 1, 0)],
                  "tile_a" if (i + j) % 2 == 0 else "tile_b")
    m.add([(-30, 30, -.002), (30, 30, -.002), (30, -30, -.002), (-30, -30, -.002)], [(3, 2, 1, 0)], "tile_b")
    m.finish("Paddock")


def herd():
    for row, kind in enumerate(KINDS):
        for col in range(4):
            cow = make_cow(kind)
            cow.location = (2 * col + 1, -(2 * row + 1), .03)
            cow.rotation_euler.z = radians(-90 * col)
            cow.scale = (.70, .86, .80)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = daylight_camera(SIZE, SIZE)
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = .872
    bpy.data.lights["Morning sun"].energy = 1.233
    board()
    herd()
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    args.out.mkdir(parents=True, exist_ok=True)
    render(args.out / "cows.png")
