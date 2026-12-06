// ./run.sh level-gen [起] [止]：按 herd_plan.json 生成关卡文件和俯视图册。
// 每关换种子出一批候选（都验过不用道具能清空），挑开局可走数、碰撞数离目标最近的。同一份规模表每次生成结果一样。
// 生成完（只生成一段也一样）图册总表按现有的每个关卡文件重新量一遍；--atlas 只重做图册，不生成。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode, encode, generate, GenParams, LevelFile, measure, Measure } from '../../assets/scripts/core/herd/level';
import { HerdLevel, route, TAG } from '../../assets/scripts/core/herd/rules';

interface PlanLevel extends GenParams {
  id: number;
  open: number;
  bumps: number;
}
const ROOT = join(__dirname, '..', '..');
const plan = JSON.parse(readFileSync(join(__dirname, 'herd_plan.json'), 'utf8')) as { candidates: number; levels: PlanLevel[] };
const OUT = join(ROOT, 'assets', 'resources', 'config', 'levels');
const ATLAS = join(ROOT, '..', 'docs', 'levels');
const atlasOnly = process.argv.includes('--atlas');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const from = Number(args[0] ?? 1);
const to = Number(args[1] ?? 9999);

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
    // 锁着的金边、拴着的绳子色虚线边、背剪刀的蓝边、背炸弹的红边
    const edge =
      u.tag === TAG.LOCK
        ? ['#e0a800', 3.5, '']
        : u.tag === TAG.ROPE
          ? ['#a0522d', 3.5, ' stroke-dasharray="5 3"']
          : u.tag === TAG.SCISSORS
            ? ['#1e88e5', 3.5, '']
            : u.tag === TAG.BOMB
              ? ['#d32f2f', 3.5, '']
              : u.tag === TAG.HOME
                ? ['#6d4c41', 3.5, ' stroke-dasharray="2 3"']
                : u.tag === TAG.TIMER
                  ? ['#ef6c00', 3.5, '']
                  : u.tag === TAG.SLEEP
                    ? ['#5c6bc0', 3.5, ' stroke-dasharray="6 2"']
                    : u.tag === TAG.LINK
                      ? ['#8d6e63', 3.5, '']
                      : ['#5d4037', 1.5, ''];
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="${SKIN[u.skin % SKIN.length]}" stroke="${edge[0]}" stroke-width="${edge[1]}"${edge[2]}/>`);
    // 头那一端画一条深色带
    const band = 6;
    const hx = u.dir === 1 ? x + w - band : x;
    const hy = u.dir === 2 ? y + h - band : y;
    const hw = u.dir === 1 || u.dir === 3 ? band : w;
    const hh = u.dir === 0 || u.dir === 2 ? band : h;
    out.push(`<rect x="${hx}" y="${hy}" width="${hw}" height="${hh}" rx="3" fill="#e57373"/>`);
    out.push(`<text x="${x + w / 2}" y="${y + h / 2 + 4}" font-size="11" text-anchor="middle" fill="${INK[u.skin % INK.length]}">${ARROW[u.dir]}${i}</text>`);
    const mark = u.tag === TAG.LOCK ? `锁${u.n}` : u.tag === TAG.ROPE ? `绳${u.n}` : u.tag === TAG.SCISSORS ? '剪' : u.tag === TAG.BOMB ? `弹${u.n}` : u.tag === TAG.HOME ? '桩' : u.tag === TAG.TIMER ? `时${u.n}` : u.tag === TAG.SLEEP ? '睡' : '';
    if (mark) out.push(`<text x="${x + w / 2}" y="${y + h / 2 + 16}" font-size="10" text-anchor="middle" fill="#b71c1c">${mark}</text>`);
  });
  // 拴在一起的两只：中心连一道粗线
  lv.units.forEach((u, i) => {
    const j = (u.n ?? 0) - 1;
    if (u.tag !== TAG.LINK || j <= i) return;
    const v = lv.units[j];
    out.push(`<path d="M${(u.x + u.w / 2) * c} ${(u.y + u.h / 2) * c}L${(v.x + v.w / 2) * c} ${(v.y + v.h / 2) * c}" stroke="#6d4c41" stroke-width="5" stroke-linecap="round"/>`);
  });
  // 拖拉机：路线画成一道灰色宽带，起点一个红方块
  for (const m of lv.movers ?? []) {
    const cells = route(m.path, lv.w);
    const d = cells.map((k, n) => `${n ? 'L' : 'M'}${((k % lv.w) + 0.5) * c} ${(Math.floor(k / lv.w) + 0.5) * c}`).join('');
    out.push(`<path d="${d}" fill="none" stroke="#757575" stroke-opacity="0.55" stroke-width="16" stroke-linejoin="round"/>`);
    out.push(`<rect x="${(cells[0] % lv.w) * c + 4}" y="${Math.floor(cells[0] / lv.w) * c + 4}" width="${c - 8}" height="${c - 8}" rx="4" fill="#dd503c"/>`);
  }
  // 笼子：粗边框 + 角上的数（木头棕、灌木深绿）
  for (const c of lv.cages ?? []) {
    const col = c.look === 1 ? '#2e7d32' : '#795548';
    out.push(`<rect x="${c.x * 30}" y="${c.y * 30}" width="${c.w * 30}" height="${c.h * 30}" fill="none" stroke="${col}" stroke-width="5" stroke-dasharray="10 4"/>`);
    out.push(`<rect x="${c.x * 30 + c.w * 15 - 20}" y="${(c.y + c.h) * 30 - 12}" width="40" height="22" rx="5" fill="#fff3d6" stroke="${col}" stroke-width="2"/>`);
    out.push(`<text x="${c.x * 30 + c.w * 15}" y="${(c.y + c.h) * 30 + 4}" font-size="14" font-weight="bold" text-anchor="middle" fill="${col}">${c.n}</text>`);
  }
  out.push('</svg>');
  return out.join('\n');
}

mkdirSync(OUT, { recursive: true });
mkdirSync(ATLAS, { recursive: true });
const fileOf = (id: number): string => join(OUT, `level_${String(id).padStart(4, '0')}.json`);

for (const p of plan.levels) {
  if (atlasOnly || p.id < from || p.id > to) continue;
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
  writeFileSync(fileOf(p.id), JSON.stringify(encode(best.lv)) + '\n');
  console.log(`第 ${p.id} 关：${best.lv.units.length} 只，开局可走 ${best.m.open}，参考解碰撞 ${best.m.bumps}，不撞会剩 ${best.m.locked}`);
}

// 图册：做好的每一关从关卡文件重新量
const rows: string[] = [];
const made: number[] = [];
for (const p of plan.levels) {
  if (!existsSync(fileOf(p.id))) continue;
  const lv = decode(JSON.parse(readFileSync(fileOf(p.id), 'utf8')) as LevelFile);
  const m = measure(lv);
  const name = String(p.id).padStart(4, '0');
  writeFileSync(join(ATLAS, `${name}.svg`), svg(lv) + '\n');
  made.push(p.id);
  const kinds = [0, 0, 0, 0];
  for (const u of lv.units) kinds[u.kind]++;
  const tagged = (t: number): number[] => lv.units.filter((u) => u.tag === t).map((u) => u.n ?? 0);
  const special = [
    ...tagged(TAG.LOCK).map((n) => `锁 ${n}`),
    ...tagged(TAG.ROPE).map((n) => `绳 ${n}`),
    ...(tagged(TAG.SCISSORS).length ? [`剪刀 × ${tagged(TAG.SCISSORS).length}`] : []),
    ...(tagged(TAG.BOMB).length ? [`炸弹 × ${tagged(TAG.BOMB).length}`] : []),
    ...(tagged(TAG.HOME).length ? [`木桩 × ${tagged(TAG.HOME).length}`] : []),
    ...tagged(TAG.TIMER).map((n) => `计时 ${n} 秒`),
    ...(tagged(TAG.SLEEP).length ? [`睡觉 × ${tagged(TAG.SLEEP).length}`] : []),
    ...(tagged(TAG.LINK).length ? [`拴一起 × ${tagged(TAG.LINK).length / 2} 对`] : []),
    ...(lv.movers?.length ? [`拖拉机 × ${lv.movers.length}`] : []),
    ...(lv.cages ?? []).map((c) => `${c.look === 1 ? '灌木' : '木'}笼 ${c.n}`),
  ].join('、');
  rows.push(`|[${p.id}](${name}.svg)|${lv.w}×${lv.h}|${lv.units.length}|${kinds[0]} / ${kinds[1]} / ${kinds[2]} / ${kinds[3]}|${special || '—'}|${m.open}|${m.bumps}|${m.locked}|`);
}
const md = [
  '# 关卡图册',
  '',
  '`./run.sh level-gen` 生成，不要手改。绿色是场地，红边是头，数字是关卡文件里的下标。金边是上锁的（锁 N：还要放走 N 只），棕色虚线边是拴着绳子的（绳 N：N 圈），蓝边是背剪刀的，红边是背炸弹的（弹 N：经得起 N 次碰撞），棕色点线边是拴在木桩上的（桩），橙边是背计时炸弹的（时 N：N 秒），蓝紫虚线边是在睡觉的（睡），中心连着粗棕线的两只是拴在一起的；粗虚线框是笼子（木笼 / 灌木笼 N：还要放走 N 只才开），灰色宽带是拖拉机的路线（红方块是它开局停的地方）。',
  '',
  '|关|场地|只数|普通 / 小 / 马 / 大公牛|特殊的牛|开局可走|参考解碰撞|不撞会剩|',
  '|---:|---|---:|---|---|---:|---:|---:|',
  ...rows,
  '',
  ...made.map((id) => `## 第 ${id} 关\n\n![第 ${id} 关](${String(id).padStart(4, '0')}.svg)\n`),
];
writeFileSync(join(ATLAS, 'README.md'), md.join('\n'));
console.log(`图册：${made.length} 关`);
