// 出圈玩法的规则（纯逻辑，不碰节点、时间、存储、Math.random）。
// 点一只动物，它沿朝向直走：一路没东西挡就走出场地；有东西挡就走到挨着它为止，停在那里。场上清空就赢。
// 界面调 tap / useRemove / useFlip / useShuffle，拿回事件列表照着播动画（逻辑立即结算，动画不挡操作）。

/** 朝向：0 上、1 右、2 下、3 左 */
export type Dir = 0 | 1 | 2 | 3;
export const DX: readonly number[] = [0, 1, 0, -1];
export const DY: readonly number[] = [-1, 0, 1, 0];

/** 体型：0 普通（1×2）、1 小牛（1×1）、2 长（1×3）、3 大（2×3）。宽 × 长，长边顺着朝向 */
export const SIZES: readonly (readonly [number, number])[] = [
  [1, 2],
  [1, 1],
  [1, 3],
  [2, 3],
];
/** 小牛：点不动。空格子连成一条路通到它那一行最左边时，它自己沿着路跳过去、从左边跑出去 */
export const CALF = 1;

/**
 * 特殊的牛（身上挂的东西，docs/01 第 1 节「特殊的牛」）。n 是它的数：
 * LOCK 还要放走几只别的才开锁；ROPE 还剩几圈绳子；SCISSORS 不用 n；BOMB 还经得起几次碰撞（到 0 炸了，这一局输）；
 * HOME 拴在木桩上（不用 n）：走不出去时撞一下就被绳子拉回原地；TIMER 背着计时炸弹，n 是还剩几秒（到 0 炸了，这一局输）；
 * SLEEP 在睡觉，n 是 1（醒了是 0）：睡着点不动，别的撞上它就醒；
 * LINK 和另一只拴在一起（n 是另一只的下标 + 1，两只朝向一样、挨着）：点哪只都是两只一起走、一起停、一起出去
 */
export const TAG = { NONE: 0, LOCK: 1, ROPE: 2, SCISSORS: 3, BOMB: 4, HOME: 5, TIMER: 6, SLEEP: 7, LINK: 8 } as const;

/** 为什么点不动：锁着、拴着、关在笼子里（能动返回 null） */
export type Held = 'lock' | 'rope' | 'cage' | 'sleep';
export function held(u: Unit): Held | null {
  if (u.cage !== undefined) return 'cage';
  if (!u.n || u.n <= 0) return null;
  if (u.tag === TAG.LOCK) return 'lock';
  if (u.tag === TAG.ROPE) return 'rope';
  if (u.tag === TAG.SLEEP) return 'sleep';
  return null;
}

/** 和第 i 只拴在一起、还在场上的那只；没有是 -1 */
export function partner(s: GameState, i: number): number {
  const u = s.units[i];
  if (!u || u.tag !== TAG.LINK || !u.n) return -1;
  const j = u.n - 1;
  return s.units[j] ? j : -1;
}

/** 在睡觉 */
export function asleep(u: Unit | null | undefined): boolean {
  return !!u && u.tag === TAG.SLEEP && (u.n ?? 0) > 0;
}

export interface Unit {
  /** 占地左上角（格） */
  x: number;
  y: number;
  /** 占地宽、高（格，已按朝向摆好） */
  w: number;
  h: number;
  dir: Dir;
  /** 体型，SIZES 的下标 */
  kind: number;
  /** 花色，只管长相 */
  skin: number;
  /** 特殊的牛（TAG），不写是普通的 */
  tag?: number;
  /** 特殊的牛的数（见 TAG） */
  n?: number;
  /** 关在第几个笼子里（GameState.from 按位置算，笼子开了就去掉；关卡文件里不写） */
  cage?: number;
}

/**
 * 笼子（第 51 关起，参考游戏的笼区）：圈住一块地（左上角 x、y，宽 w、高 h，格），整只在里面的动物关着、点不动，
 * 外面的走不进去（撞在围栏上停下）。n 是还要放走几只动物才开，到 0 围栏消失、里面的自由了；look 只管长相
 */
export interface Cage {
  x: number;
  y: number;
  w: number;
  h: number;
  n: number;
  look: number;
}

/** 整只在笼子里 */
export function inside(c: Cage, u: { x: number; y: number; w: number; h: number }): boolean {
  return u.x >= c.x && u.y >= c.y && u.x + u.w <= c.x + c.w && u.y + u.h <= c.y + c.h;
}

/**
 * 拖拉机（第 131 关起，参考游戏的移动对象）：占一格，沿一条路线来回开（path 是拐角点，x、y 连着写，相邻两点同一行或同一列）。
 * 一步一格：每点一下牛（走了、撞了都算；点不动、道具不算），牛走完、小牛跟着走完以后它往前开一格；到头掉头。
 * 前面那格有东西、或者这一下有牛刚从那格过，就原地等一下。它挡路：牛走到它跟前停下
 */
export interface Mover {
  path: number[];
}

export interface HerdLevel {
  id: number;
  w: number;
  h: number;
  units: Unit[];
  /** 笼子（没有不写） */
  cages?: Cage[];
  /** 拖拉机（没有不写） */
  movers?: Mover[];
  /** 参考解：按这个顺序点动物的下标一定能清空（里面可以有碰撞） */
  solution: number[];
}

export enum Status {
  PLAYING,
  WON,
  /** 场上还有动物，但一只都动不了：要用道具或者重来 */
  STUCK,
  /** 炸弹炸了：这一局输了（看广告复活 revive，或者重来） */
  LOST,
}

export type GameEvent =
  /** 走出场地：从原地往前走 steps 格后整只离开。小牛是自己走的（auto），先沿 path 一格格跳到最左边一列（path 是依次经过的格子 x、y 连着写） */
  | { type: 'exit'; unit: number; steps: number; auto?: boolean; path?: number[] }
  /** 点了不动的：小牛（不听指挥）、锁着的、拴着的，原地晃一下 */
  | { type: 'refuse'; unit: number; why: 'calf' | Held; n?: number }
  /** 锁上的数、绳子的圈数变了（到 0 就是开锁 / 绳子剪完了） */
  | { type: 'count'; unit: number; n: number; by?: number }
  /** 笼子上的数变了，到 0 笼子打开 */
  | { type: 'cage'; cage: number; n: number }
  /** 背炸弹的撞到第 0 次、计时炸弹到 0 秒：炸了，这一局输 */
  | { type: 'boom'; unit: number }
  /**
   * 往前走 steps 格（可以是 0）后撞上 hit（hit 不小于动物只数时撞的是笼子：第 hit - 只数 个）。
   * back：拴在木桩上的，撞完被绳子拉回原地（位置不变）
   */
  | { type: 'bump'; unit: number; steps: number; hit: number; back?: boolean }
  /** 拴在一起的另一只跟着往前走 steps 格（撞的是领头那只，它不撞） */
  | { type: 'drag'; unit: number; steps: number }
  /** 拴在一起的另一只没了（被道具拿走）：绳子断开，各走各的 */
  | { type: 'unlink'; unit: number }
  /** 拖拉机 mover 开到路线上第 at 格 */
  | { type: 'drive'; mover: number; at: number }
  | { type: 'remove'; unit: number }
  | { type: 'flip'; units: number[] }
  | { type: 'win' }
  | { type: 'stuck' };

/** 把体型按朝向摆成占地：(x, y) 是左上角 */
export function footprint(kind: number, dir: Dir): { w: number; h: number } {
  const [across, along] = SIZES[kind];
  return dir === 0 || dir === 2 ? { w: across, h: along } : { w: along, h: across };
}

export class GameState {
  w = 0;
  h = 0;
  /** 离场的记成 null，下标不变 */
  units: (Unit | null)[] = [];
  /** 每格站着谁：下标 + 1，空格是 0；关着的笼子里的空格记成 只数 + 1 + 笼子下标（谁也进不去） */
  grid = new Int16Array(0);
  cages: Cage[] = [];
  /** 拖拉机：路线上依次经过的格子（y × w + x）、现在在第几格、往哪头开（1 / -1） */
  movers: { cells: number[]; at: number; step: number }[] = [];
  left = 0;
  status = Status.PLAYING;
  /** 这一局撞了几次、放走几只 */
  bumps = 0;
  exits = 0;
  /** 开局时各只的数（复活时炸弹补回这么多） */
  start: number[] = [];
  /** 计时炸弹：不到一秒的零头（elapse 攒够一秒扣一次） */
  clock = 0;

  static from(lv: HerdLevel): GameState {
    const s = new GameState();
    s.w = lv.w;
    s.h = lv.h;
    s.units = lv.units.map((u) => ({ ...u }));
    s.grid = new Int16Array(lv.w * lv.h);
    s.left = lv.units.length;
    s.start = lv.units.map((u) => u.n ?? 0);
    for (let i = 0; i < s.units.length; i++) s.paint(i, i + 1);
    s.cages = (lv.cages ?? []).map((c) => ({ ...c }));
    s.cages.forEach((c, k) => {
      if (c.n <= 0) return;
      for (const u of s.units) if (u && inside(c, u)) u.cage = k;
      for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) if (s.grid[y * s.w + x] === 0) s.grid[y * s.w + x] = s.units.length + 1 + k;
    });
    s.movers = (lv.movers ?? []).map((m) => ({ cells: route(m.path, s.w), at: 0, step: 1 }));
    s.movers.forEach((m, k) => (s.grid[m.cells[0]] = moverMark(s, k)));
    refresh(s);
    return s;
  }

  clone(): GameState {
    const s = new GameState();
    s.w = this.w;
    s.h = this.h;
    s.units = this.units.map((u) => (u ? { ...u } : null));
    s.grid = this.grid.slice();
    s.cages = this.cages.map((c) => ({ ...c }));
    s.left = this.left;
    s.status = this.status;
    s.bumps = this.bumps;
    s.exits = this.exits;
    s.start = this.start;
    s.clock = this.clock;
    s.movers = this.movers.map((m) => ({ ...m }));
    return s;
  }

  paint(i: number, v: number): void {
    const u = this.units[i]!;
    for (let y = u.y; y < u.y + u.h; y++) for (let x = u.x; x < u.x + u.w; x++) this.grid[y * this.w + x] = v;
  }
}

/** 拖拉机的路线：拐角点连成一格一格（y × w + x） */
export function route(path: readonly number[], w: number): number[] {
  const cells = [path[1] * w + path[0]];
  for (let k = 2; k + 1 < path.length; k += 2) {
    let x = path[k - 2];
    let y = path[k - 1];
    const tx = path[k];
    const ty = path[k + 1];
    while (x !== tx || y !== ty) {
      x += Math.sign(tx - x);
      if (x === tx) y += Math.sign(ty - y);
      cells.push(y * w + x);
    }
  }
  return cells;
}

/** 第 k 台拖拉机在格子上记的数（比牛、笼子都大：谁也进不去） */
export function moverMark(s: { units: unknown[]; cages: unknown[] }, k: number): number {
  return s.units.length + 1 + s.cages.length + k;
}

/** 牛 u 往前走 steps 格（-1 = 一直走出场地）一路踩过的格子，记进 out */
export function sweep(s: { w: number; h: number }, u: { x: number; y: number; w: number; h: number; dir: Dir }, steps: number, out: Set<number>): void {
  const n = steps < 0 ? Math.max(s.w, s.h) : steps;
  for (let k = 0; k <= n; k++) {
    const x0 = u.x + DX[u.dir] * k;
    const y0 = u.y + DY[u.dir] * k;
    if (x0 >= s.w || y0 >= s.h || x0 + u.w <= 0 || y0 + u.h <= 0) break;
    for (let y = Math.max(0, y0); y < Math.min(s.h, y0 + u.h); y++) for (let x = Math.max(0, x0); x < Math.min(s.w, x0 + u.w); x++) out.add(y * s.w + x);
  }
}

/** 拖拉机各往前开一格（这一下有牛踩过的格子 swept 不进） */
function drive(s: GameState, swept: Set<number>): GameEvent[] {
  const ev: GameEvent[] = [];
  s.movers.forEach((m, k) => {
    if (m.cells.length < 2) return;
    if (m.at + m.step < 0 || m.at + m.step >= m.cells.length) m.step = -m.step;
    const next = m.cells[m.at + m.step];
    if (s.grid[next] !== 0 || swept.has(next)) return;
    s.grid[m.cells[m.at]] = 0;
    m.at += m.step;
    s.grid[next] = moverMark(s, k);
    ev.push({ type: 'drive', mover: k, at: m.at });
  });
  return ev;
}

/** 拖拉机还开得动（前后有一头空着） */
function canDrive(s: GameState): boolean {
  return s.movers.some((m) => [m.at - 1, m.at + 1].some((j) => j >= 0 && j < m.cells.length && s.grid[m.cells[j]] === 0));
}

/** 第 i 只往前能走几格，当 j 不在场上（拴在一起的两只互相不挡） */
function reachWithout(s: GameState, i: number, j: number): { steps: number; out: boolean; hit: number } {
  s.paint(j, 0);
  const r = reach(s, i);
  s.paint(j, j + 1);
  return r;
}

/** 拴在一起的两只一起算：各自往前看（看不见对方），走得少的那只领头、定两只走几格；两只都走得出去才出得去 */
export function reachPair(s: GameState, i: number, j: number): { steps: number; out: boolean; hit: number; lead: number } {
  const a = reachWithout(s, i, j);
  const b = reachWithout(s, j, i);
  if (a.out && b.out) return { steps: Math.max(a.steps, b.steps), out: true, hit: -1, lead: i };
  if (a.out || (!b.out && b.steps < a.steps)) return { ...b, lead: j };
  return { ...a, lead: i };
}

/** 第 i 只往前能走几格；out 为真表示一路没东西挡、能走出场地；hit 是挡住它的那只（没有是 -1） */
export function reach(s: GameState, i: number): { steps: number; out: boolean; hit: number } {
  const u = s.units[i]!;
  const dx = DX[u.dir];
  const dy = DY[u.dir];
  let steps = 0;
  for (;;) {
    // 往前再走一格时新踩到的那一排
    if (dx !== 0) {
      const x = dx > 0 ? u.x + u.w + steps : u.x - 1 - steps;
      if (x < 0 || x >= s.w) return { steps, out: true, hit: -1 };
      for (let y = u.y; y < u.y + u.h; y++) {
        const v = s.grid[y * s.w + x];
        if (v !== 0) return { steps, out: false, hit: v - 1 };
      }
    } else {
      const y = dy > 0 ? u.y + u.h + steps : u.y - 1 - steps;
      if (y < 0 || y >= s.h) return { steps, out: true, hit: -1 };
      for (let x = u.x; x < u.x + u.w; x++) {
        const v = s.grid[y * s.w + x];
        if (v !== 0) return { steps, out: false, hit: v - 1 };
      }
    }
    steps++;
  }
}

/**
 * 小牛的出路：从它站的格子出发，只走空格子、上下左右挪，到它那一行最左边一列。
 * 返回依次经过的格子（x、y 连着写，不含起点）；已经在最左一列返回 []；没有路返回 null
 */
export function calfPath(s: GameState, i: number): number[] | null {
  const u = s.units[i]!;
  if (u.cage !== undefined) return null;
  if (u.x === 0) return [];
  const goal = u.y * s.w;
  if (s.grid[goal] !== 0) return null;
  const from = new Int32Array(s.w * s.h).fill(-1);
  const start = u.y * s.w + u.x;
  from[start] = start;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head];
    if (c === goal) {
      const path: number[] = [];
      for (let p = c; p !== start; p = from[p]) path.unshift(p % s.w, Math.floor(p / s.w));
      return path;
    }
    const x = c % s.w;
    const y = Math.floor(c / s.w);
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= s.w || ny >= s.h) continue;
      const n = ny * s.w + nx;
      if (from[n] !== -1 || s.grid[n] !== 0) continue;
      from[n] = c;
      queue.push(n);
    }
  }
  return null;
}

/** 重新判定胜负；局面变了都要调 */
function refresh(s: GameState): GameEvent[] {
  if (s.left === 0) {
    s.status = Status.WON;
    return [{ type: 'win' }];
  }
  for (let i = 0; i < s.units.length; i++) {
    const u = s.units[i];
    if (!u) continue;
    if (u.kind === CALF ? calfPath(s, i) !== null : !held(u) && movable(s, i)) {
      s.status = Status.PLAYING;
      return [];
    }
  }
  // 拖拉机开得动、又有能点的牛：点一下让拖拉机挪开，还有戏
  if (canDrive(s) && s.units.some((u) => u && u.kind !== CALF && !held(u))) {
    s.status = Status.PLAYING;
    return [];
  }
  s.status = Status.STUCK;
  return [{ type: 'stuck' }];
}

/** 点它局面会变：走得出去，或者能往前挪（拴在木桩上的挪了也被拉回来，只算走得出去），或者会撞醒睡觉的 */
function movable(s: GameState, i: number): boolean {
  const j = partner(s, i);
  const r = j >= 0 ? reachPair(s, i, j) : reach(s, i);
  return r.out || (r.steps > 0 && s.units[i]!.tag !== TAG.HOME) || (r.hit >= 0 && r.hit < s.units.length && asleep(s.units[r.hit]));
}

/** 第 i 只离场：锁上的数都减 1；它背着剪刀的话，每头拴着的牛剪断一圈。返回数变了的事件 */
function take(s: GameState, i: number): GameEvent[] {
  const gone = s.units[i]!;
  const mate = partner(s, i);
  s.paint(i, 0);
  s.units[i] = null;
  s.left--;
  const ev: GameEvent[] = [];
  // 拴在一起的另一只还在（这一只是被道具单独拿走的）：绳子断开
  if (mate >= 0) {
    s.units[mate]!.tag = TAG.NONE;
    s.units[mate]!.n = 0;
    ev.push({ type: 'unlink', unit: mate });
  }
  for (let j = 0; j < s.units.length; j++) {
    const u = s.units[j];
    if (!u || !u.n || u.n <= 0) continue;
    if (u.tag === TAG.LOCK || (u.tag === TAG.ROPE && gone.tag === TAG.SCISSORS)) {
      u.n--;
      ev.push({ type: 'count', unit: j, n: u.n, by: i });
    }
  }
  // 笼子：放走一只减 1，到 0 打开
  s.cages.forEach((c, k) => {
    if (c.n <= 0) return;
    c.n--;
    ev.push({ type: 'cage', cage: k, n: c.n });
    if (c.n > 0) return;
    const mark = s.units.length + 1 + k;
    for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) if (s.grid[y * s.w + x] === mark) s.grid[y * s.w + x] = 0;
    for (const u of s.units) if (u && u.cage === k) delete u.cage;
  });
  return ev;
}

/** 局面变了以后：有出路的小牛自己走掉，一只走了可能又给别的小牛空出路 */
function settle(s: GameState, swept?: Set<number>): GameEvent[] {
  const ev: GameEvent[] = [];
  for (let again = true; again; ) {
    again = false;
    for (let i = 0; i < s.units.length; i++) {
      const u = s.units[i];
      if (!u || u.kind !== CALF) continue;
      const path = calfPath(s, i);
      if (!path) continue;
      if (swept) {
        swept.add(u.y * s.w + u.x);
        for (let k = 0; k < path.length; k += 2) swept.add(path[k + 1] * s.w + path[k]);
      }
      const counts = take(s, i);
      s.exits++;
      ev.push({ type: 'exit', unit: i, steps: 0, auto: true, path }, ...counts);
      again = true;
    }
  }
  // 点了一下（swept 是这一下牛走过的格子）：牛都走完了，拖拉机开一格
  if (swept && s.movers.length) ev.push(...drive(s, swept));
  return [...ev, ...refresh(s)];
}

/** 点第 i 只。点不了（已经离场、已经赢了）返回 [] */
/** 一局结束了（赢了、炸了）：再点什么都不动 */
function over(s: GameState): boolean {
  return s.status === Status.WON || s.status === Status.LOST;
}

/** 撞了一下：撞的和被撞的里面背炸弹的各减 1，到 0 炸（返回数变了、炸了的事件） */
function collide(s: GameState, i: number, hit: number): GameEvent[] {
  const ev: GameEvent[] = [];
  // 撞醒睡觉的（参考游戏 SleepSheepStrategy：碰撞解除睡眠）
  const sleeper = hit >= 0 && hit < s.units.length ? s.units[hit] : null;
  if (asleep(sleeper)) {
    sleeper!.n = 0;
    ev.push({ type: 'count', unit: hit, n: 0 });
  }
  let boom = -1;
  for (const k of hit === i ? [i] : [i, hit]) {
    const u = k < s.units.length ? s.units[k] : null;
    if (!u || u.tag !== TAG.BOMB || !u.n || u.n <= 0) continue;
    u.n--;
    ev.push({ type: 'count', unit: k, n: u.n });
    if (u.n === 0 && boom < 0) boom = k;
  }
  if (boom >= 0) {
    s.status = Status.LOST;
    ev.push({ type: 'boom', unit: boom });
  }
  return ev;
}

/** 看广告复活：炸了的炸弹补回开局的数，计时炸弹的时间都回满，接着玩 */
export function revive(s: GameState): GameEvent[] {
  if (s.status !== Status.LOST) return [];
  const ev: GameEvent[] = [];
  s.units.forEach((u, k) => {
    if (!u || !((u.tag === TAG.BOMB && (u.n ?? 0) <= 0) || u.tag === TAG.TIMER)) return;
    u.n = s.start[k];
    ev.push({ type: 'count', unit: k, n: u.n });
  });
  s.clock = 0;
  s.status = Status.PLAYING;
  return [...ev, ...refresh(s)];
}

export function tap(s: GameState, i: number): GameEvent[] {
  if (over(s) || !s.units[i]) return [];
  const u = s.units[i]!;
  if (u.kind === CALF) {
    // 正常点不动；只有开局就有出路、还没轮到它自己走的时候，点它等于催它走
    const path = calfPath(s, i);
    if (!path) return [{ type: 'refuse', unit: i, why: 'calf' }];
    const swept = new Set<number>([u.y * s.w + u.x]);
    for (let k = 0; k < path.length; k += 2) swept.add(path[k + 1] * s.w + path[k]);
    const counts = take(s, i);
    s.exits++;
    return [{ type: 'exit', unit: i, steps: 0, auto: true, path }, ...counts, ...settle(s, swept)];
  }
  const why = held(u);
  if (why) return [{ type: 'refuse', unit: i, why, n: why === 'cage' ? s.cages[u.cage!].n : u.n }];
  const mate = partner(s, i);
  if (mate >= 0) return tapPair(s, i, mate);
  const r = reach(s, i);
  const swept = new Set<number>();
  sweep(s, u, r.out ? -1 : r.steps, swept);
  if (r.out) {
    const counts = take(s, i);
    s.exits++;
    return [{ type: 'exit', unit: i, steps: r.steps }, ...counts, ...settle(s, swept)];
  }
  if (u.tag === TAG.HOME) {
    // 拴在木桩上：走到撞上，被绳子拉回原地，位置不变（参考游戏 BackHomeStrategy）
    s.bumps++;
    const bang = collide(s, i, r.hit);
    return [{ type: 'bump', unit: i, steps: r.steps, hit: r.hit, back: true }, ...bang, ...(s.status === Status.LOST ? [] : settle(s, swept))];
  }
  if (r.steps > 0) {
    s.paint(i, 0);
    u.x += DX[u.dir] * r.steps;
    u.y += DY[u.dir] * r.steps;
    s.paint(i, i + 1);
  }
  s.bumps++;
  const bang = collide(s, i, r.hit);
  if (s.status === Status.LOST) return [{ type: 'bump', unit: i, steps: r.steps, hit: r.hit }, ...bang];
  return [{ type: 'bump', unit: i, steps: r.steps, hit: r.hit }, ...bang, ...settle(s, swept)];
}

/** 点了拴在一起的：两只一起走出去，或者一起往前走到领头那只撞上 */
function tapPair(s: GameState, i: number, j: number): GameEvent[] {
  const r = reachPair(s, i, j);
  const swept = new Set<number>();
  sweep(s, s.units[i]!, r.out ? -1 : r.steps, swept);
  sweep(s, s.units[j]!, r.out ? -1 : r.steps, swept);
  if (r.out) {
    const si = reachWithout(s, i, j).steps;
    const sj = reachWithout(s, j, i).steps;
    // 一起走的：先解开，拿走第一只时第二只不算落单
    for (const k of [i, j]) {
      s.units[k]!.tag = TAG.NONE;
      s.units[k]!.n = 0;
    }
    const counts = [...take(s, i), ...take(s, j)];
    s.exits += 2;
    return [{ type: 'exit', unit: i, steps: si }, { type: 'exit', unit: j, steps: sj }, ...counts, ...settle(s, swept)];
  }
  const other = r.lead === i ? j : i;
  if (r.steps > 0) {
    s.paint(i, 0);
    s.paint(j, 0);
    for (const k of [i, j]) {
      const u = s.units[k]!;
      u.x += DX[u.dir] * r.steps;
      u.y += DY[u.dir] * r.steps;
    }
    s.paint(i, i + 1);
    s.paint(j, j + 1);
  }
  s.bumps++;
  const bang = collide(s, r.lead, r.hit);
  const ev: GameEvent[] = [{ type: 'bump', unit: r.lead, steps: r.steps, hit: r.hit }, { type: 'drag', unit: other, steps: r.steps }, ...bang];
  return s.status === Status.LOST ? ev : [...ev, ...settle(s, swept)];
}

/**
 * 计时炸弹走秒（时间由调用方传入：局内暂停、弹窗、还没动第一下的时候不传）。
 * 每攒够一秒，场上每个计时炸弹减 1；有一个到 0 就炸了，这一局输（参考游戏 setTimePig：第一下动了才开始走）
 */
export function elapse(s: GameState, sec: number): GameEvent[] {
  if (over(s) || sec <= 0 || (s.exits === 0 && s.bumps === 0 && s.left === s.units.length)) return [];
  if (!s.units.some((u) => u?.tag === TAG.TIMER)) return [];
  s.clock += sec;
  const ev: GameEvent[] = [];
  while (s.clock >= 1 && s.status !== Status.LOST) {
    s.clock -= 1;
    s.units.forEach((u, k) => {
      if (!u || u.tag !== TAG.TIMER || !u.n || u.n <= 0) return;
      u.n--;
      ev.push({ type: 'count', unit: k, n: u.n });
      if (u.n === 0 && s.status !== Status.LOST) {
        s.status = Status.LOST;
        ev.push({ type: 'boom', unit: k });
      }
    });
  }
  return ev;
}

/** 道具「移除」：直接拿走一只 */
export function useRemove(s: GameState, i: number): GameEvent[] {
  if (over(s) || !s.units[i]) return [];
  const counts = take(s, i);
  return [{ type: 'remove', unit: i }, ...counts, ...settle(s)];
}

/** 道具「翻转」：指定一只原地掉头 */
export function useFlip(s: GameState, i: number): GameEvent[] {
  if (over(s) || !s.units[i]) return [];
  // 拴在一起的两只一起掉头
  const units = [i, partner(s, i)].filter((k) => k >= 0);
  for (const k of units) s.units[k]!.dir = ((s.units[k]!.dir + 2) % 4) as Dir;
  return [{ type: 'flip', units }, ...settle(s)];
}

/** 道具「洗牌」：按下标顺序找掉头后能直接走出去的，最多 max 只，让它们掉头。一只都没有返回 [] */
export function useShuffle(s: GameState, max: number): GameEvent[] {
  if (over(s)) return [];
  const picked: number[] = [];
  for (let i = 0; i < s.units.length && picked.length < max; i++) {
    const u = s.units[i];
    if (!u || u.kind === CALF || held(u) || u.tag === TAG.LINK || reach(s, i).out) continue;
    u.dir = ((u.dir + 2) % 4) as Dir;
    if (reach(s, i).out) picked.push(i);
    else u.dir = ((u.dir + 2) % 4) as Dir;
  }
  if (picked.length === 0) return [];
  return [{ type: 'flip', units: picked }, ...settle(s)];
}

/** 现在能直接走出去的 */
export function exitable(s: GameState): number[] {
  const out: number[] = [];
  for (let i = 0; i < s.units.length; i++) {
    const u = s.units[i];
    if (!u) continue;
    const j = partner(s, i);
    if (u.kind === CALF ? calfPath(s, i) !== null : !held(u) && (j >= 0 ? reachPair(s, i, j).out : reach(s, i).out)) out.push(i);
  }
  return out;
}
