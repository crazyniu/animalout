// 主页和过关页的 3D 吉祥物（resources/models/mascot_cow.glb；节点和用法见 art/approved/models/README.md）。
// 单独一台相机把它画进一张 RenderTexture，再当一张图放进界面：和按钮、飘带一样按界面的先后叠放，不用管 3D 相机的顺序。
// home：身子侧着、头转回来看着玩家（照 home.jpg 和模型的 3/4 定妆图），呼吸、甩尾，隔几秒随机跳一下、歪头、扭一扭、扇耳朵、朝玩家挥手；点它跳起来转一圈、哞一声。
// cheer：过关时后腿站起来，两只前腿举高轮流挥，一蹦一蹦（照 win.jpg）。
// 模型没读到就换回原来的平面图（herd2/mascot_home、herd2/mascot_cheer）。
import {
  _decorator,
  Camera,
  Color,
  Component,
  DirectionalLight,
  director,
  instantiate,
  Layers,
  Material,
  MeshRenderer,
  Node,
  Prefab,
  primitives,
  Quat,
  RenderTexture,
  renderer,
  resources,
  screen,
  Sprite,
  SpriteFrame,
  Texture2D,
  utils,
  Vec3,
  Vec4,
} from 'cc';
import { sfx } from '../../services/audio';
import { at, box, img, onTap } from '../../ui/kit';
import { Screen } from '../../ui/screen';
import { loadModels } from './world3d';
import { currentWear, dressMascot, loadMounts } from './wear3d';

export type MascotMode = 'home' | 'cheer';

/** 3D 吉祥物单独一层：界面相机（UI_2D）和局内相机（DEFAULT）都不画它 */
const LAYER = Layers.Enum.UI_3D;

/**
 * 画面取景（世界单位，模型高约 1.6）：看向的点、竖直方向看多高、相机抬高的角度、整只的朝向。
 * 主页照 home.jpg 和模型的 3/4 定妆图（art/approved/models/previews/mascot_34.png）：身子侧着（60°），头转回来看着玩家、微微歪着
 */
const FRAME: Record<MascotMode, { target: Vec3; height: number; pitch: number; yaw: number; fov: number }> = {
  home: { target: new Vec3(0, 1.0, 0), height: 2.72, pitch: 6, yaw: -60, fov: 20 },
  cheer: { target: new Vec3(0, 1.0, 0), height: 2.7, pitch: 8, yaw: -14, fov: 20 },
};

const FALLBACK: Record<MascotMode, string> = { home: 'herd2/mascot_home', cheer: 'herd2/mascot_cheer' };

/**
 * 放一只 3D 吉祥物：返回界面节点（w × h，调用方自己 at 摆位置）。
 * tap：主页上点它的那块区域（宽、高，相对节点中心往下挪 dy）；不给就不能点
 */
export function mascot3d(parent: Node, mode: MascotMode, w: number, h: number, tap?: { w: number; h: number; dy: number }): Node {
  const n = box(`mascot3d_${mode}`, parent, w, h);
  const view = n.addComponent(MascotView);
  view.setup(mode, w, h);
  if (tap) {
    const hit = box('tap', n, tap.w, tap.h);
    at(hit, 0, tap.dy);
    onTap(hit, () => view.poke(), { press: 0 });
  }
  return n;
}

// ---------------------------------------------------------------- 模型

let prefab: Prefab | null = null;
let loading: Promise<Prefab | null> | null = null;
function loadMascot(): Promise<Prefab | null> {
  if (prefab) return Promise.resolve(prefab);
  if (loading) return loading;
  const info = resources.getDirWithPath('models', Prefab).find((i) => i.path.split('/')[1] === 'mascot_cow');
  loading = new Promise((resolve) => {
    if (!info) return resolve(null);
    resources.load(info.path, Prefab, (err: Error | null, p: Prefab) => {
      prefab = err ? null : p;
      resolve(prefab);
    });
  });
  return loading;
}

/**
 * 吉祥物的模型读好没有（读不到也算完，那时换平面图）。主页建好以后再调：摆模型的那一步排在它前面，
 * 等到它的时候牛已经摆上了。启动页等它再收，主页一露出来牛就在（pages/herdHome.ts 的 whenReady）
 */
export function mascotLoaded(): Promise<void> {
  return loadMascot().then(() => undefined);
}

/** 摆着的吉祥物：换了饰品（装扮）时一起换 */
const views = new Set<MascotView>();
/**
 * 每只吉祥物的 3D 舞台各放一处（隔开 STAGE_GAP）：主页那只和装扮弹窗里那只同时在时，两台相机都只拍到自己那只
 */
const STAGE_GAP = 60;
let nextSlot = 0;

/** 存档里戴的饰品换了：摆着的吉祥物都换上 */
export function refreshMascotWear(): void {
  for (const v of views) v.dress();
}

/** 脚下的软影子：代码生成的圆形渐变（和局内牛的一样做法） */
let shadowMat: Material | null = null;
function shadowMaterial(): Material {
  if (shadowMat) return shadowMat;
  const s = 64;
  const data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const dx = (x + 0.5) / s - 0.5;
      const dy = (y + 0.5) / s - 0.5;
      const d = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2);
      const k = (y * s + x) * 4;
      data[k] = SHADOW.r;
      data[k + 1] = SHADOW.g;
      data[k + 2] = SHADOW.b;
      data[k + 3] = Math.round(Math.pow(1 - d, 1.2) * 220);
    }
  }
  const tex = new Texture2D();
  tex.reset({ width: s, height: s, format: Texture2D.PixelFormat.RGBA8888 });
  tex.uploadData(data);
  shadowMat = new Material();
  shadowMat.initialize({ effectName: 'builtin-unlit', technique: 1, defines: { USE_TEXTURE: true } });
  shadowMat.setProperty('mainTexture', tex);
  return shadowMat;
}

/** 影子的颜色，也是贴图清屏的颜色（透明度为零）：边缘采样混进来的是深绿，不会发黑 */
const SHADOW = new Color(30, 62, 18, 0);

const PARTS = ['body', 'head', 'ear_l', 'ear_r', 'eyes_happy', 'eyes_open', 'mouth', 'leg_fl', 'leg_fr', 'leg_bl', 'leg_br', 'tail'] as const;
type Part = (typeof PARTS)[number];

function find(n: Node, name: string): Node | null {
  if (n.name === name) return n;
  for (const c of n.children) {
    const f = find(c, name);
    if (f) return f;
  }
  return null;
}

function setLayer(n: Node): void {
  n.layer = LAYER;
  for (const c of n.children) setLayer(c);
}

// ---------------------------------------------------------------- 动作

/** 一帧的姿势：全是相对静止姿势的偏移，角度用度 */
interface Pose {
  y: number;
  yaw: number;
  squash: number;
  /** 身体绕后腿根往后仰（负数是抬头站起来） */
  rear: number;
  roll: number;
  headX: number;
  headY: number;
  headZ: number;
  earL: number;
  earR: number;
  /** 腿绕腿根前后摆（度），前腿另有往外张开 */
  fl: number;
  fr: number;
  bl: number;
  br: number;
  spreadL: number;
  spreadR: number;
  tailY: number;
  tailZ: number;
  mouth: number;
  eyesOpen: boolean;
}

function zero(): Pose {
  return { y: 0, yaw: 0, squash: 1, rear: 0, roll: 0, headX: 0, headY: 0, headZ: 0, earL: 0, earR: 0, fl: 0, fr: 0, bl: 0, br: 0, spreadL: 0, spreadR: 0, tailY: 0, tailZ: 0, mouth: 1, eyesOpen: false };
}

type ActKind = 'hop' | 'tilt' | 'wiggle' | 'flap' | 'wave' | 'spin';
interface Act {
  kind: ActKind;
  t: number;
  dur: number;
}
const ACT_DUR: Record<ActKind, number> = { hop: 0.75, tilt: 1.8, wiggle: 1.1, flap: 0.6, wave: 1.8, spin: 1.0 };

const ease = (u: number): number => u * u * (3 - 2 * u);
/** 0 → 1 → 0 的包络，进出各占 edge */
const env = (u: number, edge: number): number => (u < edge ? ease(u / edge) : u > 1 - edge ? ease((1 - u) / edge) : 1);
const TAU = Math.PI * 2;

const { ccclass } = _decorator;

@ccclass('HerdMascotView')
class MascotView extends Component {
  private mode: MascotMode = 'home';
  private stage: Node | null = null;
  private cam: Camera | null = null;
  private rt: RenderTexture | null = null;
  private model: Node | null = null;
  private shadow: Node | null = null;
  private parts = new Map<Part, Node>();
  private rest = new Map<Part, Vec3>();
  /** 身体往后仰时绕的点：后腿根（模型坐标） */
  private pivot = new Vec3();
  private t = 0;
  private act: Act | null = null;
  private nextAct = 2.5;
  private rise = 0;

  setup(mode: MascotMode, w: number, h: number): void {
    this.mode = mode;
    const scene = director.getScene();
    if (!scene) return;
    // 贴图按屏幕上实际的像素再放大一点，缩小显示时边缘柔和些
    const px = screen.windowSize.width / Screen.W;
    const k = Math.min(1, 1024 / (Math.max(w, h) * px * 1.25));
    const rw = Math.round(w * px * 1.25 * k);
    const rh = Math.round(h * px * 1.25 * k);
    this.rt = new RenderTexture();
    this.rt.reset({ width: rw, height: rh });

    const stage = new Node('mascot3d');
    scene.addChild(stage);
    stage.setPosition((nextSlot++ % 8) * STAGE_GAP, 0, 0);
    views.add(this);
    this.stage = stage;
    const f = FRAME[mode];
    const camNode = new Node('cam');
    stage.addChild(camNode);
    const rad = (f.pitch * Math.PI) / 180;
    const dist = f.height / 2 / Math.tan((f.fov * Math.PI) / 360);
    camNode.setPosition(f.target.x, f.target.y + Math.sin(rad) * dist, f.target.z + Math.cos(rad) * dist);
    // lookAt 要的是世界坐标：舞台挪开了，瞄的点也跟着挪
    const o = stage.worldPosition;
    camNode.lookAt(new Vec3(o.x + f.target.x, o.y + f.target.y, o.z + f.target.z));
    const cam = camNode.addComponent(Camera);
    cam.projection = Camera.ProjectionType.PERSPECTIVE;
    cam.fovAxis = Camera.FOVAxis.VERTICAL;
    cam.fov = f.fov;
    cam.near = 0.5;
    cam.far = dist * 3;
    cam.visibility = LAYER;
    cam.clearFlags = Camera.ClearFlag.SOLID_COLOR;
    cam.clearColor = SHADOW;
    // 和界面相机同一优先级（负数在原生上不保险）；先画后画只差一帧，看不出来
    cam.priority = 0;
    cam.targetTexture = this.rt;
    this.cam = cam;

    // 光从左上前方照过来（和局内的太阳同一个颜色）
    const sun = new Node('sun');
    stage.addChild(sun);
    sun.lookAt(new Vec3(o.x + 0.45, o.y - 0.8, o.z - 0.55));
    const light = sun.addComponent(DirectionalLight);
    light.color = new Color(255, 246, 228, 255);
    light.shadowEnabled = false;

    const sp = this.node.addComponent(Sprite);
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    const sf = new SpriteFrame();
    sf.texture = this.rt;
    sp.spriteFrame = sf;

    void loadMascot().then((p) => {
      if (!this.isValid || !this.stage?.isValid) return;
      if (!p) {
        this.fallback(w, h);
        return;
      }
      this.build(p);
    });
  }

  /** 点一下：跳起来转一圈、哞一声 */
  poke(): void {
    if (!this.model || this.act?.kind === 'spin') return;
    this.begin('spin');
    sfx('moo');
  }

  private fallback(w: number, h: number): void {
    this.getComponent(Sprite)?.destroy();
    this.stage?.destroy();
    this.stage = null;
    img(this.node, FALLBACK[this.mode], Math.min(w, h), Math.min(w, h), 'flat');
  }

  private build(p: Prefab): void {
    const stage = this.stage!;
    const holder = new Node('holder');
    stage.addChild(holder);
    const m = instantiate(p);
    holder.addChild(m);
    this.model = m;
    for (const name of PARTS) {
      const c = find(m, name);
      if (!c) continue;
      this.parts.set(name, c);
      this.rest.set(name, c.position.clone());
    }
    const body = this.rest.get('body') ?? new Vec3();
    const hind = this.rest.get('leg_bl') ?? new Vec3();
    this.pivot.set(0, body.y + hind.y, body.z + hind.z);
    for (const mr of m.getComponentsInChildren(MeshRenderer)) mr.shadowCastingMode = MeshRenderer.ShadowCastingMode.OFF;

    const sh = new Node('shadow');
    stage.addChild(sh);
    sh.setPosition(0, 0.01, -0.05);
    const mr = sh.addComponent(MeshRenderer);
    mr.mesh = utils.MeshUtils.createMesh(primitives.plane({ width: 1, length: 1, widthSegments: 1, lengthSegments: 1 }));
    mr.material = shadowMaterial();
    mr.shadowCastingMode = MeshRenderer.ShadowCastingMode.OFF;
    this.shadow = sh;
    setLayer(stage);
    this.look();
    this.update(0);
    this.dress();
  }

  /** 戴的饰品（装扮，wear3d.ts）：跟存档里戴的那件 */
  private wear: Node | null = null;
  private wearId = '';
  dress(): void {
    const id = currentWear();
    const model = this.model;
    if (!model || id === this.wearId) return;
    this.wearId = id;
    void Promise.all([loadModels(), loadMounts()]).then(([models]) => {
      if (!this.isValid || !model.isValid || this.wearId !== id) return;
      this.wear = dressMascot(models, model, this.wear, id);
      if (this.wear) for (const mr of this.wear.getComponentsInChildren(MeshRenderer)) mr.shadowCastingMode = MeshRenderer.ShadowCastingMode.OFF;
      if (this.stage) setLayer(this.stage);
    });
  }

  /** 和局内一样的环境光、不做色调映射：牛在主页和局内是一个颜色 */
  private look(): void {
    const g = director.getScene()?.globals;
    if (!g) return;
    g.ambient.skyColor = new Vec4(0.84, 0.92, 1, 1);
    g.ambient.groundAlbedo = new Vec4(0.6, 0.82, 0.44, 1);
    g.postSettings.toneMappingType = renderer.scene.ToneMappingType.LINEAR;
  }

  protected override onEnable(): void {
    if (this.stage?.isValid) this.stage.active = true;
    if (this.model) this.look();
  }

  protected override onDisable(): void {
    if (this.stage?.isValid) this.stage.active = false;
  }

  protected override onDestroy(): void {
    views.delete(this);
    if (this.stage?.isValid) this.stage.destroy();
    if (this.cam?.isValid) this.cam.targetTexture = null;
    this.rt?.destroy();
  }

  private begin(kind: ActKind): void {
    this.act = { kind, t: 0, dur: ACT_DUR[kind] };
  }

  protected override update(dt: number): void {
    if (!this.model) return;
    this.t += dt;
    const p = this.mode === 'home' ? this.home(dt) : this.cheer(dt);
    this.apply(p);
  }

  // ---- 主页：站着

  private home(dt: number): Pose {
    const t = this.t;
    const p = zero();
    // 头一直转回来看着玩家、往一边歪一点，下巴微抬；呼吸时头跟着轻轻点（不乱晃，乱晃显得傻）
    const b = Math.sin((TAU * t) / 2.6);
    p.squash = 1 + 0.012 * b;
    p.headY = 30;
    p.headZ = -6;
    p.headX = -4 + 1.5 * b;
    p.tailY = 18 * Math.sin(t * 2.6);
    p.tailZ = 6 * Math.sin(t * 1.3);

    if (!this.act) {
      this.nextAct -= dt;
      if (this.nextAct <= 0) {
        this.nextAct = 2.5 + Math.random() * 3;
        const r = Math.random();
        this.begin(r < 0.25 ? 'hop' : r < 0.5 ? 'tilt' : r < 0.65 ? 'wiggle' : r < 0.85 ? 'flap' : 'wave');
      }
    }
    const a = this.act;
    if (!a) return p;
    a.t += dt;
    const u = Math.min(1, a.t / a.dur);
    switch (a.kind) {
      case 'hop':
        this.jump(p, u, 0.26);
        p.mouth = 1 + 0.15 * Math.sin(Math.PI * u);
        break;
      case 'spin': {
        this.jump(p, u, 0.35);
        p.yaw += 360 * ease(Math.min(1, Math.max(0, (u - 0.12) / 0.7)));
        p.mouth = 1 + 0.4 * Math.sin(Math.PI * u);
        p.earL += 25 * Math.sin(u * TAU * 2);
        p.earR += 25 * Math.sin(u * TAU * 2);
        break;
      }
      case 'tilt': {
        // 歪头卖萌：头歪到另一边停一下再回来
        const e = env(u, 0.3);
        p.headZ += 18 * e;
        p.headX -= 3 * e;
        p.earR += 10 * e;
        break;
      }
      case 'wiggle': {
        const d = 1 - u;
        p.roll = 9 * Math.sin(u * TAU * 2) * d;
        p.headZ += 10 * Math.sin(u * TAU * 2 + 0.6) * d;
        p.tailY += 30 * Math.sin(u * TAU * 4) * d;
        break;
      }
      case 'flap': {
        const e = 28 * Math.sin(u * TAU * 2) * (1 - u * 0.5);
        p.earL += e;
        p.earR += e;
        break;
      }
      case 'wave': {
        // 转向玩家，抬起一只前腿挥一挥
        const e = env(u, 0.2);
        p.yaw += 22 * e;
        p.fl -= 95 * e;
        p.spreadL = 20 * e;
        p.fl += 22 * Math.sin(u * TAU * 3) * e;
        p.roll = -5 * e;
        p.headZ += 10 * e;
        p.mouth = 1 + 0.25 * e;
        break;
      }
    }
    if (a.t >= a.dur) this.act = null;
    return p;
  }

  /** 起跳：先蹲一下，空中伸长、腿收起来，落地再压一下 */
  private jump(p: Pose, u: number, high: number): void {
    const air0 = 0.18;
    const air1 = 0.78;
    if (u < air0) p.squash *= 1 - 0.12 * Math.sin((Math.PI * u) / air0);
    else if (u < air1) {
      const v = (u - air0) / (air1 - air0);
      p.y = high * Math.sin(Math.PI * v);
      p.squash *= 1 + 0.07 * Math.sin(Math.PI * v);
      p.fl -= 24 * Math.sin(Math.PI * v);
      p.fr -= 24 * Math.sin(Math.PI * v);
      p.bl += 24 * Math.sin(Math.PI * v);
      p.br += 24 * Math.sin(Math.PI * v);
    } else p.squash *= 1 - 0.1 * Math.sin((Math.PI * (u - air1)) / (1 - air1));
  }

  // ---- 过关：站起来欢呼

  private cheer(dt: number): Pose {
    const t = this.t;
    const p = zero();
    this.rise = Math.min(1, this.rise + dt / 0.45);
    // 起身带一点回弹
    const r = this.rise;
    const up = r < 1 ? 1 - Math.pow(1 - r, 3) * Math.cos(r * 5) : 1;
    const beat = 0.72;
    const ph = (t % beat) / beat;
    p.rear = -48 * up;
    // 后腿一直竖直站着，头抬回来看着玩家
    p.bl = p.br = 48 * up;
    p.headX = 40 * up + 4 * Math.sin(TAU * ph);
    p.headZ = 9 * Math.sin(t * 2.2);
    // 前腿举高，两只错开半拍挥
    p.fl = -124 * up + 18 * Math.sin(TAU * ph) * up;
    p.fr = -124 * up + 18 * Math.sin(TAU * ph + Math.PI) * up;
    // 往外张开，举在头的两边（「好耶」），不贴着脸
    p.spreadL = p.spreadR = (44 + 10 * Math.sin(TAU * ph)) * up;
    // 一蹦一蹦
    if (r >= 1) {
      p.y = 0.14 * Math.sin(Math.PI * ph);
      p.squash = 1 + 0.05 * Math.sin(Math.PI * ph) - 0.06 * Math.max(0, 1 - ph * 6);
    }
    p.yaw = 6 * Math.sin(t * 1.3);
    p.earL = p.earR = 18 * Math.sin(t * 9);
    p.tailY = 34 * Math.sin(t * 10);
    p.mouth = 1.25;
    return p;
  }

  // ---- 摆姿势

  private apply(p: Pose): void {
    const m = this.model!;
    const f = FRAME[this.mode];
    const s = p.squash;
    const sx = 1 / Math.sqrt(s);
    m.setPosition(0, p.y, 0);
    m.setScale(sx, s, sx);
    m.setRotationFromEuler(0, f.yaw + p.yaw, 0);
    if (this.shadow) {
      const k = 1 - Math.min(0.5, p.y * 0.8);
      this.shadow.setScale(1.5 * k, 1, 1.9 * k);
      this.shadow.setRotationFromEuler(0, f.yaw + p.yaw, 0);
    }

    const body = this.parts.get('body');
    const bodyRest = this.rest.get('body');
    if (body && bodyRest) {
      // 绕后腿根转：位置 = 支点 + 转过的（静止位置 − 支点）
      const q = new Quat();
      Quat.fromEuler(q, p.rear, 0, p.roll);
      const off = new Vec3(bodyRest.x - this.pivot.x, bodyRest.y - this.pivot.y, bodyRest.z - this.pivot.z);
      Vec3.transformQuat(off, off, q);
      body.setPosition(this.pivot.x + off.x, this.pivot.y + off.y, this.pivot.z + off.z);
      body.setRotation(q);
      const b = Math.sin((TAU * this.t) / 2.6);
      body.setScale(1 + 0.01 * b, 1 + 0.018 * b, 1 + 0.01 * b);
    }
    this.parts.get('head')?.setRotationFromEuler(p.headX, p.headY, p.headZ);
    this.parts.get('ear_l')?.setRotationFromEuler(0, 0, p.earL);
    this.parts.get('ear_r')?.setRotationFromEuler(0, 0, -p.earR);
    this.leg('leg_fl', p.fl, p.spreadL);
    this.leg('leg_fr', p.fr, -p.spreadR);
    this.leg('leg_bl', p.bl, 0);
    this.leg('leg_br', p.br, 0);
    this.parts.get('tail')?.setRotationFromEuler(0, p.tailY, p.tailZ);
    this.parts.get('mouth')?.setScale(1, p.mouth, 1);
    const open = p.eyesOpen ? 1 : 0;
    this.parts.get('eyes_open')?.setScale(open, open, open);
    this.parts.get('eyes_happy')?.setScale(1 - open, 1 - open, 1 - open);
  }

  /** 腿：先往外张开（绕 Z），再前后摆（绕 X） */
  private leg(name: Part, swing: number, spread: number): void {
    const n = this.parts.get(name);
    if (!n) return;
    const qx = new Quat();
    const qz = new Quat();
    Quat.fromAxisAngle(qx, Vec3.UNIT_X, (swing * Math.PI) / 180);
    Quat.fromAxisAngle(qz, Vec3.UNIT_Z, (spread * Math.PI) / 180);
    const q = new Quat();
    Quat.multiply(q, qx, qz);
    n.setRotation(q);
  }
}
