#!/usr/bin/env python3
"""出圈玩法的音效，全部用代码合成（原创）：牛叫、撞击、跑步。直接写进 assets/resources/audio/。
用法：python3 client/tools/audio/herd_sfx.py        （要 numpy）

  moo_0..2   牛叫，三个音高（场上隔一阵叫一声）
  bump_0..1  撞上：一声闷响接一声短促的叫
  hoof       跑起来的一串蹄声（点了一只、它动起来的时候）
  door_open  开局棚门打开：木门轴吱一声，末尾门板轻轻靠到墙上
  door_shut  最后一只进棚、门关上：木门板合上的闷响加门闩咔哒一下
  snip       剪刀剪断一圈绳子：两片刃擦过的「嚓」加合上的一声金属脆响
  boom       炸弹炸了：一声闷的「嘭」（低频扫下去）加一阵散开的噪声，尾巴带一点点噼啪
"""
import wave
from pathlib import Path

import numpy as np

SR = 22050
OUT = Path(__file__).resolve().parents[2] / 'assets/resources/audio'


def resonate(x: np.ndarray, freq: float, bw: float) -> np.ndarray:
    """二阶共振峰（把声带的蜂鸣变成元音）"""
    r = np.exp(-np.pi * bw / SR)
    a1, a2 = 2 * r * np.cos(2 * np.pi * freq / SR), -r * r
    y = np.zeros(len(x))
    y1 = y2 = 0.0
    for i, v in enumerate(x):
        y0 = v + a1 * y1 + a2 * y2
        y[i] = y0
        y2, y1 = y1, y0
    return y / (np.abs(y).max() + 1e-9)


def moo(sec: float, f0: float, f1: float, seed: int) -> np.ndarray:
    """牛叫：音高先略升再降的锯齿波，过两个共振峰；开头闭着嘴（闷），中间张开"""
    n = int(SR * sec)
    x = np.arange(n) / n
    rng = np.random.default_rng(seed)
    pitch = f0 + (f1 - f0) * x + 14 * np.sin(np.pi * x) + 3 * np.sin(2 * np.pi * 5.5 * x * sec)
    phase = np.cumsum(pitch) / SR
    buzz = 2 * (phase % 1) - 1 + 0.03 * rng.standard_normal(n)
    openness = np.clip(np.sin(np.pi * np.clip(x * 1.25, 0, 1)), 0, 1)
    closed = resonate(buzz, 260, 90)
    opened = 0.7 * resonate(buzz, 420, 110) + 0.45 * resonate(buzz, 840, 160)
    y = closed * (1 - openness) + opened * openness
    env = np.minimum(1, x * 14) * np.minimum(1, (1 - x) * 6)
    return y * env


def thud(sec: float = 0.12) -> np.ndarray:
    n = int(SR * sec)
    x = np.arange(n) / SR
    f = 170 * np.exp(-x * 14) + 60
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 30)
    click = np.random.default_rng(7).standard_normal(n) * np.exp(-x * 220) * 0.35
    return y + click


def clop(seed: int, level: float) -> np.ndarray:
    """一下蹄声：很短的一团带通噪声加一点低频"""
    n = int(SR * 0.07)
    x = np.arange(n) / SR
    noise = np.random.default_rng(seed).standard_normal(n)
    y = resonate(noise, 1500, 900) * np.exp(-x * 75) + 0.5 * np.sin(2 * np.pi * 150 * x) * np.exp(-x * 60)
    return y * level


def creak(sec: float, f0: float, f1: float, seed: int) -> np.ndarray:
    """门轴吱呀：音高抖着往上走的锯齿波，过一个窄的共振峰，忽大忽小（木头一顿一顿地擦）"""
    n = int(SR * sec)
    x = np.arange(n) / n
    rng = np.random.default_rng(seed)
    jitter = np.repeat(rng.standard_normal(n // 220 + 1), 220)[:n]
    pitch = f0 + (f1 - f0) * x + 18 * jitter
    phase = np.cumsum(pitch) / SR
    saw = 2 * (phase % 1) - 1
    y = 0.6 * resonate(saw, 1250, 260) + 0.4 * resonate(saw, 2300, 420)
    stick = 0.55 + 0.45 * np.abs(np.sin(2 * np.pi * 9 * x * sec + rng.random()))
    env = np.minimum(1, x * 8) * np.minimum(1, (1 - x) * 5)
    return y * stick * env


def knock(freq: float, sec: float = 0.16, seed: int = 3) -> np.ndarray:
    """木板碰一下：短的低频加一团带通噪声"""
    n = int(SR * sec)
    x = np.arange(n) / SR
    body = np.sin(2 * np.pi * freq * x) * np.exp(-x * 34)
    wood = resonate(np.random.default_rng(seed).standard_normal(n), 900, 500) * np.exp(-x * 60)
    return body + 0.6 * wood


def put(dst: np.ndarray, src: np.ndarray, at: float) -> None:
    i = int(SR * at)
    dst[i:i + len(src)] += src[:max(0, len(dst) - i)]


def save(name: str, sig: np.ndarray, peak: float = 0.8) -> None:
    sig = sig / (np.abs(sig).max() + 1e-9) * peak
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / f'{name}.wav'), 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes((sig * 32767).astype('<i2').tobytes())
    print(f'  {name}.wav {len(sig) / SR:.2f}s')


def main() -> None:
    for k, (sec, f0, f1) in enumerate([(0.75, 150, 118), (0.65, 172, 136), (0.85, 132, 104)]):
        save(f'moo_{k}', moo(sec, f0, f1, k), 0.7)
    for k, (f0, f1) in enumerate([(210, 150), (236, 170)]):
        y = np.zeros(int(SR * 0.5))
        put(y, thud(), 0)
        put(y, moo(0.3, f0, f1, 10 + k) * 0.8, 0.08)
        save(f'bump_{k}', y, 0.85)
    y = np.zeros(int(SR * 0.9))
    for k, at in enumerate([0, 0.09, 0.24, 0.33, 0.48, 0.57, 0.72, 0.8]):
        put(y, clop(20 + k, 1 - k * 0.09), at)
    save('hoof', y, 0.5)
    y = np.zeros(int(SR * 0.62))
    put(y, creak(0.42, 330, 470, 31) * 0.55, 0)
    put(y, knock(240, 0.18, 32) * 0.7, 0.4)
    save('door_open', y, 0.5)
    y = np.zeros(int(SR * 0.42))
    put(y, thud(0.2), 0)
    put(y, knock(150, 0.22, 33), 0.005)
    click = np.random.default_rng(34).standard_normal(int(SR * 0.025)) * np.exp(-np.arange(int(SR * 0.025)) / SR * 260)
    put(y, resonate(click, 2600, 900) * 0.5, 0.11)
    save('door_shut', y, 0.75)
    # 剪刀：一段往上扫的金属摩擦（带通噪声、中心频率从 3k 扫到 6k），收尾一声高的「叮」
    rng = np.random.default_rng(41)
    n = int(SR * 0.11)
    t = np.arange(n) / SR
    rub = rng.standard_normal(n) * np.minimum(1, t / 0.015) * np.exp(-t * 18)
    swept = np.zeros(n)
    for k in range(4):
        a, b = k * n // 4, (k + 1) * n // 4
        swept[a:b] = resonate(rub[a:b], 3000 + k * 1000, 1400)[: b - a]
    y = np.zeros(int(SR * 0.3))
    put(y, swept * 0.7, 0)
    m = int(SR * 0.16)
    tt = np.arange(m) / SR
    ping = (np.sin(2 * np.pi * 4200 * tt) + 0.5 * np.sin(2 * np.pi * 6300 * tt)) * np.exp(-tt * 38)
    put(y, ping * 0.45, 0.095)
    put(y, knock(900, 0.05, 42) * 0.5, 0.095)
    save('snip', y, 0.7)
    # 炸弹：低频正弦从 120Hz 扫到 40Hz 的闷响 + 低通的噪声爆开，后面几下噼啪
    rng = np.random.default_rng(51)
    n = int(SR * 1.0)
    t = np.arange(n) / SR
    f = 40 + 80 * np.exp(-t * 9)
    thump = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5)
    noise = rng.standard_normal(n)
    k = int(SR * 0.002)
    smooth = np.convolve(noise, np.ones(k) / k, mode='same') * np.exp(-t * 6) * np.minimum(1, t / 0.004)
    y = thump * 0.9 + smooth * 1.4
    for at, lv in [(0.18, 0.35), (0.3, 0.25), (0.41, 0.2), (0.55, 0.12)]:
        put(y, knock(1800 + 400 * lv, 0.04, int(at * 100)) * lv, at)
    save('boom', y, 0.85)


if __name__ == '__main__':
    main()
