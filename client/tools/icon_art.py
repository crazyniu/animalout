"""代码画的白色小图标（和 Codex 画的 icon_sound / icon_music 同一种：纯白、圆头粗线、透明底）。

  python3 client/tools/icon_art.py   # 写 client/assets/resources/ui/herd2/icon_vibrate.png
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "client/assets/resources/ui/herd2"
K = 4


def palette(img):
    """256 色调色板、透明度 64 级（硬性约束 13；和 title_art.py 一样）"""
    arr = np.asarray(img).copy()
    arr[..., 3] = (np.round(arr[..., 3] / 255 * 63) / 63 * 255).astype(np.uint8)
    arr[arr[..., 3] == 0, :3] = 0
    return Image.fromarray(arr, "RGBA").quantize(colors=256, method=Image.FASTOCTREE, dither=Image.NONE)


def vibrate():
    """震动：一部手机（粗边框、屏幕镂空）两边各两道弧"""
    w, h = 170, 150
    m = Image.new("L", (w * K, h * K), 0)
    d = ImageDraw.Draw(m)
    # 手机
    pw, ph, r, t = 70, 126, 20, 16
    x0, y0 = (w - pw) / 2, (h - ph) / 2
    d.rounded_rectangle([x0 * K, y0 * K, (x0 + pw) * K, (y0 + ph) * K], radius=r * K, fill=255)
    d.rounded_rectangle([(x0 + t) * K, (y0 + t + 4) * K, (x0 + pw - t) * K, (y0 + ph - t - 10) * K], radius=5 * K, fill=0)
    # 底下的圆键
    cx, cy = w / 2, y0 + ph - 12
    d.ellipse([(cx - 5) * K, (cy - 5) * K, (cx + 5) * K, (cy + 5) * K], fill=0)
    # 两边的弧：沿弧密密地盖圆点，粗细均匀、两头是圆的
    lw = 15
    for side in (-1, 1):
        for dist, span in ((17, 40), (37, 64)):
            ax = w / 2 + side * (pw / 2 + dist)
            for i in range(121):
                a = -1 + 2 * i / 120
                px = (ax + side * (1 - a * a) * 8) * K
                py = (h / 2 + a * span / 2) * K
                d.ellipse([px - lw * K / 2, py - lw * K / 2, px + lw * K / 2, py + lw * K / 2], fill=255)
    a = m.resize((w, h), Image.LANCZOS)
    img = Image.new("RGBA", (w, h), (255, 255, 255, 0))
    img.putalpha(a)
    return img


if __name__ == "__main__":
    palette(vibrate()).save(OUT / "icon_vibrate.png", optimize=True)
    print("wrote", OUT / "icon_vibrate.png")
