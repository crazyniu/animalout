// 特殊的牛身上挂的东西（docs/01 第 1 节「特殊的牛」）：上锁的背上一把锁（锁面上是还要放走几只的数字）、
// 拴着的身上几圈绳子、背剪刀的背上一把剪刀。挂在牛的模型层（World3D 的 View.body）下面，跟着牛颠、压扁、掉头。
// 模型是 Codex 做的 glb（padlock、padlock_open、rope_loop、scissors，tools/models/），读不到的先用几何体顶上。
// 场景、材质的小工具由 World3D 传进来（GearKit），这里不反过来 import world3d。
import { Color, Label, Layers, Mesh, Node, Quat, RenderRoot2D, Tween, Vec3, instantiate, tween, Prefab } from 'cc';
import { TAG } from '../../core/herd/rules';
import { text } from '../../ui/kit';

export interface GearKit {
  part(parent: Node, name: string, mesh: Mesh, c: Color, pos: Vec3, scale?: Vec3, shadow?: boolean): Node;
  sphere(): Mesh;
  box(): Mesh;
  cyl(): Mesh;
  torus(): Mesh;
  models: Map<string, Prefab>;
  /** 给新挂上的节点设层、开关影子 */
  layer(n: Node, shadow: boolean): void;
}

/**
 * 挂点（牛自己的坐标：头朝 -Z，单位格）。按 Codex 量的（art/approved/models/README.md「随牛道具」）：
 * Blender 里相对牛原点的 (x, y, z) 换成这里的 (x, z, -y)，再乘牛的缩放 0.84
 */
const SCALE = 0.84;
const AT = {
  /** 锁挂在背上（锁底中心），整把锁转到正对相机 */
  lock: new Vec3(0, 0.861 * SCALE, 0.28 * SCALE),
  scissors: new Vec3(0, 0.868 * SCALE, 0.26 * SCALE),
  /**
   * 绳圈套在身子上的几处（从屁股往前；3 圈是前三个，5 圈全用）。
   * 后圈、前圈的身子细一点，收紧一点、抬一点（y 是离地，s 是圈的宽、高缩放）
   */
  loops: [
    { z: 0.55 * SCALE, y: 0.052 * SCALE, s: [0.93, 0.92] },
    { z: 0.2 * SCALE, y: 0, s: [1, 1] },
    { z: -0.15 * SCALE, y: 0.045 * SCALE, s: [0.85, 0.88] },
    { z: 0.375 * SCALE, y: 0, s: [1, 1] },
    { z: 0.025 * SCALE, y: 0, s: [1, 1] },
  ],
};
/** 锁面中心相对锁底（锁转到正对相机以后），数字叠在它前面一点 */
const FACE = new Vec3(0, 0.021 * SCALE, 0.23 * SCALE + 0.01);
/** 数字：字号（界面单位）和放进 3D 里的缩放（1 界面单位 = 多少格；两位数要放得进 0.42 宽的锁面） */
const DIGIT = { size: 64, scale: 0.0056 };

const COL = {
  gold: new Color(246, 196, 64, 255),
  goldDark: new Color(196, 140, 40, 255),
  face: new Color(255, 246, 214, 255),
  rope: new Color(206, 150, 82, 255),
  blade: new Color(214, 222, 232, 255),
  handle: new Color(232, 72, 72, 255),
  ink: new Color(92, 58, 24, 255),
};

export class Gear {
  readonly tag: number;
  n: number;
  /** 锁：整把锁（对着相机的那一层）、数字 */
  private badge: Node | null = null;
  private digit: Label | null = null;
  /** 绳圈，从外往里剪 */
  private loops: Node[] = [];
  private scissors: Node | null = null;

  constructor(
    private kit: GearKit,
    private holder: Node,
    tag: number,
    n: number,
  ) {
    this.tag = tag;
    this.n = n;
    if (tag === TAG.LOCK && n > 0) this.buildLock();
    else if (tag === TAG.ROPE && n > 0) {
      // 5 圈的用全部挂点；3 圈的用前三个。剪的时候从最后挂上的剪起
      for (let k = 0; k < Math.min(n, AT.loops.length); k++) this.loops.push(this.buildLoop(k));
    }
    else if (tag === TAG.SCISSORS) this.buildScissors();
  }

  /** 剪刀在世界里的位置（飞去剪绳子的起点） */
  scissorsWorld(): Vec3 {
    return (this.scissors ?? this.holder).worldPosition.clone();
  }

  /** 锁每帧转到正对相机（牛掉头、颠的时候锁面也一直朝着玩家） */
  face(cam: Quat): void {
    if (this.badge) this.badge.setWorldRotation(cam);
  }

  /** 数变了：锁换数字、到 0 弹开飞走；绳子剪掉一圈 */
  set(n: number): void {
    const was = this.n;
    this.n = n;
    if (this.tag === TAG.LOCK && this.badge) {
      if (this.digit) this.digit.string = String(Math.max(0, n));
      const b = this.badge;
      Tween.stopAllByTarget(b);
      if (n > 0) {
        b.setScale(1, 1, 1);
        tween(b)
          .to(0.08, { scale: new Vec3(1.25, 1.25, 1.25) })
          .to(0.16, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
          .start();
        return;
      }
      this.unlock();
      return;
    }
    if (this.tag === TAG.ROPE) for (let k = n; k < was; k++) this.snip(this.loops.pop() ?? null, (k - n) * 0.12);
  }

  private model(name: string): Node | null {
    const p = this.kit.models.get(name);
    if (!p) return null;
    const n = instantiate(p);
    n.setScale(SCALE, SCALE, SCALE);
    return n;
  }

  private buildLock(): void {
    const badge = new Node('lock');
    this.holder.addChild(badge);
    badge.setPosition(AT.lock);
    // 锁模型的锁面朝上（Blender +Z），锁梁朝牛头；绕 X 转 90° 后锁面朝 +Z、锁梁朝上，整把锁再转到正对相机
    const body = this.model('padlock');
    if (body) {
      badge.addChild(body);
      body.setRotationFromEuler(90, 0, 0);
    } else {
      const k = this.kit;
      k.part(badge, 'shackle', k.torus(), COL.goldDark, new Vec3(0, 0.2, 0), new Vec3(0.34, 0.5, 0.34)).setRotationFromEuler(90, 0, 0);
      k.part(badge, 'case', k.box(), COL.gold, new Vec3(0, 0, 0), new Vec3(0.56, 0.48, 0.2));
      k.part(badge, 'face', k.box(), COL.face, new Vec3(0, -0.01, 0.1), new Vec3(0.44, 0.38, 0.02), false);
    }
    this.kit.layer(badge, true);
    // 数字：界面的字放进 3D（RenderRoot2D），叠在锁面前面一点
    const plate = new Node('digit');
    badge.addChild(plate);
    plate.addComponent(RenderRoot2D);
    plate.setPosition(body ? FACE : new Vec3(0, -0.01, 0.14));
    plate.setScale(DIGIT.scale, DIGIT.scale, DIGIT.scale);
    const l = text(plate, String(this.n), DIGIT.size, { color: COL.ink, outline: null, shadow: false });
    setLayerDeep(plate, Layers.Enum.DEFAULT);
    this.badge = badge;
    this.digit = l;
  }

  /** 锁弹开：换成开着的锁、往上一蹦、转着缩没 */
  private unlock(): void {
    const b = this.badge!;
    this.badge = null;
    this.digit = null;
    const open = this.model('padlock_open');
    if (open) {
      for (const c of [...b.children]) if (c.name !== 'digit') c.destroy();
      b.addChild(open);
      open.setRotationFromEuler(90, 0, 0);
      this.kit.layer(open, false);
    }
    b.getChildByName('digit')?.destroy();
    const p = b.position.clone();
    tween(b)
      .to(0.18, { position: new Vec3(p.x, p.y + 0.5, p.z), scale: new Vec3(1.3, 1.3, 1.3) }, { easing: 'quadOut' })
      .to(0.28, { position: new Vec3(p.x, p.y + 0.9, p.z), scale: new Vec3(0.01, 0.01, 0.01) }, { easing: 'quadIn' })
      .call(() => b.destroy())
      .start();
  }

  private buildLoop(k: number): Node {
    const { z, y, s } = AT.loops[k];
    const m = this.model('rope_loop');
    let n: Node;
    if (m) {
      // 绳圈模型立在 XY 平面里、原点在圈下的地面上
      n = new Node('rope');
      this.holder.addChild(n);
      n.addChild(m);
      n.setPosition(0, y, z);
      n.setScale(s[0], s[1], 1);
    } else {
      // 圈立在 XY 平面里（套在身子上），身子中段离地约 0.5、半宽约 0.46
      n = this.kit.part(this.holder, 'rope', this.kit.torus(), COL.rope, new Vec3(0, 0.5 + y, z), new Vec3(0.98 * s[0], 0.9 * s[1], 0.98));
      n.setRotationFromEuler(90, 0, 0);
    }
    this.kit.layer(n, false);
    return n;
  }

  /** 剪断一圈：圈先胀一下，再掉到地上缩没 */
  private snip(n: Node | null, wait: number): void {
    if (!n) return;
    const s = n.scale.clone();
    const p = n.position.clone();
    tween(n)
      .delay(wait)
      .to(0.1, { scale: new Vec3(s.x * 1.25, s.y * 1.25, s.z * 1.25) }, { easing: 'quadOut' })
      .to(0.3, { position: new Vec3(p.x, Math.max(0, p.y - 0.5), p.z), scale: new Vec3(0.01, 0.01, 0.01) }, { easing: 'quadIn' })
      .call(() => n.destroy())
      .start();
  }

  private buildScissors(): void {
    const m = this.model('scissors');
    let n: Node;
    if (m) {
      n = new Node('scissors');
      this.holder.addChild(n);
      n.addChild(m);
      // Blender 里刃朝 +Y = 这里朝 -Z（朝牛头）
      n.setPosition(AT.scissors);
    } else {
      const k = this.kit;
      n = new Node('scissors');
      this.holder.addChild(n);
      n.setPosition(AT.scissors);
      for (const side of [-1, 1]) {
        const blade = k.part(n, 'blade', k.box(), COL.blade, new Vec3(side * 0.06, 0.02, -0.16), new Vec3(0.08, 0.05, 0.42));
        blade.setRotationFromEuler(0, side * 14, 0);
        k.part(n, 'ring', k.torus(), COL.handle, new Vec3(side * 0.12, 0.02, 0.18), new Vec3(0.28, 0.5, 0.28));
      }
    }
    this.kit.layer(n, true);
    this.scissors = n;
  }
}

/** 飞一把剪刀：从剪刀牛那里飞到拴着的牛身上，到了调 done（剪绳子） */
export function flyScissors(kit: GearKit, fx: Node, from: Vec3, to: Vec3, wait: number, done: () => void): void {
  const n = new Node('flyScissors');
  fx.addChild(n);
  const m = kit.models.get('scissors');
  if (m) {
    const s = instantiate(m);
    s.setScale(SCALE, SCALE, SCALE);
    n.addChild(s);
  } else {
    kit.part(n, 'blade', kit.box(), COL.blade, new Vec3(0, 0, -0.16), new Vec3(0.1, 0.05, 0.42));
    kit.part(n, 'ring', kit.torus(), COL.handle, new Vec3(0, 0, 0.18), new Vec3(0.3, 0.5, 0.3));
  }
  kit.layer(n, false);
  // 换到特效层自己的坐标里飞
  const a = new Vec3();
  const b = new Vec3();
  fx.inverseTransformPoint(a, from);
  fx.inverseTransformPoint(b, to);
  n.setPosition(a);
  n.setScale(0.01, 0.01, 0.01);
  const mid = new Vec3((a.x + b.x) / 2, Math.max(a.y, b.y) + 1.6, (a.z + b.z) / 2);
  tween(n)
    .delay(wait)
    .to(0.12, { scale: new Vec3(1.2, 1.2, 1.2) })
    .to(0.25, { position: mid }, { easing: 'quadOut' })
    .to(0.25, { position: b }, { easing: 'quadIn' })
    .call(done)
    .by(0.12, { eulerAngles: new Vec3(0, 40, 0) })
    .by(0.12, { eulerAngles: new Vec3(0, -40, 0) })
    .to(0.15, { scale: new Vec3(0.01, 0.01, 0.01) })
    .call(() => n.destroy())
    .start();
}

function setLayerDeep(n: Node, layer: number): void {
  n.layer = layer;
  for (const c of n.children) setLayerDeep(c, layer);
}
