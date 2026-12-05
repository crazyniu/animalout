// ./run.sh level-verify：进包的关卡逐关按参考解点一遍，必须清空（CI 跑）。
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode, LevelFile } from '../../assets/scripts/core/herd/level';
import { GameState, Status, tap } from '../../assets/scripts/core/herd/rules';

const DIR = join(__dirname, '..', '..', 'assets', 'resources', 'config', 'levels');
const files = readdirSync(DIR).filter((f) => /^level_\d{4}\.json$/.test(f)).sort();
let bad = 0;
for (const f of files) {
  const lv = decode(JSON.parse(readFileSync(join(DIR, f), 'utf8')) as LevelFile);
  const s = GameState.from(lv);
  for (const i of lv.solution) tap(s, i);
  if (s.status !== Status.WON) {
    bad++;
    console.error(`✗ ${f}：按参考解点完还剩 ${s.left} 只`);
  }
}
if (files.length === 0) {
  console.error('✗ 没有关卡文件，先跑 ./run.sh level-gen');
  process.exit(1);
}
if (bad > 0) process.exit(1);
console.log(`✓ ${files.length} 关按参考解都能清空`);
