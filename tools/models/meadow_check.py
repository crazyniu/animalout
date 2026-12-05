"""调整景的摆法用（Linux 上就能跑，不用 Blender）：把 meadow_layout 里每棵树、灌木、草垛按游戏相机
投到测试机屏幕（1080 x 2340）上，查有没有盖住环道，再把轮廓和界面按钮的框画出来。

    python3 tools/models/meadow_check.py                     # 只查
    python3 tools/models/meadow_check.py --over 预览.png 出图.jpg   # 轮廓叠在一张 Blender 预览上

树和松树按 game_camera.lean 仰过去（和 scene_meadow 出图时一样）。轮廓按模型的几个球、几层近似。
"""
import argparse
import sys
from math import cos, pi, radians, sin
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from game_camera import ROAD, lean, projector  # noqa: E402
from meadow_layout import layout_for  # noqa: E402

# 界面挡住的地方（测试机像素）：顶栏、底下三个道具键
HUD = [(0, 0, 1080, 245)]
BUTTONS = [(70, 1930, 360, 2200), (395, 1930, 685, 2200), (720, 1930, 1010, 2200)]
# 两侧树冠最多盖住环道外沿这么多（牛跑在中线两边 0.45 以内）
OVERHANG = .2


def _balls(name):
    """模型上的几个球 (x, y, z, r)，farm_props 里的数"""
    if name.startswith("tree_round"):
        if name.endswith("b"):
            return [(0, 0, 1.40, .79), (-.14, .035, 2.21, .70), (.07, -.04, 2.95, .61)]
        balls = [(0, 0, 1.75, .85)] + [(.60 * cos(.29 + j * pi / 2), .60 * sin(.29 + j * pi / 2), z, r)
                                        for j, (r, z) in enumerate([(.64, 1.58), (.55, 1.90), (.62, 1.45), (.60, 1.74)])]
        balls += [(-.32, -.06, 2.35, .5), (.32, .12, 2.35, .5)]
        if name.endswith("c"):
            balls = [(x * .75, y * .75, z * .75, r * .75) for x, y, z, r in balls]
        return balls
    if name.startswith("bush"):
        return [(0, .02, .39, .40), (-.36, -.11, .26, .31), (.34, .03, .27, .33), (.05, -.28, .23, .30)]
    if name.startswith("hay"):
        return [(0, 0, .55, .55)]
    if name.startswith("rock"):
        return [(0, 0, .2, .35)]
    if name.startswith("milk"):
        return [(0, 0, .3, .2)]
    return []


def _points(name):
    """轮廓采样点（模型坐标，s = 1）"""
    pts = []
    if name.startswith("pine"):
        tiers = [(.95, .75, .40), (.78, .68, .90), (.60, .60, 1.35), (.40, .55, 1.75)]
        if name.endswith("b"):
            tiers = [(r * .85, h, z) for r, h, z in [(.95, .81, .40), (.80, .77, .93), (.65, .70, 1.43),
                                                      (.51, .65, 1.90), (.35, .57, 2.33)]]
        for r, h, z in tiers:
            pts += [(r * cos(a), r * sin(a), z + .07) for a in np.linspace(0, 2 * pi, 24, endpoint=False)]
            pts.append((0, 0, z + h))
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
    for name, x, y, z, s, _ in objects:
        pts = _points(name)
        if not len(pts):
            continue
        if name.split("_")[0] in ("tree", "pine"):
            (ux, uy), angle = lean(w, h, x, y)
            pts = pts @ _rotation((-uy, ux), radians(angle)).T
        pts = pts * s + np.array([x, y, z])
        out.append((name, x, y, np.array([project(p) for p in pts])))
    return out


def check(w, h):
    project = projector(w, h)
    road_bottom = project((w / 2, -h - ROAD, 0))[1]
    road_top = project((w / 2, ROAD, 0))[1]
    problems = []
    for name, x, y, scr in outlines(w, h):
        top, bottom = scr[:, 1].min(), scr[:, 1].max()
        left, right = scr[:, 0].min(), scr[:, 0].max()
        tag = f"{name:15s} ({x:6.2f},{y:7.2f})  屏幕 x {left:5.0f}..{right:5.0f}  y {top:5.0f}..{bottom:5.0f}"
        if y < -h - ROAD and top < road_bottom + 6:
            problems.append(f"盖住下边环道 {road_bottom + 6 - top:4.0f}px  {tag}")
        if 0 < y < ROAD + 4 and bottom > road_top - 6 and -ROAD < x < w + ROAD:
            problems.append(f"盖住上边环道 {bottom - road_top + 6:4.0f}px  {tag}")
        for side in (-1, 1):
            if (side < 0 and x < -ROAD) or (side > 0 and x > w + ROAD):
                edge_x = -ROAD + OVERHANG if side < 0 else w + ROAD - OVERHANG
                for sx, sy in scr:
                    gy = np.clip(y, -h - ROAD, ROAD)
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
