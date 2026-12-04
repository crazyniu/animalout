// 充值页（docs/09、docs/10 第 5.3 节）：最上面「去广告」大卡（没买过才有），中间礼包大卡（金币 + 道具），下面两列金币包，
// 最下面「恢复购买」（苹果审核要求卖买断商品的 App 带这个按钮）。
// 价钱按钮写平台给的当地价钱（App.platform.iapPrice）；商店没查到价钱的商品不摆出来（没在后台建、这个地区不卖、还没查到），
// 不先写 economy.json 的美元默认价——写了点下去也买不成，价钱也可能和当地的对不上。价钱后来才查到就重画（refresh）。
// 只有试玩包里商店还没连上时（storeTest：不真付款）写默认价。
// 付款走平台层（iOS 苹果内购、Android Google Play 结算），发货只有一处：Boot 里 iapStart 的回调（core/meta/iap.ts 的 deliver）。
import { Node, Sprite } from 'cc';
import type { IapProduct } from '../core/meta/iap';
import { App } from '../services/app';
import * as fx from '../ui/fx';
import { tr } from '../ui/i18n';
import { Capsule, at, box, button, fit, fmt, fmtCoins, hex, img, lazyImg, slice, text } from '../ui/kit';
import { noAdsIcon } from '../ui/noAds';
import { buyProduct, canRestorePurchases, coinsFly, onSale, priceOf, restorePurchases, skillIcon } from '../ui/popups';
import { Screen } from '../ui/screen';
import { Scroller } from '../ui/scroll';
import { Page, enterStagger, headBottom, pageHead, ui } from '../ui/shell';

const M = 20;
const G = 16;
const NOADS_H = 210;
const PACK_H = 250;
const COIN_H = 350;
/** 各礼包的底色、里面放东西那块的颜色 */
const PACK_FACE = [
  { face: '#FF8A5C', inset: '#FFE9DC' },
  { face: '#8E6BFF', inset: '#EDE6FF' },
];
/** 金币包：越贵越金 */
const COIN_FACE = ['#FFF6DC', '#FFEDBE', '#FFE195', '#FFD15E'];
/** 彩色底上的白字（COLOR.white 会按所在的面换成深色，这里要真白） */
const PURE = hex('#FFFFFE');

/** 一张染了色的卡 */
function colorCard(parent: Node, w: number, h: number, face: string, name: string): Node {
  const n = slice(parent, 'skin/f_card', w, h, name);
  const sp = (n.getChildByName('skin') ?? n).getComponent(Sprite);
  if (sp) sp.color = hex(face);
  return n;
}

export class StorePage extends Page {
  private coins!: Capsule;
  private list!: Scroller;
  /** 画的时候各商品的价钱（查到的价钱变了、买掉了才重画）；null = 还没画过 */
  private drawn: string | null = null;

  build(root: Node): void {
    const bgH = Math.max(Screen.H, Screen.W * 1.5);
    lazyImg(root, 'bg/home', (bgH * 1024) / 1536, bgH);
    this.coins = pageHead(root, tr('STORE_TITLE'), { coins: true }) as Capsule;
    const top = headBottom(true) - 8;
    const h = top - Screen.foot;
    this.list = new Scroller(root, Screen.innerW, h);
    at(this.list.node, 0, top - h / 2);
  }

  override show(): void {
    this.draw();
    enterStagger(this.list.content.children.slice());
  }

  override refresh(): void {
    this.coins.set(fmtCoins(App.save.data.coins));
    // 价钱后来才查到（进来时商店还没回话）、买掉了只卖一次的：重画（滚动位置留着）
    if (this.drawn !== null && this.drawn !== this.signature()) this.draw();
  }

  /** 现在摆出来卖的几件和它们的价钱（判断要不要重画） */
  private signature(): string {
    return onSale()
      .map((p) => `${p.id}=${priceOf(p)}`)
      .join('|');
  }

  private draw(): void {
    this.drawn = this.signature();
    this.coins.set(fmtCoins(App.save.data.coins));
    const list = this.list.content;
    list.destroyAllChildren();
    const all = onSale();
    const noAds = all.find((p) => p.noAds && App.platform.hasCapability('ads'));
    const packs = all.filter((p) => !p.noAds && p.skills);
    const coins = all.filter((p) => !p.noAds && !p.skills);
    const W = Screen.innerW - M * 2;
    let y = -4;
    if (noAds) {
      at(this.noAdsCard(noAds, W), 0, y - NOADS_H / 2);
      y -= NOADS_H + G;
    }
    y = this.section(tr('STORE_BUNDLES'), y, packs.length);
    packs.forEach((p, i) => {
      at(this.pack(p, W, i), 0, y - PACK_H / 2);
      y -= PACK_H + G;
    });
    y = this.section(tr('STORE_COINPACKS'), y, coins.length);
    const cw = (W - G) / 2;
    coins.forEach((p, i) => at(this.coinPack(p, cw, i), (i % 2 === 0 ? -1 : 1) * (cw + G) * 0.5, y - COIN_H / 2 - Math.floor(i / 2) * (COIN_H + G)));
    y -= Math.ceil(coins.length / 2) * (COIN_H + G);
    if (all.length === 0) {
      const l = text(list, tr('STORE_NONE'), 30);
      at(l.node, 0, y - 120);
      fit(l, W - 20, 30, 18);
      y -= 220;
    }
    if (canRestorePurchases()) {
      const b = button(list, { color: 'blue', w: 420, h: 88, label: tr('STORE_RESTORE'), fontSize: 32, onTap: () => void restorePurchases() });
      at(b.node, 0, y - 56);
      y -= 112;
    }
    this.list.setContentHeight(-y + 12);
  }

  private section(title: string, y: number, n: number): number {
    if (n === 0) return y;
    const l = text(this.list.content, title, 38);
    at(l.node, 0, y - 30);
    return y - 62;
  }

  /** 去广告：左边图标，中间名字和一句说明，右边价钱 */
  private noAdsCard(p: IapProduct, w: number): Node {
    const n = colorCard(this.list.content, w, NOADS_H, '#2F8CF0', `store_${p.id}`);
    at(noAdsIcon(n, 112), -w / 2 + 84, 0);
    const room = w - 168 - 216;
    const x = -w / 2 + 160;
    const name = text(n, tr('NOADS_TITLE'), 40, { align: 'left', color: PURE, outline: null, shadow: false });
    at(name.node, x, 38);
    fit(name, room, 40, 22);
    // 一句话分两行写（NOADS_LINE1 / 2），放不下缩字
    ['NOADS_LINE1', 'NOADS_LINE2'].forEach((key, i) => {
      const l = text(n, tr(key), 26, { align: 'left', color: PURE, outline: null, shadow: false });
      at(l.node, x, -14 - i * 38);
      fit(l, room, 26, 14);
    });
    this.price(n, p, w / 2 - 110, 0, 180, 104);
    return n;
  }

  /** 礼包：彩色的底，左边浅色的一块里排着金币和道具各多少，右边价钱 */
  private pack(p: IapProduct, w: number, i: number): Node {
    const c = PACK_FACE[i % PACK_FACE.length];
    const n = colorCard(this.list.content, w, PACK_H, c.face, `store_${p.id}`);
    const iw = w - 236;
    const inset = colorCard(n, iw, PACK_H - 40, c.inset, 'inset');
    at(inset, -w / 2 + 20 + iw / 2, 0);
    const skills = Object.entries(p.skills ?? {});
    const cells: [string, string, number][] = [...(p.coins ? [['icon/coin', fmt(p.coins), 104] as [string, string, number]] : []), ...skills.map(([id, k]): [string, string, number] => [skillIcon(id), `×${k}`, 88])];
    const step = Math.min(128, (iw - 20) / cells.length);
    cells.forEach(([icon, num, s], k) => {
      const x = (k - (cells.length - 1) / 2) * step;
      at(img(inset, icon, Math.min(s, step - 8), Math.min(s, step - 8), 'icon'), x, 22);
      at(text(inset, num, 34).node, x, -62);
    });
    this.tag(n, p, w, PACK_H);
    this.price(n, p, w / 2 - 110, 0, 180, 104);
    return n;
  }

  /** 金币包：上面一堆金币、中间多少、下面价钱 */
  private coinPack(p: IapProduct, w: number, i: number): Node {
    const n = colorCard(this.list.content, w, COIN_H, COIN_FACE[Math.min(i, COIN_FACE.length - 1)], `store_${p.id}`);
    const glow = img(n, 'kit/fx_glow', 250, 250, 'glow');
    (glow.getComponent(Sprite) as Sprite).color = hex('#FFD34D');
    at(glow, 0, 76);
    // 越贵堆得越高：一层一层往上摞
    const pile = box('pile', n);
    at(pile, 0, 72);
    const rows = [[2], [3], [3, 2], [4, 3, 2]][Math.min(i, 3)];
    const s = 72;
    rows.forEach((k, r) => {
      for (let c = 0; c < k; c++) at(img(pile, 'icon/coin', s, s, 'coin'), (c - (k - 1) / 2) * 52, r * 40 - (rows.length - 1) * 20);
    });
    const l = text(n, fmt(p.coins ?? 0), 46, { color: hex('#8A4B00') });
    at(l.node, 0, -42);
    fit(l, w - 40, 46, 28);
    this.tag(n, p, w, COIN_H);
    this.price(n, p, 0, -COIN_H / 2 + 62, w - 60, 86);
    return n;
  }

  /** 角标：热卖、最划算（左上角一块小牌） */
  private tag(n: Node, p: IapProduct, w: number, h: number): void {
    if (!p.tag) return;
    const t = colorCard(n, 156, 46, p.tag === 'hot' ? '#F0413E' : '#12A150', 'tag');
    const l = text(t, tr(p.tag === 'hot' ? 'STORE_HOT' : 'STORE_BEST'), 26, { color: PURE, outline: null, shadow: false });
    fit(l, 138, 26, 14);
    at(t, -w / 2 + 92, h / 2 - 12);
    fx.breathe(t, 0.05, 1.2);
  }

  private price(n: Node, p: IapProduct, x: number, y: number, w: number, h: number): void {
    const b = button(n, { color: 'green', w, h, label: priceOf(p), fontSize: 36, onTap: () => void this.buy(p, n) });
    at(b.node, x, y);
  }

  private async buy(p: IapProduct, card: Node): Promise<void> {
    const before = App.save.data.coins;
    const from = card.position.clone();
    if (!(await buyProduct(p))) return;
    if (App.save.data.coins > before) coinsFly([from.x, 0]);
    this.draw();
    ui.refresh();
  }
}
