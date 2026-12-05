#!/usr/bin/env python3
"""出圈玩法的插画进包：art/raw/herd/ 里 Codex 出的原图（品红底，需求见 art/briefs/01-herd-play.md）
→ 抠图、切开、缩放 → client/assets/resources/ui/herd/。跑完接着跑 ./run.sh art-compress（顺带补 .meta）。
用法：python3 tools/art/herd_art.py [原图目录] [输出目录]        （要 numpy、pillow）

牛：一张图里同一头牛的三个朝向，从左到右是 背对镜头（头朝上）、面对镜头（头朝下）、朝左；朝右在游戏里用朝左的镜像。
每个朝向放进它占的格子里：一格 CELL 像素，竖着的占 1×2 格、横着的 2×1 格，小牛 1×1 格；四周略出格（OVER），头和角可以探出去一点。
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

REPO = Path(__file__).resolve().parents[2]
RAW = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO / 'art/raw/herd'
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else REPO / 'client/assets/resources/ui/herd'
CELL = 180
# 画出来的牛比格子大这么多（相邻的会略微叠一点，看着挤在一起）
OVER = 1.12


def mask_filter(m: np.ndarray, f) -> np.ndarray:
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(f)) > 127


def matte(path: Path, near: float = 0.14, grow: int = 2, reach: int = 7) -> np.ndarray:
    """品红底 → RGBA（直通 alpha，0–1 浮点）。
    先定「肯定是底」「肯定是物体」，夹在中间的那一圈用附近物体的颜色当前景，按它在「前景—底色」连线上的位置反解透明度
    （不用硬阈值：会有锯齿和紫边）"""
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255
    h, w = a.shape[:2]
    n = 24
    key = np.median(np.concatenate([a[:n, :n].reshape(-1, 3), a[:n, -n:].reshape(-1, 3), a[-n:, :n].reshape(-1, 3), a[-n:, -n:].reshape(-1, 3)]), axis=0)
    obj = np.abs(a - key).max(-1) >= near
    spill = (np.minimum(a[..., 0], a[..., 2]) - a[..., 1]) / max(1e-3, min(key[0], key[2]) - key[1]) > 0.35
    core = mask_filter(obj, ImageFilter.MinFilter(grow * 2 + 1)) & ~mask_filter(spill, ImageFilter.MaxFilter(3))
    ys, xs = np.where(obj & ~core)
    c = a[ys, xs]
    best = np.full(len(ys), 9.0, np.float32)
    al = np.ones(len(ys), np.float32)
    fg = c.copy()
    offs = sorted(((dy, dx) for dy in range(-reach, reach + 1) for dx in range(-reach, reach + 1) if 0 < dy * dy + dx * dx <= reach * reach), key=lambda o: o[0] ** 2 + o[1] ** 2)
    for dy, dx in offs:
        yy, xx = np.clip(ys + dy, 0, h - 1), np.clip(xs + dx, 0, w - 1)
        f = a[yy, xx]
        d = key - f
        dd = (d * d).sum(-1)
        t = np.clip(((c - f) * d).sum(-1) / np.maximum(dd, 1e-4), 0, 1)
        res = np.abs(c - (f * (1 - t)[:, None] + key * t[:, None])).max(-1) + 0.004 * math.hypot(dy, dx)
        up = core[yy, xx] & (dd > 0.05) & (res < best)
        best, al = np.where(up, res, best), np.where(up, 1 - t, al)
        fg = np.where(up[:, None], f, fg)
    none = best >= 9
    amt = np.clip((np.minimum(c[:, 0], c[:, 2]) - c[:, 1]) / max(1e-3, min(key[0], key[2]) - key[1]), 0, 1)
    al = np.where(none, 1 - amt, al)
    fg = np.where(none[:, None], np.clip((c - amt[:, None] * key) / np.maximum(1 - amt, 1e-2)[:, None], 0, 1), fg)
    out = np.dstack([a, obj.astype(np.float32)])
    out[ys, xs, :3] = fg
    out[ys, xs, 3] = np.clip((al - 0.03) / 0.94, 0, 1)
    return out


def parts(im: np.ndarray, want: int) -> list:
    """按连通区域切开，留最大的 want 块，返回 (x0, y0, x1, y1)。在缩小 4 倍的图上找，够用也快"""
    k = 4
    m = im[::k, ::k, 3] > 0.3
    h, w = m.shape
    lab = np.zeros((h, w), np.int32)
    boxes = []
    for sy, sx in zip(*np.where(m)):
        if lab[sy, sx]:
            continue
        cur = len(boxes) + 1
        stack = [(sy, sx)]
        lab[sy, sx] = cur
        x0 = x1 = sx
        y0 = y1 = sy
        area = 0
        while stack:
            y, x = stack.pop()
            area += 1
            x0, x1, y0, y1 = min(x0, x), max(x1, x), min(y0, y), max(y1, y)
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and m[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = cur
                    stack.append((ny, nx))
        boxes.append((area, cur, x0 * k, y0 * k, (x1 + 1) * k, (y1 + 1) * k))
    boxes.sort(reverse=True)
    out = []
    for _, cur, x0, y0, x1, y1 in boxes[:want]:
        # 只留这一块自己的像素（别的块探进来的不要）
        piece = im[y0:y1, x0:x1].copy()
        own = np.kron(lab[y0 // k:y1 // k, x0 // k:x1 // k] == cur, np.ones((k, k), bool))[:piece.shape[0], :piece.shape[1]]
        grown = mask_filter(own, ImageFilter.MaxFilter(2 * k + 1))
        piece[..., 3] *= grown
        out.append((x0, y0, piece))
    return out


def tight(im: np.ndarray) -> np.ndarray:
    ys, xs = np.where(im[..., 3] > 0.04)
    return im[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def to_lin(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def to_srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)


def scale(im: np.ndarray, w: int, h: int) -> np.ndarray:
    """线性空间、预乘以后缩放（不出黑边）"""
    a = im[..., 3:4]
    pre = np.dstack([to_lin(im[..., :3]) * a, a]).astype(np.float32)
    chans = [np.asarray(Image.fromarray(pre[..., i], mode='F').resize((w, h), Image.LANCZOS)) for i in range(4)]
    out = np.dstack(chans)
    al = np.clip(out[..., 3:4], 0, 1)
    rgb = to_srgb(np.where(al > 1e-4, out[..., :3] / np.maximum(al, 1e-4), 0))
    return np.dstack([rgb, al])


def fit(im: np.ndarray, w: int, h: int, fill: float = 1.0, plump: float = 1.0) -> np.ndarray:
    """等比缩到 w × h 里（占满 fill），居中放在 w × h 的透明画布上。
    plump > 1：短的那一边没占满时最多再拉宽这么多倍（牛画得偏瘦，拉胖一点才填得满格子，看着是挤在一起的）"""
    im = tight(im)
    k = min(w * fill / im.shape[1], h * fill / im.shape[0])
    sw, sh = im.shape[1] * k, im.shape[0] * k
    sw, sh = min(w * fill, sw * plump), min(h * fill, sh * plump)
    sw, sh = max(1, round(sw)), max(1, round(sh))
    s = scale(im, sw, sh)
    out = np.zeros((h, w, 4), np.float32)
    x, y = (w - sw) // 2, (h - sh) // 2
    out[y:y + sh, x:x + sw] = s
    return out


def save(im: np.ndarray, name: str) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(OUT / f'{name}.png')
    print(f'  {name}.png {im.shape[1]}×{im.shape[0]}')


def cows(src: str, out: str, across: int, along: int) -> None:
    """三个朝向：从左到右 上、下、左"""
    p = RAW / f'{src}.png'
    if not p.exists():
        print(f'（没有 {p.name}，跳过）')
        return
    three = sorted(parts(matte(p), 3), key=lambda t: t[0])
    if len(three) < 3:
        print(f'✗ {p.name} 里没找到三头牛')
        return
    pad = round(CELL * (OVER - 1))
    for (_, _, piece), view in zip(three, ('up', 'down', 'left')):
        w, h = (across, along) if view != 'left' else (along, across)
        save(fit(piece, w * CELL + pad, h * CELL + pad), f'{out}_{view}')


def single(src: str, out: str, w: int, h: int) -> None:
    p = RAW / f'{src}.png'
    if not p.exists():
        print(f'（没有 {p.name}，跳过）')
        return
    save(fit(max(parts(matte(p), 1), key=lambda t: t[2].size)[2], w, h), out)


def icons() -> None:
    p = RAW / 'icons.png'
    if not p.exists():
        print('（没有 icons.png，跳过）')
        return
    # 两行两列，按四个象限切（洗牌图标是两支分开的箭头，不能按连通区域切）
    im = matte(p)
    h, w = im.shape[:2]
    names = ('icon_remove', 'icon_shuffle', 'icon_flip', 'coin')
    for k, name in enumerate(names):
        y0, x0 = (k // 2) * (h // 2), (k % 2) * (w // 2)
        save(fit(im[y0:y0 + h // 2, x0:x0 + w // 2], 192, 192), name)


def background() -> None:
    p = RAW / 'bg.png'
    if not p.exists():
        print('（没有 bg.png，跳过）')
        return
    im = Image.open(p).convert('RGB')
    w, h = im.size
    # 裁成 2:3 再缩到 1024×1536
    if w * 3 > h * 2:
        nw = h * 2 // 3
        im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = w * 3 // 2
        im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    OUT.mkdir(parents=True, exist_ok=True)
    im.resize((1024, 1536), Image.LANCZOS).save(OUT / 'bg.jpg', quality=85)
    print('  bg.jpg 1024×1536')


if __name__ == '__main__':
    for skin in range(3):
        cows(f'cow_{skin}', f'cow_{skin}', 1, 2)
    cows('calf', 'calf', 1, 1)
    single('barn', 'barn', 360, 360)
    icons()
    background()
