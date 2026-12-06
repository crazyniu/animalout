"""主页两边四个入口键上的图标：从 Codex 画的黄色圆牌（art/approved/ui/home_keys/）里把中间的图标抠出来。

键本身换成了底座的蓝色方键（ui/kit.ts 的 keyButton，下面一道深色粗边），圆牌不再进包；图标有一圈闭合的深棕描边，
牌面是黄色和奶油色，从四边往里灌、只穿过像牌面的像素，剩下的就是图标。

  python3 client/tools/home_icons.py   # 写 client/assets/resources/ui/herd2/home_*.png，之后 ./run.sh meta
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "art/approved/ui/home_keys"
OUT = ROOT / "client/assets/resources/ui/herd2"
# 原图 → 进包的名字
ICONS = {
    "btn_icon_calendar": "home_signin",
    "btn_icon_gift": "home_gift",
    "btn_icon_shop": "home_market",
    "btn_icon_brush": "home_dress",
}
MARGIN = 4


def palette(img):
    """256 色调色板、透明度 64 级（硬性约束 13；和 title_art.py 一样）"""
    arr = np.asarray(img).copy()
    arr[..., 3] = (np.round(arr[..., 3] / 255 * 63) / 63 * 255).astype(np.uint8)
    arr[arr[..., 3] == 0, :3] = 0
    return Image.fromarray(arr, "RGBA").quantize(colors=256, method=Image.FASTOCTREE, dither=Image.NONE)


def cut(im):
    a = np.asarray(im).astype(np.int32)
    h, w = a.shape[:2]
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    yellow = (r > 200) & (g > 150) & (b < 200) & (r - b > 40) & (g - b > 20) & (abs(r - g) < 90)
    cream = (r > 230) & (g > 215) & (b > 150) & (r - b < 110)
    face = (al < 10) | yellow | cream
    seen = np.zeros((h, w), bool)
    dq = deque()
    for x in range(w):
        for y in (0, h - 1):
            if face[y, x] and not seen[y, x]:
                seen[y, x] = True
                dq.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if face[y, x] and not seen[y, x]:
                seen[y, x] = True
                dq.append((y, x))
    while dq:
        y, x = dq.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            yy, xx = y + dy, x + dx
            if 0 <= yy < h and 0 <= xx < w and not seen[yy, xx] and face[yy, xx]:
                seen[yy, xx] = True
                dq.append((yy, xx))
    mask = Image.fromarray((~seen * 255).astype(np.uint8))
    # 往里收一个像素（去掉边上沾的黄），再把边抹软
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    out = im.copy()
    out.putalpha(mask)
    box = mask.point(lambda v: 255 if v > 8 else 0).getbbox()
    icon = out.crop(box)
    # 垫成正方形（居中）：keyButton 按正方形摆图标，不垫会被拉变形
    side = max(icon.size) + MARGIN * 2
    sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    sq.alpha_composite(icon, ((side - icon.width) // 2, (side - icon.height) // 2))
    return sq


if __name__ == "__main__":
    for src, name in ICONS.items():
        icon = cut(Image.open(SRC / f"{src}.png").convert("RGBA"))
        palette(icon).save(OUT / f"{name}.png", optimize=True)
        print("wrote", OUT / f"{name}.png", icon.size)
