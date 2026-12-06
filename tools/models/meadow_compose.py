"""别的尺寸的场地景：把 12 x 19 定好的摆法（meadow_layout.LAYOUT_12x19）按屏幕对过去。

游戏相机按宽度取景（两边各留 4%），各尺寸的环道在屏幕上几乎落在同一个地方，所以 12 x 19 的构图在屏幕上照搬：
- 顶上一带：跟着环道上沿走；
- 两侧：按环道上下沿之间的比例摆，再往里推到树冠刚好盖住环道最外 0.2；
- 下边：环道和道具键之间的（水塘、篱笆、草垛、前排灌木）跟着环道下沿走；键后面的树按 12 x 19 的树顶高度重新算深浅；
  键下面露出来那一排照屏幕原位；
- 东西的大小按一格在屏幕上的大小缩放，屏幕上看起来和 12 x 19 一样大；
- 农舍、门口、小路按 entrance(w) 定（跟着环道右上角），不缩放，牛要进得去。
摆完用 meadow_check 的办法量一遍，顶上一带有盖住环道的往上挪。
"""
from math import radians

import numpy as np

from game_camera import ROAD, cell_px, lean, projector, unprojector
from meadow_check import BUTTONS, OVERHANG, _points, _rotation
from meadow_layout import FENCES_12x19, HAY_12x19, LAYOUT_12x19

W0, H0 = 12, 19
BUTTON_TOP = BUTTONS[0][1]


def _screen_box(P, w, h, name, x, y, s, z=0):
    pts = _points(name)
    if not len(pts):
        pts = np.array([[0, 0, 0]])
    if name.split("_")[0] in ("tree", "pine"):
        (ux, uy), angle = lean(w, h, x, y)
        pts = pts @ _rotation((-uy, ux), radians(angle)).T
    pts = pts * s + np.array([x, y, z])
    scr = np.array([P(p) for p in pts])
    return scr


class Transfer:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.src, self.dst, self.ground = projector(W0, H0), projector(w, h), unprojector(w, h)
        self.k = cell_px(W0, H0) / cell_px(w, h)
        self.rt0, self.rb0 = self.src((W0 / 2, ROAD, 0))[1], self.src((W0 / 2, -H0 - ROAD, 0))[1]
        self.rt, self.rb = self.dst((w / 2, ROAD, 0))[1], self.dst((w / 2, -h - ROAD, 0))[1]

    def kind(self, name, x, y):
        if y > ROAD:
            return "top"
        if x < -ROAD or x > W0 + ROAD:
            return "side" if y >= -H0 - ROAD else "bottom"
        return "bottom"

    def move(self, x, y, kind):
        sx, sy = self.src((x, y, 0))
        if kind == "top":
            sy += self.rt - self.rt0
        elif kind == "side":
            sy = self.rt + (sy - self.rt0) * (self.rb - self.rt) / (self.rb0 - self.rt0)
        elif kind == "front":
            sy += self.rb - self.rb0
        return self.ground(sx, sy)

    # 两侧：往里推到树冠刚好盖住环道最外 OVERHANG（屏幕上量）
    def fit_side(self, name, y, s, side):
        w, h, P = self.w, self.h, self.dst
        edge = -ROAD + OVERHANG if side < 0 else w + ROAD - OVERHANG

        def bad(x):
            ex = P((edge, np.clip(y, -h - ROAD, ROAD), 0))[0]
            for sx, sy in _screen_box(P, w, h, name, x, y, s):
                if self.rt < sy < self.rb and ((side < 0 and sx > ex + 2) or (side > 0 and sx < ex - 2)):
                    return True
            return False
        lo, hi = (-8.0, -.5) if side < 0 else (w + .5, w + 8.0)
        for _ in range(28):
            m = (lo + hi) / 2
            if bad(m) == (side < 0):
                hi = m
            else:
                lo = m
        return (lo - .02) if side < 0 else (hi + .02)

    # 键后面的树：深浅定到树顶落在 top（屏幕 y）
    def solve_depth(self, name, x, s, top):
        lo, hi = -self.h - 25.0, -self.h - ROAD
        for _ in range(36):
            m = (lo + hi) / 2
            if _screen_box(self.dst, self.w, self.h, name, x, m, s)[:, 1].min() < top:
                hi = m
            else:
                lo = m
        return (lo + hi) / 2


def compose(w, h, rng):
    t = Transfer(w, h)
    k = t.k
    objects = []
    for name, x, y, s in LAYOUT_12x19:
        kind = t.kind(name, x, y)
        family = name.split("_")[0]
        if kind == "bottom":
            base_sy = t.src((x, y, 0))[1]
            if family in ("tree", "pine"):
                top = _screen_box(t.src, W0, H0, name, x, y, s)[:, 1].min()
                gx, _ = t.ground(t.src((x, y, 0))[0], BUTTON_TOP + 40)
                gy = t.solve_depth(name, gx, s * k, top)
                objects.append((name, gx, gy, 0, s * k, rng.uniform(0, 360)))
                continue
            kind = "front" if base_sy < BUTTON_TOP else "fixed"
        gx, gy = t.move(x, y, kind)
        if kind == "side":
            gx = t.fit_side(name, gy, s * k, -1 if x < 0 else 1)
        objects.append((name, gx, gy, 0, s * k, rng.uniform(0, 360)))
    for x, y, z, s in HAY_12x19:
        gx, gy = t.move(x, y, "top" if y > ROAD else "front")
        objects.append(("hay_round", gx, gy, z * k, s * k, 0))
    objects += [("milk_can", w - 1.37, 3.13, 0, 1, 0), ("milk_can", w - 1.64, 3.33, 0, 1, 0)]
    fences = []
    for a, b, n in FENCES_12x19:
        kind = t.kind("fence", *a)
        if kind == "bottom":
            kind = "front"
        pa, pb = t.move(*a, kind), t.move(*b, kind)
        if kind == "side":
            x = -ROAD - .27 * k if a[0] < 0 else w + ROAD + .27 * k
            pa, pb = (x, pa[1]), (x, pb[1])
        fences.append((pa, pb, n, k))
    _clear_house(t, objects)
    _clear_top(t, objects)
    return objects, fences


# 各东西占地的半径（s = 1 时，farm_props 的尺寸）
RADIUS = {"tree": 1.24, "pine": .95, "bush": .7, "hay": .6, "rock": .35, "milk": .2}


def _clear_house(t, objects):
    """农舍（按这一尺寸的大小）和门口小路上不能有东西：压到的往左挪开"""
    from meadow_layout import FRONT, entrance, house_origin, house_scale
    w, h = t.w, t.h
    hx, hy = house_origin(w, h)
    hs = house_scale(w, h)
    a, b = (np.array(p) for p in entrance(w))

    def hit(name, x, y, s):
        r = RADIUS.get(name.split("_")[0], .5) * s
        dx, dy = x - hx, y - hy
        side = abs(-FRONT[1] * dx + FRONT[0] * dy)
        front = abs(FRONT[0] * dx + FRONT[1] * dy)
        if side < 2.58 * hs + r and front < 2.15 * hs + r:
            return True
        p = np.array([x, y])
        q = a + np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1) * (b - a)
        return np.linalg.norm(p - q) < .65 + r
    for i, (name, x, y, z, s, r) in enumerate(objects):
        if name == "milk_can" or y <= ROAD - 1:
            continue
        while hit(name, x, y, s):
            x -= .1
        objects[i] = (name, x, y, z, s, r)


def _clear_top(t, objects):
    """顶上一带按屏幕对过去以后，有树冠盖到环道上沿的，往上挪到不盖为止"""
    for i, (name, x, y, z, s, r) in enumerate(objects):
        if y <= ROAD or not (-ROAD - 3 < x < t.w + ROAD + 3) or name == "milk_can":
            continue
        for _ in range(40):
            if _screen_box(t.dst, t.w, t.h, name, x, y, s, z)[:, 1].max() <= t.rt - 6:
                break
            y += .1
        objects[i] = (name, x, y, z, s, r)

