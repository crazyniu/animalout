// 关卡生成：按规模随机摆满，再用求解器验一遍「不用道具能清空」，清不完就改掉卡住的那几只再验。
// 生成是离线做的（tools/level/gen.ts），结果写成关卡文件，带参考解；游戏里只读文件。
import { Rng } from '../rng/rng';
import { CALF, Cage, Dir, DX, DY, exitable, footprint, GameState, held, HerdLevel, inside, route, TAG, Unit } from './rules';
import { Solution, solve, SolveOptions, SOLVE_DEFAULT } from './solver';

export interface GenParams {
  /** 场地格数 */
  w: number;
  h: number;
  /** 四边各留几格不摆 */
  padX: number;
  padY: number;
  /** 要摆几只 */
  count: number;
  /** 四种体型的比重：普通、小、长、大 */
  mix: readonly number[];
  /**
   * 各体型先定死摆几只（普通、小、长、大；不写 = 都按 mix 抽）。马、大公牛这种一关只有几只的用它：
   * 先摆这些（大的先摆，占地大的后摆容易放不下），剩下的只数再按 mix 抽
   */
  fixed?: readonly number[];
  /**
   * 特殊的牛（都挑普通牛来挂）：lock 每把锁上的数（几把锁就几个数），rope 每头拴着的牛几圈绳子，scissors 几头背剪刀，
   * bomb 每头背炸弹的经得起几次碰撞（参考游戏都是 3），home 几头拴在木桩上，timer 每个计时炸弹几秒。
   * 绳子最多的那头的圈数不能比剪刀多（剪不完就解不开）。
   * 计时炸弹不影响能不能清空，摆完验过以后才挂：挑挡路的不多的（先放走挡路的、每只按 TIMER_PACE 秒算来得及），开局就能走的不挑。
   * sleep 几头在睡觉。link 拴几对：摆完验过以后，挑挨着、朝向一样（或者背对背、掉一只头就一样）的两只普通牛拴上，拴上还能清空才留
   */
  tags?: {
    lock?: readonly number[];
    rope?: readonly number[];
    scissors?: number;
    bomb?: readonly number[];
    home?: number;
    timer?: readonly number[];
    sleep?: number;
    link?: number;
  };
  /** 笼子（5×5，位置随机、互不重叠）：n 还要放走几只才开，look 长相（0 木头围栏、1 灌木围栏） */
  cages?: readonly { n: number; look?: number }[];
  /** 拖拉机的路线（拐角点 x、y 连着写，见 rules.ts 的 Mover）：路线上的格子不摆牛，笼子不压路线 */
  movers?: readonly (readonly number[])[];
  /** 各花色的比重 */
  skins: readonly number[];
  /**
   * 摆每一只时试几个位置、挑四周最空的那个（不写或 1 = 随手摆）。
   * 数越大牛和牛之间的空隙越匀：同样的只数，少一些肩并肩挤成一片的，每一只都看得清
   */
  spread?: number;
}

export interface Measure {
  /** 开局能直接走出去的 */
  open: number;
  /** 参考解里撞了几次 */
  bumps: number;
  /** 只靠直接走出去（不撞）会剩下几只 */
  locked: number;
}

function weighted(rng: Rng, weights: readonly number[]): number {
  let sum = 0;
  for (const v of weights) sum += v;
  let r = rng.randf() * sum;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** 两只在同一条道上脸对脸：谁也出不去，只能靠道具，生成时不许出现 */
function faceToFace(a: Unit, b: Unit): boolean {
  if ((a.dir + 2) % 4 !== b.dir) return false;
  if (a.dir === 1 || a.dir === 3) {
    if (a.y >= b.y + b.h || b.y >= a.y + a.h) return false;
    const right = a.dir === 1 ? a : b;
    const left = a.dir === 1 ? b : a;
    return right.x < left.x;
  }
  if (a.x >= b.x + b.w || b.x >= a.x + a.w) return false;
  const down = a.dir === 2 ? a : b;
  const up = a.dir === 2 ? b : a;
  return down.y < up.y;
}

/** 笼子边长（格），照参考游戏 */
export const CAGE_SIZE = 5;

/** 有没有一部分在笼子里、一部分在外面（骑在围栏上） */
function straddles(c: Cage, u: Unit): boolean {
  const overlap = u.x < c.x + c.w && c.x < u.x + u.w && u.y < c.y + c.h && c.y < u.y + u.h;
  return overlap && !inside(c, u);
}

class Layout {
  units: Unit[] = [];
  cages: Cage[] = [];
  private grid: Uint8Array;
  constructor(private p: GenParams) {
    this.grid = new Uint8Array(p.w * p.h);
    // 拖拉机的路留出来
    for (const path of p.movers ?? []) for (const c of route(path, p.w)) this.grid[c] = 1;
  }

  fits(u: Unit, skip = -1): boolean {
    const p = this.p;
    if (u.x < p.padX || u.y < p.padY || u.x + u.w > p.w - p.padX || u.y + u.h > p.h - p.padY) return false;
    // 不骑在围栏上；小牛不关进笼子（它们自己找路，关着没意思）
    for (const c of this.cages) if (straddles(c, u) || (u.kind === CALF && inside(c, u))) return false;
    for (let y = u.y; y < u.y + u.h; y++) for (let x = u.x; x < u.x + u.w; x++) if (this.grid[y * p.w + x]) return false;
    for (let i = 0; i < this.units.length; i++) if (i !== skip && faceToFace(u, this.units[i])) return false;
    return true;
  }

  private paint(u: Unit, v: number): void {
    for (let y = u.y; y < u.y + u.h; y++) for (let x = u.x; x < u.x + u.w; x++) this.grid[y * this.p.w + x] = v;
  }

  add(u: Unit): void {
    this.units.push(u);
    this.paint(u, 1);
  }

  removeAt(i: number): void {
    this.paint(this.units[i], 0);
    this.units.splice(i, 1);
  }

  /** 这只四周挨着几格别的牛（顺着身子的两条长边挨着的算两份）：挑位置时取最小的 */
  contact(u: Unit): number {
    const p = this.p;
    const occ = (x: number, y: number): number => (x < 0 || y < 0 || x >= p.w || y >= p.h ? 0 : this.grid[y * p.w + x]);
    let n = 0;
    for (let x = u.x; x < u.x + u.w; x++) n += (occ(x, u.y - 1) + occ(x, u.y + u.h)) * (u.w > u.h ? 2 : 1);
    for (let y = u.y; y < u.y + u.h; y++) n += (occ(u.x - 1, y) + occ(u.x + u.w, y)) * (u.h > u.w ? 2 : 1);
    return n;
  }

  /**
   * 摆一只：随机试 tries 个位置，挑四周最空的（一个都放不下返回 false）。
   * 体型先抽好再找位置：要是每个位置各抽各的，占地小的四周总是更空，挑出来的会全是小牛
   */
  placeSpread(rng: Rng, cells: readonly number[], tries: number, kind = weighted(rng, this.p.mix)): boolean {
    const p = this.p;
    let best: Unit | null = null;
    let least = 0;
    for (let t = 0; t < tries; t++) {
      const c = rng.pick(cells);
      const x = c % p.w;
      const y = Math.floor(c / p.w);
      const dir = rng.rangeI(0, 3) as Dir;
      const u: Unit = { x, y, ...footprint(kind, dir), dir, kind, skin: 0 };
      if (!this.fits(u)) continue;
      const n = this.contact(u);
      if (!best || n < least) {
        best = u;
        least = n;
      }
      if (n === 0) break;
    }
    if (!best) return false;
    best.skin = weighted(rng, p.skins);
    this.add(best);
    return true;
  }

  /** 在 (x, y) 试着摆一只：体型不给就按比重抽，朝向随机 */
  tryPlace(rng: Rng, x: number, y: number, kind = weighted(rng, this.p.mix)): boolean {
    const first = rng.rangeI(0, 3);
    for (let k = 0; k < 4; k++) {
      const dir = ((first + k) % 4) as Dir;
      const u: Unit = { x, y, ...footprint(kind, dir), dir, kind, skin: weighted(rng, this.p.skins) };
      if (!this.fits(u)) continue;
      this.add(u);
      return true;
    }
    return false;
  }

  /** 原地掉头，会造成脸对脸就不掉 */
  flip(i: number): boolean {
    const u = this.units[i];
    const v: Unit = { ...u, dir: ((u.dir + 2) % 4) as Dir };
    for (let j = 0; j < this.units.length; j++) if (j !== i && faceToFace(v, this.units[j])) return false;
    this.units[i] = v;
    return true;
  }
}

/** 摆一关。摆不出能清空的返回 null（调用方换种子） */
export function generate(p: GenParams, id: number, seed: number, opt: SolveOptions = SOLVE_DEFAULT): HerdLevel | null {
  const rng = new Rng(seed);
  const lay = new Layout(p);
  // 笼子先定位置：离场地边至少一格，互不重叠
  for (const def of p.cages ?? []) {
    let placed = false;
    for (let t = 0; t < 200 && !placed; t++) {
      const c: Cage = { x: rng.rangeI(1, p.w - CAGE_SIZE - 1), y: rng.rangeI(1, p.h - CAGE_SIZE - 1), w: CAGE_SIZE, h: CAGE_SIZE, n: def.n, look: def.look ?? 0 };
      if (lay.cages.some((o) => c.x < o.x + o.w && o.x < c.x + c.w && c.y < o.y + o.h && o.y < c.y + c.h)) continue;
      const road = (p.movers ?? []).flatMap((path) => route(path, p.w));
      if (road.some((k) => inside(c, { x: k % p.w, y: Math.floor(k / p.w), w: 1, h: 1 }))) continue;
      lay.cages.push(c);
      placed = true;
    }
    if (!placed) return null;
  }
  const cells: number[] = [];
  for (let y = p.padY; y < p.h - p.padY; y++) for (let x = p.padX; x < p.w - p.padX; x++) cells.push(y * p.w + x);
  const spread = Math.max(1, p.spread ?? 1);
  /** 随机找个地方摆一只（kind 不给就按比重抽） */
  const scatter = (kind?: number): boolean => {
    if (spread > 1) return lay.placeSpread(rng, cells, spread, kind);
    const c = rng.pick(cells);
    return lay.tryPlace(rng, c % p.w, Math.floor(c / p.w), kind);
  };
  /** 一定要摆上一只 kind：随机撒不下就逐格找 */
  const place = (kind: number): boolean => {
    for (let t = 0; t < 60; t++) if (scatter(kind)) return true;
    const order = cells.slice();
    rng.shuffle(order);
    for (const c of order) if (lay.tryPlace(rng, c % p.w, Math.floor(c / p.w), kind)) return true;
    return false;
  };
  // 定死只数的先摆，占地大的先
  const fixed = p.fixed ?? [];
  for (const kind of [3, 2, 1, 0]) for (let k = 0; k < (fixed[kind] ?? 0); k++) if (!place(kind)) return null;
  // 定了小牛只数的关：最后补空当时，放不下普通牛的小坑塞小牛（小牛比 fixed 多出几只，但摆得满）
  const calves = (fixed[CALF] ?? 0) > 0;
  /** 逐格补到只数 */
  const fill = (): void => {
    rng.shuffle(cells);
    for (const c of cells) {
      if (lay.units.length >= p.count) break;
      const x = c % p.w;
      const y = Math.floor(c / p.w);
      if (!lay.tryPlace(rng, x, y) && calves) lay.tryPlace(rng, x, y, CALF);
    }
  };
  // 再随机撒，撒不满逐格补
  for (let t = 0; t < p.count * 30 && lay.units.length < p.count; t++) scatter();
  fill();
  if (lay.units.length < p.count) return null;
  // 特殊的牛：随机挑普通牛挂上
  const tags: [number, number][] = [];
  for (const n of p.tags?.lock ?? []) tags.push([TAG.LOCK, n]);
  for (const n of p.tags?.rope ?? []) tags.push([TAG.ROPE, n]);
  for (let k = 0; k < (p.tags?.scissors ?? 0); k++) tags.push([TAG.SCISSORS, 0]);
  for (const n of p.tags?.bomb ?? []) tags.push([TAG.BOMB, n]);
  for (let k = 0; k < (p.tags?.home ?? 0); k++) tags.push([TAG.HOME, 0]);
  for (let k = 0; k < (p.tags?.sleep ?? 0); k++) tags.push([TAG.SLEEP, 1]);
  const plain = lay.units.filter((u) => u.kind === 0);
  if (plain.length < tags.length) return null;
  rng.shuffle(plain);
  tags.forEach(([tag, n], k) => Object.assign(plain[k], { tag, n }));

  // 清不完：卡住的里面挑一只掉头（掉不了就挪走重摆），再验
  for (let round = 0; round < 80; round++) {
    const lv: HerdLevel = { id, w: p.w, h: p.h, units: lay.units.map((u) => ({ ...u })), solution: [] };
    if (lay.cages.length) lv.cages = lay.cages.map((c) => ({ ...c }));
    if (p.movers?.length) lv.movers = p.movers.map((path) => ({ path: [...path] }));
    const start = GameState.from(lv);
    // 开局就能自己走掉的小牛不要：还没点它就跑了
    let fix = exitable(start).filter((k) => lv.units[k].kind === CALF);
    if (fix.length === 0) {
      const sol = solve(start, opt);
      if (sol.left === 0) {
        const fin = links(lv, p.tags?.link ?? 0, rng, opt, sol);
        if (!fin || !timers(lv, p.tags?.timer ?? [], GameState.from(lv), rng)) return null;
        lv.solution = fin.steps;
        return lv;
      }
      fix = sol.stuck;
    }
    const i = rng.pick(fix);
    if (rng.randf() < 0.7 && lay.flip(i)) continue;
    // 挪走重摆：定死只数的体型、特殊的牛原样摆回一只，只数不变
    const { kind, tag, n } = lay.units[i];
    lay.removeAt(i);
    if (((fixed[kind] ?? 0) > 0 || tag) && !place(kind)) return null;
    if (tag) Object.assign(lay.units[lay.units.length - 1], { tag, n });
    for (let t = 0; t < 200 && lay.units.length < p.count; t++) scatter();
    if (lay.units.length < p.count) fill();
    if (lay.units.length < p.count) return null;
  }
  return null;
}

/**
 * 拴 pairs 对：挨着、同一条轴的两只普通牛（并排：朝向一样、肩并肩；前后：一只跟在另一只身后），朝向相反的掉一只头。
 * 一对一对试，拴上还能清空才留。凑不够返回 null；够了返回最后的参考解
 */
function links(lv: HerdLevel, pairs: number, rng: Rng, opt: SolveOptions, sol: Solution): Solution | null {
  if (pairs <= 0) return sol;
  const start = GameState.from(lv);
  const ok = (u: Unit, i: number): boolean => u.kind === 0 && !u.tag && start.units[i]?.cage === undefined;
  const cand: [number, number][] = [];
  lv.units.forEach((a, i) => {
    if (!ok(a, i)) return;
    lv.units.forEach((b, j) => {
      if (j <= i || !ok(b, j) || a.dir % 2 !== b.dir % 2) return;
      const side = a.dir % 2 === 0 ? a.y === b.y && Math.abs(a.x - b.x) === a.w : a.x === b.x && Math.abs(a.y - b.y) === a.h;
      const line = a.dir % 2 === 0 ? a.x === b.x && Math.abs(a.y - b.y) === a.h : a.y === b.y && Math.abs(a.x - b.x) === a.w;
      if (side || line) cand.push([i, j]);
    });
  });
  rng.shuffle(cand);
  const used = new Set<number>();
  let made = 0;
  let last = sol;
  for (const [i, j] of cand) {
    if (made >= pairs) break;
    if (used.has(i) || used.has(j)) continue;
    const b = lv.units[j];
    const keep = { ...b };
    const flip = b.dir !== lv.units[i].dir;
    if (flip) {
      const v: Unit = { ...b, dir: lv.units[i].dir };
      if (lv.units.some((o, k) => k !== j && faceToFace(v, o))) continue;
      lv.units[j] = v;
    }
    Object.assign(lv.units[i], { tag: TAG.LINK, n: j + 1 });
    Object.assign(lv.units[j], { tag: TAG.LINK, n: i + 1 });
    const s = GameState.from(lv);
    const next = exitable(s).length > 0 ? solve(s, opt) : null;
    if (next && next.left === 0) {
      used.add(i).add(j);
      made++;
      last = next;
      continue;
    }
    delete lv.units[i].tag;
    delete lv.units[i].n;
    lv.units[j] = keep;
  }
  return made >= pairs ? last : null;
}

/** 计时炸弹给玩家留的：先放走挡路的每一只算几秒（挡路的 n 只，挂的秒数至少 (n + 1) × 这么多） */
export const TIMER_PACE = 3;

/**
 * 挡在第 i 只出路上的（连挡着挡路的那些也算进来，一直追下去）：玩家想尽快放它走，至少要先放走这些。
 * 路上有关着的笼子、锁着拴着的、拴在木桩上的，返回 null（快不了，不挑它挂计时炸弹）
 */
export function blockers(s: GameState, i: number, cap = 40): Set<number> | null {
  const out = new Set<number>();
  const todo = [i];
  while (todo.length) {
    const k = todo.pop()!;
    const u = s.units[k]!;
    const dx = DX[u.dir];
    const dy = DY[u.dir];
    const cells: number[] = [];
    if (dx !== 0) {
      for (let x = dx > 0 ? u.x + u.w : u.x - 1; x >= 0 && x < s.w; x += dx) for (let y = u.y; y < u.y + u.h; y++) cells.push(y * s.w + x);
    } else {
      for (let y = dy > 0 ? u.y + u.h : u.y - 1; y >= 0 && y < s.h; y += dy) for (let x = u.x; x < u.x + u.w; x++) cells.push(y * s.w + x);
    }
    for (const c of cells) {
      const v = s.grid[c];
      if (v === 0) continue;
      if (v > s.units.length) return null;
      const j = v - 1;
      if (j === i || out.has(j)) continue;
      const b = s.units[j]!;
      if (held(b) || b.tag === TAG.HOME || b.tag === TAG.LINK) return null;
      out.add(j);
      if (out.size > cap) return null;
      if (b.kind !== CALF) todo.push(j);
    }
  }
  return out;
}

/**
 * 挂计时炸弹：挑开局走不了、挡路的不多（放得走）、没挂别的普通牛。挑不出来返回 false（这一份候选不要）
 */
function timers(lv: HerdLevel, secs: readonly number[], start: GameState, rng: Rng): boolean {
  if (secs.length === 0) return true;
  const open = new Set(exitable(start));
  // 几个计时炸弹一起走秒：秒数短的先挑，后挑的要连前面的（和它们挡路的）一起放得完
  const need = new Set<number>();
  for (const sec of [...secs].sort((a, b) => a - b)) {
    const pick: [number, Set<number>][] = [];
    lv.units.forEach((u, i) => {
      if (need.has(i) || open.has(i) || u.kind !== 0 || u.tag || start.units[i]?.cage !== undefined) return;
      const b = blockers(start, i);
      if (!b || b.size < 2) return;
      const all = new Set([...need, ...b, i]);
      if (all.size * TIMER_PACE <= sec) pick.push([i, all]);
    });
    if (pick.length === 0) return false;
    const [i, all] = rng.pick(pick);
    for (const k of all) need.add(k);
    Object.assign(lv.units[i], { tag: TAG.TIMER, n: sec });
  }
  return true;
}

/** 量一关：开局能走几只、参考解撞几次、不撞会剩几只 */
export function measure(lv: HerdLevel, opt: SolveOptions = SOLVE_DEFAULT): Measure {
  const s = GameState.from(lv);
  return { open: exitable(s).filter((i) => lv.units[i].kind !== CALF).length, bumps: solve(s, opt).bumps, locked: solve(s, { depth: 0, cap: 1 }).left };
}

/** 关卡文件里的写法：每只一行 [x, y, 朝向, 体型, 花色]，特殊的牛后面再跟 [TAG, 数]；占地由体型和朝向算 */
export interface LevelFile {
  id: number;
  w: number;
  h: number;
  units: number[][];
  /** 笼子每个一行 [x, y, 宽, 高, 数, 长相] */
  cages?: number[][];
  /** 拖拉机每台一行：路线的拐角点 x、y 连着写 */
  movers?: number[][];
  solution: number[];
}

export function encode(lv: HerdLevel): LevelFile {
  const row = (u: Unit): number[] => (u.tag ? [u.x, u.y, u.dir, u.kind, u.skin, u.tag, u.n ?? 0] : [u.x, u.y, u.dir, u.kind, u.skin]);
  const f: LevelFile = { id: lv.id, w: lv.w, h: lv.h, units: lv.units.map(row), solution: lv.solution };
  if (lv.cages?.length) f.cages = lv.cages.map((c) => [c.x, c.y, c.w, c.h, c.n, c.look]);
  if (lv.movers?.length) f.movers = lv.movers.map((m) => [...m.path]);
  return f;
}

export function decode(f: LevelFile): HerdLevel {
  const units = f.units.map(([x, y, dir, kind, skin, tag, n]): Unit => {
    const u: Unit = { x, y, ...footprint(kind, dir as Dir), dir: dir as Dir, kind, skin };
    if (tag) Object.assign(u, { tag, n });
    return u;
  });
  const lv: HerdLevel = { id: f.id, w: f.w, h: f.h, units, solution: f.solution };
  if (f.cages?.length) lv.cages = f.cages.map(([x, y, w, h, n, look]) => ({ x, y, w, h, n, look }));
  if (f.movers?.length) lv.movers = f.movers.map((path) => ({ path }));
  return lv;
}
