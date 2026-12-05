// ./run.sh level-gen [起] [止]：按 herd_plan.json 生成关卡文件和俯视图册。
// 每关换种子出一批候选（都验过不用道具能清空），挑开局可走数、碰撞数离目标最近的。同一份规模表每次生成结果一样。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encode, generate, GenParams, measure, Measure } from '../../assets/scripts/core/herd/level';
import { HerdLevel } from '../../assets/scripts/core/herd/rules';

interface PlanLevel extends GenParams {
  id: number;
  open: number;
  bumps: number;
}
const ROOT = join(__dirname, '..', '..');
const plan = JSON.parse(readFileSync(join(__dirname, 'herd_plan.json'), 'utf8')) as { candidates: number; levels: PlanLevel[] };
const OUT = join(ROOT, 'assets', 'resources', 'config', 'levels');
const ATLAS = join(ROOT, '..', 'docs', 'levels');
const from = Number(process.argv[2] ?? 1);
const to = Number(process.argv[3] ?? 9999);

const SKIN = ['#fbfaf5', '#3b3a3a', '#d99a6c', '#f2d16b'];
const INK = ['#2b2b2b', '#ffffff', '#2b2b2b', '#2b2b2b'];
const ARROW = ['↑', '→', '↓', '←'];

function svg(lv: HerdLevel): string {
  const c = 30;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 ${lv.w * c + 12} ${lv.h * c + 12}" width="${lv.w * c + 12}" height="${lv.h * c + 12}" font-family="sans-serif">`];
  out.push(`<rect x="-6" y="-6" width="${lv.w * c + 12}" height="${lv.h * c + 12}" fill="#d9c7a3"/><rect width="${lv.w * c}" height="${lv.h * c}" fill="#9ccc65"/>`);
  for (let x = 0; x <= lv.w; x++) out.push(`<path d="M${x * c} 0V${lv.h * c}" stroke="#8abf55" stroke-width="1"/>`);
  for (let y = 0; y <= lv.h; y++) out.push(`<path d="M0 ${y * c}H${lv.w * c}" stroke="#8abf55" stroke-width="1"/>`);
  lv.units.forEach((u, i) => {
    const x = u.x * c + 2;
    const y = u.y * c + 2;
    const w = u.w * c - 4;
    const h = u.h * c - 4;
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="${SKIN[u.skin % SKIN.length]}" stroke="#5d4037" stroke-width="1.5"/>`);
    // 头那一端画一条深色带
    const band = 6;
    const hx = u.dir === 1 ? x + w - band : x;
    const hy = u.dir === 2 ? y + h - band : y;
    const hw = u.dir === 1 || u.dir === 3 ? band : w;
    const hh = u.dir === 0 || u.dir === 2 ? band : h;
    out.push(`<rect x="${hx}" y="${hy}" width="${hw}" height="${hh}" rx="3" fill="#e57373"/>`);
    out.push(`<text x="${x + w / 2}" y="${y + h / 2 + 4}" font-size="11" text-anchor="middle" fill="${INK[u.skin % INK.length]}">${ARROW[u.dir]}${i}</text>`);
  });
  out.push('</svg>');
  return out.join('\n');
}

mkdirSync(OUT, { recursive: true });
mkdirSync(ATLAS, { recursive: true });
const rows: string[] = [];
for (const p of plan.levels) {
  if (p.id < from || p.id > to) continue;
  let best: { lv: HerdLevel; m: Measure; score: number } | null = null;
  for (let k = 0; k < plan.candidates; k++) {
    const lv = generate(p, p.id, p.id * 1000 + k);
    if (!lv) continue;
    const m = measure(lv);
    // 目标不要碰撞的关（教学关）：有碰撞的候选直接排到最后
    const score = Math.abs(m.open - p.open) + Math.abs(m.bumps - p.bumps) + (p.bumps === 0 && m.locked > 0 ? 1000 : 0);
    if (!best || score < best.score) best = { lv, m, score };
  }
  if (!best) throw new Error(`第 ${p.id} 关没有摆出能清空的候选，调规模`);
  const name = String(p.id).padStart(4, '0');
  writeFileSync(join(OUT, `level_${name}.json`), JSON.stringify(encode(best.lv)) + '\n');
  writeFileSync(join(ATLAS, `${name}.svg`), svg(best.lv) + '\n');
  const kinds = [0, 0, 0, 0];
  for (const u of best.lv.units) kinds[u.kind]++;
  rows.push(`|[${p.id}](${name}.svg)|${p.w}×${p.h}|${best.lv.units.length}|${kinds[0]} / ${kinds[1]} / ${kinds[2]} / ${kinds[3]}|${best.m.open}|${best.m.bumps}|${best.m.locked}|`);
  console.log(`第 ${p.id} 关：${best.lv.units.length} 只，开局可走 ${best.m.open}，参考解碰撞 ${best.m.bumps}，不撞会剩 ${best.m.locked}`);
}
if (from === 1 && to === 9999) {
  const md = [
    '# 关卡图册',
    '',
    '`./run.sh level-gen` 生成，不要手改。绿色是场地，红边是头，数字是关卡文件里的下标。',
    '',
    '|关|场地|只数|普通 / 小 / 长 / 大|开局可走|参考解碰撞|不撞会剩|',
    '|---:|---|---:|---|---:|---:|---:|',
    ...rows,
    '',
    ...plan.levels.map((p) => `## 第 ${p.id} 关\n\n![第 ${p.id} 关](${String(p.id).padStart(4, '0')}.svg)\n`),
  ];
  writeFileSync(join(ATLAS, 'README.md'), md.join('\n'));
}
