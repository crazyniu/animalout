// 出圈玩法的 3D 场景：草地、格子场地、绕场一圈的土路（右上角分出一段通进农舍门口）、农舍和四周景物、牛。
// 一台斜着往下看的透视相机、一个暖色太阳、平面投影的影子。双指捏合放大缩小、放大后拖动；点一下就是点牛。
// 只管画、点、按事件播动画；规则在 core/herd/rules.ts。逻辑一点就结算完了，动画各播各的，不挡下一次点击。
// 模型是 Blender 做的 .glb（resources/models/，tools/models/ 生成）；还没有的先用几何体顶上。
import {
  _decorator,
  Camera,
  Color,
  Component,
  DirectionalLight,
  EventTouch,
  Layers,
  Material,
  Mesh,
  MeshRenderer,
  Node,
  Prefab,
  Quat,
  Texture2D,
  Tween,
  UITransform,
  Vec2,
  Vec3,
  Vec4,
  director,
  instantiate,
  primitives,
  renderer,
  resources,
  tween,
  utils,
  view,
} from 'cc';
import { Dir, DX, DY, GameEvent, GameState, HerdLevel, route, TAG } from '../../core/herd/rules';
import { sfx } from '../../services/audio';
import { reportError } from '../../ui/shell';
import { Gear, GearKit, Lasso, Pen, Tether, Tractor, flyScissors } from './gear3d';
import * as Pool from './pool3d';
import { Rng } from '../../core/rng/rng';

/** 环道宽（格） */
const ROAD = 1.15;
/** 草地场地比格子四边各多出这么多，四个角是这么大的圆角（不要方方正正的棋盘）；环道中线跟着绕成同心的圆角 */
const PAD_M = 0.12;
const PAD_R = 1.0;
/** 牛模型的缩放，宽、高、长一起缩（等比）：模型原本身子 1.05 宽、1.92 长，缩成约 0.88 宽、1.61 长，
 *  并排的两只之间留一条看得见草地的缝。不能只压宽度：那样牛细长细长的，不胖了（用户 2026-12-06）。
 *  不挤靠的是摆法（关卡生成时摆得匀，docs/13 第 5 节），不是把牛压瘦。小牛（1×1）同样缩 */
const COW_SCALE = 0.84;
/** 拖拉机开一格几秒 */
const DRIVE_SEC = 0.35;
/** 相机往下斜多少度（设计图是高机位俯视，近大远小不明显） */
const TILT = 66;
/** 竖直视角（小一点，透视不夸张；近处那条边没那么宽，场地能放大一点） */
const FOV = 24;
/** 左右留边（屏幕宽的比例）：负的是环道最外一小条出屏，跑在环道上的牛还整个看得见 */
const SIDE_MARGIN = -0.012;
/** 最多放大几倍 */
const ZOOM_MAX = 2.4;
/** 农舍的大小（格）和门离路的距离 */
const HOUSE_W = 4.5;
const HOUSE_D = 4;
const BRANCH = 1.6;
/** 点到牛身上时，射线和这个高度的平面求交（牛身子大约这么高） */
const PICK_Y = 0.42;
/** 手指移动超过这么多像素就不算点 */
const TAP_SLOP = 12;

// 色板照设计图 ingame_a.jpg 取：外面草地是亮黄绿，场地是更深更饱和的绿、两种绿的方格、外沿一圈深绿；环道是暖沙色、两边深一点
const COL = {
  sky: new Color(160, 214, 80, 255),
  meadow: new Color(160, 214, 80, 255),
  cellA: new Color(120, 196, 62, 255),
  cellB: new Color(134, 206, 72, 255),
  rim: new Color(92, 164, 46, 255),
  road: new Color(242, 202, 134, 255),
  roadMid: new Color(247, 214, 152, 255),
  roadEdge: new Color(222, 172, 100, 255),
  white: new Color(255, 255, 255, 255),
  black: new Color(46, 46, 54, 255),
  brown: new Color(217, 130, 43, 255),
  pink: new Color(255, 156, 176, 255),
  horn: new Color(255, 236, 180, 255),
  star: new Color(255, 214, 40, 255),
  dust: new Color(250, 240, 220, 255),
  smoke: new Color(252, 252, 255, 255),
  // 拖拉机压出来的车辙：比场地的草深一点、偏一点土色
  rut: new Color(122, 154, 52, 255),
};

/** 车辙：两道各多宽、离路线中线多远、在路线两头伸出格子中心多远、贴地多高（牛的影子在 0.045，车辙在它下面） */
const RUT = { width: 0.12, gap: 0.22, end: 0.3, y: 0.04 };

/** 飞起来的草叶的颜色（场地上草叶的那几种绿，tools/models/meadow_paint.py 的 PAD_BLADE、PAD_TIP 一路）：比场地底色浅的、深的各一半，哪一种格子上都看得见 */
const BLADES = [new Color(226, 246, 140, 255), new Color(204, 236, 106, 255), new Color(104, 166, 38, 255), new Color(84, 150, 34, 255)];
/** 影子往哪边偏（世界坐标，格）：整景里太阳在左上方，树影落在右下 */
const SHADOW_SHIFT = new Vec3(0.12, 0, 0.16);
/** 同一时间最多飘着几片草叶 */
const BLADE_MAX = 140;
/** 同一时间最多几成的牛在低头吃草、最多几只 */
const GRAZE_SHARE = 0.12;
const GRAZE_MAX = 8;

/** 风吹树：最大歪几度、每秒转几弧度（圆树软、松树硬、灌木更硬） */
const SWAY: [RegExp, number, number][] = [
  [/^(sway_tree|tree_round)/, 1.6, 1.15],
  [/^(sway_pine|pine_)/, 1.0, 1.45],
  [/^(sway_bush|bush)/, 0.7, 1.8],
];

export interface WorldOpts {
  /** 跑的速度（格 / 秒）、小牛每跳一格多少秒 */
  cellsPerSec: number;
  hopSec: number;
  /** 场地要躲开的屏幕上沿、下沿（界面设计单位，从屏幕边算） */
  fitTop: number;
  fitBottom: number;
  onTap: (i: number) => void;
  /** 一只走进农舍门了 */
  onHome: (i: number) => void;
  /** 撞上的那一下 */
  onBump: () => void;
  /** 棚门开了（true）、关上了（false）：放声音 */
  onDoors?: (open: boolean) => void;
  /** 手指放大了（引导用） */
  onZoom?: () => void;
}

interface View {
  node: Node;
  /** 模型（做颠、压扁、歪的那一层） */
  body: Node;
  /** 模型本身（body 下面那个从 .glb 来的）：池子里拿的，这只不用了收回去（pool3d.ts）；顶替用的几何体牛是 null */
  kit: Node | null;
  /** 模型、影子已经收回池子：这只的头、身子、尾巴、影子都不能再碰（可能已经是下一只的了） */
  freed: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  dir: Dir;
  kind: number;
  skin: number;
  gone: boolean;
  moving: number;
  dizzy: Node | null;
  /** 模型里分开的三块：身子（呼吸）、头（转头、抬头）、尾巴（甩） */
  parts: { body: Node | null; head: Node | null; tail: Node | null };
  /** 各只的节拍错开 */
  phase: number;
  /** 离下一次甩尾还有几秒、这一次甩尾还剩几秒 */
  swishIn: number;
  swishT: number;
  /** 正在跑回棚：尾巴翘起来、头一点一点 */
  running: boolean;
  /** 站着时的小动作叠在一直在动的待机上（缓动改的是这几个数，每帧合到头和身子上）：
   *  nod 低头（负）抬头（正）、turn 转头、twist 身子扭、hop 身子往上颠 */
  act: { nod: number; turn: number; twist: number; hop: number };
  /** 各只待机的快慢略有不同 */
  rate: number;
  /** 身子节点原来的位置（颠一下以它为准） */
  bodyPos: Vec3;
  /** 脚下的影子（挂在牛的节点下，每帧挪到右下、贴回地面） */
  shadow: Node;
  /** 正在低头吃草，还要吃几秒（0 = 没在吃）；下一口草叶还有几秒 */
  graze: number;
  biteIn: number;
  /** 特殊的牛身上挂的锁、绳子、剪刀（gear3d.ts），普通的是 null */
  gear: Gear | null;
  /** 拴在木桩上的：地上的木桩和绳子 */
  tether: Tether | null;
  /** 和另一只拴在一起的绳子（两只共用一根） */
  link: Lasso | null;
}

interface Sway {
  node: Node;
  base: Quat;
  amp: number;
  freq: number;
  phase: number;
}

const { ccclass } = _decorator;

/** 每帧调一次 World3D.tick：风、牛的呼吸和尾巴、烟囱冒烟 */
@ccclass('HerdWorldTicker')
class Ticker extends Component {
  fn: ((dt: number) => void) | null = null;
  protected override update(dt: number): void {
    this.fn?.(dt);
  }
}

// ---------------------------------------------------------------- 材质、网格

/** 地面（草地、场地、环道）：不受光照，颜色按色板原样出；两面都画 */
let groundMat: Material | null = null;
function groundMaterial(): Material {
  if (groundMat) return groundMat;
  groundMat = new Material();
  groundMat.initialize({ effectName: 'builtin-unlit', defines: { USE_VERTEX_COLOR: true }, states: { rasterizerState: { cullMode: 0 } } });
  return groundMat;
}

const mats = new Map<string, Material>();
function mat(c: Color, vertexColor = false): Material {
  const key = `${c.toHEX()}${vertexColor ? 'v' : ''}`;
  let m = mats.get(key);
  if (m) return m;
  m = new Material();
  m.initialize({ effectName: 'builtin-standard', defines: vertexColor ? { USE_VERTEX_COLOR: true } : {} });
  m.setProperty('mainColor', c);
  m.setProperty('roughness', 0.92);
  m.setProperty('metallic', 0);
  mats.set(key, m);
  return m;
}

/**
 * 脚下的软影子：一张代码生成的椭圆渐变图，贴在地面上（不受光照、半透明）。
 * 比身子大一圈、往右下偏一点（跟整景里的树影一个方向），牛才像站在草地上，不像贴上去的
 */
let blobMat: Material | null = null;
function blobMaterial(): Material {
  if (blobMat) return blobMat;
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (x + 0.5) / n - 0.5;
      const dy = (y + 0.5) / n - 0.5;
      const d = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2);
      // 中间一大片是实的，靠边 45% 软软地淡出去
      const t = Math.min(1, Math.max(0, (1 - d) / 0.45));
      const a = t * t * (3 - 2 * t);
      const k = (y * n + x) * 4;
      data[k] = 34;
      data[k + 1] = 62;
      data[k + 2] = 16;
      data[k + 3] = Math.round(a * 255);
    }
  }
  const tex = new Texture2D();
  tex.reset({ width: n, height: n, format: Texture2D.PixelFormat.RGBA8888 });
  tex.uploadData(data);
  blobMat = new Material();
  blobMat.initialize({ effectName: 'builtin-unlit', technique: 1, defines: { USE_TEXTURE: true } });
  blobMat.setProperty('mainTexture', tex);
  blobMat.setProperty('mainColor', new Color(255, 255, 255, 165));
  return blobMat;
}

/**
 * 过关时盖住空场地的草皮贴图：照整景外面那片大草地的颜色（meadow_12x19.glb 的地面贴图里没影子的地方量的平均色），
 * 大块的深浅起伏加细碎的点，四边无缝、平铺。不用随机数：同一个哈希出来每次都一样
 */
const TURF = { base: [164, 188, 40], tile: 4, y: 0.05, grow: 0.04, fade: 0.3 };
let turfMat: Material | null = null;
function turfMaterial(): Material {
  if (turfMat) return turfMat;
  const n = 128;
  const hash = (x: number, y: number): number => {
    const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  // 周期为 cells 的值噪声：格点按 cells 取模，贴图左右、上下接得上
  const noise = (x: number, y: number, cells: number): number => {
    const fx = (x / n) * cells;
    const fy = (y / n) * cells;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const at = (i: number, j: number): number => hash(((i % cells) + cells) % cells, ((j % cells) + cells) % cells);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const k = 1 + (noise(x, y, 4) - 0.5) * 0.12 + (noise(x, y, 16) - 0.5) * 0.08 + (hash(x + 0.5, y + 0.5) - 0.5) * 0.06;
      const i = (y * n + x) * 4;
      for (let c = 0; c < 3; c++) data[i + c] = Math.max(0, Math.min(255, Math.round(TURF.base[c] * k)));
      data[i + 3] = 255;
    }
  }
  const tex = new Texture2D();
  tex.reset({ width: n, height: n, format: Texture2D.PixelFormat.RGBA8888 });
  tex.setWrapMode(Texture2D.WrapMode.REPEAT, Texture2D.WrapMode.REPEAT);
  tex.uploadData(data);
  turfMat = new Material();
  turfMat.initialize({ effectName: 'builtin-unlit', technique: 1, defines: { USE_TEXTURE: true } });
  turfMat.setProperty('mainTexture', tex);
  return turfMat;
}

function makeBlob(): Node {
  const n = new Node('shadow');
  n.layer = Layers.Enum.DEFAULT;
  const mr = n.addComponent(MeshRenderer);
  mr.mesh = prim('plane', () => primitives.plane({ width: 1, length: 1, widthSegments: 1, lengthSegments: 1 }));
  mr.material = blobMaterial();
  mr.shadowCastingMode = MeshRenderer.ShadowCastingMode.OFF;
  return n;
}

function blob(parent: Node, w: number, l: number): Node {
  const n = makeBlob();
  parent.addChild(n);
  n.setPosition(0, 0.045, 0);
  n.setScale(w, 1, l);
  return n;
}

/** 牛脚下的影子：池子里拿（pool3d.ts），这只牛不用了收回去给下一只 */
const SHADOW_KEY = 'shadow';
function unitShadow(parent: Node, w: number, l: number): Node {
  const n = Pool.take(SHADOW_KEY, makeBlob);
  n.setParent(parent);
  n.layer = Layers.Enum.DEFAULT;
  n.setPosition(0, 0.045, 0);
  n.setScale(w, 1, l);
  return n;
}

const meshes = new Map<string, Mesh>();
function prim(key: string, make: () => primitives.IGeometry): Mesh {
  let m = meshes.get(key);
  if (!m) {
    m = utils.MeshUtils.createMesh(make());
    meshes.set(key, m);
  }
  return m;
}

function part(parent: Node, name: string, mesh: Mesh, c: Color, pos: Vec3, scale = new Vec3(1, 1, 1), shadow = true): Node {
  const n = new Node(name);
  n.layer = Layers.Enum.DEFAULT;
  parent.addChild(n);
  n.setPosition(pos);
  n.setScale(scale);
  const mr = n.addComponent(MeshRenderer);
  mr.mesh = mesh;
  mr.material = mat(c);
  mr.shadowCastingMode = shadow ? MeshRenderer.ShadowCastingMode.ON : MeshRenderer.ShadowCastingMode.OFF;
  return n;
}

const SPHERE = (): Mesh => prim('sphere', () => primitives.sphere(0.5, { segments: 14 }));
const BOX = (): Mesh => prim('box', () => primitives.box({ width: 1, height: 1, length: 1 }));
const CYL = (): Mesh => prim('cyl', () => primitives.cylinder(0.5, 0.5, 1, { radialSegments: 10 }));
const CONE = (): Mesh => prim('cone', () => primitives.cone(0.5, 1, { radialSegments: 10 }));
const TORUS = (): Mesh => prim('torus', () => primitives.torus(0.5, 0.08, { radialSegments: 24, tubularSegments: 8 }));

/** 一块平铺的网格：quads 每个四个角（逆时针，从上往下看），各带颜色 */
function flatMesh(quads: { p: number[]; c: Color }[], y: number): Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (const q of quads) {
    const base = positions.length / 3;
    for (let k = 0; k < 4; k++) {
      positions.push(q.p[k * 2], y, q.p[k * 2 + 1]);
      normals.push(0, 1, 0);
      colors.push(q.c.r / 255, q.c.g / 255, q.c.b / 255, 1);
    }
    indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  return utils.MeshUtils.createMesh({ positions, normals, colors, indices });
}

function flatNode(parent: Node, name: string, mesh: Mesh): Node {
  const n = new Node(name);
  n.layer = Layers.Enum.DEFAULT;
  parent.addChild(n);
  const mr = n.addComponent(MeshRenderer);
  mr.mesh = mesh;
  mr.material = groundMaterial();
  mr.shadowCastingMode = MeshRenderer.ShadowCastingMode.OFF;
  return n;
}

function setLayer(n: Node, castShadow: boolean): void {
  n.layer = Layers.Enum.DEFAULT;
  for (const mr of n.getComponentsInChildren(MeshRenderer)) {
    mr.shadowCastingMode = castShadow ? MeshRenderer.ShadowCastingMode.ON : MeshRenderer.ShadowCastingMode.OFF;
  }
  for (const c of n.children) setLayer(c, castShadow);
}

// ---------------------------------------------------------------- 模型

// 模型、整景读过一次就记在这里，再要时当场给（Promise 已经有结果，await 不用等到下一帧）。
// 引擎自己也缓存，但 resources.load 的回调哪怕资源早就在内存里也要等到下一帧才来：进关时每多等一帧，
// 屏幕上就多一帧只有顶栏、没有牧场的空底色。读好了再进关（preloadWorld），切过去的那一帧场地就搭好了

let modelCache: Map<string, Prefab> | null = null;
let modelLoading: Promise<Map<string, Prefab>> | null = null;
/**
 * 读 resources/models/ 下的全部模型，按 .glb 的文件名取（几个牛模型的根节点都叫 cow，不能按节点名）。
 * 读不到就是空的，用几何体顶上
 */
export function loadModels(): Promise<Map<string, Prefab>> {
  if (modelCache) return Promise.resolve(modelCache);
  if (modelLoading) return modelLoading;
  const infos = resources.getDirWithPath('models', Prefab);
  const m = new Map<string, Prefab>();
  modelLoading = Promise.all(
    infos.map(
      (info) =>
        new Promise<void>((done) => {
          resources.load(info.path, Prefab, (err: Error | null, p: Prefab) => {
            // 路径是 models/<文件名>/<子资源>，取文件名那一段
            if (!err && p) m.set(info.path.split('/')[1] ?? p.name, p);
            done();
          });
        }),
    ),
  ).then(() => {
    modelCache = m;
    modelLoading = null;
    return m;
  });
  return modelLoading;
}

/** 读过的整景，按「宽x高」记；没做这个尺寸的记 null。读失败的不记，下次再读 */
const sceneCache = new Map<string, Prefab | null>();
const sceneLoading = new Map<string, Promise<Prefab | null>>();
/**
 * 这一关场地尺寸的整景（Blender 里搭好、光照烘进贴图的草地 + 场地 + 环道 + 农舍 + 四周景物，tools/models/scene_meadow.py）。
 * 没做这个尺寸的就返回 null，用代码现场搭的顶上
 */
function loadScene(w: number, h: number): Promise<Prefab | null> {
  const key = `${w}x${h}`;
  const hit = sceneCache.get(key);
  if (hit !== undefined) return Promise.resolve(hit);
  const going = sceneLoading.get(key);
  if (going) return going;
  const want = `scenes3d/meadow_${key}/`;
  const info = resources.getDirWithPath('scenes3d', Prefab).find((i) => `${i.path}/`.startsWith(want));
  if (!info) {
    sceneCache.set(key, null);
    return Promise.resolve(null);
  }
  // 有这个尺寸的整景却读不出来（和「没做这个尺寸」不一样）：再读一次，还不行报错，这一局先用代码搭的顶上、不留空场地，
  // 不记进缓存，下一局再读（issue #2）
  const once = (): Promise<Prefab | null> =>
    new Promise((resolve) => resources.load(info.path, Prefab, (err: Error | null, scene: Prefab) => resolve(err || !scene ? null : scene)));
  const p = once()
    .then((scene) => scene ?? once())
    .then((scene) => {
      sceneLoading.delete(key);
      if (scene) sceneCache.set(key, scene);
      else reportError('herd.scene', new Error(`整景读不出来：${info.path}`));
      return scene;
    });
  sceneLoading.set(key, p);
  return p;
}

/** 进关前先把 w × h 的场地要用的读进来：牛和道具的模型、这个尺寸的整景 */
export function preloadWorld(w: number, h: number): Promise<void> {
  return Promise.all([loadModels(), loadScene(w, h)]).then(() => undefined);
}

/** w × h 的场地要用的都读好了：这时候进关，当场就能搭好 */
export function worldLoaded(w: number, h: number): boolean {
  return modelCache !== null && sceneCache.has(`${w}x${h}`);
}

function texOf(v: unknown): Texture2D | null {
  return v instanceof Texture2D ? v : null;
}
function colorOf(v: unknown): Color | null {
  return v instanceof Color ? v : null;
}

/** 整景是烘好光照的：材质换成不受光照的，贴图照用，画出来和 Blender 渲染的一样 */
const unlitCache = new Map<string, Material>();
function toUnlit(n: Node): void {
  for (const mr of n.getComponentsInChildren(MeshRenderer)) {
    const list = mr.sharedMaterials;
    list.forEach((m, k) => {
      if (!m) return;
      const tex = texOf(m.getProperty('mainTexture'));
      const col = colorOf(m.getProperty('mainColor'));
      const key = tex ? tex.uuid || tex.name : `c${col ? col.toHEX() : 'fff'}`;
      let u = unlitCache.get(key);
      if (!u) {
        u = new Material();
        u.initialize({ effectName: 'builtin-unlit', defines: tex ? { USE_TEXTURE: true } : {} });
        if (tex) u.setProperty('mainTexture', tex);
        else u.setProperty('mainColor', col ?? COL.white);
        unlitCache.set(key, u);
      }
      mr.setSharedMaterial(u, k);
    });
    mr.shadowCastingMode = MeshRenderer.ShadowCastingMode.OFF;
  }
}

function findNode(n: Node, name: string): Node | null {
  if (n.name === name) return n;
  for (const c of n.children) {
    const f = findNode(c, name);
    if (f) return f;
  }
  return null;
}

const COW_MODEL = ['cow_holstein', 'cow_black', 'cow_brown'];

/**
 * 各体型（rules.ts 的 SIZES 下标）的模型和跟身子大小走的那些数：普通牛 1×2、小牛 1×1、马 1×3、大公牛 2×3。
 * 都是这只自己的坐标（头朝 -Z，单位格）：
 * model 不写 = 普通牛按花色挑；shadow 影子宽、长；mouth 嘴在哪（吃草带起草叶）；hoof 后蹄左右、前后（跑起来带草叶、扬土）；
 * nose 撞上时鼻尖在哪（冒星星）；dizzy 头上转星星的高度、前后；ring 掉头时地上那一圈多大，bits 带起几片草叶、散多远
 */
interface Body {
  model?: string;
  shadow: [number, number];
  mouth: number;
  hoof: [number, number];
  nose: number;
  dizzy: [number, number];
  ring: number;
  bits: [number, number];
}
const BODY: readonly Body[] = [
  { shadow: [1.14, 1.9], mouth: -0.88, hoof: [0.22, 0.8], nose: 1, dizzy: [1.05, -0.6], ring: 0.85, bits: [10, 0.95] },
  { model: 'calf', shadow: [1.08, 1.08], mouth: -0.5, hoof: [0.22, 0.35], nose: 0.5, dizzy: [1.05, -0.3], ring: 0.55, bits: [6, 0.6] },
  { model: 'horse', shadow: [1.08, 2.8], mouth: -1.25, hoof: [0.22, 1.05], nose: 1.5, dizzy: [1.45, -0.95], ring: 1.1, bits: [12, 1.2] },
  { model: 'bull', shadow: [2.05, 2.8], mouth: -1.2, hoof: [0.5, 0.95], nose: 1.5, dizzy: [1.5, -0.8], ring: 1.4, bits: [16, 1.5] },
];
const bodyOf = (kind: number): Body => BODY[kind] ?? BODY[0];
/** 第 kind 种体型、第 skin 种花色用哪个模型 */
const modelOf = (kind: number, skin: number): string => bodyOf(kind).model ?? COW_MODEL[skin % COW_MODEL.length];
/** 牛的模型在池子里的名字 */
const kitKey = (model: string): string => `cow:${model}`;

/** 一群牛各要几个什么模型 */
function kitNeeds(units: readonly { kind: number; skin: number }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const u of units) {
    const name = modelOf(u.kind, u.skin);
    m.set(name, (m.get(name) ?? 0) + 1);
  }
  return m;
}

/**
 * 这群牛要用的模型、影子，池子里够不够（在用的也算：换关时上一局的先收回来）。够的话摆牛不用新建，当场摆完；
 * 不够的 warmUnits 在后台补
 */
export function unitsWarm(units: readonly { kind: number; skin: number }[]): boolean {
  if (!modelCache) return false;
  for (const [name, n] of kitNeeds(units)) if (modelCache.has(name) && !Pool.has(kitKey(name), n)) return false;
  return Pool.has(SHADOW_KEY, units.length);
}

/** 这群牛要用的模型、影子不够的在后台补上（一帧建几个，画面不卡），补完了算好。模型要先读进来（preloadWorld） */
export function warmUnits(units: readonly { kind: number; skin: number }[]): Promise<void> {
  if (!modelCache) return Promise.resolve();
  for (const [name, n] of kitNeeds(units)) {
    const p = modelCache.get(name);
    if (p) Pool.need(kitKey(name), () => instantiate(p), n);
  }
  Pool.need(SHADOW_KEY, makeBlob, units.length);
  return Pool.settled();
}

/** 炸弹炸开的火球、烟 */
const BOOM_FIRE = new Color(255, 150, 40, 255);
const BOOM_SMOKE = new Color(128, 124, 132, 255);

/** 顶替用的牛：胖身子、大头、粉鼻子，头朝 -Z */
function placeholderCow(kind: number, skin: number): Node {
  const root = new Node('cow');
  const coat = skin === 1 ? COL.black : skin === 2 ? COL.brown : COL.white;
  const calf = kind === 1;
  const len = calf ? 0.72 : 1.5;
  const body = new Node('body');
  root.addChild(body);
  part(body, 'trunk', SPHERE(), coat, new Vec3(0, 0.42, calf ? 0.05 : 0.12), new Vec3(0.78, 0.62, len));
  if (skin === 0) {
    part(body, 'patch1', SPHERE(), COL.black, new Vec3(0.2, 0.62, 0.3), new Vec3(0.42, 0.3, 0.5));
    part(body, 'patch2', SPHERE(), COL.black, new Vec3(-0.22, 0.58, -0.2), new Vec3(0.36, 0.28, 0.42));
  }
  for (const [lx, lz] of [[-0.22, -0.4], [0.22, -0.4], [-0.22, 0.5], [0.22, 0.5]]) {
    part(body, 'leg', CYL(), coat, new Vec3(lx, 0.1, lz * (calf ? 0.5 : 1)), new Vec3(0.16, 0.2, 0.16));
  }
  const head = new Node('head');
  root.addChild(head);
  head.setPosition(0, 0.62, calf ? -0.34 : -0.72);
  part(head, 'skull', SPHERE(), coat, new Vec3(0, 0, 0), new Vec3(0.56, 0.52, 0.5));
  part(head, 'muzzle', SPHERE(), COL.pink, new Vec3(0, -0.1, -0.24), new Vec3(0.42, 0.28, 0.22));
  part(head, 'eyeL', SPHERE(), COL.black, new Vec3(-0.15, 0.08, -0.22), new Vec3(0.08, 0.1, 0.06), false);
  part(head, 'eyeR', SPHERE(), COL.black, new Vec3(0.15, 0.08, -0.22), new Vec3(0.08, 0.1, 0.06), false);
  part(head, 'earL', SPHERE(), skin === 0 ? COL.black : coat, new Vec3(-0.32, 0.12, 0.02), new Vec3(0.24, 0.1, 0.14));
  part(head, 'earR', SPHERE(), skin === 0 ? COL.black : coat, new Vec3(0.32, 0.12, 0.02), new Vec3(0.24, 0.1, 0.14));
  if (!calf) {
    part(head, 'hornL', CONE(), COL.horn, new Vec3(-0.16, 0.3, 0.02), new Vec3(0.1, 0.16, 0.1));
    part(head, 'hornR', CONE(), COL.horn, new Vec3(0.16, 0.3, 0.02), new Vec3(0.1, 0.16, 0.1));
  }
  return root;
}

// ---------------------------------------------------------------- 场景

/**
 * 上一局留在屏幕上的画面（只剩牧场和相机，牛、特效已经拿走）：接替的那一局搭好的同一帧才换掉。
 * 换关、重试时新一局要读图、摆一百多只牛，得一两秒；不留着的话这一两秒屏幕上是一片空底色
 */
let lingering: World3D | null = null;
/** 界面相机原来的优先级：第一局改之前记下，整个局内页走的时候还回去 */
let uiCamPriority: number | null = null;
/**
 * 上一局用过的整景（只留最近的一个，收在池子那边、哪台相机都不画）：同样大的下一局拿来接着用。
 * 整景一百多个节点，重新实例化一次真机上要 0.1 秒
 */
let sceneKept: { key: string; node: Node } | null = null;

export class World3D {
  readonly root: Node;
  private camNode: Node;
  private cam: Camera;
  private uiCam: Camera | null = null;
  /** 搭好了、画面已经上屏 */
  private shown = false;
  /** 不玩了、只留着画面（retire） */
  private retired = false;
  /** 已经销毁 */
  private dead = false;
  private units: Node;
  private fxRoot: Node;
  private views: View[] = [];
  private models = new Map<string, Prefab>();
  private house: Node | null = null;
  /** 这一局用的整景和它的尺寸（「宽x高」）：这一局结束后交给同样大的下一局接着用 */
  private sceneNode: Node | null = null;
  /** 过关时盖在空场地上的草皮（coverField） */
  private turf: Node | null = null;
  private sceneKey = '';
  /** 正在转门的缓动（转的是一个数，不是门的节点）：整景交出去之前停掉 */
  private doorTurns: { v: number }[] = [];
  /** 农舍门口（世界坐标）、路分岔进门的那一点（在路中线上） */
  private door = new Vec3();
  private fork = new Vec3();
  /** 相机：看向的点、距离（不放大时）、放大倍数、平移 */
  private target = new Vec3();
  private dist = 20;
  private zoom = 1;
  private pan = new Vec3();
  /** 尚未完整播完的离场动作（进棚或飞碟移除），跨多次点按累计。 */
  private departures = 0;
  private fieldCleared: (() => void) | null = null;
  private catcher: Node;
  private touches = new Map<number, Vec2>();
  private pinchFrom = 0;
  private zoomFrom = 1;
  private dragged = false;
  private hintTween: Tween<Node> | null = null;
  private hintView: View | null = null;
  private rng: Rng;
  /** 会被风吹动的树、灌木 */
  private sway: Sway[] = [];
  /** 棚门两扇：开着、关上时的朝向（整景模型里有 door_left、door_right 才有） */
  private doors: { node: Node; open: Quat; closed: Quat }[] = [];
  private chimney: Node | null = null;
  private time = 0;
  private smokeIn = 0.4;
  /** 离下一个待机小动作还有几秒（整群一个节拍：一次只有一只做，不是每只各做各的） */
  private actIn = 1.2;
  /** 天上还飘着几片草叶（封顶 BLADE_MAX：机器人代打、手快连点的时候不让一下子多出几百个小东西要画） */
  private blades = 0;

  constructor(ui: Node, private lv: HerdLevel, private state: () => GameState, private o: WorldOpts) {
    this.rng = new Rng(lv.id * 7919 + 17);
    const scene = director.getScene()!;
    this.root = new Node('world3d');
    this.root.layer = Layers.Enum.DEFAULT;
    scene.addChild(this.root);

    // 相机在界面相机之前画；界面相机改成只清深度，3D 画面才露得出来
    this.camNode = new Node('cam3d');
    this.root.addChild(this.camNode);
    this.cam = this.camNode.addComponent(Camera);
    this.cam.projection = Camera.ProjectionType.PERSPECTIVE;
    this.cam.fovAxis = Camera.FOVAxis.VERTICAL;
    this.cam.fov = FOV;
    this.cam.near = 0.5;
    this.cam.far = 400;
    // 先画 3D、再画界面：3D 相机优先级 0，界面相机临时调到 100（优先级小的先画；负数不保险）
    this.cam.priority = 0;
    this.cam.visibility = Layers.Enum.DEFAULT;
    this.cam.clearFlags = Camera.ClearFlag.SOLID_COLOR;
    this.cam.clearColor = COL.sky;
    // 上一局的画面还留在屏幕上：这一局搭好之前先不画（build() 末尾换上）
    if (lingering) this.cam.enabled = false;
    this.uiCam = scene.getChildByName('Canvas')?.getChildByName('UICamera')?.getComponent(Camera) ?? null;
    if (this.uiCam) {
      if (uiCamPriority === null) uiCamPriority = this.uiCam.priority;
      this.uiCam.priority = 100;
      this.uiCam.clearFlags = Camera.ClearFlag.DEPTH_ONLY;
    }

    // 太阳从屏幕左上照下来（屏幕上方是 -Z），影子落在右下
    const sun = new Node('sun');
    this.root.addChild(sun);
    sun.lookAt(new Vec3(0.55, -1, 0.7));
    const light = sun.addComponent(DirectionalLight);
    light.color = new Color(255, 246, 228, 255);
    light.shadowEnabled = false;
    const g = scene.globals;
    g.ambient.skyColor = new Vec4(0.84, 0.92, 1, 1);
    g.ambient.groundAlbedo = new Vec4(0.6, 0.82, 0.44, 1);
    // 影子用脚下一团软的（blob），平面投影又硬又灰，不像设计图
    g.shadows.enabled = false;
    // 整景的光照已经烘进贴图、按原样画；默认的 ACES 色调映射会把这些颜色再压一遍（路面的暖沙色变米白、草地发黄），改成线性
    g.postSettings.toneMappingType = renderer.scene.ToneMappingType.LINEAR;

    this.units = new Node('units');
    this.root.addChild(this.units);
    this.fxRoot = new Node('fx');
    this.root.addChild(this.fxRoot);

    // 界面最底下一层透明的接手指（道具键这些在它上面，点它们不会点到牛）
    this.catcher = new Node('touch3d');
    this.catcher.layer = Layers.Enum.UI_2D;
    ui.insertChild(this.catcher, 0);
    this.catcher.addComponent(UITransform).setContentSize(4000, 4000);
    this.catcher.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
    this.catcher.on(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
    this.catcher.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
    this.catcher.on(Node.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
    this.root.addComponent(Ticker).fn = (dt) => this.tick(dt);
  }

  /** 整个局内页走了：连留着的上一局画面一起销毁，界面相机还原 */
  destroy(): void {
    if (lingering && lingering !== this) lingering.kill();
    lingering = null;
    this.kill();
    if (this.uiCam?.isValid) {
      this.uiCam.clearFlags = Camera.ClearFlag.SOLID_COLOR;
      if (uiCamPriority !== null) this.uiCam.priority = uiCamPriority;
    }
    uiCamPriority = null;
  }

  /**
   * 过关页出来时把空了的场地盖住（用户 2026-12-06：过关那头牛后面不要场地的草格）：
   * 场地上剩下的拖拉机、车辙、围栏这些收起来，场地（连边上一圈）盖一块和外面大草地一样的草皮，淡入。
   * 环道、牛棚、树照旧；换关、重试时跟着这一局一起拿走
   */
  coverField(): void {
    if (this.dead || this.turf) return;
    this.units.active = false;
    const { w, h } = this.lv;
    const e = PAD_M + TURF.grow;
    const [x0, x1, z0, z1, r] = [-e, w + e, -e, h + e, PAD_R + TURF.grow];
    // 圆角矩形：从中心扇形铺开，每个角 8 段
    const ring: number[][] = [];
    const corners = [
      [x1 - r, z1 - r, 0],
      [x0 + r, z1 - r, 90],
      [x0 + r, z0 + r, 180],
      [x1 - r, z0 + r, 270],
    ];
    for (const [cx, cz, a0] of corners) {
      for (let i = 0; i <= 8; i++) {
        const a = ((a0 + (i * 90) / 8) * Math.PI) / 180;
        ring.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
      }
    }
    const positions = [w / 2, TURF.y, h / 2];
    const uvs = [w / 2 / TURF.tile, h / 2 / TURF.tile];
    for (const [x, z] of ring) {
      positions.push(x, TURF.y, z);
      uvs.push(x / TURF.tile, z / TURF.tile);
    }
    const normals: number[] = [];
    for (let i = 0; i < positions.length / 3; i++) normals.push(0, 1, 0);
    const indices: number[] = [];
    for (let i = 0; i < ring.length; i++) indices.push(0, 1 + ((i + 1) % ring.length), 1 + i);
    const n = new Node('turf');
    n.layer = Layers.Enum.DEFAULT;
    this.root.addChild(n);
    const mr = n.addComponent(MeshRenderer);
    mr.mesh = utils.MeshUtils.createMesh({ positions, normals, uvs, indices });
    mr.shadowCastingMode = MeshRenderer.ShadowCastingMode.OFF;
    // 材质各自一份：淡入改的是透明度，别的草皮（下一局的）不跟着变
    const m = new Material();
    m.copy(turfMaterial());
    mr.material = m;
    this.turf = n;
    const c = new Color(255, 255, 255, 0);
    m.setProperty('mainColor', c);
    const k = { a: 0 };
    tween(k)
      .to(TURF.fade, { a: 255 }, {
        onUpdate: () => {
          if (!n.isValid) return;
          c.a = Math.round(k.a);
          mr.material?.setProperty('mainColor', c);
        },
      })
      .start();
  }

  /**
   * 这一局不玩了，马上有下一局接替（换关、重试）：牛、特效、接手指的那一层马上拿走，牧场的画面留在屏幕上，
   * 等接替的那一局搭好再换掉。还没搭好就被换掉的直接销毁（屏幕上留着的是更早那一局）
   */
  retire(): void {
    if (this.dead || this.retired) return;
    if (!this.shown) {
      this.kill();
      return;
    }
    this.retired = true;
    this.clearHint();
    if (this.catcher.isValid) this.catcher.destroy();
    // 牛的模型、影子收回池子（接替的那一局马上要用），别的跟着销毁
    for (const v of this.views) this.release(v);
    this.units.destroy();
    this.fxRoot.destroy();
    if (this.turf?.isValid) this.turf.destroy();
    this.turf = null;
    // 放大、拖动过的收回来：和接替的那一局同一个机位，换的那一帧看不出来
    this.zoom = 1;
    this.pan.set(0, 0, 0);
    this.place();
    if (lingering && lingering !== this) lingering.kill();
    lingering = this;
  }

  private kill(): void {
    if (this.dead) return;
    this.dead = true;
    if (!this.retired) this.clearHint();
    if (this.catcher.isValid) this.catcher.destroy();
    for (const v of this.views) this.release(v);
    // 整景没被接替的那一局拿走：收起来留着，下次同样大的场地接着用
    const scene = this.yieldScene(this.sceneKey);
    if (scene) {
      if (sceneKept && sceneKept.node !== scene && sceneKept.node.isValid) sceneKept.node.destroy();
      Pool.stash(scene);
      sceneKept = { key: this.sceneKey, node: scene };
    }
    this.root.destroy();
    if (lingering === this) lingering = null;
  }

  /**
   * 把整景交出去（给接替的同样大的那一局，或者收起来留着）：门、被风吹歪的树、弹了一下的房子先摆回原样，
   * 不然下一局以现在的样子为准，越用越歪。尺寸对不上、没有整景的返回 null
   */
  private yieldScene(key: string): Node | null {
    const n = this.sceneNode;
    if (!n?.isValid || this.sceneKey !== key) return null;
    this.sceneNode = null;
    for (const k of this.doorTurns) Tween.stopAllByTarget(k);
    this.doorTurns = [];
    for (const d of this.doors) if (d.node.isValid) d.node.setRotation(d.open);
    for (const w of this.sway) if (w.node.isValid) w.node.setRotation(w.base);
    if (this.house?.isValid) {
      Tween.stopAllByTarget(this.house);
      this.house.setScale(1, 1, 1);
    }
    this.doors = [];
    this.sway = [];
    this.house = null;
    this.chimney = null;
    return n;
  }

  /** 读模型、搭场景、摆牛（要用的还没读进来的先等读完；这中间上一局的牧场留在屏幕上） */
  async build(intro: boolean): Promise<void> {
    this.models = await loadModels();
    if (this.dead) return;
    const scene = await loadScene(this.lv.w, this.lv.h);
    // 读图的工夫已经被换掉了（连点重试、退回主页）：不搭了
    if (this.dead) return;
    this.assemble(scene, intro);
  }

  /**
   * 要用的都读进来了（worldLoaded）就当场搭完，不等：调用方那一帧画面出来时牧场已经在了。没读好返回 false，改用 build()。
   * 不能走 build()：await 后面的要等这一帧画完才接着跑（点按是在这一帧的更新里派发的），中间那一帧是空的
   */
  buildNow(intro: boolean): boolean {
    const key = `${this.lv.w}x${this.lv.h}`;
    const scene = sceneCache.get(key);
    if (!modelCache || scene === undefined) return false;
    this.models = modelCache;
    this.assemble(scene, intro);
    return true;
  }

  private assemble(scene: Prefab | null, intro: boolean): void {
    if (scene) this.wholeScene(scene);
    else {
      this.ground();
      this.props();
    }
    this.fit();
    this.views = this.lv.units.map((u, i) => {
      const node = new Node(`u${i}`);
      this.units.addChild(node);
      node.setPosition(this.center(u));
      node.setRotationFromEuler(0, this.yaw(u.dir), 0);
      const { body, kit } = this.cowModel(node, u.kind, u.skin);
      setLayer(node, false);
      // 比身子（等比缩过，约 0.88 × 1.61 格）大一圈
      const shadow = unitShadow(node, ...bodyOf(u.kind).shadow);
      const parts = { body: findNode(body, 'body'), head: findNode(body, 'head'), tail: findNode(body, 'tail') };
      parts.head?.setRotationFromEuler(0, 0, 0);
      const v: View = {
        node,
        body,
        kit,
        freed: false,
        x: u.x,
        y: u.y,
        w: u.w,
        h: u.h,
        dir: u.dir,
        kind: u.kind,
        skin: u.skin,
        gone: false,
        moving: 0,
        dizzy: null,
        parts,
        phase: this.rng.randf() * Math.PI * 2,
        swishIn: 2 + this.rng.randf() * 12,
        swishT: 0,
        running: false,
        act: { nod: 0, turn: 0, twist: 0, hop: 0 },
        rate: 0.85 + this.rng.randf() * 0.3,
        bodyPos: parts.body ? parts.body.position.clone() : new Vec3(),
        shadow,
        graze: 0,
        biteIn: 0,
        gear: u.tag && u.tag !== TAG.LINK ? new Gear(this.gearKit(), body, u.tag, u.n ?? 0) : null,
        tether: null,
        link: null,
      };
      if (u.tag === TAG.HOME) {
        // 木桩钉在屁股后面、自己的占地里
        const c = this.center(u);
        const back = (bodyOf(u.kind).nose ?? 1) * 0.85;
        v.tether = new Tether(this.gearKit(), this.units, node, new Vec3(c.x - DX[u.dir] * back, 0, c.z - DY[u.dir] * back));
      }
      if (intro) {
        // 开局一只只蹦出来；影子跟着一起长出来（不然牛还没出来，地上先是一片影子）
        const wait = 0.05 + ((u.x + u.y) / (this.lv.w + this.lv.h)) * 0.45;
        body.setScale(0.01, 0.01, 0.01);
        tween(body)
          .delay(wait)
          .to(0.28, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
          .start();
        const full = shadow.scale.clone();
        shadow.setScale(0.01, 1, 0.01);
        tween(shadow).delay(wait).to(0.28, { scale: full }, { easing: 'quadOut' }).start();
      }
      return v;
    });
    this.pens = (this.lv.cages ?? []).map((c) => new Pen(this.gearKit(), this.units, c));
    // 拴在一起的两只：中间一根绳子
    this.lv.units.forEach((u, i) => {
      const j = (u.n ?? 0) - 1;
      if (u.tag !== TAG.LINK || j <= i || !this.views[j]) return;
      const rope = new Lasso(this.gearKit(), this.units, this.views[i].node, this.views[j].node);
      this.views[i].link = rope;
      this.views[j].link = rope;
    });
    // 拖拉机：开局停在路线的起点
    this.tractors = (this.lv.movers ?? []).map((m) => new Tractor(this.gearKit(), this.units, route(m.path, this.lv.w), this.lv.w, 0));
    for (const m of this.lv.movers ?? []) this.ruts(route(m.path, this.lv.w));
    this.collectSway(this.root);
    // 开局：牛蹦出来的时候棚门打开
    if (intro) this.openDoors(0.35);
    else for (const d of this.doors) d.node.setRotation(d.open);
    // 搭好了：上一局留着的画面这一帧换掉，这一局的相机开始画
    this.shown = true;
    if (lingering && lingering !== this) lingering.kill();
    lingering = null;
    this.cam.enabled = true;
  }

  /**
   * 在 parent（这只牛的节点，已经在场景里）下面放模型：外面一层 body 做颠、压扁、歪，里面是从 .glb 来的模型。
   * 模型从池子里拿（pool3d.ts）；先把外面那层挂进场景再放模型——池子里的一直在场景里，这样挪过来不用重新建渲染对象
   */
  private cowModel(parent: Node, kind: number, skin: number): { body: Node; kit: Node | null } {
    const name = modelOf(kind, skin);
    const p = this.models.get(name);
    const holder = new Node('model');
    parent.addChild(holder);
    const n = p ? Pool.take(kitKey(name), () => instantiate(p)) : placeholderCow(kind, skin);
    // 模型的原点在脚下的占地中心，头朝 -Z；小牛占 1×1，普通牛 1×2（按格子缩放，留一点缝）
    n.setParent(holder);
    n.setScale(COW_SCALE, COW_SCALE, COW_SCALE);
    return { body: holder, kit: p ? n : null };
  }

  /** 这只牛的模型、影子不用了（进了棚、被飞碟吸走、这一局结束）：收回池子给下一只用，之后这只的头、身子、尾巴、影子不再碰 */
  private release(v: View): void {
    if (v.freed) return;
    v.freed = true;
    Pool.give(v.kit);
    v.kit = null;
    Pool.give(v.shadow);
    v.parts = { body: null, head: null, tail: null };
  }

  /** 这只牛走了：模型、影子收回去，剩下的（外面那层、身上挂的东西）销毁 */
  private drop(v: View): void {
    this.release(v);
    if (v.node.isValid) v.node.destroy();
  }

  /** 拖拉机的路线上压两道车辙（docs/01「拖拉机」）：玩家看得出它会往哪开。贴地、比牛的影子低，影子盖在上面 */
  private ruts(cells: number[]): void {
    const { w } = this.lv;
    const at = (c: number): [number, number] => [(c % w) + 0.5, Math.floor(c / w) + 0.5];
    // 连着同一个方向的几步并成一段直的
    const runs: { a: number; b: number; d: [number, number] }[] = [];
    for (let k = 0; k + 1 < cells.length; k++) {
      const [ax, az] = at(cells[k]);
      const [bx, bz] = at(cells[k + 1]);
      const d: [number, number] = [Math.sign(bx - ax), Math.sign(bz - az)];
      const last = runs[runs.length - 1];
      if (last && last.d[0] === d[0] && last.d[1] === d[1]) last.b = cells[k + 1];
      else runs.push({ a: cells[k], b: cells[k + 1], d });
    }
    const perp = (d: [number, number]): [number, number] => [-d[1], d[0]];
    const half = RUT.width / 2;
    const quads: { p: number[]; c: Color }[] = [];
    runs.forEach((r, i) => {
      const [ax, az] = at(r.a);
      const [bx, bz] = at(r.b);
      const [dx, dz] = r.d;
      const [px, pz] = perp(r.d);
      const prev = runs[i - 1]?.d;
      const next = runs[i + 1]?.d;
      for (const side of [-1, 1]) {
        // 拐角：这一道和下一段同一边的那道正好在拐角里外两个点接上（里道短、外道长），再多伸半道宽盖住接缝；路线两头伸出去一点
        const from = prev ? side * RUT.gap * (perp(prev)[0] * dx + perp(prev)[1] * dz) - half : -RUT.end;
        const to = next ? side * RUT.gap * (perp(next)[0] * dx + perp(next)[1] * dz) + half : RUT.end;
        const ox = side * RUT.gap * px;
        const oz = side * RUT.gap * pz;
        const x0 = ax + ox + dx * from;
        const z0 = az + oz + dz * from;
        const x1 = bx + ox + dx * to;
        const z1 = bz + oz + dz * to;
        const l = Math.min(x0, x1) - (dx === 0 ? half : 0);
        const rr = Math.max(x0, x1) + (dx === 0 ? half : 0);
        const t = Math.min(z0, z1) - (dz === 0 ? half : 0);
        const bt = Math.max(z0, z1) + (dz === 0 ? half : 0);
        quads.push({ p: [l, t, rr, t, rr, bt, l, bt], c: COL.rut });
      }
    });
    if (quads.length) flatNode(this.units, 'ruts', flatMesh(quads, RUT.y));
  }

  // ---------------------------------------------------------------- 地面

  private ground(): void {
    const { w, h } = this.lv;
    // 大草地
    const meadow = flatMesh([{ p: [-60, -60, 60 + w, -60, 60 + w, 60 + h, -60, 60 + h], c: COL.meadow }], 0);
    flatNode(this.root, 'meadow', meadow);
    // 场地：两种绿的方格
    const cells: { p: number[]; c: Color }[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) cells.push({ p: [x, y, x + 1, y, x + 1, y + 1, x, y + 1], c: (x + y) % 2 === 0 ? COL.cellA : COL.cellB });
    }
    flatNode(this.root, 'paddock', flatMesh(cells, 0.03));
    const r = 0.14;
    flatNode(
      this.root,
      'rim',
      flatMesh(
        [
          { p: [0, 0, w, 0, w, r, 0, r], c: COL.rim },
          { p: [0, h - r, w, h - r, w, h, 0, h], c: COL.rim },
          { p: [0, 0, r, 0, r, h, 0, h], c: COL.rim },
          { p: [w - r, 0, w, 0, w, h, w - r, h], c: COL.rim },
        ],
        0.035,
      ),
    );
    // 环道：贴着场地一整圈，外角是圆的；边上颜色深一点
    flatNode(this.root, 'road', flatMesh(this.roadQuads(), 0.015));
    // 农舍：在环道右上角外面，门朝下（+Z）对着分岔
    const doorX = w - 0.7;
    this.door.set(doorX, 0, -ROAD - BRANCH);
    this.fork.set(doorX, 0, -PAD_M - ROAD / 2);
    const branch: { p: number[]; c: Color }[] = [
      { p: [doorX - 0.75, -ROAD - BRANCH - 0.3, doorX + 0.75, -ROAD - BRANCH - 0.3, doorX + 0.75, -ROAD + 0.05, doorX - 0.75, -ROAD + 0.05], c: COL.road },
    ];
    flatNode(this.root, 'branch', flatMesh(branch, 0.016));
    const hp = this.models.get('farmhouse');
    const house = hp ? instantiate(hp) : this.placeholderHouse();
    this.root.addChild(house);
    // 模型里有个空节点 door 标着门口（tools/models/）；按它对齐，门口正好落在分岔的头上
    const doorNode = house.getChildByName('door') ?? house.children[0]?.getChildByName('door') ?? null;
    const dz = doorNode ? doorNode.position.z : HOUSE_D / 2;
    house.setPosition(doorX, 0, this.door.z - dz);
    setLayer(house, true);
    this.house = house;
  }

  /** 用整景：门口、分岔点和代码搭的时候一样（tools/models/scene_meadow.py 按这两个数摆农舍和小路） */
  private wholeScene(p: Prefab): void {
    const key = `${this.lv.w}x${this.lv.h}`;
    // 同样大的场地：上一局的整景接着用（还在屏幕上的那一局手里的，或者收起来留着的），不重新实例化
    let n = lingering && lingering !== this ? lingering.yieldScene(key) : null;
    if (!n && sceneKept?.key === key && sceneKept.node.isValid) {
      n = sceneKept.node;
      sceneKept = null;
      Pool.unstash(n, Layers.Enum.DEFAULT);
    }
    if (n) n.setParent(this.root);
    else {
      n = instantiate(p);
      this.root.addChild(n);
      setLayer(n, false);
      toUnlit(n);
    }
    this.sceneNode = n;
    this.sceneKey = key;
    // 整景里两个空节点：door 在门口地面上，path_start 是小路接上环道中线的地方；牛沿环道到 path_start，再直走进门
    const doorX = this.lv.w - 0.7;
    this.door.set(doorX, 0, -ROAD - BRANCH);
    this.fork.set(doorX, 0, -PAD_M - ROAD / 2);
    const d = findNode(n, 'door');
    const s = findNode(n, 'path_start');
    if (d && s) {
      this.door.set(d.worldPosition.x, 0, d.worldPosition.z);
      this.fork.set(s.worldPosition.x, 0, s.worldPosition.z);
    }
    this.house = findNode(n, 'farmhouse');
    // 门扇模型里是开着的；关上：左扇绕竖轴转 +100°、右扇 -100°（tools/models 的约定）。开局先关着
    for (const [name, deg] of [
      ['door_left', 100],
      ['door_right', -100],
    ] as const) {
      const d = findNode(n, name);
      if (!d) continue;
      const open = d.rotation.clone();
      const turn = new Quat();
      Quat.fromEuler(turn, 0, deg, 0);
      const closed = new Quat();
      Quat.multiply(closed, open, turn);
      d.setRotation(closed);
      this.doors.push({ node: d, open, closed });
    }
    this.chimney = findNode(n, 'chimney_top');
  }

  /** 环道：内沿是场地的矩形，外沿是圆角矩形；分三圈上色（两边深、中间浅） */
  private roadQuads(): { p: number[]; c: Color }[] {
    const { w, h } = this.lv;
    const ring = (off: number): number[] => {
      // 从左上角开始顺时针，每个角 6 段圆弧；off = 离场地边多远
      const pts: number[] = [];
      const corners: [number, number, number][] = [
        [w, 0, -90],
        [w, h, 0],
        [0, h, 90],
        [0, 0, 180],
      ];
      for (const [cx, cz, a0] of corners) {
        for (let k = 0; k <= 6; k++) {
          const a = ((a0 + (k / 6) * 90) * Math.PI) / 180;
          pts.push(cx + Math.cos(a) * off, cz + Math.sin(a) * off);
        }
      }
      return pts;
    };
    const bands: [number, number, Color][] = [
      [0, 0.16, COL.roadEdge],
      [0.16, ROAD * 0.35, COL.road],
      [ROAD * 0.35, ROAD * 0.65, COL.roadMid],
      [ROAD * 0.65, ROAD - 0.16, COL.road],
      [ROAD - 0.16, ROAD, COL.roadEdge],
    ];
    const out: { p: number[]; c: Color }[] = [];
    for (const [a, b, c] of bands) {
      const inner = ring(a);
      const outer = ring(b);
      const n = inner.length / 2;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        out.push({ p: [inner[i * 2], inner[i * 2 + 1], inner[j * 2], inner[j * 2 + 1], outer[j * 2], outer[j * 2 + 1], outer[i * 2], outer[i * 2 + 1]], c });
      }
    }
    return out;
  }

  private placeholderHouse(): Node {
    const n = new Node('farmhouse');
    part(n, 'walls', BOX(), new Color(255, 244, 220, 255), new Vec3(0, 1.2, 0), new Vec3(HOUSE_W, 2.4, HOUSE_D));
    part(n, 'roof', BOX(), new Color(214, 92, 60, 255), new Vec3(0, 2.75, 0), new Vec3(HOUSE_W + 0.4, 0.7, HOUSE_D + 0.4));
    part(n, 'door', BOX(), new Color(60, 40, 30, 255), new Vec3(0, 0.7, HOUSE_D / 2), new Vec3(1.4, 1.4, 0.1), false);
    return n;
  }

  /** 四周的景物（照设计图：树、松树、灌木、花、石头、草垛挤满场地外面，左下角一个水塘，下面一排栅栏）。躲开场地、环道、分岔和农舍 */
  private props(): void {
    const { w, h } = this.lv;
    const placed: [number, number, number][] = [];
    const hx = this.door.x;
    const hz = this.door.z - HOUSE_D / 2;
    const free = (x: number, z: number, r: number): boolean => {
      if (x > -ROAD - r - 0.25 && x < w + ROAD + r + 0.25 && z > -ROAD - r - 0.25 && z < h + ROAD + r + 0.25) return false;
      if (Math.abs(x - hx) < HOUSE_W / 2 + r + 0.4 && Math.abs(z - hz) < HOUSE_D / 2 + r + 0.4) return false;
      if (Math.abs(x - this.door.x) < 1 + r && z > this.door.z - 0.5 && z < 0) return false;
      for (const [px, pz, pr] of placed) if ((px - x) ** 2 + (pz - z) ** 2 < (pr + r) ** 2) return false;
      return true;
    };
    const place = (name: string, x: number, z: number, r: number, yaw = 0, shadow = 0): boolean => {
      if (!free(x, z, r)) return false;
      placed.push([x, z, r]);
      const p = this.models.get(name);
      const n = p ? instantiate(p) : this.placeholderProp(name);
      this.root.addChild(n);
      n.setPosition(x, 0, z);
      n.setRotationFromEuler(0, yaw, 0);
      setLayer(n, false);
      if (shadow > 0) blob(n, shadow, shadow);
      return true;
    };
    const R = this.rng;
    // 固定的：农舍旁两捆草、左下水塘、下面一排栅栏、左上一段栅栏
    place('hay_square', hx + HOUSE_W / 2 + 0.9, hz + 0.6, 0.6, 15, 1.1);
    place('hay_round', hx - HOUSE_W / 2 - 1.0, hz + 1.2, 0.6, -20, 1.1);
    place('pond', -ROAD - 2.4, h + ROAD + 2.6, 1.7, 0, 0);
    for (let x = 0.5; x < w; x += 2.05) place('fence_2m', x, h + ROAD + 0.85, 0.35, 0, 0);
    for (let x = -0.5; x < w * 0.45; x += 2.05) place('fence_2m', x, -ROAD - 0.85, 0.35, 0, 0);
    // 其余随机撒满：按格子扫一遍，每格抽一种
    const kinds: [string, number, number, number][] = [
      // 名字、半径、权重、影子大小
      ['tree_round_a', 0.85, 14, 1.7],
      ['tree_round_b', 0.85, 14, 1.7],
      ['pine_a', 0.7, 12, 1.4],
      ['pine_b', 0.7, 12, 1.4],
      ['bush', 0.5, 12, 1.0],
      ['flowers_white', 0.3, 14, 0],
      ['flowers_pink', 0.3, 12, 0],
      ['rock_a', 0.3, 5, 0.6],
      ['rock_b', 0.3, 4, 0.6],
    ];
    const total = kinds.reduce((a, k) => a + k[2], 0);
    for (let z = -ROAD - 12; z < h + ROAD + 10; z += 1.1) {
      for (let x = -ROAD - 9; x < w + ROAD + 9; x += 1.1) {
        if (R.randf() < 0.35) continue;
        let pick = R.randf() * total;
        let k = kinds[0];
        for (const c of kinds) {
          pick -= c[2];
          if (pick < 0) {
            k = c;
            break;
          }
        }
        place(k[0], x + (R.randf() - 0.5) * 0.8, z + (R.randf() - 0.5) * 0.8, k[1], R.randf() * 360, k[3]);
      }
    }
  }

  private placeholderProp(name: string): Node {
    const n = new Node(name);
    if (name.startsWith('tree') || name === 'bush') {
      part(n, 'trunk', CYL(), new Color(150, 96, 58, 255), new Vec3(0, 0.4, 0), new Vec3(0.25, 0.8, 0.25));
      part(n, 'leaves', SPHERE(), new Color(110, 200, 70, 255), new Vec3(0, 1.3, 0), new Vec3(1.5, 1.3, 1.5));
    } else if (name.startsWith('pine')) {
      part(n, 'trunk', CYL(), new Color(150, 96, 58, 255), new Vec3(0, 0.3, 0), new Vec3(0.22, 0.6, 0.22));
      part(n, 'cone1', CONE(), new Color(90, 186, 70, 255), new Vec3(0, 1.0, 0), new Vec3(1.4, 1.2, 1.4));
      part(n, 'cone2', CONE(), new Color(104, 200, 80, 255), new Vec3(0, 1.7, 0), new Vec3(1.0, 1.0, 1.0));
    } else if (name.startsWith('fence')) {
      for (const x of [-0.95, 0, 0.95]) part(n, 'post', BOX(), new Color(176, 116, 64, 255), new Vec3(x, 0.35, 0), new Vec3(0.14, 0.7, 0.14));
      for (const y of [0.28, 0.55]) part(n, 'rail', BOX(), new Color(196, 136, 80, 255), new Vec3(0, y, 0), new Vec3(2, 0.1, 0.08));
    } else if (name.startsWith('hay')) {
      part(n, 'hay', BOX(), new Color(246, 200, 70, 255), new Vec3(0, 0.3, 0), new Vec3(0.9, 0.6, 0.6));
    } else if (name === 'pond') {
      part(n, 'water', CYL(), new Color(90, 180, 240, 255), new Vec3(0, 0.02, 0), new Vec3(3, 0.04, 2), false);
    } else if (name.startsWith('rock')) {
      part(n, 'rock', SPHERE(), new Color(170, 176, 180, 255), new Vec3(0, 0.1, 0), new Vec3(0.5, 0.3, 0.4));
    } else {
      part(n, 'flower', SPHERE(), name.endsWith('pink') ? new Color(255, 160, 200, 255) : COL.white, new Vec3(0, 0.08, 0), new Vec3(0.16, 0.16, 0.16), false);
    }
    return n;
  }

  // ---------------------------------------------------------------- 相机

  /** 相机朝向：斜着往下 TILT 度，看向 target */
  private place(): void {
    const t = new Vec3(this.target.x + this.pan.x, 0, this.target.z + this.pan.z);
    const d = this.dist / this.zoom;
    const a = (TILT * Math.PI) / 180;
    this.camNode.setPosition(t.x, d * Math.sin(a), t.z + d * Math.cos(a));
    this.camNode.lookAt(t);
    // 相机的矩阵平时要到出这一帧画面时才重算；这里马上算好，同一帧里把牛的位置换算成界面坐标才对
    // （第 1 关开局的引导手就是摆好相机的同一帧算位置的：不重算，手指到屏幕外面去了）
    this.cam.camera?.update(true);
  }

  /** 窗口、安全区变了（局内页的 relayout）：按新的上下界面重新取景，这一局的牛、动画都不动 */
  refit(fitTop: number, fitBottom: number): void {
    this.o.fitTop = fitTop;
    this.o.fitBottom = fitBottom;
    this.fit();
  }

  /** 场地（连同环道、农舍顶）放进屏幕上、下界面之间，左右留一点边 */
  private fit(): void {
    const { w, h } = this.lv;
    const e = PAD_M + ROAD;
    const pts = [new Vec3(-e, 0, -e), new Vec3(w + e, 0, -e), new Vec3(-e, 0, h + e), new Vec3(w + e, 0, h + e)];
    const vis = view.getVisibleSize();
    const aspect = vis.width / vis.height;
    const top = 1 - this.o.fitTop / vis.height;
    const bottom = this.o.fitBottom / vis.height;
    // 场地连环道尽量占满屏宽（棋盘大一点）；整景在 Blender 里按同一台相机构图（tools/models/game_camera.py），改这里那边一起改
    const margin = SIDE_MARGIN;
    this.target.set(w / 2, 0, h / 2);
    let lo = 4;
    let hi = 200;
    for (let it = 0; it < 26; it++) {
      this.dist = (lo + hi) / 2;
      // 先把框住的范围居中到允许的区域里
      for (let c = 0; c < 4; c++) {
        const b = this.bounds(pts, aspect);
        const dx = (b.minX + b.maxX) / 2 - 0.5;
        const dy = (b.minY + b.maxY) / 2 - (top + bottom) / 2;
        this.target.x += dx * this.dist * 0.75 * aspect;
        this.target.z -= (dy * this.dist * 0.75) / Math.sin((TILT * Math.PI) / 180);
      }
      const b = this.bounds(pts, aspect);
      const fits = b.maxX - b.minX <= 1 - 2 * margin && b.maxY - b.minY <= top - bottom;
      if (fits) hi = this.dist;
      else lo = this.dist;
    }
    this.dist = hi;
    this.place();
  }

  /** 这几个点在屏幕上占的范围（0–1，左下是 0） */
  private bounds(pts: Vec3[], aspect: number): { minX: number; maxX: number; minY: number; maxY: number } {
    const a = (TILT * Math.PI) / 180;
    const t = new Vec3(this.target.x + this.pan.x, 0, this.target.z + this.pan.z);
    const d = this.dist / this.zoom;
    const c = new Vec3(t.x, d * Math.sin(a), t.z + d * Math.cos(a));
    const f = new Vec3();
    Vec3.subtract(f, t, c);
    f.normalize();
    const r = new Vec3();
    Vec3.cross(r, f, Vec3.UNIT_Y);
    r.normalize();
    const u = new Vec3();
    Vec3.cross(u, r, f);
    const tanV = Math.tan((FOV * Math.PI) / 360);
    const tanH = tanV * aspect;
    let minX = 9;
    let maxX = -9;
    let minY = 9;
    let maxY = -9;
    const dp = new Vec3();
    for (const p of pts) {
      Vec3.subtract(dp, p, c);
      const z = Vec3.dot(dp, f);
      const x = (Vec3.dot(dp, r) / (z * tanH) + 1) / 2;
      const y = (Vec3.dot(dp, u) / (z * tanV) + 1) / 2;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    return { minX, maxX, minY, maxY };
  }

  /** 放大后平移不出场地太远 */
  private clampPan(): void {
    const k = 1 - 1 / this.zoom;
    const mx = (this.lv.w / 2 + PAD_M + ROAD) * k + 0.5;
    const mz = (this.lv.h / 2 + PAD_M + ROAD) * k + 0.5;
    this.pan.x = Math.max(-mx, Math.min(mx, this.pan.x));
    this.pan.z = Math.max(-mz, Math.min(mz, this.pan.z));
  }

  // ---------------------------------------------------------------- 手指

  private onTouchStart(e: EventTouch): void {
    for (const t of e.getAllTouches()) this.touches.set(t.getID(), t.getLocation());
    if (this.touches.size === 1) this.dragged = false;
    if (this.touches.size === 2) {
      const [a, b] = Array.from(this.touches.values());
      this.pinchFrom = Vec2.distance(a, b);
      this.zoomFrom = this.zoom;
      this.dragged = true;
    }
  }

  private onTouchMove(e: EventTouch): void {
    const all = e.getAllTouches();
    if (all.length >= 2) {
      const a = all[0].getLocation();
      const b = all[1].getLocation();
      const dist = Vec2.distance(a, b);
      if (this.pinchFrom > 0) {
        const before = this.zoom;
        this.zoom = Math.max(1, Math.min(ZOOM_MAX, (this.zoomFrom * dist) / this.pinchFrom));
        if (this.zoom > before + 0.02) this.o.onZoom?.();
        this.clampPan();
        this.place();
      }
      this.dragged = true;
      return;
    }
    const t = e.touch;
    if (!t) return;
    const start = t.getStartLocation();
    const now = t.getLocation();
    if (Vec2.distance(start, now) > TAP_SLOP) this.dragged = true;
    if (this.dragged && this.zoom > 1.02) {
      // 屏幕上挪一像素，地面上挪多少：按当前距离和视角折算
      const prev = t.getPreviousLocation();
      const vis = view.getVisibleSizeInPixel();
      const perPx = ((2 * Math.tan((FOV * Math.PI) / 360) * (this.dist / this.zoom)) / vis.height);
      this.pan.x -= (now.x - prev.x) * perPx;
      this.pan.z += ((now.y - prev.y) * perPx) / Math.sin((TILT * Math.PI) / 180);
      this.clampPan();
      this.place();
    }
  }

  /** 触点被系统收走（来电、系统手势、弹窗）：只清触点和双指状态，不算点了一下（issue #2） */
  private onTouchCancel(e: EventTouch): void {
    const t = e.touch;
    if (t) this.touches.delete(t.getID());
    if (this.touches.size < 2) this.pinchFrom = 0;
  }

  private onTouchEnd(e: EventTouch): void {
    const t = e.touch;
    const wasSingle = this.touches.size <= 1;
    if (t) this.touches.delete(t.getID());
    if (this.touches.size < 2) this.pinchFrom = 0;
    if (!t || !wasSingle || this.dragged) return;
    const i = this.pick(t.getLocation());
    if (i >= 0) this.o.onTap(i);
  }

  /** 屏幕上这一点下面是哪只牛；先在牛身子的高度找，找不到再在地面找 */
  private pick(p: Vec2): number {
    const ray = this.cam.screenPointToRay(p.x, p.y);
    const s = this.state();
    for (const yy of [PICK_Y, 0.15]) {
      if (Math.abs(ray.d.y) < 1e-4) continue;
      const k = (yy - ray.o.y) / ray.d.y;
      const x = Math.floor(ray.o.x + ray.d.x * k);
      const z = Math.floor(ray.o.z + ray.d.z * k);
      if (x < 0 || z < 0 || x >= s.w || z >= s.h) continue;
      const v = s.grid[z * s.w + x];
      if (v > 0) return v - 1;
    }
    return -1;
  }

  // ---------------------------------------------------------------- 位置换算

  private center(v: { x: number; y: number; w: number; h: number }): Vec3 {
    return new Vec3(v.x + v.w / 2, 0, v.y + v.h / 2);
  }

  /** 朝向 → 绕 Y 转多少度（模型头朝 -Z） */
  private yaw(d: Dir): number {
    return [0, -90, 180, 90][d];
  }

  private yawTo(dx: number, dz: number): number {
    return (Math.atan2(-dx, -dz) * 180) / Math.PI;
  }

  /** 世界坐标 → 界面节点 parent 里的坐标（飞金币用） */
  toUi(world: Vec3, parent: Node): Vec3 {
    const out = new Vec3();
    this.cam.convertToUINode(world, parent, out);
    return out;
  }

  doorUi(parent: Node): Vec3 {
    return this.toUi(new Vec3(this.door.x, 1.2, this.door.z), parent);
  }

  // ---------------------------------------------------------------- 按事件播动画

  /** 按事件播动画，返回这批动画播完要多少秒 */
  play(events: GameEvent[]): number {
    let t = 0;
    let end = 0;
    let autos = 0;
    for (const e of events) {
      if (e.type === 'exit') {
        const wait = e.auto ? t + 0.12 * ++autos : 0;
        end = Math.max(end, this.exit(e.unit, wait, e.path));
        if (!e.auto) t = 0.1;
      } else if (e.type === 'bump') {
        t = this.bump(e.unit, e.steps, e.hit, e.back);
        end = Math.max(end, t + 0.3);
      } else if (e.type === 'refuse') {
        this.nudge(e.unit);
      } else if (e.type === 'count') {
        // 炸弹在撞上的那一下减数（锁、绳子、复活补数马上换）
        const bomb = t > 0 && this.views[e.unit]?.gear?.tag === TAG.BOMB;
        if (bomb) tween(this.fxRoot).delay(t).call(() => this.count(e.unit, e.n, -1)).start();
        else this.count(e.unit, e.n, e.by ?? -1);
      } else if (e.type === 'boom') {
        // 撞完那一下再炸
        const v = this.views[e.unit];
        if (v) tween(this.fxRoot).delay(t + 0.25).call(() => this.boom(v)).start();
        end = Math.max(end, t + 1.2);
      } else if (e.type === 'cage') {
        this.pens[e.cage]?.set(e.n);
        if (e.n === 0) sfx('unlock');
      } else if (e.type === 'remove') {
        end = Math.max(end, this.abduct(e.unit));
      } else if (e.type === 'flip') {
        for (const i of e.units) this.flip(i);
        t = 0.32;
        end = Math.max(end, 0.35);
      } else if (e.type === 'drag') {
        // 拴在一起的另一只：跟着领头的一起走、一起停
        this.drag(e.unit, e.steps);
      } else if (e.type === 'unlink') {
        this.views[e.unit]?.link?.snap();
      } else if (e.type === 'drive') {
        // 牛先动，拖拉机跟着开一格
        const tr = this.tractors[e.mover];
        const at = e.at;
        if (tr) tween(this.fxRoot).delay(t * 0.5).call(() => tr.drive(at, DRIVE_SEC)).start();
        end = Math.max(end, t * 0.5 + DRIVE_SEC);
      }
    }
    return end;
  }

  /** 拴在一起、跟着走的那只：和领头的同样快，走到地方站住（不冒星星、不晕） */
  private drag(i: number, steps: number): void {
    const v = this.views[i];
    if (!v || steps <= 0) return;
    const to = new Vec3(v.x + v.w / 2 + DX[v.dir] * steps, 0, v.y + v.h / 2 + DY[v.dir] * steps);
    v.x += DX[v.dir] * steps;
    v.y += DY[v.dir] * steps;
    const dur = Math.max(0.06, steps / this.speed());
    v.moving++;
    Tween.stopAllByTarget(v.node);
    this.walkBob(v, dur);
    this.dust(v, dur);
    tween(v.node)
      .to(dur, { position: to }, { easing: 'quadIn' })
      .call(() => v.moving--)
      .start();
  }

  private speed(): number {
    return this.o.cellsPerSec;
  }

  // ---------------------------------------------------------------- 特殊的牛（gear3d.ts）

  private kit: GearKit | null = null;
  /** 笼子（第 51 关起） */
  private pens: Pen[] = [];
  /** 拖拉机（第 131 关起） */
  private tractors: Tractor[] = [];
  private gearKit(): GearKit {
    this.kit ??= {
      part,
      sphere: SPHERE,
      box: BOX,
      cyl: CYL,
      torus: TORUS,
      models: this.models,
      layer: setLayer,
    };
    return this.kit;
  }

  /** 锁上的数、绳子圈数变了：锁当场换数字（到 0 弹开）；绳子等剪刀从剪刀牛那里飞过来再剪 */
  private count(i: number, n: number, by: number): void {
    const v = this.views[i];
    const g = v?.gear;
    if (!g || v.gone) return;
    const cutter = by >= 0 ? this.views[by]?.gear : null;
    if (g.tag === TAG.ROPE && cutter && cutter.tag === TAG.SCISSORS) {
      const to = v.node.worldPosition.clone();
      to.y += 0.7;
      // 同一把剪刀要剪好几头时一头接一头飞
      const wait = 0.1 * (this.snips++ % 4);
      flyScissors(this.gearKit(), this.fxRoot, cutter.scissorsWorld(), to, wait, () => {
        if (!v.node.isValid || v.gone) return;
        g.set(n);
        sfx('snip');
      });
      return;
    }
    g.set(n);
    if (g.tag === TAG.LOCK && n === 0) sfx('unlock');
    else if (g.tag === TAG.LOCK) sfx('tick', 0, 0.6);
    else if (g.tag === TAG.TIMER && n > 0 && n <= 5) sfx('tick', 0, 0.8);
  }
  private snips = 0;

  /** 炸弹炸了：一团橙黄的火球胀开、几团灰烟往上飘、星星四溅，牛被熏黑一下、晕着 */
  private boom(v: View): void {
    if (!v.node.isValid) return;
    sfx('boom');
    const at = v.node.position.clone();
    at.y = 0.9;
    const fire = part(this.fxRoot, 'fire', SPHERE(), BOOM_FIRE, at, new Vec3(0.2, 0.2, 0.2), false);
    tween(fire)
      .to(0.18, { scale: new Vec3(2.4, 2.0, 2.4) }, { easing: 'quadOut' })
      .to(0.2, { scale: new Vec3(0.01, 0.01, 0.01) }, { easing: 'quadIn' })
      .call(() => fire.destroy())
      .start();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const p = new Vec3(at.x + Math.cos(a) * 0.4, at.y, at.z + Math.sin(a) * 0.4);
      const puff = part(this.fxRoot, 'smoke', SPHERE(), BOOM_SMOKE, p, new Vec3(0.3, 0.3, 0.3), false);
      tween(puff)
        .delay(0.08 + k * 0.02)
        .to(0.7, { position: new Vec3(p.x + Math.cos(a) * 0.6, p.y + 1.2, p.z + Math.sin(a) * 0.6), scale: new Vec3(0.9, 0.9, 0.9) }, { easing: 'quadOut' })
        .to(0.3, { scale: new Vec3(0.01, 0.01, 0.01) })
        .call(() => puff.destroy())
        .start();
    }
    this.sparks(at);
    this.spin(v);
    Tween.stopAllByTarget(v.body);
    v.body.setScale(1, 1, 1);
    tween(v.body)
      .to(0.08, { scale: new Vec3(1.25, 0.7, 1.25) })
      .to(0.3, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
      .start();
  }

  // ---------------------------------------------------------------- 场景里一直在动的：风、牛、烟

  /** 找出会被风吹的：整景里的 sway_*，或代码摆的树、松树、灌木 */
  private collectSway(n: Node): void {
    for (const c of n.children) {
      const hit = SWAY.find(([re]) => re.test(c.name));
      if (hit) {
        const p = c.worldPosition;
        // 一阵风从左往右扫过去：越靠右越晚；再加一点各自的错开
        this.sway.push({ node: c, base: c.rotation.clone(), amp: hit[1], freq: hit[2] * (0.9 + this.rng.randf() * 0.2), phase: -p.x * 0.45 + p.z * 0.08 + this.rng.randf() * 0.6 });
      } else if (c.name !== 'units' && c.name !== 'fx') this.collectSway(c);
    }
  }

  private tick(dt: number): void {
    // 只留着画面的上一局：牛已经拿走，不再动
    if (this.retired || this.dead) return;
    this.time += dt;
    const t = this.time;
    // 锁面一直正对相机
    const camRot = this.cam.node.worldRotation;
    for (const v of this.views) {
      if (v.gear && !v.gone) v.gear.face(camRot, t);
      v.tether?.tick();
      v.link?.tick();
    }
    for (const p of this.pens) p.face(camRot);
    // 风一阵一阵的；树梢往右（顺风）歪得多、往回歪得少，再带一点前后晃
    const gust = 0.6 + 0.4 * Math.sin(t * 0.43) * Math.sin(t * 0.17 + 1.3);
    const q = new Quat();
    const out = new Quat();
    for (const w of this.sway) {
      if (!w.node.isValid) continue;
      const a = w.amp * gust * (0.35 + 0.65 * Math.sin(t * w.freq + w.phase));
      const b = w.amp * 0.3 * Math.sin(t * w.freq * 1.7 + w.phase * 1.3);
      Quat.fromEuler(q, b, 0, -a);
      Quat.multiply(out, q, w.base);
      w.node.setRotation(out);
    }
    this.idleCows(dt, t);
    this.herdActs(dt);
    this.dropShadows();
    if (this.chimney?.isValid) {
      this.smokeIn -= dt;
      if (this.smokeIn <= 0) {
        this.smokeIn = 0.9 + Math.random() * 0.7;
        this.puffSmoke();
      }
    }
  }

  /**
   * 牛闲着：整群看上去是安静的，只有零星几只在动（用户 2026-12-06：动作随机加，但整体不要乱）。
   * 每只一直在动的只有很轻的几样：喘气（肚子一鼓一收，俯视也看得出）、身子和头极慢地晃一点、尾巴轻摆，隔十来秒甩一下；
   * 看得出来的小动作由 herdActs 整群排着来。跑起来尾巴翘着、头一点一点
   */
  private idleCows(dt: number, t: number): void {
    for (const v of this.views) {
      if (v.gone && !v.running) continue;
      const { body, head, tail } = v.parts;
      const ph = v.phase;
      const r = v.rate;
      const a = v.act;
      if (v.running) {
        body?.setScale(1, 1, 1);
        body?.setRotationFromEuler(0, 0, 0);
        tail?.setRotationFromEuler(-40 + 6 * Math.sin(t * 22 + ph), 14 * Math.sin(t * 16 + ph), 0);
        head?.setRotationFromEuler(-3 + 5 * Math.sin(t * 45 + ph), 0, 0);
        continue;
      }
      // 低头吃草：头埋着一嚼一嚼，隔一会儿嘴边带起一两片草叶；被点走、被撞、轮到提示就抬头
      let chew = 0;
      if (v.graze > 0) {
        if (v.moving !== 0 || v === this.hintView) this.stopGraze(v);
        else {
          v.graze -= dt;
          chew = 3.5 * Math.sin(t * 9 + ph);
          v.biteIn -= dt;
          if (v.biteIn <= 0) {
            v.biteIn = 0.9 + Math.random() * 1.1;
            this.munch(v);
          }
          if (v.graze <= 0) this.stopGraze(v);
        }
      }
      // 吃草的时候头不东张西望
      const look = v.graze > 0 ? 0.25 : 1;
      const breath = Math.sin(t * 2.4 * r + ph);
      if (body) {
        body.setScale(1 + 0.03 * breath, 1 + 0.035 * breath, 1 + 0.012 * breath);
        body.setRotationFromEuler(0.6 * Math.sin(t * 1.1 * r + ph * 1.3), a.twist + 1.0 * Math.sin(t * 0.7 * r + ph), 1.2 * Math.sin(t * 1.5 * r + ph * 0.7));
        body.setPosition(v.bodyPos.x, v.bodyPos.y + a.hop, v.bodyPos.z);
      }
      head?.setRotationFromEuler(a.nod + chew + 2 * look * Math.sin(t * 1.4 * r + ph * 1.7), a.turn + 4.5 * look * Math.sin(t * 0.5 * r + ph * 2.1), 2 * look * Math.sin(t * 0.9 * r + ph));
      if (tail) {
        v.swishIn -= dt;
        if (v.swishIn <= 0) this.swish(v);
        let yaw = 6 * Math.sin(t * 1.3 * r + ph);
        if (v.swishT > 0) {
          v.swishT -= dt;
          const k = 1 - Math.max(0, v.swishT) / 0.8;
          yaw += 34 * Math.sin(k * Math.PI * 3) * (1 - k);
        }
        tail.setRotationFromEuler(0, yaw, 0);
      }
    }
  }

  /** 甩一下尾巴；下一次自己甩在 8–20 秒以后 */
  private swish(v: View): void {
    v.swishT = 0.8;
    v.swishIn = 8 + Math.random() * 12;
  }

  /**
   * 整群的小动作一个节拍排着来：隔一小会儿挑一只站着没事的牛做一个——牛多了排得密一点（0.6 秒一个），牛少了 2.5 秒一个，
   * 同一时间在动的也就两三只。先把吃草的补够（站着的牛里大约 12%、最多 8 只，吃几秒抬头，换别的牛吃），
   * 其余的在甩尾巴、张望、甩头、挪身子里随机挑
   */
  private herdActs(dt: number): void {
    this.actIn -= dt;
    if (this.actIn > 0) return;
    const idle = this.views.filter((v) => !v.gone && v.moving === 0 && v !== this.hintView && v.parts.head);
    this.actIn = Math.min(2.5, Math.max(0.6, 40 / Math.max(1, idle.length))) * (0.6 + Math.random() * 0.8);
    const free = idle.filter((v) => v.graze <= 0);
    if (free.length === 0) return;
    const v = free[Math.floor(Math.random() * free.length)];
    const want = idle.length >= 3 ? Math.min(GRAZE_MAX, Math.max(1, Math.round(idle.length * GRAZE_SHARE))) : 0;
    if (idle.length - free.length < want && Math.random() < 0.6) this.startGraze(v);
    else this.idleAct(v);
  }

  /** 低头吃草 3.5–8 秒 */
  private startGraze(v: View): void {
    const a = v.act;
    Tween.stopAllByTarget(a);
    v.graze = 3.5 + Math.random() * 4.5;
    v.biteIn = 0.5 + Math.random() * 0.4;
    tween(a)
      .to(0.45, { nod: -28, turn: (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 6), twist: 0, hop: 0 }, { easing: 'sineInOut' })
      .start();
  }

  /** 不吃了，抬头 */
  private stopGraze(v: View): void {
    if (v.graze <= 0 && v.act.nod === 0) return;
    v.graze = 0;
    const a = v.act;
    Tween.stopAllByTarget(a);
    tween(a).to(0.4, { nod: 0, turn: 0, twist: 0, hop: 0 }, { easing: 'sineInOut' }).start();
  }

  /** 吃了一口：嘴边带起一两片草叶 */
  private munch(v: View): void {
    if (!v.node.isValid) return;
    const at = new Vec3();
    Vec3.transformQuat(at, new Vec3((Math.random() - 0.5) * 0.2, 0, bodyOf(v.kind).mouth), v.node.rotation);
    at.add(v.node.position);
    this.grassBits(at, Math.random() < 0.5 ? 2 : 1, 0.18, 0.36, 0.6);
  }

  /** 一个待机小动作：甩尾巴（顺便扭一下身子）、左右张望、甩甩头、挪一下身子 */
  private idleAct(v: View): void {
    const a = v.act;
    Tween.stopAllByTarget(a);
    const back = { nod: 0, turn: 0, twist: 0, hop: 0 };
    const side = Math.random() < 0.5 ? -1 : 1;
    const pick = Math.random();
    if (pick < 0.3) {
      this.swish(v);
      tween(a)
        .to(0.25, { twist: side * 5 }, { easing: 'sineInOut' })
        .to(0.4, back, { easing: 'sineInOut' })
        .start();
    } else if (pick < 0.58) {
      const turn = side * (18 + Math.random() * 12);
      tween(a)
        .to(0.35, { turn }, { easing: 'sineInOut' })
        .delay(0.5 + Math.random() * 0.7)
        .to(0.3, { turn: -turn * 0.6 }, { easing: 'sineInOut' })
        .delay(0.3 + Math.random() * 0.4)
        .to(0.35, back, { easing: 'sineInOut' })
        .start();
    } else if (pick < 0.78) {
      tween(a)
        .to(0.08, { turn: 14 })
        .to(0.12, { turn: -14 })
        .to(0.12, { turn: 10 })
        .to(0.1, { turn: -6 })
        .to(0.12, back, { easing: 'sineOut' })
        .start();
    } else {
      tween(a)
        .to(0.09, { hop: 0.05, twist: side * 6 }, { easing: 'quadOut' })
        .to(0.09, { hop: 0 }, { easing: 'quadIn' })
        .to(0.09, { hop: 0.04, twist: -side * 4 }, { easing: 'quadOut' })
        .to(0.09, { hop: 0 }, { easing: 'quadIn' })
        .to(0.25, back, { easing: 'sineInOut' })
        .start();
    }
  }

  /**
   * 影子贴在地上、往右下偏一点（太阳在左上）：影子挂在牛的节点下面，牛转了朝向、跳起来、被吸上天时，
   * 每帧把它挪回「牛脚下的地面、往右下偏」的位置——牛跳起来影子留在地上，看得出离地了
   */
  private dropShadows(): void {
    const inv = new Quat();
    const d = new Vec3();
    for (const v of this.views) {
      if (v.freed || !v.node.isValid || !v.shadow.isValid) continue;
      const k = v.node.scale.x > 0.001 ? 1 / v.node.scale.x : 1;
      Quat.invert(inv, v.node.rotation);
      d.set(SHADOW_SHIFT.x, 0, SHADOW_SHIFT.z);
      Vec3.transformQuat(d, d, inv);
      v.shadow.setPosition(d.x * k, (0.045 - v.node.position.y) * k, d.z * k);
    }
  }

  /** 随便挑一只站着没事的牛 */
  private idleCow(): View | null {
    const idle = this.views.filter((v) => !v.gone && v.moving === 0 && v !== this.hintView && v.parts.head && v.graze <= 0);
    return idle.length > 0 ? idle[Math.floor(Math.random() * idle.length)] : null;
  }

  /** 叫的那只：抬头、身子一挺（和叫声同时，herdPage 每隔一阵调一次） */
  moo(): void {
    const v = this.idleCow();
    if (!v) return;
    const a = v.act;
    Tween.stopAllByTarget(a);
    tween(a)
      .to(0.15, { nod: 22, turn: 0, twist: 0, hop: 0 }, { easing: 'quadOut' })
      .to(0.12, { nod: 20, turn: 4 })
      .to(0.12, { nod: 22, turn: -4 })
      .to(0.12, { nod: 20, turn: 0 })
      .to(0.25, { nod: 0 }, { easing: 'quadInOut' })
      .start();
    tween(v.body)
      .to(0.12, { scale: new Vec3(1.03, 1.06, 1.03) }, { easing: 'quadOut' })
      .to(0.3, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
      .start();
  }

  /** 烟囱冒一团烟：往上飘、顺风往右偏，先胀大再散掉 */
  private puffSmoke(): void {
    const p = this.chimney!.worldPosition.clone();
    const n = part(this.fxRoot, 'smoke', SPHERE(), COL.smoke, p, new Vec3(0.14, 0.14, 0.14), false);
    const s = 0.42 + Math.random() * 0.16;
    tween(n)
      .to(2.4, { position: new Vec3(p.x + 0.55 + Math.random() * 0.25, p.y + 1.7, p.z - 0.15 + Math.random() * 0.3) }, { easing: 'sineOut' })
      .start();
    tween(n)
      .to(0.9, { scale: new Vec3(s, s, s) }, { easing: 'quadOut' })
      .to(1.5, { scale: new Vec3(0.01, 0.01, 0.01) }, { easing: 'quadIn' })
      .call(() => n.destroy())
      .start();
  }

  /** 这一点在不在草地场地上（场地比格子四边各多 PAD_M；四个圆角外面那一点点不算细） */
  private onGrass(x: number, z: number): boolean {
    return x > -PAD_M && x < this.lv.w + PAD_M && z > -PAD_M && z < this.lv.h + PAD_M;
  }

  /**
   * 草叶飞起来：从地上的 at 带起 count 片，往四周散开 spread 格、飘到 up 格高，顺风往右偏着、转着慢慢落下来，缩没。
   * 叶片是压扁的圆锥（一头尖），约 0.16 格宽、0.34–0.48 格长——再小在手机上就只是几道细线，看不出是草；
   * size 是大小的倍数（吃草带起来的小一点）
   */
  private grassBits(at: Vec3, count: number, spread: number, up: number, size = 1): void {
    for (let k = 0; k < count && this.blades < BLADE_MAX; k++) {
      this.blades++;
      const c = BLADES[Math.floor(Math.random() * BLADES.length)];
      const a = Math.random() * Math.PI * 2;
      const r = spread * (0.35 + Math.random() * 0.65);
      const len = (0.34 + Math.random() * 0.14) * size;
      const n = part(this.fxRoot, 'blade', CONE(), c, new Vec3(at.x, 0.08, at.z), new Vec3(0.16 * size, len, 0.03), false);
      n.setRotationFromEuler(Math.random() * 360, Math.random() * 360, Math.random() * 360);
      const h = up * (0.75 + Math.random() * 0.5);
      const t1 = 0.2 + Math.random() * 0.06;
      const t2 = 0.55 + Math.random() * 0.3;
      // 风从左往右吹：落下来的时候再往右飘一点
      const drift = 0.15 + Math.random() * 0.25;
      tween(n)
        .to(t1, { position: new Vec3(at.x + Math.cos(a) * r * 0.6, h, at.z + Math.sin(a) * r * 0.6) }, { easing: 'quadOut' })
        .to(t2, { position: new Vec3(at.x + Math.cos(a) * r + drift, 0.06, at.z + Math.sin(a) * r) }, { easing: 'sineIn' })
        .start();
      tween(n)
        .by(t1 + t2, { eulerAngles: new Vec3((Math.random() - 0.5) * 600, (Math.random() - 0.5) * 600, (Math.random() - 0.5) * 400) })
        .start();
      tween(n)
        .delay(t1 + t2 * 0.6)
        .to(t2 * 0.4, { scale: new Vec3(0.01, 0.01, 0.01) })
        .call(() => {
          this.blades--;
          n.destroy();
        })
        .start();
    }
  }

  /** 地上扬起一圈土（落地、关门） */
  private ring(at: Vec3, r: number, count = 7): void {
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + Math.random() * 0.4;
      const s0 = 0.12 + Math.random() * 0.05;
      const puff = part(this.fxRoot, 'dust', SPHERE(), COL.dust, new Vec3(at.x + Math.cos(a) * r * 0.5, 0.08, at.z + Math.sin(a) * r * 0.5), new Vec3(s0, s0, s0), false);
      const s1 = 0.28 + Math.random() * 0.08;
      tween(puff)
        .to(0.3, { position: new Vec3(at.x + Math.cos(a) * r, 0.22, at.z + Math.sin(a) * r), scale: new Vec3(s1, s1 * 0.8, s1) }, { easing: 'quadOut' })
        .to(0.2, { scale: new Vec3(0.01, 0.01, 0.01) }, { easing: 'quadIn' })
        .call(() => puff.destroy())
        .start();
    }
  }

  /** 棚门两扇转到 to（k 从 0 到 1，可以超过一点做回弹） */
  private swingDoors(sec: number, delay: number, open: boolean, easing: 'backOut' | 'quadIn'): void {
    for (const d of this.doors) {
      const from = d.node.rotation.clone();
      const to = open ? d.open : d.closed;
      const k = { v: 0 };
      const q = new Quat();
      this.doorTurns.push(k);
      tween(k)
        .delay(delay)
        .to(sec, { v: 1 }, { easing, onUpdate: () => d.node.isValid && d.node.setRotation(Quat.slerp(q, from, to, k.v)) })
        .start();
    }
  }

  private openDoors(delay: number): void {
    if (this.doors.length === 0) return;
    this.swingDoors(0.5, delay, true, 'backOut');
    tween(this.fxRoot)
      .delay(delay)
      .call(() => this.o.onDoors?.(true))
      .start();
  }

  afterDepartures(done: () => void): void {
    if (this.departures === 0) done();
    else this.fieldCleared = done;
  }

  private finishDeparture(): void {
    this.departures--;
    if (this.departures !== 0) return;
    const done = this.fieldCleared;
    this.fieldCleared = null;
    done?.();
  }

  /** 最后一只进了棚：门砰地关上，房子一弹、门口扬土。返回到关好要几秒（没有门的场景返回 0） */
  closeDoors(delay: number): number {
    if (this.doors.length === 0) return 0;
    const sec = 0.22;
    this.swingDoors(sec, delay, false, 'quadIn');
    tween(this.fxRoot)
      .delay(delay + sec)
      .call(() => {
        this.o.onDoors?.(false);
        this.bounceHouse();
        const out = new Vec3(this.door.x - this.fork.x, 0, this.door.z - this.fork.z).normalize().multiplyScalar(-0.35);
        this.ring(this.door.clone().add(out), 0.8, 9);
      })
      .start();
    return sec + 0.1;
  }

  /** 走起来：模型上下颠、左右晃 */
  private walkBob(v: View, sec: number): void {
    Tween.stopAllByTarget(v.body);
    const steps = Math.max(1, Math.round(sec / 0.14));
    tween(v.body)
      .repeat(steps, tween(v.body).to(0.07, { position: new Vec3(0, 0.08, 0) }, { easing: 'quadOut' }).to(0.07, { position: new Vec3(0, 0, 0) }, { easing: 'quadIn' }))
      .start();
  }

  /** 走出场地，上环道，挑近的方向跑到分岔，进农舍门。返回总时长 */
  private exit(i: number, wait: number, path?: number[]): number {
    this.departures++;
    const v = this.views[i];
    v.gone = true;
    // 拴在木桩上的、拴在一起的：一走绳子就崩断
    v.tether?.snap();
    v.link?.snap();
    v.graze = 0;
    this.clearDizzy(v);
    if (this.hintView === v) this.clearHint();
    Tween.stopAllByTarget(v.node);
    let tw = tween(v.node).delay(wait);
    let total = wait;
    let at = v.node.position.clone();
    if (path) {
      // 小牛：沿找到的路一格格跳到最左边一列，再朝左跑出去
      for (let k = 0; k < path.length; k += 2) {
        const nx = path[k] + 0.5;
        const nz = path[k + 1] + 0.5;
        const yaw = this.yawTo(nx - at.x, nz - at.z);
        const mid = new Vec3((at.x + nx) / 2, 0.35, (at.z + nz) / 2);
        const to = new Vec3(nx, 0, nz);
        tw = tw
          .call(() => v.node.setRotationFromEuler(0, yaw, 0))
          .to(this.o.hopSec * 0.5, { position: mid }, { easing: 'quadOut' })
          .to(this.o.hopSec * 0.5, { position: to }, { easing: 'quadIn' })
          .call(() => this.grassBits(to, 4, 0.45, 0.6, 0.85));
        total += this.o.hopSec;
        at = to;
      }
      v.dir = 3;
      tw = tw.call(() => v.node.setRotationFromEuler(0, 90, 0));
    }
    // 先直走到环道中线上（场地四角是圆的，靠角的那几格走到圆弧上）
    const out = this.exitPoint(at, v.dir);
    // 进门：顺着小路的方向再往里走 0.6 格（小路可以斜着接到环道上）
    const inward = new Vec3(this.door.x - this.fork.x, 0, this.door.z - this.fork.z);
    inward.normalize().multiplyScalar(0.6);
    const pts = [out, ...this.loopTo(out), this.fork.clone(), this.door.clone().add(inward)];
    let from = at;
    const sp = this.speed();
    for (const p of pts) {
      const len = Vec3.distance(from, p);
      if (len < 0.01) continue;
      const yaw = this.yawTo(p.x - from.x, p.z - from.z);
      tw = tw.call(() => v.node.setRotationFromEuler(0, yaw, 0)).to(len / sp, { position: p });
      total += len / sp;
      from = p;
    }
    const runFrom = wait + (path ? (path.length / 2) * this.o.hopSec : 0);
    tween(v.node)
      .delay(runFrom)
      .call(() => {
        Tween.stopAllByTarget(v.act);
        Object.assign(v.act, { nod: 0, turn: 0, twist: 0, hop: 0 });
        v.parts.body?.setPosition(v.bodyPos);
        v.running = true;
        this.walkBob(v, total - runFrom);
        this.dust(v, total - runFrom);
      })
      .start();
    tw.to(0.15, { scale: new Vec3(0.3, 0.3, 0.3) })
      .call(() => {
        v.running = false;
        this.bounceHouse();
        this.o.onHome(i);
        this.drop(v);
        this.finishDeparture();
      })
      .start();
    return total + 0.15;
  }

  /** 环道中线：场地圆角矩形往外 ROAD / 2 的同心圆角矩形。四个角的圆心、半径 */
  private centreCorners(): { r: number; c: [number, number, number][] } {
    const { w, h } = this.lv;
    const k = PAD_R - PAD_M;
    // 顺时针，从右上角开始；a0 是这一段圆弧起始的角度（x 向右、z 向下）
    return {
      r: PAD_R + ROAD / 2,
      c: [
        [w - k, k, -90],
        [w - k, h - k, 0],
        [k, h - k, 90],
        [k, k, 180],
      ],
    };
  }

  /** 从格子里的 at 朝 dir 直走，碰到环道中线的那一点（靠角的落在圆弧上） */
  private exitPoint(at: Vec3, dir: number): Vec3 {
    const { w, h } = this.lv;
    const { r } = this.centreCorners();
    const k = PAD_R - PAD_M;
    // u 是沿着走的那条边的坐标；在圆角那一段时，圆心到中线的距离比 r 短
    const reach = (u: number, hi: number): number => {
      const du = u - Math.min(Math.max(u, k), hi - k);
      return Math.sqrt(Math.max(0, r * r - du * du));
    };
    if (dir === 0) return new Vec3(at.x, 0, k - reach(at.x, w));
    if (dir === 2) return new Vec3(at.x, 0, h - k + reach(at.x, w));
    if (dir === 1) return new Vec3(w - k + reach(at.z, h), 0, at.z);
    return new Vec3(k - reach(at.z, h), 0, at.z);
  }

  /** 环道中线上从 p 到分岔点，挑短的那个方向，返回依次经过的点（拐角处走圆弧） */
  private loopTo(p: Vec3): Vec3[] {
    const { r, c } = this.centreCorners();
    const loop: Vec3[] = [];
    for (const [cx, cz, a0] of c) {
      for (let k = 0; k <= 8; k++) {
        const a = ((a0 + (k / 8) * 90) * Math.PI) / 180;
        loop.push(new Vec3(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r));
      }
    }
    // 周长上的位置
    const n = loop.length;
    const cum = [0];
    for (let k = 1; k <= n; k++) cum.push(cum[k - 1] + Vec3.distance(loop[k - 1], loop[k % n]));
    const perim = cum[n];
    const at = (q: Vec3): number => {
      let best = 0;
      let bd = 1e9;
      for (let k = 0; k < n; k++) {
        const a = loop[k];
        const b = loop[(k + 1) % n];
        const ab = new Vec3();
        Vec3.subtract(ab, b, a);
        const l2 = Vec3.lengthSqr(ab);
        const tt = l2 > 0 ? Math.max(0, Math.min(1, ((q.x - a.x) * ab.x + (q.z - a.z) * ab.z) / l2)) : 0;
        const px = a.x + ab.x * tt;
        const pz = a.z + ab.z * tt;
        const dd = (px - q.x) ** 2 + (pz - q.z) ** 2;
        if (dd < bd) {
          bd = dd;
          best = cum[k] + Math.sqrt(l2) * tt;
        }
      }
      return best;
    };
    const s0 = at(p);
    const s1 = at(this.fork);
    const fwd = (s1 - s0 + perim) % perim;
    const picked: [number, Vec3][] = [];
    if (fwd <= perim - fwd) {
      // 顺着走：周长位置在 s0 之后、到分岔之前的点
      for (let k = 0; k < n; k++) {
        const rel = (cum[k] - s0 + perim) % perim;
        if (rel > 0.001 && rel < fwd) picked.push([rel, loop[k].clone()]);
      }
    } else {
      // 倒着走
      const back = perim - fwd;
      for (let k = 0; k < n; k++) {
        const rel = (s0 - cum[k] + perim) % perim;
        if (rel > 0.001 && rel < back) picked.push([rel, loop[k].clone()]);
      }
    }
    picked.sort((a, b) => a[0] - b[0]);
    return picked.map(([, q]) => q);
  }

  private bounceHouse(): void {
    const hNode = this.house;
    if (!hNode) return;
    Tween.stopAllByTarget(hNode);
    hNode.setScale(1, 1, 1);
    tween(hNode)
      .to(0.08, { scale: new Vec3(1.05, 0.94, 1.05) })
      .to(0.16, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
      .start();
  }

  /**
   * 跑起来蹄子后面带起来的东西，两只后蹄左右交替：在草地场地上是草叶（飞起来、转着飘下去），
   * 上了土路是一团团土（往上胀、再散掉）
   */
  private dust(v: View, sec: number): void {
    const n = Math.max(2, Math.floor(sec / 0.07));
    let side = 1;
    const [wide, back] = bodyOf(v.kind).hoof;
    tween(this.fxRoot)
      .repeat(
        n,
        tween(this.fxRoot)
          .delay(0.07)
          .call(() => {
            if (!v.node.isValid) return;
            side = -side;
            const at = new Vec3();
            Vec3.transformQuat(at, new Vec3(side * wide, 0.08, back), v.node.rotation);
            at.add(v.node.position);
            if (this.onGrass(at.x, at.z)) {
              this.grassBits(at, Math.random() < 0.4 ? 3 : 2, 0.45, 0.85);
              return;
            }
            const s0 = 0.1 + Math.random() * 0.05;
            const puff = part(this.fxRoot, 'dust', SPHERE(), COL.dust, at, new Vec3(s0, s0 * 0.8, s0), false);
            const s1 = 0.3 + Math.random() * 0.1;
            tween(puff)
              .to(0.35, { position: new Vec3(at.x + (Math.random() - 0.5) * 0.15, 0.3 + Math.random() * 0.12, at.z + (Math.random() - 0.5) * 0.15), scale: new Vec3(s1, s1 * 0.85, s1) }, { easing: 'quadOut' })
              .to(0.2, { scale: new Vec3(0.01, 0.01, 0.01) }, { easing: 'quadIn' })
              .call(() => puff.destroy())
              .start();
          }),
      )
      .start();
  }

  /** 往前走 steps 格撞上 hit。返回走到撞上要多少秒 */
  /** 往前冲、撞上；back：拴在木桩上的，撞完被绳子拉回原地（位置不变）。返回撞上的时刻 */
  private bump(i: number, steps: number, hit: number, back = false): number {
    const v = this.views[i];
    const home = this.center(v);
    const to = new Vec3(home.x + DX[v.dir] * steps, 0, home.z + DY[v.dir] * steps);
    if (!back) {
      v.x += DX[v.dir] * steps;
      v.y += DY[v.dir] * steps;
    }
    const fx = DX[v.dir];
    const fz = DY[v.dir];
    const dur = Math.max(0.06, steps / this.speed());
    const lunge = 0.16;
    v.moving++;
    Tween.stopAllByTarget(v.node);
    if (steps > 0) {
      this.walkBob(v, dur);
      this.dust(v, dur);
    }
    let tw = tween(v.node)
      .to(dur, { position: new Vec3(to.x + fx * lunge, 0, to.z + fz * lunge) }, { easing: steps > 0 ? 'quadIn' : 'quadOut' })
      .call(() => {
        // 撞的那只：压扁回弹、撞点冒星星、头上一圈小星星；被撞的那只：歪一下
        Tween.stopAllByTarget(v.body);
        v.body.setPosition(0, 0, 0);
        tween(v.body)
          .to(0.06, { scale: new Vec3(1.12, 0.82, 0.9) })
          .to(0.16, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
          .start();
        const along = bodyOf(v.kind).nose;
        this.sparks(new Vec3(to.x + fx * along, 0.5, to.z + fz * along));
        this.spin(v);
        const hv = this.views[hit];
        if (hv && !hv.gone && hv.moving === 0) {
          this.stopGraze(hv);
          this.wobble(hv, fx, fz);
        }
        this.o.onBump();
      })
      .to(back ? 0.1 : 0.12, { position: to }, { easing: 'backOut' });
    // 拴着的：绳子绷紧，往回一拽，滑回木桩旁边原来的位置
    if (back) tw = tw.delay(0.08).to(0.2 + dur * 0.5, { position: home }, { easing: 'cubicOut' });
    tw.call(() => v.moving--).start();
    return dur;
  }

  /** 被撞的那只：朝撞来的方向歪 10°、反向歪回、回正，共 0.4 秒（参考游戏 pigControl.modelHuang） */
  private wobble(v: View, fx: number, fz: number): void {
    // 绕水平轴转：轴 = 撞的方向转 90°，换到被撞那只自己的坐标里（模型挂在转过朝向的节点下）
    const inv = new Quat();
    Quat.invert(inv, v.node.rotation);
    const axis = new Vec3();
    Vec3.transformQuat(axis, new Vec3(fz, 0, -fx), inv);
    const q = (deg: number): Quat => {
      const out = new Quat();
      Quat.fromAxisAngle(out, axis, (deg * Math.PI) / 180);
      return out;
    };
    tween(v.body).to(0.1, { rotation: q(10) }).to(0.2, { rotation: q(-10) }).to(0.1, { rotation: q(0) }).start();
  }

  private sparks(at: Vec3): void {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const s = part(this.fxRoot, 'spark', SPHERE(), COL.star, at.clone(), new Vec3(0.12, 0.12, 0.12), false);
      tween(s)
        .to(0.3, { position: new Vec3(at.x + Math.cos(a) * 0.55, at.y + 0.25 + Math.random() * 0.25, at.z + Math.sin(a) * 0.55), scale: new Vec3(0.18, 0.18, 0.18) }, { easing: 'quadOut' })
        .to(0.18, { scale: new Vec3(0.01, 0.01, 0.01) })
        .call(() => s.destroy())
        .start();
    }
  }

  /** 撞晕了：头上一圈小星星转两秒 */
  private spin(v: View): void {
    this.clearDizzy(v);
    const ring = new Node('dizzy');
    v.node.addChild(ring);
    ring.setPosition(0, ...bodyOf(v.kind).dizzy);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      part(ring, 'star', SPHERE(), COL.star, new Vec3(Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32), new Vec3(0.11, 0.11, 0.11), false);
    }
    tween(ring).by(0.8, { eulerAngles: new Vec3(0, 360, 0) }).repeatForever().start();
    tween(this.fxRoot)
      .delay(2)
      .call(() => {
        if (v.dizzy === ring) this.clearDizzy(v);
      })
      .start();
    v.dizzy = ring;
  }

  private clearDizzy(v: View): void {
    if (v.dizzy?.isValid) {
      Tween.stopAllByTarget(v.dizzy);
      v.dizzy.destroy();
    }
    v.dizzy = null;
  }

  /** 点了小牛：晃一下 */
  private nudge(i: number): void {
    const v = this.views[i];
    if (v.gone || v.moving > 0) return;
    tween(v.body)
      .to(0.06, { eulerAngles: new Vec3(0, 12, 0) })
      .to(0.12, { eulerAngles: new Vec3(0, -12, 0) })
      .to(0.06, { eulerAngles: new Vec3(0, 0, 0) })
      .start();
  }

  /** 原地掉头：小跳一下转半圈 */
  private flip(i: number): void {
    const v = this.views[i];
    v.dir = ((v.dir + 2) % 4) as Dir;
    const yaw = this.yaw(v.dir);
    const p = v.node.position.clone();
    tween(v.node)
      .to(0.14, { position: new Vec3(p.x, 0.3, p.z) }, { easing: 'quadOut' })
      .to(0.14, { position: p }, { easing: 'quadIn' })
      .call(() => {
        const b = bodyOf(v.kind);
        this.ring(p, b.ring, 6);
        this.grassBits(p, b.bits[0], b.bits[1], 0.8);
      })
      .start();
    tween(v.node)
      .by(0.28, { eulerAngles: new Vec3(0, 180, 0) })
      .call(() => v.node.setRotationFromEuler(0, yaw, 0))
      .start();
  }

  /** 道具「移除」：飞碟飞来、把牛吸上去、飞走（参考游戏 GameManager.showUFO）。返回总时长 */
  private abduct(i: number): number {
    this.departures++;
    const v = this.views[i];
    v.gone = true;
    v.tether?.snap();
    v.link?.snap();
    v.graze = 0;
    this.clearDizzy(v);
    Tween.stopAllByTarget(v.node);
    const p = v.node.position.clone();
    const ufoP = this.models.get('ufo');
    const ufo = ufoP ? instantiate(ufoP) : this.placeholderUfo();
    this.fxRoot.addChild(ufo);
    setLayer(ufo, false);
    // 飞碟模型的原点在地上，光柱从 0 到 0.94、碟身在 0.95 以上；放大 1.4 倍悬在 0.6，光柱正好罩住牛
    ufo.setScale(1.4, 1.4, 1.4);
    const hover = new Vec3(p.x, 0.6, p.z);
    const from = new Vec3(p.x + 8, 6, p.z - 8);
    ufo.setPosition(from);
    const beam = ufo.getChildByName('beam');
    if (beam) beam.active = false;
    tween(ufo)
      .to(0.45, { position: hover }, { easing: 'quadOut' })
      .call(() => {
        if (beam) beam.active = true;
      })
      .delay(0.9)
      .call(() => {
        if (beam) beam.active = false;
      })
      .to(0.45, { position: new Vec3(p.x - 8, 7, p.z - 10) }, { easing: 'quadIn' })
      .call(() => {
        ufo.destroy();
        this.finishDeparture();
      })
      .start();
    tween(v.node)
      .delay(0.5)
      .to(0.8, { position: new Vec3(p.x, 1.9, p.z), scale: new Vec3(0.2, 0.2, 0.2) }, { easing: 'quadIn' })
      .call(() => this.drop(v))
      .start();
    return 1.8;
  }

  private placeholderUfo(): Node {
    const n = new Node('ufo');
    part(n, 'disc', SPHERE(), new Color(180, 200, 220, 255), new Vec3(0, 0, 0), new Vec3(1.4, 0.3, 1.4), false);
    part(n, 'dome', SPHERE(), new Color(140, 220, 255, 255), new Vec3(0, 0.18, 0), new Vec3(0.6, 0.45, 0.6), false);
    const beam = part(n, 'beam', CONE(), new Color(255, 246, 170, 255), new Vec3(0, -1.5, 0), new Vec3(1.2, 3, 1.2), false);
    beam.setRotationFromEuler(180, 0, 0);
    return n;
  }

  // ---------------------------------------------------------------- 提示

  /** 闲着时提示这一只：往前探两下、停两秒，反复（参考游戏 pigControl.canMoveTip）。模型挂在转过朝向的节点下，往前就是 -Z */
  hint(i: number): void {
    this.clearHint();
    const v = this.views[i];
    if (!v || v.gone) return;
    const fwd = new Vec3(0, 0, -0.14);
    const home = new Vec3(0, 0, 0);
    this.hintTween = tween(v.body)
      .repeatForever(tween(v.body).to(0.1, { position: fwd }).to(0.1, { position: home }).to(0.1, { position: fwd }).to(0.1, { position: home }).delay(2))
      .start();
    this.hintView = v;
  }

  clearHint(): void {
    this.hintTween?.stop();
    this.hintTween = null;
    if (this.hintView?.body.isValid && this.hintView.moving === 0) this.hintView.body.setPosition(0, 0, 0);
    this.hintView = null;
  }

  /** 这一只在界面上的位置（新手引导的手指头指它） */
  unitUi(i: number, parent: Node): Vec3 | null {
    const v = this.views[i];
    if (!v || v.gone) return null;
    const p = v.node.worldPosition;
    return this.toUi(new Vec3(p.x, 0.5, p.z), parent);
  }

  /** 第 k 个笼子在界面上的位置（新面孔引导指这里） */
  cageUi(k: number, parent: Node): Vec3 | null {
    const p = this.pens[k];
    return p ? this.toUi(p.centre(), parent) : null;
  }

  /** 第 k 台拖拉机在界面上的位置（新面孔引导指着它） */
  tractorUi(k: number, parent: Node): Vec3 | null {
    const t = this.tractors[k];
    return t ? this.toUi(t.node.position, parent) : null;
  }

  /** 场地中心在界面上的位置（双指引导放这里） */
  boardUi(parent: Node): Vec3 {
    return this.toUi(new Vec3(this.lv.w / 2, 0, this.lv.h / 2), parent);
  }
}
