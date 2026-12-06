// 长的声音转 MP3：背景音乐 bgm.wav（tools/audio/bgm.py，wav 7.6 MB → mp3 约 0.7 MB）和局内的农场环境声 farm_*.wav（tools/audio/farm.py）。
// 音效短、要低延迟，仍用 wav。在 bgm.py / farm.py 之后跑：node tools/audio/bgm_mp3.mjs（./run.sh art-compress 会跑）
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Mp3Encoder } from '@breezystack/lamejs';
const DIR = join(dirname(fileURLToPath(import.meta.url)), '../../assets/resources/audio');

/** 只认 bgm.py / farm.py 写出的格式：PCM 16 位单声道，data 块（采样率照 wav 里写的） */
function readWav(src) {
  const buf = readFileSync(src);
  let off = 12;
  let rate = 22050;
  let data = null;
  while (off < buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') {
      if (buf.readUInt16LE(off + 10) !== 1 || buf.readUInt16LE(off + 22) !== 16) throw new Error(`${src} 要求单声道 16 位`);
      rate = buf.readUInt32LE(off + 12);
    }
    if (id === 'data') data = new Int16Array(buf.buffer.slice(buf.byteOffset + off + 8, buf.byteOffset + off + 8 + size));
    off += 8 + size + (size % 2);
  }
  if (!data) throw new Error(`${src} 没有 data 块`);
  return { buf, rate, data };
}

function toMp3(name, kbps) {
  const src = join(DIR, `${name}.wav`);
  const { buf, rate, data } = readWav(src);
  const enc = new Mp3Encoder(1, rate, kbps);
  const parts = [];
  for (let i = 0; i < data.length; i += 1152) {
    const b = enc.encodeBuffer(data.subarray(i, i + 1152));
    if (b.length) parts.push(Buffer.from(b));
  }
  parts.push(Buffer.from(enc.flush()));
  const out = Buffer.concat(parts);
  writeFileSync(join(DIR, `${name}.mp3`), out);
  rmSync(src);
  rmSync(src + '.meta', { force: true });
  console.log(`✓ ${name}.wav ${(buf.length / 1e6).toFixed(2)} MB → ${name}.mp3 ${(out.length / 1e6).toFixed(2)} MB`);
}

const names = readdirSync(DIR)
  .filter((f) => f.endsWith('.wav') && (f === 'bgm.wav' || f.startsWith('farm_')))
  .map((f) => f.slice(0, -4));
if (names.length === 0) console.log('没有要转的 wav，跳过');
// 背景音乐和环境声的底 64 kbps；一两秒的鸟叫鸡叫 48 kbps 就够
for (const n of names) toMp3(n, n === 'bgm' || n === 'farm_bed' ? 64 : 48);
