#!/usr/bin/env python3
"""背景音乐（局外、局内都放）：自己写的谱子，用真实乐器采样渲染（FluidR3_GM 音色库，MIT 许可，同 instruments.py）。

用户 2026-12-06 定：要《星露谷物语》开场曲那种风格（旋律、和声是这里原创的，不照任何现成曲子）；主旋律的乐器是用户在
六个小样（--demo）里挑的马林巴（木琴，LEAD）。局外放，局内也放、声音小一点（config/herd.json 的 ambience.musicVolume）。

  C 大调（和局内音效同调），4/4，每分钟 112 拍，32 小节一圈（约 69 秒），首尾相接循环：
  A   8 小节  主旋律；木吉他扫弦、低音、沙锤
  A'  8 小节  主旋律变奏，停在属和弦上；加弦乐拨奏、弦乐铺底
  B   8 小节  主旋律往低处走、长音多，单簧管接一条副旋律，竖琴分解和弦、弦乐铺底
  A'' 8 小节  主旋律再来一遍，钟琴高八度叠一层，竖琴、弦乐拨奏；最后一小节落回主和弦，接回开头
  每一轨单独渲染、按目标响度配比（STEMS）叠起来，加一点混响；混响尾巴绕回开头，循环接缝听不出。
  演奏加了一点点人味：起音前后差几毫秒、力度有起伏（固定种子，每次跑出来一样）。

写出 assets/resources/audio/bgm.wav（44.1 kHz、16 位、单声道，响度按 BS.1770 调到 TARGET_LUFS），
再跑 node client/tools/audio/bgm_mp3.mjs（或 ./run.sh art-compress）转成进包的 bgm.mp3（转完 wav 会删掉）。

用法：python3 client/tools/audio/bgm.py <FluidR3_GM.sf2 的路径> [--lead 乐器] [--demo 小样.wav]
  乐器见 LEADS；--demo 只出前 16 小节、结尾淡出，写到给的路径，不动游戏里的文件
  音色库：Debian 的 fluid-soundfont 源码包（fluid-soundfont_3.1.orig.tar.gz）里的 FluidR3_GM.sf2，不进仓库
依赖：pip install --no-deps tinysoundfont；pip install numpy
"""
import sys
import wave
from pathlib import Path

import numpy as np
import tinysoundfont

SR = 44100
OUT = Path(__file__).resolve().parents[2] / "assets" / "resources" / "audio"
BPM = 112
BEAT = 60 / BPM
EIGHTH = BEAT / 2
BAR = BEAT * 4
BARS = 32
LOOP = BARS * BAR
TAIL = 3.0  # 渲染时多留的尾巴（混响、余音），最后绕回开头
TARGET_LUFS = -20.0
PEAK_DB = -1.5

# GM 音色号
FLUTE, RECORDER, PANFLUTE, CLARINET, GUITAR, BASS, PIZZ, STRINGS, HARP, GLOCK, MARIMBA = 73, 74, 75, 71, 25, 32, 45, 48, 46, 9, 12
DRUMS = "drums"  # 打击乐组：36 大鼓、54 铃鼓、70 沙锤
# 主旋律用什么吹：名字 → [(音色, 移几个八度, 这一层比主层轻多少 dB)]。默认 LEAD；--lead 名字 换着听
LEADS = {
    "flute": [(FLUTE, 0, 0)],
    "woodwinds": [(FLUTE, 0, 0), (CLARINET, -1, 5)],  # 长笛加低八度的单簧管：小管弦乐团开场曲的那种木管齐奏
    "recorder": [(RECORDER, 0, 0)],
    "panflute": [(PANFLUTE, 0, 0)],
    "marimba": [(MARIMBA, 0, 0)],
    "glock": [(GLOCK, 0, 0)],
}
LEAD = "marimba"  # 用户 2026-12-06 在六个小样里挑的第 5 个
# 各轨的目标响度（dB，只量它在响的那几段的 RMS），主次在这里定：主旋律最前，吉他其次，别的垫在后面
STEMS = {"lead": -17.0, "guitar": -23.0, "bass": -24.0, "counter": -24.0, "pizz": -26.0, "harp": -27.0,
         "strings": -28.0, "glock": -29.0, "drums": -30.0}

NOTE = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def m(name: str) -> int:
    """音名转 MIDI 号：C4 = 60，F#4、Bb3 这样写升降"""
    k = NOTE[name[0]]
    rest = name[1:]
    if rest[0] == "#":
        k += 1
        rest = rest[1:]
    elif rest[0] == "b":
        k -= 1
        rest = rest[1:]
    return 12 * (int(rest) + 1) + k


# ---------- 谱子 ----------
# 旋律：每小节一串 (音名, 几个八分音符)，音名 None 是休止；每小节加起来 8 个八分
MEL_A = [
    [("E5", 1), ("G5", 1), ("C6", 2), ("B5", 1), ("C6", 1), ("D6", 2)],
    [("B5", 3), ("G5", 1), ("D5", 2), ("G5", 2)],
    [("A5", 1), ("B5", 1), ("C6", 2), ("E6", 2), ("D6", 1), ("C6", 1)],
    [("C6", 3), ("A5", 1), ("F5", 4)],
    [("E5", 1), ("G5", 1), ("C6", 2), ("B5", 1), ("C6", 1), ("E6", 2)],
    [("F6", 2), ("E6", 1), ("D6", 1), ("C6", 2), ("A5", 2)],
    [("B5", 1), ("C6", 1), ("D6", 2), ("G5", 2), ("B5", 2)],
    [("C6", 6), (None, 2)],
]
MEL_A2 = [
    [("E5", 1), ("G5", 1), ("C6", 2), ("B5", 1), ("C6", 1), ("D6", 2)],
    [("B5", 3), ("G5", 1), ("D6", 2), ("B5", 2)],
    [("C6", 1), ("B5", 1), ("A5", 2), ("E5", 2), ("A5", 2)],
    [("C6", 2), ("A5", 1), ("C6", 1), ("F6", 4)],
    [("E6", 2), ("D6", 1), ("C6", 1), ("G5", 2), ("C6", 2)],
    [("A5", 1), ("B5", 1), ("C6", 2), ("D6", 2), ("C6", 1), ("A5", 1)],
    [("B5", 2), ("G5", 2), ("A5", 1), ("B5", 1), ("C6", 1), ("D6", 1)],
    [("D6", 6), (None, 2)],
]
MEL_B = [
    [("A5", 3), ("G5", 1), ("F5", 2), ("A5", 2)],
    [("G5", 3), ("F5", 1), ("D5", 2), ("G5", 2)],
    [("E5", 2), ("G5", 2), ("B5", 2), ("G5", 2)],
    [("A5", 4), ("C6", 2), ("B5", 2)],
    [("A5", 3), ("F5", 1), ("D5", 2), ("F5", 2)],
    [("G5", 3), ("E5", 1), ("B4", 2), ("E5", 2)],
    [("A5", 2), ("C6", 2), ("F6", 2), ("E6", 1), ("D6", 1)],
    [("D6", 2), ("B5", 2), ("G5", 1), ("A5", 1), ("B5", 1), ("D6", 1)],
]
# 单簧管的副旋律（只在 B 段），二分音符为主
CLAR_B = [
    [("C5", 4), ("A4", 4)],
    [("B4", 4), ("D5", 4)],
    [("B4", 8)],
    [("C5", 4), ("E5", 4)],
    [("D5", 4), ("F5", 4)],
    [("E5", 4), ("B4", 4)],
    [("C5", 8)],
    [("B4", 4), ("D5", 4)],
]
CHORDS_A = ["C", "G", "Am", "F", "C", "F", "G", "C"]
CHORDS_A2 = ["C", "G", "Am", "F", "C", "F", "G", "G"]
CHORDS_B = ["F", "G", "Em", "Am", "Dm", "Em", "F", "G"]
# 吉他的开放和弦按法（从低到高）
GUITAR_VOICING = {
    "C": ["C3", "E3", "G3", "C4", "E4"],
    "G": ["G2", "B2", "D3", "G3", "B3", "G4"],
    "Am": ["A2", "E3", "A3", "C4", "E4"],
    "F": ["F2", "C3", "F3", "A3", "C4", "F4"],
    "Em": ["E2", "B2", "E3", "G3", "B3", "E4"],
    "Dm": ["D3", "A3", "D4", "F4"],
}
ROOT = {"C": "C2", "G": "G2", "Am": "A2", "F": "F2", "Em": "E2", "Dm": "D2"}
TRIAD = {
    "C": ["C4", "E4", "G4"], "G": ["B3", "D4", "G4"], "Am": ["A3", "C4", "E4"],
    "F": ["A3", "C4", "F4"], "Em": ["B3", "E4", "G4"], "Dm": ["A3", "D4", "F4"],
}
# 扫弦：一小节 8 个八分里哪几下扫、往下（1）还是往上（-1）：下 · 下 上 · 上 下 上
STRUM = [(0, 1, 1.0), (2, 1, 0.8), (3, -1, 0.6), (5, -1, 0.65), (6, 1, 0.8), (7, -1, 0.6)]


def score(rng: np.random.Generator, lead: str) -> list:
    """整首的音符：(起始秒, 轨, 音色, MIDI 号, 力度, 时值秒)"""
    notes = []

    def jitter(ms: float = 6) -> float:
        return float(rng.normal(0, ms / 1000))

    def melody(track, prog, bars, start_bar: int, vel: float, legato: float = 0.92, octave: int = 0) -> None:
        for b, bar in enumerate(bars):
            t = (start_bar + b) * BAR
            for i, (name, n) in enumerate(bar):
                if name is not None:
                    # 句首、强拍重一点
                    accent = 8 if i == 0 else (3 if i % 2 == 0 else 0)
                    v = vel + accent + rng.normal(0, 4)
                    notes.append((t + jitter(5), track, prog, m(name) + 12 * octave, int(np.clip(v, 30, 127)), n * EIGHTH * legato))
                t += n * EIGHTH

    def lead_part(bars, start_bar: int, vel: float, legato: float = 0.92) -> None:
        for prog, octave, down in LEADS[lead]:
            melody("lead", prog, bars, start_bar, vel - down * 2, legato, octave)

    def guitar(chords, start_bar: int, vel: float) -> None:
        for b, ch in enumerate(chords):
            keys = [m(k) for k in GUITAR_VOICING[ch]]
            t0 = (start_bar + b) * BAR
            for pos, way, k in STRUM:
                t = t0 + pos * EIGHTH + jitter(4)
                strings = keys if way > 0 else keys[::-1][:4]  # 往上扫只扫到高的几根
                for j, key in enumerate(strings):
                    v = vel * k * (1 - 0.06 * j) + rng.normal(0, 3)
                    notes.append((t + j * 0.009, "guitar", GUITAR, key, int(np.clip(v, 20, 127)), EIGHTH * 2.2))

    def bass(chords, start_bar: int, vel: float) -> None:
        for b, ch in enumerate(chords):
            r = m(ROOT[ch])
            fifth = r + 7 if r + 7 <= m("C3") else r - 5
            t0 = (start_bar + b) * BAR
            notes.append((t0 + jitter(3), "bass", BASS, r, int(vel + rng.normal(0, 3)), BEAT * 1.8))
            notes.append((t0 + 2 * BEAT + jitter(3), "bass", BASS, fifth, int(vel - 8 + rng.normal(0, 3)), BEAT * 1.4))
            notes.append((t0 + 3.5 * BEAT + jitter(3), "bass", BASS, r, int(vel - 14 + rng.normal(0, 3)), BEAT * 0.45))

    def pad(chords, start_bar: int, vel: float) -> None:
        for b, ch in enumerate(chords):
            t0 = (start_bar + b) * BAR
            for key in TRIAD[ch]:
                notes.append((t0, "strings", STRINGS, m(key), int(vel), BAR * 1.02))

    def pizz(chords, start_bar: int, vel: float) -> None:
        for b, ch in enumerate(chords):
            t0 = (start_bar + b) * BAR
            for beat in (1, 3):
                for key in TRIAD[ch]:
                    notes.append((t0 + beat * BEAT + jitter(4), "pizz", PIZZ, m(key) + 12, int(vel + rng.normal(0, 4)), BEAT * 0.5))

    def harp(chords, start_bar: int, vel: float) -> None:
        """竖琴分解和弦：每小节往上一串、往下一串，十六分音符"""
        for b, ch in enumerate(chords):
            t0 = (start_bar + b) * BAR
            tri = [m(k) for k in TRIAD[ch]]
            up = tri + [k + 12 for k in tri] + [tri[0] + 24]
            run = up + up[-2:0:-1]
            for i, key in enumerate(run[:16]):
                notes.append((t0 + i * EIGHTH / 2 + jitter(3), "harp", HARP, key, int(vel + rng.normal(0, 4) - (6 if i % 4 else 0)), EIGHTH * 2))

    def perc(start_bar: int, bars: int, kick: bool) -> None:
        for b in range(bars):
            t0 = (start_bar + b) * BAR
            for e in range(8):
                v = (52 if e % 2 else 38) + rng.normal(0, 5)
                notes.append((t0 + e * EIGHTH + jitter(4), "drums", DRUMS, 70, int(np.clip(v, 20, 127)), EIGHTH))
            for beat in (1, 3):
                notes.append((t0 + beat * BEAT + jitter(4), "drums", DRUMS, 54, int(58 + rng.normal(0, 4)), BEAT))
            if kick:
                for beat in (0, 2):
                    notes.append((t0 + beat * BEAT + jitter(3), "drums", DRUMS, 36, int(70 + rng.normal(0, 4)), BEAT))

    # A：0–7，A'：8–15，B：16–23，A''：24–31
    lead_part(MEL_A, 0, 92)
    lead_part(MEL_A2, 8, 94)
    lead_part(MEL_B, 16, 84, legato=0.97)
    lead_part(MEL_A, 24, 98)
    melody("counter", CLARINET if lead != "woodwinds" else FLUTE, CLAR_B, 16, 70, legato=0.98, octave=0 if lead != "woodwinds" else 1)
    if lead != "glock":
        melody("glock", GLOCK, MEL_A, 24, 70, legato=0.6, octave=1)
    for start, chords in ((0, CHORDS_A), (8, CHORDS_A2), (16, CHORDS_B), (24, CHORDS_A)):
        guitar(chords, start, 60 if start != 16 else 50)
        bass(chords, start, 84 if start != 16 else 74)
    pizz(CHORDS_A2, 8, 62)
    pizz(CHORDS_A, 24, 58)
    harp(CHORDS_B, 16, 60)
    harp(CHORDS_A, 24, 54)
    pad(CHORDS_A2, 8, 50)
    pad(CHORDS_B, 16, 58)
    pad(CHORDS_A, 24, 54)
    perc(0, 16, kick=True)
    perc(16, 8, kick=False)
    perc(24, 8, kick=True)
    return [(max(0.0, n[0]),) + n[1:] for n in notes]


# ---------- 渲染 ----------
class Renderer:
    def __init__(self, sf2: str) -> None:
        self.synth = tinysoundfont.Synth(samplerate=SR)
        self.sf = self.synth.sfload(sf2)

    def stem(self, notes: list, length: float) -> np.ndarray:
        """一轨（单声道）。轨里每种音色一个通道"""
        chans: dict = {}
        for _, _, prog, _, _, _ in notes:
            if prog in chans:
                continue
            ch = 9 if prog == DRUMS else [c for c in range(16) if c != 9][len([p for p in chans if p != DRUMS])]
            if prog == DRUMS:
                self.synth.program_select(ch, self.sf, 128, 0, True)
            else:
                self.synth.program_select(ch, self.sf, 0, prog)
            chans[prog] = ch
        ev = []
        for t, _, prog, key, vel, dur in notes:
            ch = chans[prog]
            ev.append((t, 1, ch, key, int(vel)))
            ev.append((t + dur, 0, ch, key, 0))
        ev.sort(key=lambda e: (e[0], e[1]))
        out = []
        pos = 0
        for t, on, ch, key, vel in ev:
            n = int(t * SR) - pos
            if n > 0:
                out.append(np.frombuffer(bytes(self.synth.generate(n)), dtype=np.float32).copy())
                pos += n
            if on:
                self.synth.noteon(ch, key, vel)
            else:
                self.synth.noteoff(ch, key)
        n = int(length * SR) - pos
        if n > 0:
            out.append(np.frombuffer(bytes(self.synth.generate(n)), dtype=np.float32).copy())
        # 余音放干净，下一轨从安静开始
        self.synth.generate(int(SR * 4))
        x = np.concatenate(out).reshape(-1, 2).mean(axis=1).astype(np.float64)
        return x[: int(length * SR)]


def reverb(x: np.ndarray, seconds: float = 1.4, wet: float = 0.16) -> np.ndarray:
    """小房间混响：衰减的噪声当冲激响应，频域卷积；高频衰得快一点（先低通再乘包络）"""
    rng = np.random.default_rng(7)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    ir = rng.normal(0, 1, n) * np.exp(-t * 6.9 / seconds)
    k = np.ones(6) / 6
    ir = np.convolve(ir, k, mode="same")
    ir[: int(0.012 * SR)] = 0  # 早期反射前留一点空
    ir /= np.sqrt((ir ** 2).sum())
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    y = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[: len(x)]
    return x + wet * y


def k_weight(x: np.ndarray) -> np.ndarray:
    """BS.1770 的 K 计权（一个高架、一个高通），在频域里乘"""
    def biquad(b: list[float], a: list[float], w: np.ndarray) -> np.ndarray:
        z = np.exp(-1j * w)
        return (b[0] + b[1] * z + b[2] * z * z) / (a[0] + a[1] * z + a[2] * z * z)

    w = 2 * np.pi * np.fft.rfftfreq(len(x), 1 / SR) / SR
    k = np.tan(np.pi * 1681.974450955533 / SR)
    q = 0.7071752369554196
    vh = 10 ** (3.999843853973347 / 20)
    vb = vh ** 0.4996667741545416
    a0 = 1 + k / q + k * k
    shelf = biquad([(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0],
                   [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], w)
    k = np.tan(np.pi * 38.13547087602444 / SR)
    q = 0.5003270373238773
    a0 = 1 + k / q + k * k
    high = biquad([1, -2, 1], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], w)
    return np.fft.irfft(np.fft.rfft(x) * shelf * high, len(x))


def lufs(x: np.ndarray) -> float:
    """整段的响度：400 毫秒一块、重叠 75%，去掉 -70 以下的和比平均低 10 以上的"""
    y = k_weight(x)
    blk = int(SR * 0.4)
    ms = np.array([np.mean(y[i:i + blk] ** 2) for i in range(0, len(y) - blk + 1, blk // 4)])
    level = -0.691 + 10 * np.log10(np.maximum(ms, 1e-12))
    ms = ms[level > -70]
    level = -0.691 + 10 * np.log10(ms)
    ms = ms[level > -0.691 + 10 * np.log10(ms.mean()) - 10]
    return float(-0.691 + 10 * np.log10(ms.mean()))


def main() -> None:
    args = sys.argv[1:]
    if not args:
        raise SystemExit("用法：python3 client/tools/audio/bgm.py <FluidR3_GM.sf2 的路径> [--lead 名字] [--demo 输出.wav]")
    sf2 = args[0]
    lead = args[args.index("--lead") + 1] if "--lead" in args else LEAD
    demo = Path(args[args.index("--demo") + 1]) if "--demo" in args else None
    if lead not in LEADS:
        raise SystemExit(f"--lead 只能是 {', '.join(LEADS)}")
    notes = score(np.random.default_rng(20261206), lead)
    r = Renderer(sf2)
    length = LOOP + TAIL
    mix = np.zeros(int(length * SR))
    for track, db in STEMS.items():
        sel = [n for n in notes if n[1] == track]
        if not sel:
            continue
        s = r.stem(sel, length)
        # 只量它在响的那几段（副旋律、钟琴只在一段里出现，按整首平均会被抬得太响）
        blk = int(0.05 * SR)
        ms = np.array([np.mean(s[i:i + blk] ** 2) for i in range(0, int(LOOP * SR) - blk, blk)])
        rms = np.sqrt(np.mean(ms[ms > ms.max() * 1e-4]))
        mix += s / max(rms, 1e-9) * 10 ** (db / 20)
    mix = reverb(mix)
    # 尾巴绕回开头：循环时上一圈的余音、混响接到下一圈开头
    n = int(LOOP * SR)
    out = mix[:n].copy()
    out[: len(mix) - n] += mix[n:]
    gain = TARGET_LUFS - lufs(out)
    peak = 20 * np.log10(np.abs(out).max()) + gain
    if peak > PEAK_DB:
        gain -= peak - PEAK_DB
        peak = PEAK_DB
    out *= 10 ** (gain / 20)
    if demo:
        # 试听小样：只要前 16 小节（A、A'），结尾淡出两秒
        cut = int(16 * BAR * SR)
        out = mix[:cut + int(2 * SR)] * 10 ** (gain / 20)
        out[cut:] *= np.linspace(1, 0, len(out) - cut) ** 2
    path = demo or OUT / "bgm.wav"
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(np.round(np.clip(out, -1, 1) * 32767).astype("<i2").tobytes())
    print(f"✓ {path.name}（主旋律 {lead}）{len(out) / SR:.1f} 秒，峰值 {peak:.1f} dB")
    if not demo:
        print("  再跑 node client/tools/audio/bgm_mp3.mjs 转成 bgm.mp3")


if __name__ == "__main__":
    main()
