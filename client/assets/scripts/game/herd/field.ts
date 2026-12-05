// 出圈玩法的场地：草地、外圈环道、牛棚和牛。只管画、点、按事件播动画；规则在 core/herd/rules.ts。
// 逻辑一点就结算完了，这里的动画各播各的，不挡下一次点击。
import { Graphics, Node, Tween, Vec3, tween } from 'cc';
import { Dir, DX, DY, GameEvent, HerdLevel, SIZES } from '../../core/herd/rules';
import * as fx from '../../ui/fx';
import { at, box, img, onTap, opacity, setImg } from '../../ui/kit';
import { C, drawCow, drawStar, fillRound, gfx } from './draw';

/** 环道多宽 */
const ROAD = 58;
/** 一格最大多大（小关不放得太大） */
const CELL_MAX = 92;
/** 牛的图比它占的格子大出多少格（tools/art/herd_art.py 的 OVER - 1） */
const OVER = 0.12;
/** 有图的花色（普通牛）；别的体型、花色先用代码画 */
const SKINS_WITH_ART = 3;
const VIEW = ['up', 'left', 'down', 'left'] as const;

/** 这只牛朝 dir 时用哪张图；没有图返回 null */
function frameOf(kind: number, skin: number, dir: Dir): string | null {
  if (kind === 1) return `herd/calf_${VIEW[dir]}`;
  if (kind === 0 && skin < SKINS_WITH_ART) return `herd/cow_${skin}_${VIEW[dir]}`;
  return null;
}

interface View {
  /** 管位置和朝向 */
  node: Node;
  /** 管点击（按下会缩一下） */
  hit: Node;
  /** 撞到时压扁一下、冒出来时放大的那一层 */
  art: Node;
  /** 画出来的牛：有图的是图（每个朝向一张，朝右是朝左的镜像），没图的是代码画的（转方向） */
  pic: Node;
  skin: number;
  x: number;
  y: number;
  w: number;
  h: number;
  dir: Dir;
  kind: number;
  gone: boolean;
  /** 正在走的动画有几段没播完 */
  moving: number;
  /** 撞晕了头上转的那圈星星 */
  dizzy: Node | null;
}

export interface FieldOpts {
  /** 场地（含环道）能用的范围，中心在 (0, cy) */
  cy: number;
  maxW: number;
  maxH: number;
  /** 跑的速度（格 / 秒）、小牛每跳一格多少秒 */
  cellsPerSec: number;
  hopSec: number;
  onTap: (i: number) => void;
  /** 一只走进牛棚了 */
  onHome: (i: number) => void;
  /** 撞上的那一下（响一声） */
  onBump: () => void;
}

export class Field {
  readonly node: Node;
  readonly cell: number;
  private fw: number;
  private fh: number;
  private views: View[] = [];
  private units: Node;
  private walkers: Node;
  private fxLayer: Node;
  private barn: Node;
  /** 跑的速度（设计单位 / 秒） */
  private speed: number;

  constructor(parent: Node, private lv: HerdLevel, private o: FieldOpts) {
    this.node = box('field', parent);
    at(this.node, 0, o.cy);
    this.cell = Math.min(CELL_MAX, (o.maxW - ROAD * 2) / lv.w, (o.maxH - ROAD * 2) / lv.h);
    this.speed = this.cell * o.cellsPerSec;
    this.fw = this.cell * lv.w;
    this.fh = this.cell * lv.h;
    this.ground();
    this.units = box('units', this.node);
    this.walkers = box('walkers', this.node);
    this.barn = box('barn', this.node);
    const c = this.corner();
    at(this.barn, c.x - 6, c.y + 14);
    img(this.barn, 'herd/barn', ROAD * 2.2, ROAD * 2.2);
    this.fxLayer = box('fx', this.node);
  }

  /** 草地和环道 */
  private ground(): void {
    const g = gfx(this.node, 'ground');
    const w = this.fw;
    const h = this.fh;
    fillRound(g, -w / 2 - ROAD, -h / 2 - ROAD, w + ROAD * 2, h + ROAD * 2, ROAD * 0.8, C.road, C.roadEdge, 5);
    fillRound(g, -w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 14, C.grassEdge);
    fillRound(g, -w / 2, -h / 2, w, h, 10, C.grass);
    // 深浅相间的格子，看得出道
    g.fillColor = C.grassDark;
    for (let y = 0; y < this.lv.h; y++) {
      for (let x = (y % 2 === 0 ? 1 : 0); x < this.lv.w; x += 2) g.rect(-w / 2 + x * this.cell, h / 2 - (y + 1) * this.cell, this.cell, this.cell);
    }
    g.fill();
  }

  /** 环道中线的半宽、半高 */
  private half(): { hx: number; hy: number } {
    return { hx: this.fw / 2 + ROAD / 2, hy: this.fh / 2 + ROAD / 2 };
  }

  /** 牛棚所在的拐角（右上） */
  private corner(): { x: number; y: number } {
    const { hx, hy } = this.half();
    return { x: hx, y: hy };
  }

  private center(v: { x: number; y: number; w: number; h: number }): Vec3 {
    return new Vec3(-this.fw / 2 + (v.x + v.w / 2) * this.cell, this.fh / 2 - (v.y + v.h / 2) * this.cell, 0);
  }

  /** 把全部牛摆出来（intro：一只只冒出来） */
  build(intro: boolean): void {
    this.units.destroyAllChildren();
    this.walkers.destroyAllChildren();
    this.views = this.lv.units.map((u, i) => {
      const node = box(`u${i}`, this.units);
      node.setPosition(this.center(u));
      const hit = box('hit', node, u.w * this.cell, u.h * this.cell);
      const art = box('art', hit);
      const pic = box('pic', art);
      const v: View = { node, hit, art, pic, x: u.x, y: u.y, w: u.w, h: u.h, dir: u.dir, kind: u.kind, skin: u.skin, gone: false, moving: 0, dizzy: null };
      this.face(v, u.dir);
      onTap(hit, () => this.o.onTap(i), { sound: null, press: 0.93 });
      if (intro) fx.popIn(art, 0.05 + ((u.x + u.y) / (this.lv.w + this.lv.h)) * 0.35, 0.25);
      return v;
    });
    this.layer();
  }

  /** 让这只牛看着是朝 dir 的 */
  private face(v: View, dir: Dir): void {
    const [across, along] = SIZES[v.kind];
    const frame = frameOf(v.kind, v.skin, dir);
    if (!frame) {
      if (!v.pic.getComponent(Graphics)) drawCow(v.pic.addComponent(Graphics), across, along, this.cell, v.kind, v.skin);
      v.pic.angle = -90 * dir;
      return;
    }
    const side = dir === 1 || dir === 3;
    const w = ((side ? along : across) + OVER) * this.cell;
    const h = ((side ? across : along) + OVER) * this.cell;
    if (v.pic.children.length === 0) img(v.pic, frame, w, h, 'cow');
    else setImg(v.pic.children[0], frame, w, h);
    v.pic.setScale(dir === 1 ? -1 : 1, 1, 1);
  }

  /** 靠下的画在上面（图略出格，相邻的会叠一点） */
  private layer(): void {
    const order = this.units.children.slice().sort((a, b) => b.position.y - a.position.y);
    order.forEach((n, k) => n.setSiblingIndex(k));
  }

  /** 按事件播动画，返回这批动画播完要多少秒 */
  play(events: GameEvent[]): number {
    let t = 0;
    let end = 0;
    let autos = 0;
    for (const e of events) {
      if (e.type === 'exit') {
        // 小牛自己走的：等前面那只动起来再走，一只接一只
        const wait = e.auto ? t + 0.12 * ++autos : 0;
        end = Math.max(end, this.exit(e.unit, wait, e.path));
        if (!e.auto) t = 0.1;
      } else if (e.type === 'bump') {
        t = this.bump(e.unit, e.steps, e.hit);
        end = Math.max(end, t + 0.2);
      } else if (e.type === 'refuse') {
        this.nudge(e.unit);
      } else if (e.type === 'remove') {
        this.remove(e.unit);
        t = 0.2;
        end = Math.max(end, 0.3);
      } else if (e.type === 'flip') {
        for (const i of e.units) this.flip(i);
        t = 0.3;
        end = Math.max(end, 0.35);
      }
    }
    return end;
  }

  /** 走出场地，上环道，跑回牛棚。返回总时长 */
  private exit(i: number, wait: number, path?: number[]): number {
    const v = this.views[i];
    v.gone = true;
    this.clearDizzy(v);
    v.node.setParent(this.walkers);
    const { hx, hy } = this.half();
    Tween.stopAllByTarget(v.node);
    let tw = tween(v.node).delay(wait);
    let total = wait;
    let at0 = v.node.position.clone();
    if (path) {
      // 小牛：沿着找到的路一格一格跳到最左边一列，再朝左跑出去
      for (let k = 0; k < path.length; k += 2) {
        const dir: Dir = path[k] > v.x ? 1 : path[k] < v.x ? 3 : path[k + 1] > v.y ? 2 : 0;
        v.x = path[k];
        v.y = path[k + 1];
        const p = this.center(v);
        tw = tw
          .call(() => this.face(v, dir))
          .to(this.o.hopSec * 0.5, { position: new Vec3((at0.x + p.x) / 2, (at0.y + p.y) / 2 + this.cell * 0.25, 0) }, { easing: 'quadOut' })
          .to(this.o.hopSec * 0.5, { position: p }, { easing: 'quadIn' });
        total += this.o.hopSec;
        at0 = p;
      }
      v.dir = 3;
      tw = tw.call(() => this.face(v, 3));
    }
    const c = this.center(v);
    // 上环道的那个点
    const out = v.dir === 0 ? new Vec3(c.x, hy, 0) : v.dir === 2 ? new Vec3(c.x, -hy, 0) : v.dir === 1 ? new Vec3(hx, c.y, 0) : new Vec3(-hx, c.y, 0);
    const d1 = Vec3.distance(at0, out);
    const way = this.wayHome(out);
    tw = tw.call(() => this.dust(v)).to(d1 / this.speed, { position: out }, { easing: 'quadIn' });
    total += d1 / this.speed;
    let from = out;
    for (const p of way) {
      const len = Vec3.distance(from, p);
      const dir: Dir = Math.abs(p.x - from.x) > Math.abs(p.y - from.y) ? (p.x > from.x ? 1 : 3) : p.y > from.y ? 0 : 2;
      tw = tw.call(() => this.face(v, dir)).to(len / this.speed, { position: p });
      total += len / this.speed;
      from = p;
    }
    tw.to(0.12, { scale: new Vec3(0.2, 0.2, 1) })
      .call(() => {
        fx.punch(this.barn, 1.08, 0.16);
        this.o.onHome(i);
        v.node.destroy();
      })
      .start();
    return total + 0.12;
  }

  /** 从环道上的一点到牛棚拐角，挑近的那个方向，返回依次经过的拐角 */
  private wayHome(p: Vec3): Vec3[] {
    const { hx, hy } = this.half();
    // 从牛棚拐角（右上）顺时针量的周长位置
    let s: number;
    if (p.x >= hx - 0.5) s = hy - p.y;
    else if (p.y <= -hy + 0.5) s = 2 * hy + (hx - p.x);
    else if (p.x <= -hx + 0.5) s = 2 * hy + 2 * hx + (p.y + hy);
    else s = 4 * hy + 2 * hx + (p.x + hx);
    const total = 4 * hx + 4 * hy;
    const corners: [number, Vec3][] = [
      [2 * hy, new Vec3(hx, -hy, 0)],
      [2 * hy + 2 * hx, new Vec3(-hx, -hy, 0)],
      [4 * hy + 2 * hx, new Vec3(-hx, hy, 0)],
    ];
    const home = new Vec3(hx, hy, 0);
    if (s <= total - s) return [...corners.filter(([cs]) => cs < s).reverse().map(([, v]) => v), home];
    return [...corners.filter(([cs]) => cs > s).map(([, v]) => v), home];
  }

  /** 跑起来脚下扬几团土 */
  private dust(v: View): void {
    const puff = box('puff', v.node);
    tween(puff)
      .repeat(
        6,
        tween(puff)
          .delay(0.07)
          .call(() => {
            if (!v.node.isValid) return;
            const n = gfx(this.fxLayer, 'dust').node;
            const g = n.getComponent(Graphics) as Graphics;
            g.circle(0, 0, this.cell * 0.16);
            g.fillColor = C.cream;
            g.fill();
            n.setPosition(v.node.position);
            const op = opacity(n);
            op.opacity = 170;
            tween(op).to(0.35, { opacity: 0 }).start();
            tween(n)
              .to(0.35, { scale: new Vec3(1.8, 1.8, 1) })
              .call(() => n.destroy())
              .start();
          }),
      )
      .start();
  }

  /** 往前走 steps 格撞上 hit。返回走到撞上要多少秒 */
  private bump(i: number, steps: number, hit: number): number {
    const v = this.views[i];
    v.x += DX[v.dir] * steps;
    v.y += DY[v.dir] * steps;
    const to = this.center(v);
    // 屏幕上 y 朝上，格子 y 朝下
    const fwd = new Vec3(DX[v.dir], -DY[v.dir], 0);
    const dur = Math.max(0.06, (steps * this.cell) / this.speed);
    const lunge = this.cell * 0.14;
    v.moving++;
    Tween.stopAllByTarget(v.node);
    tween(v.node)
      .to(dur, { position: new Vec3(to.x + fwd.x * lunge, to.y + fwd.y * lunge, 0) }, { easing: steps > 0 ? 'quadIn' : 'quadOut' })
      .call(() => {
        fx.squash(v.art, 0.82);
        const along = SIZES[v.kind][1] * this.cell;
        fx.sparkle(this.fxLayer, to.x + (fwd.x * along) / 2, to.y + (fwd.y * along) / 2, 6, this.cell * 0.8, C.coin, this.cell * 0.45);
        this.spin(v, fwd, along);
        const h = this.views[hit];
        // 被撞的那只：歪 10°、反向歪回、回正，共 0.4 秒
        if (h && !h.gone && h.moving === 0) {
          tween(h.art).to(0.1, { angle: 10 }).to(0.2, { angle: -10 }).to(0.1, { angle: 0 }).start();
        }
        this.o.onBump();
      })
      .to(0.12, { position: to }, { easing: 'backOut' })
      .call(() => {
        v.moving--;
        this.layer();
      })
      .start();
    return dur;
  }

  /** 撞晕了：头上一圈小星星转两秒 */
  private spin(v: View, fwd: Vec3, along: number): void {
    this.clearDizzy(v);
    const ring = box('dizzy', v.node);
    // 头那一端的上方；压扁成椭圆，看着是绕着头转
    ring.setPosition(fwd.x * along * 0.3, fwd.y * along * 0.3 + this.cell * 0.28, 0);
    const tilt = box('tilt', ring);
    tilt.setScale(1, 0.5, 1);
    const wheel = box('wheel', tilt);
    const g = wheel.addComponent(Graphics);
    const r = this.cell * 0.4;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      drawStar(g, Math.cos(a) * r, Math.sin(a) * r, this.cell * 0.11, C.coin);
    }
    tween(wheel).by(0.9, { angle: -360 }).repeatForever().start();
    fx.popIn(ring, 0, 0.18, 1);
    const op = opacity(ring);
    tween(op)
      .delay(1.9)
      .to(0.3, { opacity: 0 })
      .call(() => this.clearDizzy(v))
      .start();
    v.dizzy = ring;
  }

  private clearDizzy(v: View): void {
    if (v.dizzy?.isValid) v.dizzy.destroy();
    v.dizzy = null;
  }

  /** 点了小牛：晃一下 */
  private nudge(i: number): void {
    const v = this.views[i];
    if (!v.gone && v.moving === 0) fx.shake(v.art, this.cell * 0.1);
  }

  /** 道具移走：缩没 */
  private remove(i: number): void {
    const v = this.views[i];
    v.gone = true;
    const p = v.node.position;
    fx.sparkle(this.fxLayer, p.x, p.y, 8, this.cell, C.white, this.cell * 0.5);
    Tween.stopAllByTarget(v.node);
    fx.popOut(v.node, 0.18, () => v.node.destroy());
  }

  /** 原地掉头：压成一条线，换成另一头的样子再弹开 */
  private flip(i: number): void {
    const v = this.views[i];
    v.dir = ((v.dir + 2) % 4) as Dir;
    const side = v.dir === 1 || v.dir === 3;
    tween(v.art)
      .to(0.12, { scale: side ? new Vec3(0.05, 1, 1) : new Vec3(1, 0.05, 1) })
      .call(() => this.face(v, v.dir))
      .to(0.16, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
      .start();
  }

  /** 在第 i 只身上套一个提示框，返回它（调用方负责销毁） */
  hint(i: number): Node | null {
    const v = this.views[i];
    if (!v || v.gone) return null;
    const g = gfx(v.hit, 'hint');
    g.roundRect((-v.w * this.cell) / 2, (-v.h * this.cell) / 2, v.w * this.cell, v.h * this.cell, this.cell * 0.3);
    g.strokeColor = C.coin;
    g.lineWidth = 6;
    g.stroke();
    fx.breathe(g.node, 0.08, 0.8);
    return g.node;
  }

  /** 牛棚在场地里的位置（金币从这里飞出去） */
  barnPos(): Vec3 {
    return new Vec3(this.barn.position.x, this.barn.position.y + this.o.cy, 0);
  }
}
