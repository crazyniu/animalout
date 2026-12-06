"""过关飘带上的「GREAT!」：字沿飘带的弧排开，白字、粗的深橙描边、下面一道深棕投影（照 art/approved/design/win.jpg）。

常见的庆祝词不翻译，各语言都用这张图（用户 2026-12-06 定，docs/10 第 8 节）。
画布和 ribbon_gold.png 一样大（900 × 244），游戏里叠在飘带上同样大小摆放即可。
要原字体 art/raw/fonts/Baloo2[wght].ttf（不进仓库，见 client/tools/font_subset.py）。

  python3 client/tools/title_art.py            # 写 client/assets/resources/ui/herd2/title_great.png
  python3 client/tools/title_art.py --preview 文件.png  # 另出一张叠在飘带上的预览
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / "art/raw/fonts/Baloo2[wght].ttf"
RIBBON = ROOT / "client/assets/resources/ui/herd2/ribbon_gold.png"
OUT = ROOT / "client/assets/resources/ui/herd2/title_great.png"

TEXT = "GREAT!"
W, H = 900, 244
K = 4  # 先按 4 倍画，再缩回来，边缘平滑
SIZE = 136  # 字号（1 倍画布上）
CENTER = (450, 76)  # 字的中线落在飘带中段的这一点
RADIUS = 900  # 弧的半径：飘带本身的弧约 1250，字的弧再弯一点才看得出来
TRACK = -3  # 字距微调（1 倍画布上的像素）
FILL_TOP, FILL_BOTTOM = (255, 255, 255), (255, 247, 228)
OUTLINE, OUTLINE_W = (184, 72, 14), 12
SHADOW, SHADOW_W, SHADOW_DY = (120, 42, 4), 14, 7


def glyph_layers(font, ch, stroke, fill):
    """一个字画成一张小图：stroke 是描边宽（0 就是只画字身）"""
    pad = stroke + 8 * K
    l, t, r, b = font.getbbox(ch, stroke_width=stroke)
    im = Image.new("L", (r - l + 2 * pad, b - t + 2 * pad), 0)
    ImageDraw.Draw(im).text((pad - l, pad - t), ch, font=font, fill=fill, stroke_width=stroke, stroke_fill=fill)
    # 字身中心（不含描边）相对小图左上角的位置：横向按字宽、纵向按大写字母的高度定
    return im, pad - l


def render():
    font = ImageFont.truetype(str(FONT), SIZE * K)
    font.set_variation_by_axes([800])
    cap_top, cap_bottom = font.getbbox("H")[1], font.getbbox("H")[3]
    advances = [font.getlength(c) + TRACK * K for c in TEXT]
    total = sum(advances) - TRACK * K
    R = RADIUS * K
    cx, cy = CENTER[0] * K, CENTER[1] * K
    layers = {name: Image.new("L", (W * K, H * K), 0) for name in ("shadow", "outline", "fill")}
    s = -total / 2
    for ch, adv in zip(TEXT, advances):
        mid = s + (font.getlength(ch)) / 2
        s += adv
        theta = mid / R
        gx = cx + R * math.sin(theta)
        gy = cy + R - R * math.cos(theta)
        for name, stroke in (("shadow", SHADOW_W * K), ("outline", OUTLINE_W * K), ("fill", 0)):
            im, x0 = glyph_layers(font, ch, stroke, 255)
            pad = stroke + 8 * K
            # 小图里字身的中心
            ox = x0 + font.getlength(ch) / 2
            oy = pad - font.getbbox(ch, stroke_width=stroke)[1] + (cap_top + cap_bottom) / 2
            # 绕字身中心转 theta（顺时针为正）后贴到画布上
            big = Image.new("L", (im.width * 2, im.height * 2), 0)
            big.paste(im, (im.width // 2, im.height // 2))
            rot = big.rotate(-math.degrees(theta), resample=Image.BICUBIC, center=(ox + im.width // 2, oy + im.height // 2))
            px = gx - (ox + im.width // 2)
            py = gy - (oy + im.height // 2) + (SHADOW_DY * K if name == "shadow" else 0)
            layer = layers[name]
            tmp = Image.new("L", layer.size, 0)
            tmp.paste(rot, (round(px), round(py)))
            layers[name] = Image.fromarray(np.maximum(np.asarray(layer), np.asarray(tmp)))
    # 合成：投影 → 描边 → 字身（字身上浅下深）
    out = np.zeros((H * K, W * K, 4), np.float32)

    def over(mask, rgb):
        a = np.asarray(mask, np.float32)[..., None] / 255
        out[..., :3] = rgb * a + out[..., :3] * (1 - a)
        out[..., 3:] = a + out[..., 3:] * (1 - a)

    over(layers["shadow"], np.array(SHADOW, np.float32))
    over(layers["outline"], np.array(OUTLINE, np.float32))
    ys = np.linspace(0, 1, H * K, dtype=np.float32)[:, None, None]
    top = (cy - (cap_bottom - cap_top) / 2) / (H * K)
    bot = (cy + (cap_bottom - cap_top) / 2) / (H * K)
    t = np.clip((ys - top) / max(1e-3, bot - top), 0, 1)
    grad = np.array(FILL_TOP, np.float32) * (1 - t) + np.array(FILL_BOTTOM, np.float32) * t
    a = np.asarray(layers["fill"], np.float32)[..., None] / 255
    out[..., :3] = grad * a + out[..., :3] * (1 - a)
    out[..., 3:] = a + out[..., 3:] * (1 - a)
    # 预乘后缩小，避免边上发黑
    rgb = out[..., :3] * out[..., 3:]
    img = Image.fromarray(np.concatenate([rgb, out[..., 3:] * 255], -1).clip(0, 255).astype(np.uint8), "RGBA")
    img = img.resize((W, H), Image.LANCZOS)
    arr = np.asarray(img).astype(np.float32)
    al = arr[..., 3:] / 255
    arr[..., :3] = np.where(al > 0, arr[..., :3] / np.maximum(al, 1e-6), 0)
    return Image.fromarray(arr.clip(0, 255).astype(np.uint8), "RGBA")


def palette(img):
    """进包的 PNG 压成 256 色调色板（硬性约束 13）；透明度量化到 64 级，边缘不起台阶"""
    arr = np.asarray(img).copy()
    arr[..., 3] = (np.round(arr[..., 3] / 255 * 63) / 63 * 255).astype(np.uint8)
    arr[arr[..., 3] == 0, :3] = 0
    return Image.fromarray(arr, "RGBA").quantize(colors=256, method=Image.FASTOCTREE, dither=Image.NONE)


if __name__ == "__main__":
    art = render()
    palette(art).save(OUT, optimize=True)
    print("wrote", OUT)
    if "--preview" in sys.argv:
        dest = sys.argv[sys.argv.index("--preview") + 1]
        bg = Image.new("RGBA", (W, H), (60, 90, 40, 255))
        bg.alpha_composite(Image.open(RIBBON).convert("RGBA"))
        bg.alpha_composite(Image.open(OUT).convert("RGBA"))
        bg.convert("RGB").save(dest)
        print("preview", dest)
