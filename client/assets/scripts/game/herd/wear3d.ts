// 牛戴的饰品（docs/01 第 3.1 节「装扮」）：一次戴一件，场上所有的牛和主页的吉祥物都戴。
// 模型 resources/models/wear_<id>.glb，挂点 config/wear_mounts.json（体型 → 饰品 → 挂在哪个节点、位置、角度、缩放；
// Codex 量的，art/approved/models/README.md「配饰」）。局内的从池子里拿（pool3d.ts），牛收回时先把饰品收回去。
import { instantiate, JsonAsset, Node, Prefab, resources } from 'cc';
import * as Home from '../../core/herd/home';
import { App } from '../../services/app';
import * as Pool from './pool3d';

export interface Mount {
  node: string;
  pos: [number, number, number];
  rot: [number, number, number];
  scale: number;
}

/** 体型（rules.ts 的 SIZES 下标）→ 挂点表里的键：普通牛、小牛、马、大公牛 */
const BODY_KEY = ['cow', 'calf', 'horse', 'bull'];
/** 挂在头上的（睡着的牛戴着睡帽，这些不戴） */
const NECK = new Set(['bell', 'bandana']);

let mounts: Record<string, Record<string, Mount>> | null = null;
let loading: Promise<void> | null = null;

/** 读挂点表（进关前和模型一起读，world3d.ts 的 preloadWorld） */
export function loadMounts(): Promise<void> {
  if (mounts) return Promise.resolve();
  loading ??= new Promise<void>((done) => {
    resources.load('config/wear_mounts', JsonAsset, (err: Error | null, a: JsonAsset) => {
      if (!err && a) mounts = a.json as Record<string, Record<string, Mount>>;
      loading = null;
      done();
    });
  });
  return loading;
}

/** 现在戴的哪件（'' 不戴）：存档里戴着的 */
export function currentWear(): string {
  const d = App.save?.data;
  return d ? Home.wearing(d) : '';
}

export const wearKey = (id: string): string => `wear:${id}`;

function find(n: Node, name: string): Node | null {
  if (n.name === name) return n;
  for (const c of n.children) {
    const f = find(c, name);
    if (f) return f;
  }
  return null;
}

function place(w: Node, m: Mount): void {
  w.setPosition(m.pos[0], m.pos[1], m.pos[2]);
  w.setRotationFromEuler(m.rot[0], m.rot[1], m.rot[2]);
  w.setScale(m.scale, m.scale, m.scale);
}

/**
 * 给一只牛戴上现在的饰品：model 是牛的模型（.glb 那一层），kind 体型。从池子里拿（不用了 Pool.give 收回）。
 * sleeping：睡着的（头上已经有睡帽），头上的饰品不戴。没戴返回 null
 */
export function wearOn(models: Map<string, Prefab>, model: Node, kind: number, sleeping: boolean): Node | null {
  const id = currentWear();
  if (!id || (sleeping && !NECK.has(id))) return null;
  const m = mounts?.[BODY_KEY[kind] ?? 'cow']?.[id];
  const p = models.get(`wear_${id}`);
  const at = m ? find(model, m.node) : null;
  if (!m || !p || !at) return null;
  const w = Pool.take(wearKey(id), () => instantiate(p));
  w.setParent(at);
  place(w, m);
  return w;
}

/** 这么多只牛要戴的饰品，池子里够不够；不够在后台补（world3d.ts 的 unitsWarm、warmUnits） */
export function wearWarm(models: Map<string, Prefab>, count: number): boolean {
  const id = currentWear();
  return !id || !models.has(`wear_${id}`) || Pool.has(wearKey(id), count);
}

export function warmWear(models: Map<string, Prefab>, count: number): void {
  const id = currentWear();
  const p = id ? models.get(`wear_${id}`) : undefined;
  if (p) Pool.need(wearKey(id), () => instantiate(p), count);
}

/** 吉祥物戴上 id（'' 摘下）：换掉原来戴的那件，返回新挂上的 */
export function dressMascot(models: Map<string, Prefab>, model: Node, old: Node | null, id: string): Node | null {
  if (old?.isValid) old.destroy();
  const m = id ? mounts?.mascot?.[id] : undefined;
  const p = id ? models.get(`wear_${id}`) : undefined;
  const at = m ? find(model, m.node) : null;
  if (!m || !p || !at) return null;
  const w = instantiate(p);
  at.addChild(w);
  place(w, m);
  return w;
}
