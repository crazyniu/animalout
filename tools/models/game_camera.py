"""游戏相机的复刻（client/assets/scripts/game/herd/world3d.ts 的 fit / bounds / place），纯 Python。
整景按这台相机构图、出预览；改了游戏里的取景（TILT、FOV、MARGIN、顶栏底栏高度），这里一起改。
返回 Blender 坐标（Z 朝上，+Y 是屏幕上方）：相机位置、看向的点。"""
from math import atan2, cos, degrees, hypot, radians, sin, tan

# 环道宽；场地（圆角草地）比格子四边各多 PAD_M、四角圆角 PAD_R；EDGE 是环道外沿离格子的距离（取景、摆树都按它）
ROAD = 1.15
PAD_M, PAD_R = .12, 1.0
EDGE = PAD_M + ROAD
# 越往屏幕下方相机越接近正上往下看（场地下边 75 度上下），树就只剩个顶。整景里的树和松树按所在位置
# 往屏幕上方（+Y）仰一点，让每棵看上去都像从 LOOK 度斜看过去（侧面看得到树干和树冠的轮廓）。
# 只往 +Y 仰、不往两边仰：两侧的树往外仰会更出屏
LOOK, LEAN_MAX = 52, 25
TILT = 66
FOV = 24
MARGIN = -0.012
TOP_BAR, BOTTOM_BAR = 170, 214
# 测试机 1080 x 2340，按宽 750 适配：可见区域 750 x 1625；没有刘海和底部横条的内缩
VIS_W, VIS_H = 750, 1625
SAFE_TOP = SAFE_BOTTOM = 0


def _sub(a, b):
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]


def _dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def _norm(a):
    n = _dot(a, a) ** .5
    return [a[0] / n, a[1] / n, a[2] / n]


def _camera(t, d):
    a = radians(TILT)
    return [t[0], d * sin(a), t[2] + d * cos(a)]


def _bounds(pts, t, d, aspect):
    c = _camera(t, d)
    f = _norm(_sub(t, c))
    r = _norm(_cross(f, [0, 1, 0]))
    u = _cross(r, f)
    tv = tan(radians(FOV) / 2)
    th = tv * aspect
    xs, ys = [], []
    for p in pts:
        dp = _sub(p, c)
        z = _dot(dp, f)
        xs.append((_dot(dp, r) / (z * th) + 1) / 2)
        ys.append((_dot(dp, u) / (z * tv) + 1) / 2)
    return min(xs), max(xs), min(ys), max(ys)


def game_camera(w, h, margin=MARGIN):
    """(相机位置, 看向的点)，Blender 坐标"""
    pts = [[-EDGE, 0, -EDGE], [w + EDGE, 0, -EDGE], [-EDGE, 0, h + EDGE], [w + EDGE, 0, h + EDGE]]
    aspect = VIS_W / VIS_H
    top = 1 - (TOP_BAR + SAFE_TOP) / VIS_H
    bottom = (BOTTOM_BAR + SAFE_BOTTOM) / VIS_H
    t = [w / 2, 0, h / 2]
    lo, hi = 4, 200
    d = hi
    for _ in range(26):
        d = (lo + hi) / 2
        for _ in range(4):
            x0, x1, y0, y1 = _bounds(pts, t, d, aspect)
            dx = (x0 + x1) / 2 - .5
            dy = (y0 + y1) / 2 - (top + bottom) / 2
            t[0] += dx * d * .75 * aspect
            t[2] -= dy * d * .75 / sin(radians(TILT))
        x0, x1, y0, y1 = _bounds(pts, t, d, aspect)
        if x1 - x0 <= 1 - 2 * margin and y1 - y0 <= top - bottom:
            hi = d
        else:
            lo = d
    c = _camera(t, hi)
    return (c[0], -c[2], c[1]), (t[0], -t[2], 0.0)


def lean(w, h, x, y, margin=MARGIN):
    """(x, y) 处的树往哪边仰、仰几度：(水平单位向量, 角度)；方向总是 +Y"""
    c, _ = game_camera(w, h, margin)
    d = hypot(x - c[0], y - c[1])
    return (0.0, 1.0), min(max(degrees(atan2(c[2], d)) - LOOK, 0), LEAN_MAX)


def projector(w, h, margin=MARGIN):
    """返回函数：Blender 坐标的点 → 测试机屏幕像素 (x, y)，1080 x 2340，y 朝下"""
    import numpy as np
    c, t = game_camera(w, h, margin)
    C = np.array(c)
    f = (np.array(t) - C) / np.linalg.norm(np.array(t) - C)
    r = np.cross(f, [0, 0, 1.0])
    r /= np.linalg.norm(r)
    u = np.cross(r, f)
    tv = tan(radians(FOV) / 2)
    th = tv * VIS_W / VIS_H

    def project(p):
        dp = np.asarray(p, float) - C
        z = dp @ f
        return (dp @ r / (z * th) + 1) / 2 * 1080, (1 - dp @ u / (z * tv)) / 2 * 2340
    return project


def unprojector(w, h, margin=MARGIN):
    """返回函数：测试机屏幕像素 (x, y) → 地面（Z=0）上的 Blender 坐标 (X, Y)"""
    import numpy as np
    c, t = game_camera(w, h, margin)
    C = np.array(c)
    f = (np.array(t) - C) / np.linalg.norm(np.array(t) - C)
    r = np.cross(f, [0, 0, 1.0])
    r /= np.linalg.norm(r)
    u = np.cross(r, f)
    tv = tan(radians(FOV) / 2)
    th = tv * VIS_W / VIS_H

    def ground(sx, sy):
        ray = f + (sx / 1080 * 2 - 1) * th * r + (1 - sy / 2340 * 2) * tv * u
        p = C + ray * (-C[2] / ray[2])
        return float(p[0]), float(p[1])
    return ground


def cell_px(w, h, margin=MARGIN):
    """场地中间一行一格在屏幕上多宽（像素）"""
    P = projector(w, h, margin)
    return (P((w, -h / 2, 0))[0] - P((0, -h / 2, 0))[0]) / w


if __name__ == "__main__":
    for size in [(6, 8), (12, 19), (14, 21)]:
        for m in (0.012, MARGIN):
            c, t = game_camera(*size, m)
            print(size, m, "camera", tuple(round(v, 3) for v in c), "target", tuple(round(v, 3) for v in t))


def footprint(w, h, margin=MARGIN):
    """相机在地面（Z=0）上看得到的梯形：(下沿 Y, 上沿 Y, 下沿半宽, 上沿半宽, 中心 X)。屏幕 1080 x 2340"""
    import numpy as np
    c, t = game_camera(w, h, margin)
    C, T = np.array(c), np.array(t)
    f = (T - C) / np.linalg.norm(T - C)
    r = np.cross(f, [0, 0, 1.0])
    r /= np.linalg.norm(r)
    u = np.cross(r, f)
    tv = tan(radians(FOV) / 2)
    th = tv * VIS_W / VIS_H

    def ground(sx, sy):
        ray = f + sx * th * r + sy * tv * u
        return C + ray * (-C[2] / ray[2])
    bl, br, tl, tr = ground(-1, -1), ground(1, -1), ground(-1, 1), ground(1, 1)
    return bl[1], tl[1], (br[0] - bl[0]) / 2, (tr[0] - tl[0]) / 2, c[0]


def visible_x(w, h, y, margin=MARGIN):
    """地面上 Y 这一行，屏幕左右边落在哪（近似：梯形按 Y 线性插值）"""
    y0, y1, h0, h1, cx = footprint(w, h, margin)
    k = (y - y0) / (y1 - y0)
    half = h0 + (h1 - h0) * k
    return cx - half, cx + half
