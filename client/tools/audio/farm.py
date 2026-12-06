#!/usr/bin/env python3
"""局内的农场环境声（照参考游戏：局内不放背景音乐，放鸟叫、鸡叫这类农场声；docs/01 第 4 节「平时」）。

  farm_bed        24 秒无缝循环的底：远处一群麻雀、鸽子早上叽叽喳喳，混一点微风
  farm_rooster_0..2  公鸡打鸣（远一点：削掉一点高频、加一点混响）
  farm_hen_0..1      母鸡咯咯、咯咯哒
  farm_bird_0..2     鸣禽的几句（代码合成：燕雀式下行颤音、大山雀式两音、知更鸟式婉转）
  farm_bird_3        麻雀叽两声

录音只用 CC0 / 公有领域的（Wikimedia Commons，下面 SOURCES 里每条都有出处和许可，见同目录 LICENSE-farm.txt）。
第一次跑会下载到 client/tools/audio/.farm/（不进仓库）。写出 assets/resources/audio/farm_*.wav，
再跑 ./run.sh art-compress（tools/audio/bgm_mp3.mjs）转成进包的 mp3（转完 wav 会删掉）。

用法: python3 client/tools/audio/farm.py
依赖: pip install soundfile numpy
"""
import struct
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 22050
HERE = Path(__file__).resolve().parent
CACHE = HERE / ".farm"
OUT = HERE.parents[1] / "assets" / "resources" / "audio"
UA = "animalout-audio-tools/1.0 (CC0 sound fetch)"

# 名字 → (Commons 上的文件地址, 许可, 作者)
SOURCES = {
    "rooster_chardonnet.wav": ("https://upload.wikimedia.org/wikipedia/commons/4/40/Coq_qui_chante_%28DenisChardonnet%29.wav", "CC0", "DenisChardonnet"),
    "rooster_medium.ogg": ("https://upload.wikimedia.org/wikipedia/commons/0/0d/Medium_rooster_crowing.ogg", "Public domain", "alys"),
    "rooster_small.ogg": ("https://upload.wikimedia.org/wikipedia/commons/c/c5/Small_rooster_crowing.ogg", "Public domain", "alys"),
    "hen_egg.ogg": ("https://upload.wikimedia.org/wikipedia/commons/4/44/Hen_announcing_shes_lain_an_egg.ogg", "Public domain", "alys"),
    "sparrow.oga": ("https://upload.wikimedia.org/wikipedia/commons/a/aa/Joseph_Sardin_-_Passer_domesticus_tschilp_call.oga", "CC0", "Joseph Sardin"),
    "birds_waking.ogg": ("https://upload.wikimedia.org/wikipedia/commons/3/33/R%C3%A9veil_des_oiseaux.ogg", "CC0", "Joseph Sardin"),
}


def fetch(name: str) -> Path:
    CACHE.mkdir(exist_ok=True)
    p = CACHE / name
    if not p.exists():
        req = urllib.request.Request(SOURCES[name][0], headers={"User-Agent": UA})
        p.write_bytes(urllib.request.urlopen(req, timeout=60).read())
    return p


def strip_skeleton(p: Path) -> Path:
    """有的 ogg 带一条 Ogg Skeleton 流（fishead / fisbone），libsndfile 读不了：把那条流的页去掉，别的页原样留着"""
    b = p.read_bytes()
    if b"fishead" not in b[:200]:
        return p
    out, skip, i = [], set(), 0
    while i < len(b):
        nseg = b[i + 26]
        size = 27 + nseg + sum(b[i + 27:i + 27 + nseg])
        serial = struct.unpack("<I", b[i + 14:i + 18])[0]
        body = b[i + 27 + nseg:i + size]
        if body.startswith((b"fishead", b"fisbone")):
            skip.add(serial)
        if serial not in skip:
            out.append(b[i:i + size])
        i += size
    q = p.with_name(p.stem + "_v.ogg")
    q.write_bytes(b"".join(out))
    return q


def load(name: str, start: float = 0, end: float | None = None) -> np.ndarray:
    a, sr = sf.read(str(strip_skeleton(fetch(name))), always_2d=True)
    a = a.mean(1)
    a = a[int(start * sr):int(end * sr) if end else None]
    return resample(a, sr)


def resample(a: np.ndarray, sr: int) -> np.ndarray:
    """频域重采样到 SR（先截掉新奈奎斯特以上的）"""
    if sr == SR:
        return a
    n = int(round(len(a) * SR / sr))
    spec = np.fft.rfft(a)
    keep = n // 2 + 1
    spec = spec[:keep] if len(spec) >= keep else np.pad(spec, (0, keep - len(spec)))
    return np.fft.irfft(spec, n) * (n / len(a))


def band(a: np.ndarray, lo: float = 0, hi: float = SR / 2, soft: float = 1.3) -> np.ndarray:
    """柔和的带通（频域乘一个平滑的窗）"""
    f = np.fft.rfftfreq(len(a), 1 / SR)
    g = np.ones_like(f)
    if lo > 0:
        g *= 1 / (1 + (lo / np.maximum(f, 1)) ** (2 * soft))
    if hi < SR / 2:
        g *= 1 / (1 + (f / hi) ** (2 * soft))
    return np.fft.irfft(np.fft.rfft(a) * g, len(a))


def denoise(a: np.ndarray, quiet: tuple[float, float], amount: float = 1.6) -> np.ndarray:
    """谱减降噪：用 quiet 那一段（秒）当底噪，比底噪大不了多少的格子压下去"""
    n, hop = 1024, 256
    win = np.hanning(n)
    pad = np.pad(a, (n, n))
    frames = np.lib.stride_tricks.sliding_window_view(pad, n)[::hop] * win
    S = np.fft.rfft(frames, axis=1)
    q0, q1 = int((quiet[0] * SR + n) / hop), int((quiet[1] * SR + n) / hop)
    noise = np.abs(S[q0:q1]).mean(0)
    mag = np.abs(S)
    gain = np.clip(1 - amount * noise / (mag + 1e-9), 0.06, 1)
    # 时间上抹平一点，免得「水声」
    k = np.ones(3) / 3
    gain = np.apply_along_axis(lambda g: np.convolve(g, k, "same"), 0, gain)
    y = np.fft.irfft(S * gain, n, axis=1) * win
    out = np.zeros(len(pad))
    for i, f in enumerate(y):
        out[i * hop:i * hop + n] += f
    return out[n:n + len(a)] / (np.sum(win ** 2) / hop)


def fade(a: np.ndarray, fin: float = 0.02, fout: float = 0.15) -> np.ndarray:
    a = a.copy()
    i, o = int(fin * SR), int(fout * SR)
    if i:
        a[:i] *= np.linspace(0, 1, i) ** 2
    if o:
        a[-o:] *= np.linspace(1, 0, o) ** 2
    return a


def room(a: np.ndarray, sec: float = 0.7, wet: float = 0.16, seed: int = 1) -> np.ndarray:
    """一点户外的混响（指数衰减的噪声卷积），声音像是从场地另一头传来"""
    rng = np.random.default_rng(seed)
    t = np.arange(int(sec * SR)) / SR
    ir = rng.standard_normal(len(t)) * np.exp(-t * 6.9 / sec)
    ir = band(ir, 300, 5000)
    ir /= np.sqrt(np.sum(ir ** 2))
    tail = np.pad(np.convolve(a, ir), (0, 1))[:len(a) + len(t)]
    dry = np.pad(a, (0, len(t)))
    return dry * (1 - wet) + tail * wet * 2.2


def peak(a: np.ndarray, level: float = 0.7) -> np.ndarray:
    return a * (level / (np.abs(a).max() + 1e-9))


def save(name: str, a: np.ndarray) -> None:
    pcm = np.int16(np.clip(a, -1, 1) * 32767)
    sf.write(str(OUT / f"{name}.wav"), pcm, SR, subtype="PCM_16")
    print(f"{name}.wav  {len(a) / SR:.2f} s")


# ---------------------------------------------------------------- 合成的鸣禽


def chirp(f0: float, f1: float, sec: float, curve: float = 1.0, amp: float = 1.0) -> np.ndarray:
    """一个音：频率从 f0 滑到 f1（curve 控制快慢），带一点二次谐波，两头圆"""
    n = int(sec * SR)
    x = np.linspace(0, 1, n)
    f = f0 + (f1 - f0) * x ** curve
    ph = 2 * np.pi * np.cumsum(f) / SR
    env = np.sin(np.pi * x) ** 0.8
    return amp * env * (np.sin(ph) + 0.12 * np.sin(2 * ph))


def phrase(parts: list[tuple[np.ndarray, float]]) -> np.ndarray:
    """(音, 这个音后面空多久) 依次排开"""
    out = []
    for s, gap in parts:
        out += [s, np.zeros(int(gap * SR))]
    return np.concatenate(out)


def bird_finch(seed: int) -> np.ndarray:
    """下行的一串颤音，越来越快，最后一个上挑的花腔"""
    rng = np.random.default_rng(seed)
    parts = []
    f = 5200
    for k in range(11):
        f *= 0.965
        d = 0.055 - k * 0.002
        parts.append((chirp(f * 1.08, f * 0.9, d, amp=0.7 + 0.03 * k), 0.022 + rng.uniform(0, 0.006)))
    parts.append((chirp(3300, 5600, 0.16, curve=1.6), 0.0))
    return phrase(parts)


def bird_tit(seed: int) -> np.ndarray:
    """高、低两个音来回三遍（tee-cher tee-cher）"""
    rng = np.random.default_rng(seed)
    parts = []
    for _ in range(3):
        parts.append((chirp(6100, 5800, 0.08), 0.03))
        parts.append((chirp(4500, 4300, 0.11, amp=0.85), 0.09 + rng.uniform(0, 0.02)))
    return phrase(parts)


def bird_robin(seed: int) -> np.ndarray:
    """忽高忽低的婉转短句"""
    rng = np.random.default_rng(seed)
    parts = []
    for _ in range(8):
        a, b = rng.uniform(2800, 6800), rng.uniform(2800, 6800)
        parts.append((chirp(a, b, rng.uniform(0.05, 0.14), curve=rng.uniform(0.6, 1.8), amp=rng.uniform(0.6, 1)), rng.uniform(0.02, 0.07)))
    return phrase(parts)


# ---------------------------------------------------------------- 风


def breeze(sec: float, seed: int = 5) -> np.ndarray:
    """很轻的风：低通的噪声，音量和音色慢慢起伏（首尾一样，好循环）"""
    rng = np.random.default_rng(seed)
    n = int(sec * SR)
    noise = np.cumsum(rng.standard_normal(n))  # 布朗噪声
    noise -= np.convolve(noise, np.ones(4001) / 4001, "same")
    noise = band(noise, 80, 900)
    t = np.arange(n) / n
    swell = 0.55 + 0.45 * np.sin(2 * np.pi * (2 * t + 0.1)) * np.sin(2 * np.pi * (3 * t))
    return noise / (np.abs(noise).max() + 1e-9) * swell


def loop(a: np.ndarray, cross: float) -> np.ndarray:
    """尾巴 cross 秒和开头交叉淡化，首尾接上没有缝"""
    c = int(cross * SR)
    head, body, tail = a[:c], a[c:-c], a[-c:]
    w = np.linspace(0, 1, c)
    return np.concatenate([tail * (1 - w) + head * w, body])


def main() -> None:
    # 底：一群鸟早上醒来（挑一段不太密的），去掉低频的嗡声、高频收一点；混很轻的风
    birds = load("birds_waking.ogg", 118, 143.5)
    birds = band(birds, 220, 7000)
    bed = loop(birds, 1.5)
    bed = bed / np.sqrt(np.mean(bed ** 2)) * 0.08
    wind = breeze(len(bed) / SR)
    bed = peak(bed + wind * 0.05, 0.7)
    save("farm_bed", bed)

    # 公鸡：干净的那只原样，另外两只底噪大，先降噪；都放远一点
    roosters = [
        load("rooster_chardonnet.wav", 0.08, 2.26),
        denoise(load("rooster_medium.ogg", 0.0, 5.7), (0.1, 1.3))[int(2.75 * SR):],
        denoise(load("rooster_small.ogg", 0.0, 4.3), (0.3, 2.4))[int(2.55 * SR):],
    ]
    for i, a in enumerate(roosters):
        a = band(a, 300, 6000)
        save(f"farm_rooster_{i}", peak(fade(room(fade(a, 0.03, 0.2), 0.8, 0.18, i)), 0.7))

    # 母鸡：一段咯咯咯、一段咯咯哒
    hens = [load("hen_egg.ogg", 0.25, 2.45), load("hen_egg.ogg", 3.85, 6.85)]
    for i, a in enumerate(hens):
        a = band(a, 250, 7000)
        save(f"farm_hen_{i}", peak(fade(room(fade(a, 0.02, 0.15), 0.5, 0.12, 10 + i)), 0.65))

    # 鸣禽：合成三句；麻雀：录音里的两声
    for i, a in enumerate([bird_finch(1), bird_tit(2), bird_robin(3)]):
        save(f"farm_bird_{i}", peak(fade(room(band(a, 1500, 9000), 0.6, 0.2, 20 + i), 0.01, 0.1), 0.5))
    sparrow = load("sparrow.oga", 0.05, 1.15)
    save("farm_bird_3", peak(fade(room(band(sparrow, 1200, 9000), 0.5, 0.15, 30)), 0.55))


if __name__ == "__main__":
    main()
