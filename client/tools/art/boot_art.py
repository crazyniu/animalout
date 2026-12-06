"""加载页的三张图（打进安装包的 boot 包，越小越好；docs/03 第 3 节）：

  python3 client/tools/art/boot_art.py && ./run.sh art-compress

- client/assets/boot/logo.png ← art/approved/logo/title_logo.png（Luna 出的游戏 logo，900 宽）
- client/assets/boot/bg.jpg ← art/approved/ui/loading_bg.png（Luna 出的牧场主视觉，原尺寸 941×1672）
- client/assets/boot/runner.png ← art/approved/logo/icon_cow.png（图标里那只牛，在进度条上跟着走，168 高）
PNG 写成透明的 RGBA，./run.sh art-compress 再量化成 256 色（boot 目录也归它管）。
缩放在线性空间里做、透明图先预乘（不出暗边）。
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
BOOT = ROOT / 'client/assets/boot'
LOGO_W = 900
RUNNER_H = 168
BG_QUALITY = 80


def srgb_to_linear(c: np.ndarray) -> np.ndarray:
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c: np.ndarray) -> np.ndarray:
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def resize_rgba(im: Image.Image, size: tuple[int, int]) -> Image.Image:
    a = np.asarray(im.convert('RGBA'), dtype=np.float64) / 255
    alpha = a[..., 3:4]
    lin = srgb_to_linear(a[..., :3]) * alpha
    chans = [lin[..., i] for i in range(3)] + [alpha[..., 0]]
    out = [np.asarray(Image.fromarray(c.astype(np.float32), 'F').resize(size, Image.LANCZOS), dtype=np.float64) for c in chans]
    al = np.clip(out[3], 0, 1)
    rgb = linear_to_srgb(np.stack(out[:3], -1) / np.maximum(al[..., None], 1e-6))
    res = np.concatenate([rgb, al[..., None]], -1)
    return Image.fromarray((res * 255 + 0.5).astype(np.uint8), 'RGBA')


def by_width(im: Image.Image, w: int) -> tuple[int, int]:
    return w, round(im.height * w / im.width)


def by_height(im: Image.Image, h: int) -> tuple[int, int]:
    return round(im.width * h / im.height), h


def main() -> None:
    logo = Image.open(ROOT / 'art/approved/logo/title_logo.png')
    resize_rgba(logo, by_width(logo, LOGO_W)).save(BOOT / 'logo.png', optimize=True)
    cow = Image.open(ROOT / 'art/approved/logo/icon_cow.png')
    resize_rgba(cow, by_height(cow, RUNNER_H)).save(BOOT / 'runner.png', optimize=True)
    bg = Image.open(ROOT / 'art/approved/ui/loading_bg.png').convert('RGB')
    bg.save(BOOT / 'bg.jpg', quality=BG_QUALITY, optimize=True)
    for name in ('logo.png', 'runner.png', 'bg.jpg'):
        p = BOOT / name
        print(f'{name}: {Image.open(p).size} {p.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
