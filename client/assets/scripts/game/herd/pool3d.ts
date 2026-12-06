// 3D 的东西留着接着用（牛的模型、脚下的影子）。
// 把一个带网格的节点挂进场景，引擎要给每块网格各建一份渲染对象：安卓真机上一块 2 毫秒上下，一只牛三块网格加一个影子
// 就是 9 毫秒，一关六十到一百只，摆一次要 0.6–1 秒，这一秒整个画面是卡住的（docs/12 第 8 节）。
// 所以用过的不销毁：收进池子——还挂在场景里，只是换到哪台相机都不画的那一层，渲染对象都留着——下一关拿出来接着用；
// 不够的在后台一帧建几个补上（need）。收回来时各块摆回刚建好时的样子、后挂上去的东西清掉，上一只留下的姿势带不到下一只身上。
import { _decorator, Component, director, Layers, Node, Quat, Tween, Vec3 } from 'cc';

/** 收起来的放在这一层：局内相机只画 DEFAULT、界面相机只画 UI_2D、吉祥物相机只画 UI_3D，这一层谁都不画 */
const PARKED = Layers.Enum.IGNORE_RAYCAST;
/** 后台补的时候一帧最多干几毫秒：平时（局内、主页上动画照常）、正等着用（挡着操作，没别的事） */
const SLICE_MS = 5;
const SLICE_HURRY_MS = 14;

interface Snap {
  node: Node;
  pos: Vec3;
  rot: Quat;
  scale: Vec3;
  active: boolean;
}

interface Item {
  key: string;
  root: Node;
  /** 刚建好时每个节点的位置、朝向、大小、开关 */
  snaps: Snap[];
  /** 它自己的节点：收回来时不在这里面的子节点（后挂上去的帽子之类）清掉 */
  own: Set<Node>;
  free: boolean;
}

const byKey = new Map<string, Item[]>();
const byRoot = new Map<Node, Item>();
let park: Node | null = null;

const { ccclass } = _decorator;

/** 挂在池子的根节点上，每帧补几个 */
@ccclass('HerdPoolFiller')
class Filler extends Component {
  protected override update(): void {
    fill();
  }
}

function parkRoot(): Node {
  if (!park?.isValid) {
    park = new Node('herdPool');
    director.getScene()!.addChild(park);
    park.addComponent(Filler);
  }
  return park;
}

function now(): number {
  return globalThis.performance?.now() ?? Date.now();
}

function add(key: string, root: Node): Item {
  const snaps: Snap[] = [];
  const own = new Set<Node>();
  const walk = (n: Node): void => {
    own.add(n);
    snaps.push({ node: n, pos: n.position.clone(), rot: n.rotation.clone(), scale: n.scale.clone(), active: n.active });
    for (const c of n.children) walk(c);
  };
  walk(root);
  const it: Item = { key, root, snaps, own, free: false };
  let list = byKey.get(key);
  if (!list) byKey.set(key, (list = []));
  list.push(it);
  byRoot.set(root, it);
  return it;
}

function forget(it: Item): void {
  const list = byKey.get(it.key);
  const i = list ? list.indexOf(it) : -1;
  if (list && i >= 0) list.splice(i, 1);
  byRoot.delete(it.root);
}

/** 这一种现在一共有几个（在用的、闲着的都算；已经被销毁的清掉） */
export function count(key: string): number {
  const list = byKey.get(key);
  if (!list) return 0;
  for (let i = list.length - 1; i >= 0; i--) if (!list[i].root.isValid) forget(list[i]);
  return list.length;
}

/**
 * 拿一个 key 这一种的：池子里有闲着的就用它，没有就用 make 新建一个。
 * 拿到的还在收起来的那一层，调用方挂到自己的节点下、把层设回来（新建的也是调用方挂进场景）
 */
export function take(key: string, make: () => Node): Node {
  const list = byKey.get(key);
  if (list) {
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      if (!it.root.isValid) forget(it);
      else if (it.free) {
        it.free = false;
        return it.root;
      }
    }
  }
  return add(key, make()).root;
}

/** 不用了，收回去。不是池子里拿的、已经收过的、已经销毁的都不管 */
export function give(root: Node | null): void {
  if (!root) return;
  const it = byRoot.get(root);
  if (!it || it.free || !root.isValid) return;
  if (it.snaps.some((s) => !s.node.isValid)) {
    // 里面有哪一块被销毁了：这个不能再用
    forget(it);
    root.destroy();
    return;
  }
  stow(it);
}

/** 各块摆回刚建好时的样子，后挂上去的东西清掉，放到收起来的那一层 */
function stow(it: Item): void {
  for (const s of it.snaps) {
    Tween.stopAllByTarget(s.node);
    for (const c of [...s.node.children]) if (!it.own.has(c)) c.destroy();
    s.node.setPosition(s.pos);
    s.node.setRotation(s.rot);
    s.node.setScale(s.scale);
    if (s.node.active !== s.active) s.node.active = s.active;
    s.node.layer = PARKED;
  }
  it.root.setParent(parkRoot());
  it.free = true;
}

/** 整棵节点换层 */
function layerDeep(n: Node, layer: number): void {
  n.layer = layer;
  for (const c of n.children) layerDeep(c, layer);
}

/** 一整棵东西（整景）先收起来不画，以后还要用：挪到池子的根下面、换到不画的那一层。怎么摆回原样调用方自己管 */
export function stash(n: Node): void {
  n.setParent(parkRoot());
  layerDeep(n, PARKED);
}

/** 收起来的那棵拿回去用：换回 layer 这一层（挂到哪调用方自己挂） */
export function unstash(n: Node, layer: number): void {
  layerDeep(n, layer);
}

// ---------------------------------------------------------------- 后台补

interface Job {
  key: string;
  make: () => Node;
  want: number;
}
const jobs: Job[] = [];
let waiters: (() => void)[] = [];
let hurried = false;

/** key 这一种至少要有 want 个（在用的也算）：不够的排上队，在后台每帧建几个 */
export function need(key: string, make: () => Node, want: number): void {
  if (count(key) >= want) return;
  const old = jobs.find((j) => j.key === key);
  if (old) old.want = Math.max(old.want, want);
  else jobs.push({ key, make, want });
  parkRoot();
}

/** key 这一种够 want 个了没有 */
export function has(key: string, want: number): boolean {
  return count(key) >= want;
}

/** 排着队的都补完了 */
export function settled(): Promise<void> {
  if (jobs.length === 0) return Promise.resolve();
  return new Promise((resolve) => waiters.push(resolve));
}

/** 正等着用（挡着操作，没别的事）：每帧多干一点；等完了调回来 */
export function hurry(on: boolean): void {
  hurried = on;
}

function fill(): void {
  if (jobs.length === 0) return;
  const until = now() + (hurried ? SLICE_HURRY_MS : SLICE_MS);
  while (jobs.length > 0) {
    const j = jobs[0];
    if (count(j.key) >= j.want) {
      jobs.shift();
      continue;
    }
    // 新建的先挂进场景（渲染对象这时候建，费工夫的就是这一下），再收起来
    const it = add(j.key, j.make());
    parkRoot().addChild(it.root);
    stow(it);
    if (now() >= until) break;
  }
  if (jobs.length === 0) {
    const done = waiters;
    waiters = [];
    for (const f of done) f();
  }
}
