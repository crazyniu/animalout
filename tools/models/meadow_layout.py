"""Authored placement in Blender cells. Border groups follow the paddock size."""
from math import atan2, degrees, hypot, sqrt
from functools import lru_cache
from random import Random


# 农舍：门口 door 和小路起点 path_start 是牛进门的路线（游戏代码按名字读）；房子放大 HOUSE_SCALE 倍，
# 正面朝左下 FRONT，门落在 door 上。所有用到农舍位置的地方都从这里算。
HOUSE_SCALE = 1.25
FRONT = (-.6, -.8)
HOUSE_YAW = -36.87


def entrance(w):
    # 小路从环道中线（格子上沿往上 PAD_M + ROAD / 2）斜着通到棚门口
    from game_camera import PAD_M, ROAD
    return (w-1.40, PAD_M+ROAD/2), (w-.02, 2.515)


def house_scale(w, h):
    """12 x 19 是 HOUSE_SCALE；别的尺寸让农舍在屏幕上和 12 x 19 差不多大（按一格在屏幕上的大小），
    但门洞（每单位缩放约 1.22 宽）至少要让牛（约 0.97 宽）进得去，所以不小于 0.85"""
    if (w, h) == (12, 19):
        return HOUSE_SCALE
    from game_camera import cell_px
    return min(max(HOUSE_SCALE*cell_px(12, 19)/cell_px(w, h), .85), 1.45)


def house_origin(w, h=19):
    dx, dy = entrance(w)[1]
    d = 1.8*house_scale(w, h)
    return dx-FRONT[0]*d, dy-FRONT[1]*d


# 12 x 19 的摆法（协调端定，docs 里的美术方向）。原则：
# - 四周是一圈浓密的树丛把场地框起来，大树深松树交错，压住画面；场地和环道上什么都不放。
# - 两侧的树冠可以盖住环道最外沿 0.2（牛跑在中线两边 0.45 以内，盖不到）。
# - 下边的东西在屏幕上会往上"冒"（相机斜着看，高的点看上去往上挪），树还按 game_camera.lean 仰过来，
#   所以下边的树往下放，看上去的树顶不过环道外沿；摆完跑 tools/models/meadow_check.py 量。
# - 顶上 Y 5.6 以上被顶栏挡着，那里也种满，给顶栏一个深色的底。
LAYOUT_12x19 = [
    # 顶上（左上大树、篱笆、草垛、中间一丛松树、农舍左边一棵圆树）
    ("tree_round_a", -2.10, 3.60, 1.45), ("pine_a", -.30, 6.10, 1.35), ("tree_round_b", 1.50, 7.50, 1.30),
    ("tree_round_a", -2.30, 8.90, 1.40), ("bush_berries", 1.00, 3.70, 1.10), ("bush_flowering", 2.50, 4.05, .90),
    ("pine_a", 7.40, 5.00, 1.30), ("pine_b", 8.45, 6.10, 1.20), ("pine_a", 6.00, 7.00, 1.25),
    ("tree_round_a", 4.00, 8.70, 1.40), ("pine_b", 2.90, 10.00, 1.30), ("tree_round_c", 8.35, 3.25, 1.00),
    ("tree_round_a", 9.60, 8.00, 1.35), ("trough", 9.05, 2.15, 1.00), ("rock_a", 3.20, 1.95, .80),
    ("rock_b", 3.55, 2.10, .55), ("pine_a", 14.90, -.90, 1.30),
    # 左右两条（两边留 4% 以后屏幕上只有 40 到 100 像素宽）：贴着环道外沿排成一道不断的树篱，
    # 每棵都往里推到树冠刚好盖住环道最外 0.2（tools/models/meadow_check.py 量的），半截出屏。
    # 圆树 b（瘦高）、松树、灌木交替，中间一段竖篱笆；宽的圆树 a 只放在上面两角（那里条子宽）
    ("pine_a", -2.32, .90, 1.30), ("tree_round_a", -2.61, -2.20, 1.35), ("bush", -1.78, -4.60, 1.00),
    ("tree_round_b", -2.01, -6.60, 1.30), ("tree_round_b", -2.01, -11.00, 1.30), ("pine_a", -2.32, -13.40, 1.30),
    ("bush", -1.82, -15.60, 1.05), ("tree_round_b", -2.02, -17.60, 1.30), ("pine_b", -2.10, -20.20, 1.25),
    ("tree_round_a", 14.57, -4.00, 1.35), ("bush_flowering", 13.78, -6.00, 1.00), ("pine_a", 14.32, -8.00, 1.30),
    ("tree_round_b", 14.05, -10.40, 1.35), ("pine_b", 14.14, -15.30, 1.30), ("tree_round_b", 14.02, -17.60, 1.30),
    ("bush", 13.78, -19.80, 1.00),
    # 下边（环道下沿到道具键之间屏幕上约 200 像素，键挡住的地方再往下）：树和松树种在键后面，
    # 按 game_camera.lean 仰过来，树冠从键上沿冒出来、顶不过环道外沿；前排一溜灌木、草垛，
    # 左边水塘和一小段篱笆；键下面露出来的一条是一排灌木
    ("tree_round_b", -1.60, -26.20, 1.30), ("tree_round_a", 3.20, -24.69, 1.35), ("pine_a", 6.50, -22.98, 1.30),
    ("pine_b", 7.65, -23.66, 1.15), ("tree_round_b", 9.60, -24.28, 1.30), ("tree_round_c", 13.90, -24.36, 1.20),
    ("bush", 5.00, -21.70, 1.10), ("bush_flowering", 8.60, -21.90, 1.00), ("bush", -1.60, -24.60, 1.30),
    ("bush_flowering", 2.20, -27.70, 1.10), ("bush", 6.40, -27.60, 1.20), ("bush", 10.60, -27.70, 1.15),
    ("bush_flowering", 13.20, -27.30, 1.00),
    # 小道具（植被那一轮新做的）：棚子边一丛向日葵、门口一个水槽（上面换掉了一丛灌木），
    # 篱笆脚、树根、路边点几簇草和一小丛蘑菇、一个树桩；下边草垛旁边也点一点
    ("sunflowers", 7.55, 3.05, 1.25), ("mushrooms", .35, 1.95, 1.00), ("stump", 6.35, 2.55, 1.00),
    ("grass_tuft", .90, 2.55, 1.00), ("grass_tuft", 2.35, 2.72, .90), ("grass_tuft", 8.60, 2.80, .90),
    ("grass_tuft", 3.95, 2.05, .80), ("grass_tuft", 1.90, -21.35, 1.00), ("grass_tuft", 3.10, -21.40, .90),
    ("mushrooms", 6.60, -21.55, .90), ("stump", 10.30, -21.60, .90),
]
FENCES_12x19 = [((-.9, 2.5), (2.9, 2.9), 4), ((-1.62, -8.0), (-1.62, -9.9), 2), ((13.62, -11.8), (13.62, -14.0), 2),
                ((1.5, -21.2), (3.5, -21.2), 2)]
# 草垛：顶上一堆三个（底下两个并排、上面一个），右下两个并排；轴都顺着 Y，螺旋的那面朝镜头
HAY_12x19 = [(4.00, 3.40, 0, 1.2), (5.20, 3.40, 0, 1.2), (4.60, 3.40, 1.2*sqrt(.75), 1.2),
             (11.80, -21.70, 0, 1.15), (12.95, -21.80, 0, 1.15)]


def layout_for(w, h):
    rng = Random(328)
    if (w, h) == (12, 19):
        objects = [(n, x, y, 0, s, rng.uniform(0, 360)) for n, x, y, s in LAYOUT_12x19]
        objects += [("hay_round", x, y, z, s, 0) for x, y, z, s in HAY_12x19]
        objects += [("milk_can", 10.63, 3.13, 0, 1, 0), ("milk_can", 10.36, 3.33, 0, 1, 0)]
        return objects, list(FENCES_12x19)
    # 别的尺寸：按屏幕把 12 x 19 的摆法对过去（meadow_compose）
    from meadow_compose import compose
    return compose(w, h, rng)


def fence_transform(a,b):
    return ((a[0]+b[0])/2,(a[1]+b[1])/2,hypot(b[0]-a[0],b[1]-a[1]),
            degrees(atan2(b[1]-a[1],b[0]-a[0])))


# 水塘（12 x 19 里的样子，相对场地左下角 (0, -h)）。别的尺寸按屏幕对过去：跟着环道下沿走，大小按一格在屏幕上的大小缩
POND_12x19 = [(-.30, -3.25, 1.15), (.75, -3.55, .85), (-1, -2.75, .70)]
PADS_12x19 = [(-.6, -3.1, .23), (.4, -3.7, .26), (.9, -3.2, .18)]
POND_CENTER = (-.12, -3.26)


@lru_cache(maxsize=None)
def pond_frame(h, w=12):
    """(中心 X, 中心 Y, 缩放)"""
    if (w, h) == (12, 19) or w == 12:
        return POND_CENTER[0], -h+POND_CENTER[1], 1.0
    from game_camera import EDGE, cell_px, projector, unprojector
    src, dst, ground = projector(12, 19), projector(w, h), unprojector(w, h)
    sx, sy = src((POND_CENTER[0], -19+POND_CENTER[1], 0))
    sy += dst((w/2, -h-EDGE, 0))[1]-src((6, -19-EDGE, 0))[1]
    cx, cy = ground(sx, sy)
    return cx, cy, cell_px(12, 19)/cell_px(w, h)


def _pond(points, h, w):
    cx, cy, k = pond_frame(h, w)
    return [(cx+k*(x-POND_CENTER[0]), cy+k*(y-POND_CENTER[1]), r*k) for x, y, r in points]


def pond_circles(h, w=12):
    return _pond(POND_12x19, h, w)


def pads(h, w=12):
    return _pond(PADS_12x19, h, w)


def shore(h, w=12):
    # The three circles overlap. Intersect a radial ray with the outermost
    # circle, then distribute stones by arc length along that actual outline.
    from math import cos, pi, sin
    from mathutils import Vector
    center = Vector(pond_frame(h, w)[:2])
    poly = []
    for j in range(720):
        d = Vector((cos(j*pi/360),sin(j*pi/360)))
        hits = []
        for x,y,r in pond_circles(h, w):
            v = Vector((x,y))-center
            disc = v.dot(d)**2-v.length_squared+r*r
            if disc >= 0:
                hits.append(v.dot(d)+sqrt(disc))
        poly.append(center+d*max(hits))
    distances = [0.]
    for i, point in enumerate(poly):
        distances.append(distances[-1]+(poly[(i+1)%len(poly)]-point).length)
    from bisect import bisect_right
    stones = []
    for j in range(14):
        t = (j+.25)*distances[-1]/14
        i = bisect_right(distances,t)-1
        stones.append(poly[i].lerp(poly[(i+1)%len(poly)],(t-distances[i])/(distances[i+1]-distances[i])))
    return poly,stones
