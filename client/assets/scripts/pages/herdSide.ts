// 主页两边的四个入口：签到、免费礼包、集市、装扮（docs/01 第 3.1 节）。规则在 core/herd/home.ts，这里只画弹窗。
// 弹窗、按钮、奖励弹窗、金币不足都是底座的（ui/popup.ts、ui/kit.ts、ui/popups.ts）；标题是直的标题牌，文字一律 tr()。
import { Color, Node, Sprite, tween, UITransform } from 'cc';
import type { HerdConfig } from '../core/herd/config';
import * as Home from '../core/herd/home';
import { takeFreeCoin } from '../core/meta/meta';
import { herdConfig } from '../game/herd/herdPage';
import { mascot3d, refreshMascotWear } from '../game/herd/mascot3d';
import { App } from '../services/app';
import { sfx } from '../services/audio';
import { today } from '../services/clock';
import * as fx from '../ui/fx';
import { tr } from '../ui/i18n';
import { at, box, button, COLOR, fit, fmt, img, keyButton, LIGHT_INK, opacity, onTap, pageTitle, setInk, slice, text, tint } from '../ui/kit';
import { openPopup, popupCount } from '../ui/popup';
import { AdOffer, needCoins, offerAd, PrizeItem, rewardPopup, watchAd } from '../ui/popups';
import { Screen } from '../ui/screen';
import { Page, ui } from '../ui/shell';

export type SideId = Home.SideId;

const PROP_NAME: Record<string, string> = { remove: 'HERD_REMOVE', shuffle: 'HERD_SHUFFLE', flip: 'HERD_FLIP' };

export function wearName(id: string): string {
  return tr(`HERD_WEAR_${id.toUpperCase()}`);
}

export function wearIcon(id: string): string {
  return `herd2/wear_${id}`;
}

/** 还没有的饰品怎么得（装扮格子上、点了提示） */
function howToGet(c: HerdConfig, id: string): string {
  const w = c.home.wears.find((x) => x.id === id);
  if (!w) return '';
  if (w.level !== undefined) return tr('HERD_GET_LEVEL', w.level);
  if (w.price !== undefined) return tr('HERD_GET_MARKET');
  if (w.from === 'signin') return tr('HERD_GET_SIGNIN');
  return '';
}

/** 一份奖励拆成几样：图、数量（格子里一样样排开画） */
function parts(r: Home.Reward): { icon: string; wide: boolean; amount: string }[] {
  const out: { icon: string; wide: boolean; amount: string }[] = [];
  if (r.wear) out.push({ icon: wearIcon(r.wear), wide: false, amount: wearName(r.wear) });
  for (const [id, n] of Object.entries(r.tools ?? {})) out.push({ icon: `herd2/icon_${id}`, wide: true, amount: `×${n}` });
  if (r.coins) out.push({ icon: 'herd2/coin', wide: false, amount: fmt(r.coins) });
  return out;
}

/** 在 parent 里横着排一份奖励：每样一个图、下面写数量。w、h 是能用的地方，y 是图的中线 */
function drawReward(parent: Node, r: Home.Reward, w: number, s: number, y: number): void {
  const list = parts(r);
  const cw = w / Math.max(1, list.length);
  const is = Math.min(s, cw - 12);
  list.forEach((it, i) => {
    const x = (i - (list.length - 1) / 2) * cw;
    const icon = img(parent, it.icon, it.wide ? is : is * 0.9, it.wide ? undefined : is * 0.9, 'icon');
    at(icon, x, y);
    const l = text(parent, it.amount, 26);
    fit(l, cw - 8, 26, 18);
    at(l.node, x, y - is / 2 - 22);
  });
}

/** 发到手的东西 → 奖励弹窗的格子 */
function gotItems(got: Home.Got): PrizeItem[] {
  const out: PrizeItem[] = [];
  for (const id of got.wears) out.push({ icon: wearIcon(id), amount: '×1', name: wearName(id) });
  for (const [id, n] of Object.entries(got.tools)) out.push({ icon: `herd2/icon_${id}`, amount: `×${n}`, name: tr(PROP_NAME[id] ?? id), wide: true });
  if (got.coins) out.push({ icon: 'herd2/coin', amount: fmt(got.coins), name: tr('PRIZE_COINS') });
  return out;
}

/** 入口开没开、红点亮不亮 */
export function sideState(c: HerdConfig, id: SideId): { open: boolean; dot: boolean; at: number } {
  const s = App.save.data;
  const open = Home.isOpen(c, s, id);
  const day = today();
  let dot = false;
  if (open) {
    if (id === 'signin') dot = Home.signinReady(s, day);
    else if (id === 'gift') dot = Home.giftOpened(s, day) < c.home.gift.length;
    else if (id === 'market') dot = !Home.marketSeen(s, day);
    else dot = Home.dressUnseen(s);
  }
  return { open, dot, at: c.home.open[id] };
}

/** 点了主页两边的入口键。changed：存档变了（金币、红点要跟着刷新） */
export async function openSide(id: SideId, changed: () => void): Promise<void> {
  const c = await herdConfig();
  const st = sideState(c, id);
  if (!st.open) {
    ui.toast(tr('H_UNLOCKS_AT', st.at));
    return;
  }
  if (id === 'signin') signinPopup(c, changed);
  else if (id === 'gift') giftPopup(c, changed);
  else if (id === 'market') marketPopup(c, changed);
  else ui.go('dress');
}

/**
 * 回到主页：补发该有的饰品（装扮开放送的牛铃、过关送的），有新饰品先一件件弹「新饰品」，再看今天该不该自动弹签到。
 * 机器人代打、开着别的弹窗、已经不在主页了不弹
 */
export async function arriveHome(changed: () => void): Promise<void> {
  const c = await herdConfig();
  const s = App.save.data;
  if (Home.syncDress(s, c).length > 0) App.save.write();
  changed();
  if (App.flags.autoplay || ui.currentName !== 'home' || popupCount() > 0) return;
  const next = (): void => {
    if (ui.currentName !== 'home' || popupCount() > 0) return;
    const fresh = Home.isOpen(c, s, 'dress') ? Home.untold(s) : [];
    if (fresh.length > 0) {
      Home.markTold(s, fresh[0]);
      App.save.write();
      newWearPopup(fresh[0], changed, next);
      return;
    }
    if (Home.signinAsk(s, c, today())) {
      App.save.write();
      signinPopup(c, changed);
    }
  };
  next();
}

// ---------------------------------------------------------------- 签到

export function signinPopup(c: HerdConfig, changed: () => void): void {
  const s = App.save.data;
  const days = c.home.signin;
  const offer = new AdOffer('rv_signin_double');
  const p = openPopup({ w: 680, h: 650, title: tr('UI_SIGNIN'), onClose: () => offer.end() });
  const day = today();
  const can = Home.signinReady(s, day);
  const idx = Home.signinIndex(s, c, day);
  // 这一轮领过的格子：今天还没签的是 idx 前面的，签过了的连今天这格
  const done = can ? idx : idx + 1;
  days.forEach((d, i) => {
    const big = i === days.length - 1;
    const col = i % 4;
    const row = Math.floor(i / 4);
    const w = big ? 300 : 140;
    const cell = slice(p.body, i === idx && can ? 'kit/cell_gold' : 'kit/row', w, 180, `day${i}`);
    // 上排 4 格；下排 3 格，第 7 天占两格宽（和底座的签到一样）
    at(cell, big ? 152 : row === 0 ? (col - 1.5) * 152 : -228 + col * 152, row === 0 ? 185 : -11);
    at(text(cell, tr('UI_SIGNIN_DAY', i + 1), 26).node, 0, 64);
    drawReward(cell, Home.shown(s, d), w - 16, big ? 92 : 76, 4);
    if (i < done) {
      const ok = img(cell, 'kit/ic_check', 70, 70, 'check');
      at(ok, 0, 0);
      fx.popIn(ok, 0.1 + i * 0.04, 0.2);
    }
  });
  if (!can) {
    const gray = button(p.body, { color: 'gray', w: 400, h: 100, label: tr('UI_CLAIMED') });
    gray.setEnabled(false);
    at(gray.node, 0, -215);
    return;
  }
  let busy = false;
  const claim = (doubled: boolean): void => {
    const got = Home.claimSignin(s, c, day, doubled);
    if (!got) return;
    App.save.write();
    p.close();
    changed();
    rewardPopup(gotItems(got), { onClose: changed });
  };
  // 这一版有广告：「领取」+「看广告双倍」（金币和道具翻倍，饰品不翻倍）；没有就只有「领取」
  const hasAds = offer.on();
  const take = button(p.body, { color: 'green', w: hasAds ? 300 : 400, h: 100, label: tr('UI_CLAIM'), onTap: () => !busy && claim(false) });
  at(take.node, hasAds ? -160 : 0, -215);
  fx.breathe(take.node, 0.04, 1.2);
  if (!hasAds) return;
  const dbl = button(p.body, {
    color: 'yellow',
    w: 300,
    h: 100,
    icon: 'kit/ic_video',
    label: tr('UI_CLAIM_DOUBLE'),
    onTap: async () => {
      if (busy) return;
      busy = true;
      const ok = await watchAd('rv_signin_double');
      busy = false;
      if (ok) claim(true);
    },
  });
  at(dbl.node, 160, -215);
}

// ---------------------------------------------------------------- 免费礼包

export function giftPopup(c: HerdConfig, changed: () => void): void {
  const s = App.save.data;
  const list = c.home.gift;
  // 每个礼包看一次广告；这一版没有广告就直接领
  const hasAds = offerAd('rv_gift');
  const p = openPopup({ w: 680, h: 490, title: tr('HERD_GIFT_TITLE') });
  const content = box('content', p.body);
  let busy = false;
  const draw = (): void => {
    content.destroyAllChildren();
    const opened = Home.giftOpened(s, today());
    list.forEach((r, i) => {
      const cur = i === opened;
      const x = (i - 1) * 212;
      const cell = slice(content, cur ? 'kit/cell_gold' : 'kit/row', 196, 250, `gift${i}`);
      at(cell, x, 92);
      at(img(cell, 'herd2/home_gift', 84, 84, 'box'), 0, 64);
      drawReward(cell, r, 180, 70, -28);
      if (i < opened) {
        at(img(cell, 'kit/ic_check', 80, 80, 'check'), 0, -28);
      } else if (cur) {
        const b = button(content, {
          color: hasAds ? 'yellow' : 'green',
          w: 196,
          h: 84,
          icon: hasAds ? 'kit/ic_video' : undefined,
          label: tr(hasAds ? 'HERD_GIFT_OPEN' : 'UI_CLAIM'),
          fontSize: 34,
          onTap: async () => {
            if (busy) return;
            busy = true;
            const ok = !hasAds || (await watchAd('rv_gift'));
            busy = false;
            if (!ok) return;
            const r2 = Home.openGift(s, c, today());
            if (!r2) return draw();
            App.save.write();
            changed();
            draw();
            // 领到金币的照样能再看一次广告翻倍（所有给金币的地方都能翻倍）
            rewardPopup(gotItems(r2.got), { coins: r2.got.coins, onClose: changed });
          },
        });
        at(b.node, x, -90);
        fx.breathe(b.node, 0.035, 1.2);
      } else {
        at(img(content, 'kit/ic_lock', 56, 56, 'lock'), x, -90);
      }
    });
    const left = text(content, opened >= list.length ? tr('SHOP_AD_DONE') : tr('SHOP_AD_LEFT', opened, list.length), 30);
    at(left.node, 0, -176);
  };
  draw();
}

// ---------------------------------------------------------------- 集市

/** 离本地零点还有多久（时:分:秒） */
function untilMidnight(): string {
  const d = new Date();
  const left = 86400 - (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds());
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${two(Math.floor(left / 3600))}:${two(Math.floor((left % 3600) / 60))}:${two(left % 60)}`;
}

export function marketPopup(c: HerdConfig, changed: () => void): void {
  const s = App.save.data;
  const eco = App.config.eco;
  const coinAds = offerAd('rv_free_coin');
  const rerollAds = offerAd('rv_market_refresh');
  const H = coinAds ? 960 : 840;
  const p = openPopup({ w: 680, h: H, title: tr('HERD_MARKET_TITLE') });
  const top = H / 2;
  const clock = text(p.body, '', 28);
  at(clock.node, 0, top - 36);
  const content = box('content', p.body);
  let day = today();
  let busy = false;

  const draw = (): void => {
    content.destroyAllChildren();
    day = today();
    const slots = Home.marketSlots(s, c, day);
    App.save.write();
    changed();
    let y = top - 84;
    // 看广告领金币（底座的 freeCoin，和「金币不足」共用每天的次数）
    if (coinAds) {
      const row = slice(content, 'kit/row', 620, 112, 'free');
      at(row, 0, y - 56);
      at(img(row, 'herd2/coin', 72, 72, 'coin'), -250, 0);
      const name = text(row, tr('SHOP_FREE_COINS'), 32);
      fit(name, 230, 32, 22);
      at(name.node, -100, 16);
      const left = Math.max(0, eco.freeCoin.daily - (s.daily.day === day ? s.daily.freeCoin : 0));
      at(text(row, tr('SHOP_AD_LEFT', eco.freeCoin.daily - left, eco.freeCoin.daily), 24).node, -100, -24);
      const b = button(row, {
        color: left > 0 ? 'yellow' : 'gray',
        w: 220,
        h: 84,
        icon: left > 0 ? 'kit/ic_video' : undefined,
        label: left > 0 ? `+${eco.freeCoin.amount}` : tr('SHOP_AD_DONE'),
        fontSize: 30,
        onTap: async () => {
          if (busy || left <= 0) return;
          busy = true;
          const ok = await watchAd('rv_free_coin');
          busy = false;
          if (!ok) return;
          const before = s.coins;
          // 底座的领金币：按日期清每天的次数
          if (takeFreeCoin(s, eco, today())) {
            App.save.write();
            sfx('coins');
            ui.toast(`+${s.coins - before}`);
          }
          draw();
        },
      });
      if (left <= 0) b.setEnabled(false);
      at(b.node, 180, 0);
      y -= 130;
    }
    // 货：3 列 2 行
    const cw = 200;
    const ch = 290;
    slots.forEach((sl, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = (col - 1) * (cw + 12);
      const cy = y - ch / 2 - row * (ch + 14);
      const cell = slice(content, sl.sale && !sl.sold ? 'kit/cell_gold' : 'kit/row', cw, ch, `slot${i}`);
      at(cell, x, cy);
      const it = Home.parseItem(sl.item);
      // 打折的那格：名字往上让出一行，写划掉的原价；左上角一块红牌写折扣
      const onSale = sl.sale && !sl.sold;
      const nameY = onSale ? -6 : -22;
      if ('wear' in it) {
        at(img(cell, wearIcon(it.wear), 120, 120, 'icon'), 0, 72);
        const l = text(cell, wearName(it.wear), 26);
        fit(l, cw - 16, 26, 18);
        at(l.node, 0, nameY);
      } else {
        at(img(cell, `herd2/icon_${it.tool}`, 132, undefined, 'icon'), 0, 76);
        const l = text(cell, `${tr(PROP_NAME[it.tool] ?? it.tool)} ×${it.n}`, 26);
        fit(l, cw - 16, 26, 18);
        at(l.node, 0, nameY);
      }
      if (onSale) {
        const was = text(cell, fmt(sl.full), 24, { color: COLOR.gray });
        at(was.node, 0, -40);
        was.updateRenderData(true);
        const line = img(was.node, 'kit/white', was.node.getComponent(UITransform)!.width + 8, 3, 'strike');
        line.getComponent(Sprite)!.color = COLOR.gray;
        const off = button(cell, { color: 'red', w: 92, h: 46, label: `-${Math.round((1 - c.home.market.sale) * 100)}%`, fontSize: 26 });
        at(off.node, -cw / 2 + 46, ch / 2 - 10);
      }
      const b = button(cell, {
        color: sl.sold ? 'gray' : 'green',
        w: cw - 24,
        h: 76,
        icon: sl.sold ? undefined : 'herd2/coin',
        label: sl.sold ? tr('HERD_SOLD') : fmt(sl.price),
        fontSize: 32,
        onTap: () => buy(i),
      });
      if (sl.sold) {
        b.setEnabled(false);
        opacity(cell.getChildByName('icon')!).opacity = 110;
      }
      at(b.node, 0, -ch / 2 + 50);
    });
    y -= 2 * ch + 14 + 24;
    // 看广告换一批（每天 rerolls 次）
    if (rerollAds) {
      const left = Home.rerollsLeft(s, c, day);
      const r = button(content, {
        color: left > 0 ? 'yellow' : 'gray',
        w: 360,
        h: 92,
        icon: left > 0 ? 'kit/ic_video' : undefined,
        label: tr('HERD_REROLL'),
        fontSize: 36,
        onTap: async () => {
          if (busy || Home.rerollsLeft(s, c, today()) <= 0) return;
          busy = true;
          const ok = await watchAd('rv_market_refresh');
          busy = false;
          if (!ok || !Home.reroll(s, c, today())) return;
          App.save.write();
          draw();
          fx.punch(content, 1.03, 0.2);
        },
      });
      if (left <= 0) r.setEnabled(false);
      at(r.node, 0, y - 46);
    }
  };

  const buy = (i: number): void => {
    const sl = Home.marketSlots(s, c, day)[i];
    if (!sl || sl.sold || busy) return;
    if (s.coins < sl.price) {
      needCoins(sl.price - s.coins, () => {
        changed();
        draw();
      });
      return;
    }
    const got = Home.buy(s, c, day, i);
    if (!got) return;
    App.save.write();
    sfx('coin');
    changed();
    draw();
    if (got.wears.length > 0) newWearPopup(got.wears[0], changed);
    else for (const [id, n] of Object.entries(got.tools)) ui.toast(`${tr(PROP_NAME[id] ?? id)} +${n}`);
  };

  // 倒计时每秒走一下；过了零点整个重画（换新货）
  const tick = (): void => {
    clock.string = tr('HERD_MARKET_NEW', untilMidnight());
    if (today() !== day) draw();
  };
  tick();
  tween(clock.node).repeatForever(tween(clock.node).delay(1).call(tick)).start();
  draw();
}

// ---------------------------------------------------------------- 装扮

/**
 * 装扮是一整页（不是弹窗）：弹窗开着的时候 3D 吉祥物画不出来（主页的设置弹窗一样），整页才看得见戴上的样子。
 * 背景同主页；上半边一只大吉祥物戴着现在的饰品，下半边一块底板放 8 格饰品；左上返回键，回主页
 */
export class HerdDressPage extends Page {
  private grid!: Node;
  private cfg: HerdConfig | null = null;

  build(root: Node): void {
    tint(root, 3000, 4000, new Color(140, 210, 74, 255), 'grass');
    const h = Math.max(Screen.H, 1334) + 40;
    img(root, 'herd2/home_bg', (h * 1080) / 1920, h, 'bg');
    const hudY = Screen.top - 64;
    at(keyButton(root, 'blue', 'kit/ic_back', 76, () => ui.back()), Screen.left + 58, hudY);
    at(pageTitle(root, tr('HERD_DRESS_TITLE')), 0, hudY);
    // 吉祥物放在底板上面那一块的正中
    const panelH = 560;
    const panelY = Screen.bottom + 40 + panelH / 2;
    const top = hudY - 60;
    const room = top - (panelY + panelH / 2);
    const size = Math.min(560, room);
    at(mascot3d(root, 'home', size, size, { w: size * 0.7, h: size * 0.7, dy: -size * 0.08 }), 20, panelY + panelH / 2 + room / 2);
    const panel = slice(root, 'skin/f_popup', 680, panelH, 'panel');
    at(panel, 0, panelY);
    setInk(panel, LIGHT_INK);
    this.grid = box('grid', panel);
  }

  override show(): void {
    void herdConfig().then((c) => {
      this.cfg = c;
      Home.markSeen(App.save.data);
      App.save.write();
      this.draw();
    });
  }

  override refresh(): void {
    if (this.cfg) this.draw();
  }

  private draw(): void {
    const c = this.cfg!;
    const s = App.save.data;
    const content = this.grid;
    content.destroyAllChildren();
    const on = Home.wearing(s);
    c.home.wears.forEach((w, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const has = s.herd.dress.owned.includes(w.id);
      const cell = slice(content, w.id === on ? 'kit/cell_gold' : 'kit/row', 150, 200, `wear_${w.id}`);
      at(cell, (col - 1.5) * 160, 140 - row * 214);
      const icon = img(cell, wearIcon(w.id), 112, 112, 'icon');
      at(icon, 0, 26);
      const l = text(cell, has ? wearName(w.id) : howToGet(c, w.id), has ? 24 : 21);
      fit(l, 138, has ? 24 : 21, 16);
      at(l.node, 0, -66);
      if (!has) {
        opacity(icon).opacity = 90;
        at(img(cell, 'kit/ic_lock', 44, 44, 'lock'), 48, 70);
      } else if (w.id === on) {
        at(img(cell, 'kit/ic_check', 50, 50, 'check'), 50, 72);
      }
      onTap(cell, () => {
        if (!has) {
          ui.toast(howToGet(c, w.id));
          return;
        }
        Home.toggleWear(s, w.id);
        App.save.write();
        sfx('pop');
        refreshMascotWear();
        this.draw();
        const again = content.getChildByName(`wear_${w.id}`);
        if (again) fx.punch(again, 1.06, 0.16);
      });
    });
    const tip = text(content, tr('HERD_DRESS_TIP'), 26);
    fit(tip, 620, 26, 18);
    at(tip.node, 0, -240);
  }
}

/** 「新饰品」：图、名字，绿色「戴上」，右上角关掉。after：关掉以后接着做的（回主页时一件件弹） */
export function newWearPopup(id: string, changed: () => void, after?: () => void): void {
  const s = App.save.data;
  const p = openPopup({ w: 600, h: 520, title: tr('HERD_NEW_WEAR'), onClose: after });
  const glow = fx.rays(p.body, 340);
  at(glow, 0, 90);
  const icon = img(p.body, wearIcon(id), 220, 220, 'icon');
  at(icon, 0, 90);
  fx.popIn(icon, 0.1, 0.35);
  fx.sparkle(p.body, 0, 90, 10, 150, COLOR.yellow);
  const name = text(p.body, wearName(id), 44);
  fit(name, 540, 44, 26);
  at(name.node, 0, -70);
  const b = button(p.body, {
    color: 'green',
    w: 400,
    h: 100,
    label: tr('HERD_PUT_ON'),
    onTap: () => {
      if (Home.wearing(s) !== id) Home.toggleWear(s, id);
      App.save.write();
      changed();
      p.close();
    },
  });
  at(b.node, 0, -180);
  fx.breathe(b.node, 0.04, 1.2);
  sfx('chest');
}
