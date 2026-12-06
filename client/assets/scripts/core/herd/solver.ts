// 求解器：能直接走出去的先全放走；一只都出不去时，往后搜几步「撞一下换位置」，直到又有能出去的。
// 关卡生成用它保证「不用道具能清空」，提示也用它。搜不到不等于无解（只搜有限几步）。
import { CALF, DX, DY, GameState, moverMark, TAG } from './rules';

export interface SolveOptions {
  /** 卡住时最多连撞几次去找出路 */
  depth: number;
  /** 一次卡住最多看多少个局面 */
  cap: number;
}

export const SOLVE_DEFAULT: SolveOptions = { depth: 4, cap: 20000 };

/** 求解用的紧凑局面：只有位置会变 */
class Lean {
  n = 0;
  w = 0;
  h = 0;
  ux = new Int16Array(0);
  uy = new Int16Array(0);
  uw = new Int8Array(0);
  uh = new Int8Array(0);
  ud = new Int8Array(0);
  /** 小牛：点不动，有出路时自己走 */
  auto = new Uint8Array(0);
  /** 特殊的牛（TAG）和它的数：锁上的数、绳子圈数大于 0 时点不动、走不掉 */
  tag = new Int8Array(0);
  cnt = new Int16Array(0);
  /** 关在第几个笼子里（笼子下标 + 1，没关着是 0）；各笼子还差几只、笼子里的空格（开了清掉） */
  caged = new Int8Array(0);
  cageN = new Int16Array(0);
  cageCells: number[][] = [];
  /** 离场的 x 记成 -1 */
  grid = new Int16Array(0);
  left = 0;
  /** 背炸弹的、睡觉的（下标）：碰撞会改它们的数（炸弹减 1、睡觉的醒），数要算进局面 */
  bombs: number[] = [];
  /** reach 挡住它的那一格上是谁（grid 值 - 1；走得出去是 -1） */
  hit = -1;
  /** go 算拴在一起的两只时，哪只领头撞上（单只就是它自己） */
  lead = -1;
  /** 拖拉机：路线（共用）、在第几格、往哪头开；格子上记的数从 mark0 起（规则见 rules.ts 的 Mover） */
  mcells: number[][] = [];
  mat = new Int16Array(0);
  mstep = new Int8Array(0);
  mark0 = 0;

  static from(s: GameState): Lean {
    const q = new Lean();
    q.n = s.units.length;
    q.w = s.w;
    q.h = s.h;
    q.ux = new Int16Array(q.n).fill(-1);
    q.uy = new Int16Array(q.n);
    q.uw = new Int8Array(q.n);
    q.uh = new Int8Array(q.n);
    q.ud = new Int8Array(q.n);
    q.auto = new Uint8Array(q.n);
    q.tag = new Int8Array(q.n);
    q.cnt = new Int16Array(q.n);
    q.caged = new Int8Array(q.n);
    q.cageN = Int16Array.from(s.cages.map((c) => c.n));
    q.cageCells = s.cages.map((_, k) => {
      const cells: number[] = [];
      const mark = q.n + 1 + k;
      for (let c = 0; c < s.grid.length; c++) if (s.grid[c] === mark) cells.push(c);
      return cells;
    });
    for (let i = 0; i < q.n; i++) {
      const u = s.units[i];
      if (!u) continue;
      q.ux[i] = u.x;
      q.uy[i] = u.y;
      q.uw[i] = u.w;
      q.uh[i] = u.h;
      q.ud[i] = u.dir;
      q.auto[i] = u.kind === CALF ? 1 : 0;
      q.tag[i] = u.tag ?? 0;
      q.cnt[i] = u.n ?? 0;
      q.caged[i] = u.cage === undefined ? 0 : u.cage + 1;
      if (u.tag === TAG.BOMB || u.tag === TAG.SLEEP) q.bombs.push(i);
    }
    q.grid = s.grid.slice();
    q.left = s.left;
    q.mcells = s.movers.map((m) => m.cells);
    q.mat = Int16Array.from(s.movers.map((m) => m.at));
    q.mstep = Int8Array.from(s.movers.map((m) => m.step));
    q.mark0 = moverMark(s, 0);
    return q;
  }

  /** 换一份位置，体型和朝向共用 */
  fork(): Lean {
    const q = new Lean();
    q.n = this.n;
    q.w = this.w;
    q.h = this.h;
    q.ux = this.ux.slice();
    q.uy = this.uy.slice();
    q.uw = this.uw;
    q.uh = this.uh;
    q.ud = this.ud;
    q.auto = this.auto;
    q.tag = this.tag;
    q.cnt = this.cnt.slice();
    q.caged = this.caged.slice();
    q.cageN = this.cageN.slice();
    q.cageCells = this.cageCells;
    q.bombs = this.bombs;
    q.grid = this.grid.slice();
    q.left = this.left;
    q.mcells = this.mcells;
    q.mat = this.mat.slice();
    q.mstep = this.mstep.slice();
    q.mark0 = this.mark0;
    return q;
  }

  paint(i: number, v: number): void {
    for (let y = this.uy[i]; y < this.uy[i] + this.uh[i]; y++) {
      for (let x = this.ux[i]; x < this.ux[i] + this.uw[i]; x++) this.grid[y * this.w + x] = v;
    }
  }

  /** 能走几格；能走出场地返回 -1 */
  reach(i: number): number {
    const dx = DX[this.ud[i]];
    const dy = DY[this.ud[i]];
    const x0 = this.ux[i];
    const y0 = this.uy[i];
    let steps = 0;
    this.hit = -1;
    for (;;) {
      if (dx !== 0) {
        const x = dx > 0 ? x0 + this.uw[i] + steps : x0 - 1 - steps;
        if (x < 0 || x >= this.w) return -1;
        for (let y = y0; y < y0 + this.uh[i]; y++) {
          const v = this.grid[y * this.w + x];
          if (v !== 0) {
            this.hit = v - 1;
            return steps;
          }
        }
      } else {
        const y = dy > 0 ? y0 + this.uh[i] + steps : y0 - 1 - steps;
        if (y < 0 || y >= this.h) return -1;
        for (let x = x0; x < x0 + this.uw[i]; x++) {
          const v = this.grid[y * this.w + x];
          if (v !== 0) {
            this.hit = v - 1;
            return steps;
          }
        }
      }
      steps++;
    }
  }

  /** 和 i 拴在一起、还在场上的那只；没有是 -1（规则见 rules.ts 的 partner） */
  mate(i: number): number {
    if (this.tag[i] !== TAG.LINK || this.cnt[i] <= 0) return -1;
    const j = this.cnt[i] - 1;
    return this.ux[j] >= 0 ? j : -1;
  }

  /** 点 i 能走几格、能出去返回 -1；拴在一起的两只一起算（规则见 rules.ts 的 reachPair）。hit、lead 记下谁撞了谁 */
  go(i: number): number {
    const j = this.mate(i);
    this.lead = i;
    if (j < 0) return this.reach(i);
    this.paint(j, 0);
    const a = this.reach(i);
    const ha = this.hit;
    this.paint(j, j + 1);
    this.paint(i, 0);
    const b = this.reach(j);
    const hb = this.hit;
    this.paint(i, i + 1);
    if (a < 0 && b < 0) {
      this.hit = -1;
      return -1;
    }
    if (a < 0 || (b >= 0 && b < a)) {
      this.lead = j;
      this.hit = hb;
      return b;
    }
    this.hit = ha;
    return a;
  }

  /** i 往前走 steps 格（-1 = 走出场地）踩过的格子记进 out（规则见 rules.ts 的 sweep） */
  sweep(i: number, steps: number, out: Set<number>): void {
    const n = steps < 0 ? Math.max(this.w, this.h) : steps;
    const d = this.ud[i];
    for (let k = 0; k <= n; k++) {
      const x0 = this.ux[i] + DX[d] * k;
      const y0 = this.uy[i] + DY[d] * k;
      if (x0 >= this.w || y0 >= this.h || x0 + this.uw[i] <= 0 || y0 + this.uh[i] <= 0) break;
      for (let y = Math.max(0, y0); y < Math.min(this.h, y0 + this.uh[i]); y++) {
        for (let x = Math.max(0, x0); x < Math.min(this.w, x0 + this.uw[i]); x++) out.add(y * this.w + x);
      }
    }
  }

  /** 点完一下（有拖拉机的关）：能自己走的小牛走掉（路过的格子记进 swept），拖拉机开一格（规则见 rules.ts 的 settle、drive） */
  after(swept: Set<number>): void {
    if (this.mcells.length === 0) return;
    for (let again = true; again; ) {
      again = false;
      for (let i = 0; i < this.n; i++) {
        if (this.ux[i] < 0 || !this.auto[i]) continue;
        const path = this.calfCells(i);
        if (!path) continue;
        for (const c of path) swept.add(c);
        this.remove(i);
        again = true;
      }
    }
    for (let k = 0; k < this.mcells.length; k++) {
      const cells = this.mcells[k];
      if (cells.length < 2) continue;
      if (this.mat[k] + this.mstep[k] < 0 || this.mat[k] + this.mstep[k] >= cells.length) this.mstep[k] = -this.mstep[k];
      const next = cells[this.mat[k] + this.mstep[k]];
      if (this.grid[next] !== 0 || swept.has(next)) continue;
      this.grid[cells[this.mat[k]]] = 0;
      this.mat[k] += this.mstep[k];
      this.grid[next] = this.mark0 + k;
    }
  }

  /** 小牛的出路经过的格子（含起点）；没有路返回 null（和 rules.ts 的 calfPath 同一个搜法） */
  calfCells(i: number): number[] | null {
    const w = this.w;
    const x0 = this.ux[i];
    const y0 = this.uy[i];
    if (this.caged[i]) return null;
    const start = y0 * w + x0;
    if (x0 === 0) return [start];
    const goal = y0 * w;
    if (this.grid[goal] !== 0) return null;
    const from = new Int32Array(w * this.h).fill(-1);
    from[start] = start;
    const queue = [start];
    for (let head = 0; head < queue.length; head++) {
      const c = queue[head];
      if (c === goal) {
        const cells = [start];
        for (let p = c; p !== start; p = from[p]) cells.push(p);
        return cells;
      }
      const x = c % w;
      const y = (c - x) / w;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= this.h) continue;
        const n = ny * w + nx;
        if (from[n] !== -1 || this.grid[n] !== 0) continue;
        from[n] = c;
        queue.push(n);
      }
    }
    return null;
  }

  /** 小牛有没有出路：只走空格子能不能到它那一行最左边一列（规则见 rules.ts 的 calfPath） */
  canLeave(i: number): boolean {
    const w = this.w;
    const x0 = this.ux[i];
    const y0 = this.uy[i];
    if (this.caged[i]) return false;
    if (x0 === 0) return true;
    const goal = y0 * w;
    if (this.grid[goal] !== 0) return false;
    const seen = new Uint8Array(w * this.h);
    const queue = [y0 * w + x0];
    seen[queue[0]] = 1;
    for (let head = 0; head < queue.length; head++) {
      const c = queue[head];
      if (c === goal) return true;
      const x = c % w;
      const y = (c - x) / w;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= this.h) continue;
        const n = ny * w + nx;
        if (seen[n] || this.grid[n] !== 0) continue;
        seen[n] = 1;
        queue.push(n);
      }
    }
    return false;
  }

  /** 锁着、拴着、关着、睡着：点不动 */
  held(i: number): boolean {
    return this.caged[i] > 0 || (this.cnt[i] > 0 && (this.tag[i] === TAG.LOCK || this.tag[i] === TAG.ROPE || this.tag[i] === TAG.SLEEP));
  }

  /** 撞上它会把它撞醒 */
  sleeping(k: number): boolean {
    return k >= 0 && k < this.n && this.tag[k] === TAG.SLEEP && this.cnt[k] > 0 && this.ux[k] >= 0;
  }

  /** 能点它让它走（不是小牛、没锁着拴着） */
  tappable(i: number): boolean {
    return this.ux[i] >= 0 && !this.auto[i] && !this.held(i);
  }

  /** 这只现在走得掉吗 */
  free(i: number): boolean {
    if (this.auto[i]) return this.canLeave(i);
    return !this.held(i) && this.go(i) === -1;
  }

  /** 点 i 让它（和拴着的那只）走出去 */
  leave(i: number): void {
    const j = this.mate(i);
    this.remove(i);
    if (j >= 0) this.remove(j);
  }

  /** 离场：锁上的数减 1，背剪刀的给拴着的剪一圈（规则见 rules.ts 的 take） */
  remove(i: number): void {
    this.paint(i, 0);
    this.ux[i] = -1;
    this.left--;
    const scissors = this.tag[i] === TAG.SCISSORS;
    for (let j = 0; j < this.n; j++) {
      if (this.ux[j] < 0 || this.cnt[j] <= 0) continue;
      if (this.tag[j] === TAG.LOCK || (scissors && this.tag[j] === TAG.ROPE)) this.cnt[j]--;
    }
    for (let k = 0; k < this.cageN.length; k++) {
      if (this.cageN[k] <= 0 || --this.cageN[k] > 0) continue;
      for (const c of this.cageCells[k]) this.grid[c] = 0;
      for (let j = 0; j < this.n; j++) if (this.caged[j] === k + 1) this.caged[j] = 0;
    }
  }

  /** i（和拴着的那只一起）往前走 steps 格 */
  move(i: number, steps: number): void {
    const units = [i, this.mate(i)].filter((k) => k >= 0);
    for (const k of units) this.paint(k, 0);
    for (const k of units) {
      this.ux[k] += DX[this.ud[k]] * steps;
      this.uy[k] += DY[this.ud[k]] * steps;
    }
    for (const k of units) this.paint(k, k + 1);
  }

  /** 撞了一下：被撞的在睡觉就醒；撞的、被撞的里面背炸弹的减 1；有炸弹到 0 返回 false（这一步不能走） */
  collide(i: number, hit: number): boolean {
    if (this.sleeping(hit)) this.cnt[hit] = 0;
    let ok = true;
    for (const k of hit === i ? [i] : [i, hit]) {
      if (k >= this.n || this.tag[k] !== TAG.BOMB || this.cnt[k] <= 0) continue;
      if (--this.cnt[k] === 0) ok = false;
    }
    return ok;
  }

  key(): string {
    let k = String.fromCharCode(...this.ux.map((v) => v + 1)) + String.fromCharCode(...this.uy);
    if (this.bombs.length) k += String.fromCharCode(...this.bombs.map((b) => this.cnt[b]));
    if (this.mcells.length) k += String.fromCharCode(...this.mat) + String.fromCharCode(...this.mstep.map((v) => v + 2));
    return k;
  }
}

/** 把能直接出去的全放走，记进 steps（小牛是自己走的，不记）；返回放走了几只 */
function drain(q: Lean, steps: number[]): number {
  let n = 0;
  for (let again = true; again; ) {
    again = false;
    for (let i = 0; i < q.n; i++) {
      // 有拖拉机的关：小牛在每一下之后跟着走（after），这里只点牛
      if (q.ux[i] < 0 || (q.mcells.length && q.auto[i]) || !q.free(i)) continue;
      const j = q.mate(i);
      const left = q.left;
      const swept = new Set<number>();
      if (q.mcells.length) {
        q.sweep(i, -1, swept);
        if (j >= 0) q.sweep(j, -1, swept);
      }
      q.leave(i);
      if (!q.auto[i]) steps.push(i);
      q.after(swept);
      n += left - q.left;
      again = true;
    }
  }
  return n;
}

/** 卡住时找一串碰撞，撞完至少有一只能出去。找不到返回 null */
function unstick(q: Lean, opt: SolveOptions): { taps: number[]; state: Lean } | null {
  interface Node {
    state: Lean;
    parent: number;
    tap: number;
    depth: number;
  }
  const nodes: Node[] = [{ state: q, parent: -1, tap: -1, depth: 0 }];
  const seen = new Set<string>([q.key()]);
  for (let head = 0; head < nodes.length && nodes.length < opt.cap; head++) {
    const cur = nodes[head];
    if (cur.depth >= opt.depth) continue;
    for (let i = 0; i < q.n; i++) {
      if (!cur.state.tappable(i)) continue;
      const r = cur.state.go(i);
      if (r < 0) continue;
      const hit = cur.state.hit;
      const lead = cur.state.lead;
      // 有用的碰撞：挪了位置，或者撞醒了睡觉的。拴在木桩上的撞完被拉回原地，只有撞醒睡觉的才有用
      const wake = cur.state.sleeping(hit);
      const home = q.tag[i] === TAG.HOME;
      // 有拖拉机的关：原地撞一下也算一步（让拖拉机开一格）
      if (!wake && (r === 0 || home) && !q.mcells.length) continue;
      const next = cur.state.fork();
      const swept = new Set<number>();
      if (q.mcells.length) {
        next.sweep(i, r, swept);
        const j = next.mate(i);
        if (j >= 0) next.sweep(j, r, swept);
      }
      if (!home) next.move(i, r);
      // 会把炸弹撞炸的这一步不走
      if (!next.collide(lead, hit)) continue;
      next.after(swept);
      const k = next.key();
      if (seen.has(k)) continue;
      seen.add(k);
      nodes.push({ state: next, parent: head, tap: i, depth: cur.depth + 1 });
      for (let j = 0; j < q.n; j++) {
        if (next.ux[j] < 0 || !next.free(j)) continue;
        const taps: number[] = [];
        for (let p = nodes.length - 1; p > 0; p = nodes[p].parent) taps.push(nodes[p].tap);
        return { taps: taps.reverse(), state: next };
      }
    }
  }
  return null;
}

export interface Solution {
  /** 按顺序点的动物下标 */
  steps: number[];
  /** 其中有几次是碰撞 */
  bumps: number;
  /** 没清完时还剩几只；清完是 0 */
  left: number;
  /** 没清完时剩下的是哪几只 */
  stuck: number[];
}

/** 从当前局面求一条解。left > 0 表示这个求解器没清完 */
export function solve(s: GameState, opt: SolveOptions = SOLVE_DEFAULT): Solution {
  let q = Lean.from(s);
  const steps: number[] = [];
  let bumps = 0;
  for (;;) {
    drain(q, steps);
    if (q.left === 0) break;
    const way = unstick(q, opt);
    if (!way) break;
    steps.push(...way.taps);
    bumps += way.taps.length;
    q = way.state;
  }
  const stuck: number[] = [];
  for (let i = 0; i < q.n; i++) if (q.ux[i] >= 0) stuck.push(i);
  return { steps, bumps, left: q.left, stuck };
}

/** 提示：下一步该点谁。能出去的先点（背计时炸弹的最先）；都出不去就给一步有用的碰撞；没招返回 -1 */
export function hint(s: GameState, opt: SolveOptions = SOLVE_DEFAULT): number {
  const q = Lean.from(s);
  for (let i = 0; i < q.n; i++) if (q.tag[i] === TAG.TIMER && q.tappable(i) && q.reach(i) === -1) return i;
  for (let i = 0; i < q.n; i++) if (q.tappable(i) && q.go(i) === -1) return i;
  const way = unstick(q, opt);
  return way ? way.taps[0] : -1;
}
