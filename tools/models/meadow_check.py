"""调整景的摆法用（Linux 上就能跑，不用 Blender）：把 meadow_layout 里每棵树、灌木、草垛按游戏相机
投到测试机屏幕（1080 x 2340）上，查有没有盖住环道，再把轮廓和界面按钮的框画出来。

    python3 tools/models/meadow_check.py                     # 只查
    python3 tools/models/meadow_check.py --over 预览.png 出图.jpg   # 轮廓叠在一张 Blender 预览上

树和松树按 game_camera.lean 仰过去（和 scene_meadow 出图时一样）。轮廓按模型的几个球、几层近似。
"""
import argparse
import sys
from functools import lru_cache
from math import cos, pi, radians, sin
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from foliage import crown_rings, leaf_sprays, ornaments, pine_rings, pine_tiers
from game_camera import LEAN_MAX, EDGE, lean, projector  # noqa: E402
from meadow_layout import layout_for  # noqa: E402

# 界面挡住的地方（测试机像素）：顶栏、底下三个道具键
HUD = [(0, 0, 1080, 245)]
BUTTONS = [(70, 1930, 360, 2200), (395, 1930, 685, 2200), (720, 1930, 1010, 2200)]
# 两侧树冠最多盖住环道外沿这么多（牛跑在中线两边 0.45 以内）
OVERHANG = .2


def _balls(name):
    """模型上的几个球 (x, y, z, r)，farm_props 里的数"""
    if name.startswith("hay"):
        return [(0, 0, .55, .55)]
    if name.startswith("rock"):
        return [(0, 0, .2, .35)]
    if name.startswith("milk"):
        return [(0, 0, .3, .2)]
    if name == "sunflowers":
        return [(0, 0, .65, .3)]
    if name in ("mushrooms", "grass_tuft", "stump", "trough"):
        return [(0, 0, .25, .4)]
    return []


@lru_cache(maxsize=256)
def _points(name,yaw=None):
    """轮廓采样点（模型坐标，s = 1）"""
    pts = []
    if name.startswith(("tree_round","bush")):
        rings = []
        for layers,base,tip,_ in crown_rings(name):
            rings.extend(layers)
            rings.append([base])
            rings.append([tip])
        rings.extend(verts for verts,_ in leaf_sprays(name))
        angles = np.arange(24)*2*pi/24
        for p,normal,r in ornaments(name):
            p,normal = np.array(p),np.array(normal)
            if name in ("tree_round_b","bush_flowering"):
                side = np.array((-normal[1],normal[0],0))
                side /= np.linalg.norm(side)
                up = np.cross(normal,side)
                for z in (-.08,.47):
                    rings.append([p+r*(side*cos(a)+up*sin(a)+normal*z) for a in angles])
            else:
                x,y,z = p+normal*r*.25
                for t in np.linspace(-pi/2,pi/2,7):
                    rings.append([(x+r*cos(a)*cos(t),y+r*sin(a)*cos(t),z+r*sin(t)) for a in angles])
                if name=="tree_round_c":
                    rings.append([(x+.033,y,z+1.25*r)])
        if yaw is None:
            # Transfer reserves all rotations, including both ends of a wavy ring.
            for ring in rings:
                ring = np.asarray(ring)
                radius = np.hypot(ring[:,0],ring[:,1]).max()
                for height in {min(ring[:,2]),max(ring[:,2])}:
                    pts.extend((radius*cos(a),radius*sin(a),height) for a in angles)
            return np.array(pts)
        points = np.concatenate(rings)
        a = radians(yaw)
        return points @ np.array([[cos(a),sin(a),0],[-sin(a),cos(a),0],[0,0,1]])
    if name.startswith("pine"):
        angles = np.arange(24)*2*pi/24
        for tier,(r,h,z) in enumerate(pine_tiers(name)):
            rings = pine_rings(tier,r,h,z)
            if yaw is None:
                # The composer has no yaw or lean angle yet. Enclose both the
                # highest and lowest possible rim, including the trunk's sink.
                for ring in rings:
                    radius = max(np.hypot(x,y) for x,y,_ in ring)
                    heights = [v[2] for v in ring]
                    low = min(heights)-.25*sin(radians(LEAN_MAX))
                    for height in (low,max(heights)):
                        pts.extend((radius*cos(a),radius*sin(a),height) for a in angles)
                pts.append((.07*r,0,z+h))
            else:
                a = radians(yaw)
                raw = [v for ring in rings for v in ring]+[(.07*r,0,z+h)]
                pts.extend((x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),pz) for x,y,pz in raw)
        return np.array(pts)
    for x, y, z, r in _balls(name):
        for a in np.linspace(0, pi, 7):
            for b in np.linspace(0, 2 * pi, 16, endpoint=False):
                pts.append((x + r * sin(a) * cos(b), y + r * sin(a) * sin(b), z + r * cos(a)))
    return np.array(pts)


def _rotation(axis, angle):
    k = np.array([*axis, 0.0])
    k /= np.linalg.norm(k)
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + sin(angle) * K + (1 - cos(angle)) * K @ K


def outlines(w, h):
    """[(名字, x, y, 屏幕上的点 N x 2)]"""
    project = projector(w, h)
    objects, _ = layout_for(w, h)
    out = []
    for name, x, y, z, s, yaw in objects:
        pts = _points(name,yaw)
        if not len(pts):
            continue
        if name.split("_")[0] in ("tree", "pine"):
            (ux, uy), angle = lean(w, h, x, y)
            pts = pts @ _rotation((-uy, ux), radians(angle)).T
            z -= .25*s*sin(radians(angle))
        pts = pts * s + np.array([x, y, z])
        out.append((name, x, y, np.array([project(p) for p in pts])))
    return out


def check(w, h):
    project = projector(w, h)
    road_bottom = project((w / 2, -h - EDGE, 0))[1]
    road_top = project((w / 2, EDGE, 0))[1]
    problems = []
    for name, x, y, scr in outlines(w, h):
        top, bottom = scr[:, 1].min(), scr[:, 1].max()
        left, right = scr[:, 0].min(), scr[:, 0].max()
        tag = f"{name:15s} ({x:6.2f},{y:7.2f})  屏幕 x {left:5.0f}..{right:5.0f}  y {top:5.0f}..{bottom:5.0f}"
        if y < -h - EDGE and top < road_bottom + 6:
            problems.append(f"盖住下边环道 {road_bottom + 6 - top:4.0f}px  {tag}")
        if 0 < y < EDGE + 4 and bottom > road_top - 6 and -EDGE < x < w + EDGE:
            problems.append(f"盖住上边环道 {bottom - road_top + 6:4.0f}px  {tag}")
        for side in (-1, 1):
            if (side < 0 and x < -EDGE) or (side > 0 and x > w + EDGE):
                edge_x = -EDGE + OVERHANG if side < 0 else w + EDGE - OVERHANG
                for sx, sy in scr:
                    gy = np.clip(y, -h - EDGE, EDGE)
                    ex = project((edge_x, gy, 0))[0]
                    if (side < 0 and sx > ex + 2 and road_top < sy < road_bottom) or \
                       (side > 0 and sx < ex - 2 and road_top < sy < road_bottom):
                        problems.append(f"盖住侧边环道  {tag}")
                        break
        print(tag)
    return problems


def overlay(w, h, src, dst):
    from PIL import Image, ImageDraw
    im = Image.open(src).convert("RGB").resize((1080, 2340))
    d = ImageDraw.Draw(im)
    for box in BUTTONS:
        d.rounded_rectangle(box, 24, outline=(255, 50, 50), width=4)
    d.rectangle(HUD[0], outline=(255, 50, 50), width=4)
    for name, _, _, scr in outlines(w, h):
        from PIL import ImageDraw as _
        hull = _convex(scr)
        color = {"tree": (255, 255, 0), "pine": (0, 255, 255), "bush": (255, 0, 255)}.get(name.split("_")[0], (255, 255, 255))
        d.line([tuple(p) for p in hull] + [tuple(hull[0])], fill=color, width=3)
    im.save(dst, quality=88)


def _convex(points):
    pts = sorted(map(tuple, points))
    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--width", type=int, default=12)
    parser.add_argument("--height", type=int, default=19)
    parser.add_argument("--over", nargs=2, metavar=("PREVIEW", "OUT"))
    args = parser.parse_args()
    found = check(args.width, args.height)
    print("\n".join(found) if found else "没盖住环道")
    if args.over:
        overlay(args.width, args.height, *args.over)
