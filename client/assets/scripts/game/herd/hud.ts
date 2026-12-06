// 出圈玩法的界面部件：全部用底座的部件拼（ui/kit.ts，docs/09 的平面风格——纯色圆角块，能按的东西底下一道深色粗边）。
// 用户 2026-12-06：按钮、暂停、弹窗都用底座的样子，不另画一套。这里只放这款游戏独有的几样：顶栏金币条、关号、
// 金币条下面的连击条、底栏的道具键。
import { Color, Label, Node, Sprite, tween, Tween, UITransform, Vec3 } from 'cc';
import * as fx from '../../ui/fx';
import { at, box, button, capsule, Capsule, COINS_SHOWN_MAX, COLOR, fit, hex, img, keyButton, onTap, opacity, plate, resizePlate, sizeOf, text, TextOpts, textWidth, tint } from '../../ui/kit';

/** 顶栏金币条的高 */
export const COIN_H = 60;

/** 金币条：深色半透明的信息条（和底座各页页头的金币条是同一个部件），左边金币、右边白字 */
export function coinBar(parent: Node, s: string, onShop?: () => void): Capsule {
  const c = capsule(parent, 0, COIN_H, 'herd2/coin', s, 32, 'skin/f_hud', String(COINS_SHOWN_MAX));
  if (!onShop) return c;
  // 主页的金币条能点：右头加底座顶栏那个绿色加号（ui/shell.ts 的金币条），整条点了进充值页。条加宽，图标和数字跟着往左挪
  const PLUS = 46;
  const { w, h } = sizeOf(c.node);
  resizePlate(c.node, w + PLUS, h);
  for (const n of [c.icon, c.label.node]) if (n) n.setPosition(n.position.x - PLUS / 2, n.position.y, 0);
  at(keyButton(c.node, 'green', 'kit/ic_plus', 48, null, 0.5), (w + PLUS) / 2 - 30, 0);
  onTap(c.node, onShop);
  return c;
}

/** 顶栏中间的关号：白字、深绿描边，直接压在场景上；太长（别的语言）缩到 maxW */
export function levelLabel(parent: Node, s: string, maxW: number): Label {
  const l = text(parent, s, 46, { outline: hex('#27461A'), sharp: 2 });
  fit(l, maxW / l.node.scale.x, 92, 44);
  return l;
}

/**
 * 一条按字宽撑开的圆头条（提示、引导的话、小牌子）：skin 是底座的条（深色 f_hud、白色 f_dock…），高 h、最宽 maxW，
 * 字放不下才缩
 */
export function textPill(parent: Node, skin: string, msg: string, size: number, h: number, maxW: number, minW = 0, o: TextOpts = {}): Node {
  const n = plate(parent, skin, Math.max(minW, h * 2), h, 'pill');
  const l = text(n, msg, size, o);
  fit(l, maxW - h * 0.9, size, 20);
  resizePlate(n, Math.min(maxW, Math.max(minW, Math.round(textWidth(l) + h * 0.9))), h);
  at(l.node, 0, 1);
  return n;
}

// ---------------------------------------------------------------- 道具键

export const PROP_W = 214;
export const PROP_H = 132;

export interface PropKey {
  node: Node;
  /** 写数量；0 = 换成绿色加号（点了去买） */
  set(count: number): void;
}

/**
 * 底栏的道具键：底座的蓝色平面按钮（底下一道深色粗边），上面道具图、下面名字；右上角红色数量牌，用完了换成绿色加号。
 * 道具图按高度给、宽度跟着比例（图是横的，硬塞成方的会压扁）
 */
export function propKey(parent: Node, icon: string, name: string, onTap: () => void): PropKey {
  const w = PROP_W;
  const h = PROP_H;
  const b = button(parent, { color: 'blue', w, h, onTap });
  // 内容放进按钮的 row 里：按下时跟着一起下沉
  const row = b.node.getChildByName('row') as Node;
  const ic = img(row, icon, undefined, 62, 'icon');
  const t = ic.getComponent(UITransform) as UITransform;
  if (t.width > w - 70) {
    const k = (w - 70) / t.width;
    ic.setScale(k, k, 1);
  }
  at(ic, 0, 15);
  const l = text(row, name, 24);
  fit(l, w - 28, 24, 16);
  at(l.node, 0, -37);
  const badge = plate(b.node, 'skin/j_btn_red', 48, 44, 'badge');
  at(badge, w / 2 - 14, h / 2 - 8);
  const count = text(badge, '', 26);
  at(count.node, 0, 3);
  const plus = keyButton(b.node, 'green', 'kit/ic_plus', 46, null, 0.56);
  at(plus, w / 2 - 14, h / 2 - 8);
  return {
    node: b.node,
    set(n: number) {
      badge.active = n > 0;
      plus.active = n <= 0;
      count.string = String(Math.min(n, 99));
      const bw = Math.max(48, Math.round(textWidth(count) + 24));
      resizePlate(badge, bw, 44);
      at(badge, w / 2 - bw / 2 + 10, h / 2 - 8);
    },
  };
}

// ---------------------------------------------------------------- 连击条

export const CHIP_W = 236;
export const CHIP_H = 68;
const CHIP_PAD = 22;
const PIP_GAP = 6;
const PIP_OFF = new Color(255, 255, 255, 56);
const PIP_ON = new Color(255, 205, 58, 255);
const PIP_FLASH = new Color(255, 250, 215, 255);

/**
 * 连击条：挂在左上角金币条的正下方（顶栏里，不压场地），让人一眼看懂「连得多 → 多给金币」：
 * 上一行左边「COMBO ×N」，右边「+几个金币」是下一次奖励；中间一排小格是离下一次奖励还差几只，放走一只亮一格，
 * 亮满了格子一闪、金币从这里飞进上面的金币条；最下面一道细线是连击还剩多少时间。
 * 出来时从金币条底下滑下来，断了缩回金币条里
 */
export class ComboChip {
  readonly node: Node;
  private coin: Node;
  private body: Node;
  private count: Label;
  private reward: Label;
  private pips: Node[] = [];
  private timer: Node;
  private shown = false;
  /** 现在亮几格、下一次奖励给几个 */
  private lit = 0;
  private next = 0;

  /**
   * (x, y) 是连击条的中心，homeY 是它缩回去的地方（金币条的中心）；every 是每连够几只给一次奖励（那一排有几格）
   */
  constructor(parent: Node, private x: number, private y: number, private homeY: number, every: number, private word: string) {
    this.node = box('combo', parent);
    at(this.node, x, homeY);
    this.body = plate(this.node, 'skin/f_hud', CHIP_W, CHIP_H, 'body');
    const left = -CHIP_W / 2 + CHIP_PAD;
    const right = CHIP_W / 2 - CHIP_PAD;
    this.count = text(this.body, `${word} ×2`, 26, { align: 'left' });
    at(this.count.node, left, 14);
    this.coin = img(this.body, 'herd2/coin', 30, 30, 'coin');
    at(this.coin, right - 13, 14);
    this.reward = text(this.body, '+0', 26, { align: 'right', color: COLOR.yellow });
    at(this.reward.node, right - 32, 14);
    const n = Math.max(1, Math.min(10, Math.floor(every)));
    const room = right - left;
    const pw = (room - PIP_GAP * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const p = tint(this.body, pw, 9, PIP_OFF, 'pip');
      at(p, left + pw / 2 + i * (pw + PIP_GAP), -11);
      this.pips.push(p);
    }
    this.timer = tint(this.body, room, 4, new Color(255, 255, 255, 150), 'timer');
    (this.timer.getComponent(UITransform) as UITransform).setAnchorPoint(0, 0.5);
    at(this.timer, left, -24);
    opacity(this.node).opacity = 0;
    this.node.active = false;
  }

  /** 连到第 n 只：lit = 那一排亮几格，next = 下一次奖励给几个金币。还没出来就从金币条底下滑出来 */
  set(n: number, lit: number, next: number): void {
    this.count.string = `${this.word} ×${n}`;
    // 右边要留给「+N」和金币，连击数位数多了放不下就缩一点
    fit(this.count, CHIP_W - CHIP_PAD * 2 - 96, 26, 18);
    this.lit = lit;
    this.next = next;
    this.paint();
    if (lit > 0 && lit <= this.pips.length) fx.punch(this.pips[lit - 1], 1.5, 0.16);
    this.time(1);
    if (!this.shown) this.show();
    else fx.punch(this.body, 1.06, 0.12);
  }

  /** 按现在的数画：亮几格、「+N」写几 */
  private paint(): void {
    this.reward.string = `+${this.next}`;
    this.pips.forEach((p, i) => ((p.getComponent(Sprite) as Sprite).color = i < this.lit ? PIP_ON : PIP_OFF));
  }

  /** 剩余时间（0–1）：最下面那道线从右往左缩 */
  time(k: number): void {
    this.timer.setScale(Math.max(0, Math.min(1, k)), 1, 1);
  }

  /**
   * 到了一档奖励（先 set 成格子全亮、「+N」是这一档给的数）：格子一闪，「+N」跳一下；闪完格子清空，「+N」换成下一档 next。
   * 闪的这一小会儿里又放走了牛，闪完按最新的画。金币怎么飞由调用方做（要飞进它的金币条，从 coinSpot 出发）
   */
  pay(next: number): void {
    for (const p of this.pips) {
      (p.getComponent(Sprite) as Sprite).color = PIP_FLASH;
      fx.punch(p, 1.5, 0.2);
    }
    fx.punch(this.reward.node, 1.5, 0.24);
    this.lit = 0;
    this.next = next;
    fx.delay(this.node, 0.32, () => {
      this.paint();
      fx.punch(this.reward.node, 1.3, 0.2);
    });
  }

  /** 连击条落定以后，「+N」旁边那枚金币在哪（父节点坐标）：奖励的金币从这里飞出去 */
  coinSpot(): Vec3 {
    return new Vec3(this.x + this.coin.position.x, this.y + this.coin.position.y, 0);
  }

  get visible(): boolean {
    return this.shown;
  }

  /** 从金币条底下滑出来 */
  private show(): void {
    this.shown = true;
    this.node.active = true;
    Tween.stopAllByTarget(this.node);
    const op = opacity(this.node);
    Tween.stopAllByTarget(op);
    this.node.setPosition(this.x, this.homeY, 0);
    this.node.setScale(0.7, 0.4, 1);
    tween(this.node).to(0.24, { position: new Vec3(this.x, this.y, 0), scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
    tween(op).to(0.12, { opacity: 255 }).start();
  }

  /** 连击断了：缩回金币条里 */
  hide(): void {
    if (!this.shown) return;
    this.shown = false;
    Tween.stopAllByTarget(this.node);
    const op = opacity(this.node);
    Tween.stopAllByTarget(op);
    tween(this.node)
      .to(0.22, { position: new Vec3(this.x, this.homeY, 0), scale: new Vec3(0.7, 0.4, 1) }, { easing: 'quadIn' })
      .call(() => (this.node.active = false))
      .start();
    tween(op).delay(0.08).to(0.14, { opacity: 0 }).start();
  }
}
