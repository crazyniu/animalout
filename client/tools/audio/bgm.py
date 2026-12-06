#!/usr/bin/env python3
"""背景音乐（局外放的那条）：一首现成的 CC0 农场小曲，转成进包的格式。

  曲子  Apple Cider（循环版），Zane Little Music，CC0 1.0
  出处  https://opengameart.org/content/apple-cider-juiced 里的 apple_cider_loop.wav
        （单曲页 https://opengameart.org/content/apple-cider，能在线试听）
  许可见同目录 LICENSE-bgm.txt。

用户 2026-12-06 定：背景音乐要农场音乐，《星露谷物语》那种风格，找开源的。
原来那条是 synth.py 合成的木琴小曲，不用了。

第一次跑会把原文件下载到 client/tools/audio/.bgm/（30 MB，不进仓库），核对 SHA-256。
原文件 44.1 kHz 立体声、86.4 秒：每分钟 100 拍的 36 小节，作者做好的首尾相接的循环。然后：
  1. 左右声道并成一个（手机喇叭本来就是一个；同样的码率，一个声道比两个声道的音质好）
  2. 按 ITU-R BS.1770 量响度，调到 TARGET_LUFS
  3. 写出 assets/resources/audio/bgm.wav（44.1 kHz、16 位、单声道）
再跑 node client/tools/audio/bgm_mp3.mjs（或 ./run.sh art-compress）转成进包的 bgm.mp3
（64 kbps，约 0.7 MB；转完 wav 会删掉）。

采样率不降到 22.05 kHz：码率定了文件就一样大，44.1 kHz 留得住笛子、口哨、吉他的高频。
换曲子：改 SOURCE 和 LICENSE-bgm.txt；要整段首尾相接的循环版，不要带结尾的。

用法: python3 client/tools/audio/bgm.py
依赖: numpy
"""
import hashlib
import struct
import urllib.request
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
CACHE = HERE / ".bgm"
OUT = HERE.parents[1] / "assets" / "resources" / "audio"
UA = "audio-tools/1.0 (CC0 music fetch)"

# 文件名、地址、SHA-256
SOURCE = (
    "apple_cider_loop.wav",
    "https://opengameart.org/sites/default/files/apple_cider_loop.wav",
    "afb73875b0485e12f71094683a6df58ed2b2fd92c493d93a9db07bed00e0177c",
)

# 调到多响（单声道按 BS.1770 量）。原来那条木琴曲是 -22.3；这首低音多，小喇叭放不出来，
# 所以定得比它高一点：-20 时在手机喇叭上比原来小 1 dB 左右，耳机里大 2 dB 左右。
# 游戏里再乘 services/audio.ts 的 MUSIC_VOLUME
TARGET_LUFS = -20.0
# 调完以后峰值不超过这么多（留给 mp3 解出来多出的那一点）
PEAK_DB = -1.5


def fetch() -> Path:
    name, url, sha = SOURCE
    CACHE.mkdir(exist_ok=True)
    p = CACHE / name
    if not p.exists():
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        p.write_bytes(urllib.request.urlopen(req, timeout=300).read())
    got = hashlib.sha256(p.read_bytes()).hexdigest()
    if got != sha:
        raise SystemExit(f"{p} 的 SHA-256 对不上（{got}）：文件换过了，先重新核对许可再改 SOURCE")
    return p


def read_wav(p: Path) -> tuple[int, np.ndarray]:
    """读 wav：16 / 24 / 32 位整数或 32 位浮点。返回采样率和 [样本, 声道] 的数组"""
    buf = p.read_bytes()
    if buf[:4] != b"RIFF" or buf[8:12] != b"WAVE":
        raise SystemExit(f"{p} 不是 wav")
    off, fmt, data = 12, None, None
    while off + 8 <= len(buf):
        cid = buf[off:off + 4]
        size = struct.unpack("<I", buf[off + 4:off + 8])[0]
        body = buf[off + 8:off + 8 + size]
        if cid == b"fmt ":
            tag, ch, rate, _, _, bits = struct.unpack("<HHIIHH", body[:16])
            if tag == 0xFFFE and len(body) >= 26:
                tag = struct.unpack("<H", body[24:26])[0]
            fmt = (tag, ch, rate, bits)
        elif cid == b"data":
            data = body
        off += 8 + size + (size % 2)
    if fmt is None or data is None:
        raise SystemExit(f"{p} 缺 fmt 或 data 块")
    tag, ch, rate, bits = fmt
    if tag == 3 and bits == 32:
        a = np.frombuffer(data, "<f4").astype(np.float64)
    elif tag == 1 and bits == 16:
        a = np.frombuffer(data, "<i2").astype(np.float64) / 32768
    elif tag == 1 and bits == 24:
        raw = np.frombuffer(data[:len(data) // 3 * 3], np.uint8).reshape(-1, 3).astype(np.int32)
        v = raw[:, 0] | (raw[:, 1] << 8) | (raw[:, 2] << 16)
        a = np.where(v >= 1 << 23, v - (1 << 24), v).astype(np.float64) / (1 << 23)
    elif tag == 1 and bits == 32:
        a = np.frombuffer(data, "<i4").astype(np.float64) / (1 << 31)
    else:
        raise SystemExit(f"{p} 的格式不认识（tag {tag}，{bits} 位）")
    return rate, a[:len(a) // ch * ch].reshape(-1, ch)


def k_weight(m: np.ndarray, rate: int) -> np.ndarray:
    """BS.1770 的 K 计权（一个高架、一个高通），在频域里乘"""
    def biquad(b: list[float], a: list[float], w: np.ndarray) -> np.ndarray:
        z = np.exp(-1j * w)
        return (b[0] + b[1] * z + b[2] * z * z) / (a[0] + a[1] * z + a[2] * z * z)

    n = len(m)
    w = 2 * np.pi * np.fft.rfftfreq(n, 1 / rate) / rate
    k = np.tan(np.pi * 1681.974450955533 / rate)
    q = 0.7071752369554196
    vh = 10 ** (3.999843853973347 / 20)
    vb = vh ** 0.4996667741545416
    a0 = 1 + k / q + k * k
    shelf = biquad([(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0],
                   [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], w)
    k = np.tan(np.pi * 38.13547087602444 / rate)
    q = 0.5003270373238773
    a0 = 1 + k / q + k * k
    high = biquad([1, -2, 1], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], w)
    return np.fft.irfft(np.fft.rfft(m) * shelf * high, n)


def lufs(m: np.ndarray, rate: int) -> float:
    """整段的响度：400 毫秒一块、重叠 75%，去掉 -70 以下的和比平均低 10 以上的"""
    y = k_weight(m, rate)
    blk = int(rate * 0.4)
    ms = np.array([np.mean(y[i:i + blk] ** 2) for i in range(0, len(y) - blk + 1, blk // 4)])
    level = -0.691 + 10 * np.log10(np.maximum(ms, 1e-12))
    ms = ms[level > -70]
    level = -0.691 + 10 * np.log10(ms)
    ms = ms[level > -0.691 + 10 * np.log10(ms.mean()) - 10]
    return float(-0.691 + 10 * np.log10(ms.mean()))


def main() -> None:
    rate, a = read_wav(fetch())
    m = a.mean(axis=1)
    was = lufs(m, rate)
    gain = TARGET_LUFS - was
    peak = 20 * np.log10(np.abs(m).max()) + gain
    if peak > PEAK_DB:
        gain -= peak - PEAK_DB
        peak = PEAK_DB
    m = m * 10 ** (gain / 20)
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / "bgm.wav"), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(rate)
        f.writeframes(np.round(m * 32767).astype("<i2").tobytes())
    print(f"✓ bgm.wav {len(m) / rate:.1f} 秒，{rate} Hz：响度 {was:.1f} → {was + gain:.1f}，峰值 {peak:.1f} dB")
    print("  再跑 node client/tools/audio/bgm_mp3.mjs 转成 bgm.mp3")


if __name__ == "__main__":
    main()
