// 特殊的牛身上挂的东西（docs/01 第 1 节「特殊的牛」）：上锁的背上一把锁（锁面上是还要放走几只的数字）、
// 拴着的身上几圈绳子、背剪刀的背上一把剪刀。挂在牛的模型层（World3D 的 View.body）下面，跟着牛颠、压扁、掉头。
// 模型是 Codex 做的 glb（padlock、padlock_open、rope_loop、scissors，tools/models/），读不到的先用几何体顶上。
// 场景、材质的小工具由 World3D 传进来（GearKit），这里不反过来 import world3d。
import { Color, Label, Layers, Mesh, Node, Quat, RenderRoot2D, Tween, Vec3, instantiate, tween, Prefab } from 'cc';
import { Cage, TAG } from '../../core/herd/rules';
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
/** 拖拉机模型约 0.76 宽、0.9 长，放大到差不多占满一格（照牛的 0.84 缩，真机上只有大半格，看不清） */
const TRACTOR_SCALE = 1.06;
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
/** 炸弹的圆面中心相对弹底（同样转到正对相机以后） */
const BOMB_FACE = new Vec3(0, 0, 0.469 * SCALE + 0.01);
/** 睡帽挂在牛头节点下的位置（Codex 量的，art/approved/models/README.md） */
const CAP_AT = new Vec3(0, 0.46, -0.117);
/** 计时炸弹的表盘中心相对钟底 */
const TIMER_FACE = new Vec3(0, 0, 0.455 * SCALE + 0.01);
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
  bomb: new Color(52, 58, 86, 255),
  fuse: new Color(232, 200, 140, 255),
  spark: new Color(255, 196, 64, 255),
  danger: new Color(214, 40, 40, 255),
  /** 炸弹背后一圈暖黄的光（黑牛背上也看得出是炸弹） */
  halo: new Color(255, 206, 84, 255),
  clock: new Color(233, 88, 70, 255),
  stake: new Color(150, 98, 56, 255),
  capBlue: new Color(92, 132, 220, 255),
  // 睡觉的「Z」：深蓝字、白描边（原来近白色不描边，压在亮绿的草上真机上看不清）
  snore: new Color(58, 84, 190, 255),
  snoreEdge: new Color(255, 255, 255, 255),
  leash: new Color(226, 170, 92, 255),
  lasso: new Color(244, 200, 92, 255),
  lassoKnot: new Color(196, 132, 52, 255),
  tractor: new Color(221, 80, 60, 255),
  tractorDark: new Color(101, 88, 89, 255),
  smoke: new Color(214, 210, 204, 255),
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
    else if (tag === TAG.BOMB) this.buildBomb();
    else if (tag === TAG.TIMER) this.buildTimer();
    else if (tag === TAG.SLEEP && n > 0) this.buildCap();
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

  /** 锁、炸弹每帧转到正对相机（牛掉头、颠的时候锁面也一直朝着玩家）；炸弹的引信火花一闪一闪 */
  face(cam: Quat, t = 0): void {
    if (this.cap && this.n > 0) this.snore(cam, t);
    if (this.badge) this.badge.setWorldRotation(cam);
    if (this.spark) {
      const k = 0.75 + 0.45 * Math.abs(Math.sin(t * (this.n <= 1 ? 26 : 14)));
      this.spark.setScale(k, k, k);
    }
  }

  /** 数变了：锁换数字、到 0 弹开飞走；绳子剪掉一圈；炸弹换数字、只剩 1 次变红，到 0 炸没（复活时数补回来再长出来） */
  set(n: number): void {
    const was = this.n;
    this.n = n;
    if (this.tag === TAG.BOMB) {
      this.setBomb(n, was);
      return;
    }
    if (this.tag === TAG.TIMER) {
      this.setTimer(n, was);
      return;
    }
    if (this.tag === TAG.SLEEP) {
      if (n <= 0 && was > 0) this.wake();
      return;
    }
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

  private spark: Node | null = null;

  /**
   * 炸弹、计时炸弹的模型：表盘朝上（Blender +Z）、引信 / 铃铛朝牛屁股。绕 X 转 90° 后表盘朝 +Z（对着相机），
   * 再绕 Z 转 180°，引信、铃铛到上面；背后垫一圈暖黄的光，黑牛背上也看得出来
   */
  private buildBadge(name: string, face: Vec3, fallback: (badge: Node) => void): Node {
    const badge = new Node(name);
    this.holder.addChild(badge);
    badge.setPosition(AT.lock);
    const k = this.kit;
    k.part(badge, 'halo', k.cyl(), COL.halo, new Vec3(0, 0, 0.04), new Vec3(0.66, 0.02, 0.66), false).setRotationFromEuler(90, 0, 0);
    const body = this.model(name);
    if (body) {
      const spin = new Node('spin');
      badge.addChild(spin);
      spin.setRotationFromEuler(0, 0, 180);
      spin.addChild(body);
      body.setRotationFromEuler(90, 0, 0);
      this.spark = findDeep(body, 'spark');
    } else fallback(badge);
    this.kit.layer(badge, true);
    const plate = new Node('digit');
    badge.addChild(plate);
    plate.addComponent(RenderRoot2D);
    plate.setPosition(body ? face : new Vec3(0, 0.05, 0.29));
    plate.setScale(DIGIT.scale, DIGIT.scale, DIGIT.scale);
    this.digit = text(plate, String(this.n), DIGIT.size, { color: COL.ink, outline: null, shadow: false });
    setLayerDeep(plate, Layers.Enum.DEFAULT);
    this.badge = badge;
    return plate;
  }

  private buildBomb(): void {
    this.buildBadge('bomb', BOMB_FACE, (badge) => {
      const k = this.kit;
      k.part(badge, 'ball', k.sphere(), COL.bomb, new Vec3(0, 0.05, 0), new Vec3(0.56, 0.56, 0.56));
      k.part(badge, 'face', k.cyl(), COL.face, new Vec3(0, 0.05, 0.27), new Vec3(0.34, 0.02, 0.34), false).setRotationFromEuler(90, 0, 0);
      k.part(badge, 'fuse', k.cyl(), COL.fuse, new Vec3(0, 0.38, 0), new Vec3(0.06, 0.16, 0.06));
      this.spark = k.part(badge, 'spark', k.sphere(), COL.spark, new Vec3(0, 0.48, 0), new Vec3(0.14, 0.14, 0.14), false);
    });
    if (this.digit) this.digit.color = this.n <= 1 ? COL.danger : COL.ink;
  }

  /** 计时炸弹：闹钟样子，表盘上是还剩几秒（三位数缩小一点放得下） */
  private buildTimer(): void {
    this.plate = this.buildBadge('timebomb', TIMER_FACE, (badge) => {
      const k = this.kit;
      k.part(badge, 'clock', k.sphere(), COL.clock, new Vec3(0, 0.05, 0), new Vec3(0.6, 0.6, 0.6));
      k.part(badge, 'face', k.cyl(), COL.face, new Vec3(0, 0.05, 0.29), new Vec3(0.42, 0.02, 0.42), false).setRotationFromEuler(90, 0, 0);
    });
    this.showTime(this.n);
  }

  private plate: Node | null = null;

  // ---------------------------------------------------------------- 睡觉的：头上一顶睡帽，冒「Z」；撞醒了帽子飞掉

  private cap: Node | null = null;
  private zIn = 0.6;
  private zs: { node: Node; age: number }[] = [];
  private lastT = 0;

  private buildCap(): void {
    const head = findDeep(this.holder, 'head');
    const p = this.kit.models.get('nightcap');
    let cap: Node;
    if (p && head) {
      // 帽子挂在牛头下（模型 README「随牛道具」：头的局部坐标）
      cap = instantiate(p);
      head.addChild(cap);
      cap.setPosition(CAP_AT);
    } else {
      const k = this.kit;
      cap = new Node('nightcap');
      (head ?? this.holder).addChild(cap);
      cap.setPosition(head ? CAP_AT : new Vec3(0, 1.05 * SCALE, -0.75 * SCALE));
      k.part(cap, 'cone', k.cyl(), COL.capBlue, new Vec3(0, 0.12, 0), new Vec3(0.34, 0.24, 0.34));
      k.part(cap, 'ball', k.sphere(), COL.face, new Vec3(0, 0.28, 0), new Vec3(0.14, 0.14, 0.14));
    }
    this.kit.layer(cap, true);
    this.cap = cap;
  }

  /** 隔一会儿从头上冒一个「Z」，往上飘、变大、变淡 */
  private snore(cam: Quat, t: number): void {
    const dt = Math.min(0.1, Math.max(0, t - this.lastT));
    this.lastT = t;
    this.zIn -= dt;
    if (this.zIn <= 0 && this.zs.length < 3) {
      this.zIn = 1.1;
      const z = new Node('z');
      this.holder.addChild(z);
      z.addComponent(RenderRoot2D);
      text(z, 'Z', DIGIT.size, { color: COL.snore, outline: COL.snoreEdge, outlineWidth: 7, shadow: false });
      setLayerDeep(z, Layers.Enum.DEFAULT);
      this.zs.push({ node: z, age: 0 });
    }
    for (const z of this.zs) {
      z.age += dt;
      const k = DIGIT.scale * (0.7 + z.age * 0.35);
      z.node.setScale(k, k, k);
      z.node.setPosition(0.15 + z.age * 0.12, 1.15 * SCALE + z.age * 0.45, -0.6 * SCALE);
      z.node.setWorldRotation(cam);
      const l = z.node.getComponentInChildren(Label);
      if (l) {
        const a = Math.max(0, Math.round(255 * (1 - z.age / 1.6)));
        l.color = new Color(COL.snore.r, COL.snore.g, COL.snore.b, a);
        l.outlineColor = new Color(COL.snoreEdge.r, COL.snoreEdge.g, COL.snoreEdge.b, a);
      }
    }
    while (this.zs.length && this.zs[0].age >= 1.6) this.zs.shift()!.node.destroy();
  }

  /** 撞醒了：帽子往上一弹飞掉，Z 散掉 */
  private wake(): void {
    for (const z of this.zs) z.node.destroy();
    this.zs = [];
    const cap = this.cap;
    this.cap = null;
    if (!cap) return;
    const p = cap.position.clone();
    tween(cap)
      .to(0.18, { position: new Vec3(p.x, p.y + 0.5, p.z + 0.2), scale: new Vec3(1.2, 1.2, 1.2) }, { easing: 'quadOut' })
      .to(0.3, { position: new Vec3(p.x + 0.4, p.y + 0.2, p.z + 0.5), scale: new Vec3(0.01, 0.01, 0.01) }, { easing: 'quadIn' })
      .call(() => cap.destroy())
      .start();
  }

  private showTime(n: number): void {
    if (!this.digit || !this.plate) return;
    this.digit.string = String(Math.max(0, n));
    this.digit.color = n <= 10 ? COL.danger : COL.ink;
    const k = DIGIT.scale * (n >= 100 ? 0.72 : 1);
    this.plate.setScale(k, k, k);
  }

  private setTimer(n: number, was: number): void {
    if (n <= 0) {
      const b = this.badge;
      this.badge = null;
      this.digit = null;
      this.plate = null;
      if (b) tween(b).to(0.12, { scale: new Vec3(0.01, 0.01, 0.01) }).call(() => b.destroy()).start();
      return;
    }
    if (!this.badge) {
      this.buildTimer();
      const b = this.badge!;
      b.setScale(0.01, 0.01, 0.01);
      tween(b).to(0.3, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
      return;
    }
    this.showTime(n);
    // 最后 10 秒每秒跳一下
    if (n < was && n <= 10) {
      const b = this.badge;
      Tween.stopAllByTarget(b);
      b.setScale(1, 1, 1);
      tween(b)
        .to(0.06, { scale: new Vec3(1.18, 1.18, 1.18) })
        .to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
        .start();
    }
  }

  private setBomb(n: number, was: number): void {
    if (n <= 0) {
      // 炸没了：炸弹缩没（爆炸的烟和火由 World3D 放）
      const b = this.badge;
      this.badge = null;
      this.digit = null;
      this.spark = null;
      if (b) tween(b).to(0.12, { scale: new Vec3(0.01, 0.01, 0.01) }).call(() => b.destroy()).start();
      return;
    }
    if (!this.badge) {
      // 复活：炸弹重新长出来
      this.buildBomb();
      const b = this.badge!;
      b.setScale(0.01, 0.01, 0.01);
      tween(b).to(0.3, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
      return;
    }
    if (this.digit) {
      this.digit.string = String(n);
      this.digit.color = n <= 1 ? COL.danger : COL.ink;
    }
    if (n < was) {
      // 挨撞：抖一下
      const b = this.badge;
      Tween.stopAllByTarget(b);
      b.setScale(1, 1, 1);
      tween(b)
        .to(0.06, { scale: new Vec3(1.3, 1.3, 1.3) })
        .to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
        .start();
    }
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

const PEN = {
  wood: new Color(196, 140, 84, 255),
  woodDark: new Color(150, 100, 58, 255),
  hedge: new Color(86, 150, 60, 255),
  sign: new Color(255, 240, 206, 255),
};

/**
 * 拴在木桩上的牛（docs/01「拴在木桩上的牛」）：牛屁股后面地上一根木桩（模型 stake），一根有弹性的绳子从桩顶连到牛身子；
 * 牛往前冲、撞上被拉回来时绳子跟着拉长、变细。牛走出场地时绳子崩断，木桩缩回地里。
 * 绳子连到牛身子中间（不连屁股）：翻转掉了头也不会横穿过牛背
 */
export class Tether {
  private stake: Node;
  private tie: Node | null = null;
  private rope: Node;
  private done = false;
  private a = new Vec3();
  private b = new Vec3();
  private q = new Quat();

  constructor(
    kit: GearKit,
    private parent: Node,
    private cow: Node,
    at: Vec3,
  ) {
    const stake = new Node('stake');
    parent.addChild(stake);
    stake.setPosition(at);
    const m = kit.models.get('stake');
    if (m) {
      const n = instantiate(m);
      n.setScale(SCALE, SCALE, SCALE);
      stake.addChild(n);
      this.tie = findDeep(n, 'tie');
    } else {
      kit.part(stake, 'post', kit.cyl(), COL.stake, new Vec3(0, 0.19, 0), new Vec3(0.2, 0.38, 0.2));
      this.tie = kit.part(stake, 'cap', kit.sphere(), COL.stake, new Vec3(0, 0.38, 0), new Vec3(0.22, 0.12, 0.22));
    }
    kit.layer(stake, true);
    this.stake = stake;
    this.rope = kit.part(parent, 'leash', kit.cyl(), COL.leash, at.clone(), new Vec3(0.06, 0.01, 0.06), false);
    kit.layer(this.rope, false);
    this.tick();
  }

  /** 每帧：绳子从桩顶连到牛身子，拉得越长越细 */
  tick(): void {
    if (this.done || !this.cow.isValid) return;
    this.parent.inverseTransformPoint(this.a, (this.tie ?? this.stake).worldPosition);
    Vec3.transformMat4(this.b, TETHER_AT, this.cow.worldMatrix);
    this.parent.inverseTransformPoint(this.b, this.b);
    const d = Vec3.subtract(new Vec3(), this.b, this.a);
    const len = Math.max(0.01, d.length());
    this.rope.setPosition((this.a.x + this.b.x) / 2, (this.a.y + this.b.y) / 2, (this.a.z + this.b.z) / 2);
    Quat.rotationTo(this.q, Vec3.UNIT_Y, d.multiplyScalar(1 / len));
    this.rope.setRotation(this.q);
    const r = 0.065 * Math.min(1, Math.sqrt(0.9 / len));
    this.rope.setScale(r, len, r);
  }

  /** 牛走了：绳子崩断缩没，木桩缩回地里 */
  snap(): void {
    if (this.done) return;
    this.done = true;
    const rope = this.rope;
    const s = rope.scale.clone();
    tween(rope)
      .to(0.18, { scale: new Vec3(s.x * 1.6, s.y * 0.2, s.z * 1.6) }, { easing: 'quadOut' })
      .to(0.12, { scale: new Vec3(0.01, 0.01, 0.01) })
      .call(() => rope.destroy())
      .start();
    const stake = this.stake;
    const p = stake.position.clone();
    tween(stake)
      .delay(0.35)
      .to(0.35, { position: new Vec3(p.x, -0.5, p.z), scale: new Vec3(0.6, 0.6, 0.6) }, { easing: 'quadIn' })
      .call(() => stake.destroy())
      .start();
  }
}

/** 绳子拴在牛身上的点（牛节点自己的坐标：身子中间、背的高度） */
const TETHER_AT = new Vec3(0, 0.42, 0.1);

/** 笼子（围栏）：5×5 一圈矮栏杆，前边挂一块牌子写着还差几只；到 0 四边往外倒下、整个消失（模型 pen_wood / pen_hedge） */
export class Pen {
  private root: Node;
  private plate: Node | null = null;
  private digit: Label | null = null;
  private sides: Node[] = [];

  constructor(
    kit: GearKit,
    parent: Node,
    private c: Cage,
  ) {
    const root = new Node('pen');
    parent.addChild(root);
    root.setPosition(c.x + c.w / 2, 0, c.y + c.h / 2);
    this.root = root;
    const p = kit.models.get(c.look === 1 ? 'pen_hedge' : 'pen_wood');
    let sign: Vec3;
    if (p) {
      const m = instantiate(p);
      root.addChild(m);
      for (const name of ['side_n', 'side_e', 'side_s', 'side_w']) {
        const n = findDeep(m, name);
        if (n) this.sides.push(n);
      }
      const sn = findDeep(m, 'sign');
      sign = sn ? root.inverseTransformPoint(new Vec3(), sn.worldPosition) : new Vec3(0, 0.6, c.h / 2);
    } else {
      // 顶替：四角圆柱、四边两道横杆，前边正中一块牌子。和模型一样：每边的局部 X 沿着边、局部 +Z 朝外（绕 X 转 90° 往外倒）
      const col = c.look === 1 ? PEN.hedge : PEN.wood;
      const hw = c.w / 2;
      const hh = c.h / 2;
      const edges: [string, Vec3, number, number][] = [
        ['side_n', new Vec3(0, 0, -hh), 180, c.w],
        ['side_e', new Vec3(hw, 0, 0), 90, c.h],
        ['side_s', new Vec3(0, 0, hh), 0, c.w],
        ['side_w', new Vec3(-hw, 0, 0), -90, c.h],
      ];
      for (const [name, at, yaw, len] of edges) {
        const side = new Node(name);
        root.addChild(side);
        side.setPosition(at);
        side.setRotationFromEuler(0, yaw, 0);
        for (const y of [0.2, 0.42]) kit.part(side, 'rail', kit.box(), col, new Vec3(0, y, 0), new Vec3(len, 0.08, 0.12));
        this.sides.push(side);
      }
      for (const [x, z] of [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) kit.part(root, 'post', kit.cyl(), PEN.woodDark, new Vec3(x, 0.27, z), new Vec3(0.18, 0.54, 0.18));
      kit.part(root, 'sign', kit.box(), PEN.sign, new Vec3(0, 0.62, hh + 0.08), new Vec3(0.8, 0.52, 0.08));
      sign = new Vec3(0, 0.62, hh + 0.08);
    }
    kit.layer(root, true);
    // 数字叠在牌子前面一点，正对相机
    const plate = new Node('penDigit');
    root.addChild(plate);
    plate.addComponent(RenderRoot2D);
    // 牌面朝南仰起（法线约 (0, 0.91, 0.41)），数字沿法线抬一点
    plate.setPosition(sign.x, sign.y + 0.03, sign.z + 0.015);
    plate.setScale(DIGIT.scale * 1.15, DIGIT.scale * 1.15, DIGIT.scale * 1.15);
    this.digit = text(plate, String(c.n), DIGIT.size, { color: COL.ink, outline: null, shadow: false });
    setLayerDeep(plate, Layers.Enum.DEFAULT);
    this.plate = plate;
  }

  face(cam: Quat): void {
    if (this.plate) this.plate.setWorldRotation(cam);
  }

  set(n: number): void {
    if (this.digit) this.digit.string = String(Math.max(0, n));
    if (n > 0) {
      const p = this.plate!;
      Tween.stopAllByTarget(p);
      const k = DIGIT.scale * 1.15;
      p.setScale(k, k, k);
      tween(p)
        .to(0.08, { scale: new Vec3(k * 1.3, k * 1.3, k * 1.3) })
        .to(0.16, { scale: new Vec3(k, k, k) }, { easing: 'backOut' })
        .start();
      return;
    }
    this.open();
  }

  /** 开笼：数字收掉，四边各绕自己的 X 轴往外倒下（牌子跟着南边一起倒），再缩没 */
  private open(): void {
    this.plate?.destroy();
    this.plate = null;
    this.digit = null;
    this.sides.forEach((side, k) => {
      const from = side.rotation.clone();
      const to = new Quat();
      Quat.rotateX(to, from, Math.PI / 2);
      const q = new Quat();
      const fall = { t: 0 };
      tween(fall)
        .delay(k * 0.05)
        .to(0.28, { t: 1 }, { easing: 'quadIn', onUpdate: () => side.isValid && side.setRotation(Quat.slerp(q, from, to, fall.t)) })
        .call(() => {
          if (side.isValid) tween(side).to(0.25, { scale: new Vec3(0.01, 0.01, 0.01) }).start();
        })
        .start();
    });
    const r = this.root;
    tween(r)
      .delay(0.75)
      .call(() => r.destroy())
      .start();
  }

  /** 牌子在世界里的位置（引导手指指这里） */
  centre(): Vec3 {
    return new Vec3(this.c.x + this.c.w / 2, 0.4, this.c.y + this.c.h / 2);
  }
}

function findDeep(n: Node, name: string): Node | null {
  if (n.name === name) return n;
  for (const c of n.children) {
    const f = findDeep(c, name);
    if (f) return f;
  }
  return null;
}

/** 拴在一起的绳子挂在背上的点：贴着背脊上面（背脊约高 0.74），从上往下看绳子搭在两只的背上，不埋进身子只在缝里露一点（真机上原来只看得见一小截） */
const LASSO_AT = new Vec3(0, 0.8, 0.14);

/**
 * 拴在一起的两只牛（docs/01「拴在一起的牛」）：两只背上各一个点，中间一根粗绳子、正中一个绳结。
 * 两只一起走、一起停；一只被道具拿走、或者两只一起出场时绳子崩断
 */
export class Lasso {
  private rope: Node;
  private knot: Node;
  private done = false;
  private a = new Vec3();
  private b = new Vec3();
  private q = new Quat();

  constructor(
    kit: GearKit,
    private parent: Node,
    private one: Node,
    private two: Node,
  ) {
    this.rope = kit.part(parent, 'lasso', kit.cyl(), COL.lasso, new Vec3(), new Vec3(0.11, 0.01, 0.11), false);
    this.knot = kit.part(parent, 'knot', kit.sphere(), COL.lassoKnot, new Vec3(), new Vec3(0.22, 0.16, 0.22), false);
    kit.layer(this.rope, false);
    kit.layer(this.knot, false);
    this.tick();
  }

  /** 每帧：绳子从一只背上连到另一只背上 */
  tick(): void {
    if (this.done || !this.one.isValid || !this.two.isValid) return;
    Vec3.transformMat4(this.a, LASSO_AT, this.one.worldMatrix);
    this.parent.inverseTransformPoint(this.a, this.a);
    Vec3.transformMat4(this.b, LASSO_AT, this.two.worldMatrix);
    this.parent.inverseTransformPoint(this.b, this.b);
    const d = Vec3.subtract(new Vec3(), this.b, this.a);
    const len = Math.max(0.01, d.length());
    const mid = new Vec3((this.a.x + this.b.x) / 2, (this.a.y + this.b.y) / 2 + 0.03, (this.a.z + this.b.z) / 2);
    this.rope.setPosition(mid);
    Quat.rotationTo(this.q, Vec3.UNIT_Y, d.multiplyScalar(1 / len));
    this.rope.setRotation(this.q);
    this.rope.setScale(0.11, len, 0.11);
    this.knot.setPosition(mid);
  }

  /** 绳子崩断：两截缩没 */
  snap(): void {
    if (this.done) return;
    this.done = true;
    for (const n of [this.rope, this.knot]) {
      const s = n.scale.clone();
      tween(n)
        .to(0.16, { scale: new Vec3(s.x * 1.5, s.y * 0.25, s.z * 1.5) }, { easing: 'quadOut' })
        .to(0.12, { scale: new Vec3(0.01, 0.01, 0.01) })
        .call(() => n.destroy())
        .start();
    }
  }
}

/**
 * 拖拉机（docs/01「拖拉机」）：沿路线一格一格开（规则见 core/herd/rules.ts 的 Mover）。车头朝着开的方向，拐弯时边开边转，
 * 轮子跟着转，排气管冒一小团烟。模型 tractor（车头朝 -Z、原点在占地中心地面），没有就用几块方块顶上
 */
export class Tractor {
  readonly node: Node;
  private wheels: Node[] = [];
  private pipe: Node | null = null;

  constructor(
    private kit: GearKit,
    parent: Node,
    private cells: number[],
    private w: number,
    at: number,
  ) {
    const n = new Node('tractor');
    parent.addChild(n);
    this.node = n;
    const m = kit.models.get('tractor');
    if (m) {
      const body = instantiate(m);
      body.setScale(TRACTOR_SCALE, TRACTOR_SCALE, TRACTOR_SCALE);
      n.addChild(body);
      for (const name of ['wheel_rear_l', 'wheel_rear_r', 'wheel_front_l', 'wheel_front_r']) {
        const wh = findDeep(body, name);
        if (wh) this.wheels.push(wh);
      }
      this.pipe = findDeep(body, 'exhaust');
    } else {
      kit.part(n, 'body', kit.box(), COL.tractor, new Vec3(0, 0.3, 0), new Vec3(0.5, 0.36, 0.86));
      kit.part(n, 'cab', kit.box(), COL.tractorDark, new Vec3(0, 0.56, 0.18), new Vec3(0.42, 0.24, 0.34));
    }
    kit.layer(n, true);
    n.setPosition(this.spot(at));
    const next = cells[at + 1] ?? cells[at - 1];
    if (next !== undefined) n.setRotationFromEuler(0, this.yaw(cells[at], next) + (cells[at + 1] === undefined ? 180 : 0), 0);
  }

  private spot(at: number): Vec3 {
    const c = this.cells[at];
    return new Vec3((c % this.w) + 0.5, 0, Math.floor(c / this.w) + 0.5);
  }

  /** 从格子 a 开到格子 b 车头朝哪（绕 Y 的角度，车头朝 -Z 时是 0） */
  private yaw(a: number, b: number): number {
    const dx = (b % this.w) - (a % this.w);
    const dz = Math.floor(b / this.w) - Math.floor(a / this.w);
    return (Math.atan2(-dx, -dz) * 180) / Math.PI;
  }

  /** 开到路线上第 at 格，sec 秒开到 */
  drive(at: number, sec: number): void {
    const n = this.node;
    const from = n.position.clone();
    const to = this.spot(at);
    const fromCell = Math.round(from.z - 0.5) * this.w + Math.round(from.x - 0.5);
    const want = new Quat();
    Quat.fromEuler(want, 0, this.yaw(fromCell, this.cells[at]), 0);
    Tween.stopAllByTarget(n);
    tween(n).to(Math.min(0.2, sec * 0.4), { rotation: want }, { easing: 'quadOut' }).start();
    tween(n).to(sec, { position: to }, { easing: 'quadInOut' }).start();
    for (const wh of this.wheels) {
      const r = wh.eulerAngles.clone();
      tween(wh).by(sec, { eulerAngles: new Vec3(-360, 0, 0) }).call(() => wh.setRotationFromEuler(r.x, r.y, r.z)).start();
    }
    this.puff();
  }

  /** 排气管冒一小团灰烟，往上飘、变大、散掉 */
  private puff(): void {
    const at = this.pipe ? this.node.parent!.inverseTransformPoint(new Vec3(), this.pipe.worldPosition) : this.node.position.clone().add3f(0, 0.7, 0);
    for (let k = 0; k < 2; k++) {
      const p = this.kit.part(this.node.parent!, 'smoke', this.kit.sphere(), COL.smoke, at.clone(), new Vec3(0.1, 0.1, 0.1), false);
      this.kit.layer(p, false);
      tween(p)
        .delay(k * 0.12)
        .to(0.6, { position: at.clone().add3f(0.05 * (k ? 1 : -1), 0.55, 0), scale: new Vec3(0.3, 0.3, 0.3) }, { easing: 'quadOut' })
        .to(0.2, { scale: new Vec3(0.01, 0.01, 0.01) })
        .call(() => p.destroy())
        .start();
    }
  }
}
