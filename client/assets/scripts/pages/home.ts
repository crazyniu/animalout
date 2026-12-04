// 主页：全游戏的总入口（docs/09 第 6 节）。顶栏下面左边一列是签到、每日挑战、转盘，右边是充值和去广告；中间是展示区
// （每个游戏自己的画面，game/homeShow.ts）；绿色「开始」写着当前关号；底下一条白色入口条：商店、收藏、任务、选关。
// 版式各游戏照用，换主题色、插画、展示区和文案；要改版式先问主人。
// 一直是活的：展示区在动、「开始」呼吸；有红点的入口隔一会晃一下；进场依次弹出（≤ 0.8 秒）。
import { Color, Label, Node, Sprite, Tween, UITransform } from 'cc';
import * as Album from '../core/meta/album';
import * as DailyChallenge from '../core/meta/dailyChallenge';
import * as Features from '../core/meta/features';
import * as SignIn from '../core/meta/signIn';
import * as Tasks from '../core/meta/tasks';
import * as Wheel from '../core/meta/wheel';
import * as Flow from '../game/flow';
import { HomeShow } from '../game/homeShow';
import { kindTag, levelKind } from '../game/levelKind';
import { App } from '../services/app';
import { today } from '../services/clock';
import * as fx from '../ui/fx';
import { tr } from '../ui/i18n';
import { Btn, COLOR, at, box, button, fit, hex, img, onTap, opacity, redDot, setInk, slice, text, lazyImg } from '../ui/kit';
import { noAdsIcon } from '../ui/noAds';
import { openPopup } from '../ui/popup';
import { noAdsOffer, noAdsPopup, settingsPopup, storeOpen } from '../ui/popups';
import { Screen } from '../ui/screen';
import { Page, enterStagger, ui } from '../ui/shell';
import { autoSignIn, signInPopup } from './signin';

/** 左右两列：格子多大、图标多大、间隔、离屏幕边、第一格中心在顶栏下沿往下多少 */
const CELL = 104;
const CELL_ICON = 78;
const CELL_GAP = 16;
const CELL_MARGIN = 24;
const CELL_TOP = 100;
/** 充值入口多大（比别的入口大一圈） */
const STORE_CELL = 124;
/** 底部入口条 */
const DOCK_H = 174;
const DOCK_ICON = 92;
const DOCK_FONT = 26;
/** 「开始」 */
const START_W = 410;
const START_H = 164;
/** 顶栏的高 */
const TOP_H = 92;
/** 展示区在 1 倍时多高；顶栏下沿到「开始」上沿按它缩放 */
const ZONE_H = 732;
/** 名字的深棕色 */
const BROWN = hex('#5B4033');

/** 一个入口是什么：feature 是按关开放的功能（一开始就有的为 null），name 是名字的文案键，open 是点了以后做什么 */
interface EntryDef {
  id: string;
  feature: string | null;
  icon: string;
  name: string;
  open: () => void;
}

interface Entry {
  def: EntryDef;
  node: Node;
  icon: Node;
  lock: Node;
  dot: Node;
  /** 左列的没有名字，没开放时才写「等级 N」 */
  label: Label;
  labelW: number;
  /** 一直写名字（底部那条） */
  named: boolean;
}

export class HomePage extends Page {
  override readonly topBar = true;
  /** 入口，按 id 找（按关开放的那几个，id 就是功能开放项的名字） */
  private entries = new Map<string, Entry>();
  private start!: Btn;
  private startLabel!: Label;
  private tag: Node | null = null;
  private showcase = new HomeShow();
  /** 左右两列第一格的中心、两格之间隔多远 */
  private colTop = 0;
  private colStep = 0;
  /** 充值、去广告两个入口（价钱到了才有，买掉了去广告就没了） */
  private storeNode: Node | null = null;
  private noAdsNode: Node | null = null;

  build(root: Node): void {
    const bgH = Math.max(Screen.H, Screen.W * 1.5);
    lazyImg(root, 'bg/home', (bgH * 1024) / 1536, bgH);
    // 从下往上排：入口条、开始、展示区
    const dockY = Screen.foot + DOCK_H / 2;
    const zoneTop = Screen.headTop - 76 - TOP_H / 2;
    const zone = zoneTop - (dockY + DOCK_H / 2 + 40 + START_H);
    const k = Math.max(0.84, Math.min(1.22, zone / ZONE_H));
    const startY = dockY + DOCK_H / 2 + 34 * k + START_H / 2;
    this.colTop = Screen.headY - TOP_H / 2 - CELL_TOP;
    this.colStep = (CELL + CELL_GAP) * Math.min(1.15, Math.max(1, k));
    this.showcase.build(root, { top: zoneTop, bottom: startY + START_H / 2, k });
    this.leftColumn(root);

    this.start = button(root, { color: 'green', w: START_W, h: START_H, onTap: () => Flow.startLevel(App.save.data.level) });
    at(this.start.node, 0, startY);
    const row = this.start.node.getChildByName('row') as Node;
    const play = text(row, tr('UI_PLAY'), 60);
    at(play.node, 0, 22);
    fit(play, START_W - 80, 60, 40);
    this.startLabel = text(row, '', 34, { color: hex('#E9FFE0') });
    at(this.startLabel.node, 0, -40);

    this.dock(root, dockY);
    // 右边的充值、去广告在 show() 里补：去广告的图标是代码画的，build 里画的在安卓真机上显示不出来（docs/12）
  }

  private leftColumn(root: Node): void {
    const all: EntryDef[] = [
      { id: 'signin', feature: 'signin', icon: 'icon/entry_signin', name: 'H_FEAT_SIGNIN', open: () => signInPopup(() => ui.refresh()) },
      { id: 'daily', feature: 'daily', icon: 'icon/entry_daily', name: 'UI_TAB_DAILY', open: () => ui.go('daily') },
      { id: 'wheel', feature: 'wheel', icon: 'icon/entry_wheel', name: 'H_FEAT_WHEEL', open: () => ui.go('wheel') },
    ];
    const defs = all.filter((d) => d.feature === null || !App.featureOff(d.feature));
    const x = Screen.left + CELL_MARGIN + CELL / 2;
    defs.forEach((def, i) => {
      const n = box(def.id, root, CELL, CELL);
      at(n, x, this.colTop - i * this.colStep);
      const tile = slice(n, 'skin/f_card', CELL, CELL, 'tile');
      opacity(tile).opacity = 215;
      const icon = img(n, def.icon, CELL_ICON, CELL_ICON, 'icon');
      const label = text(n, '', 22, { color: BROWN, outline: null, shadow: false });
      at(label.node, 0, -32);
      const lock = img(n, 'kit/ic_lock', 36, 36, 'lock');
      at(lock, CELL / 2 - 20, CELL / 2 - 20);
      const dot = redDot(n, CELL / 2 - 8, CELL / 2 - 8, 28);
      onTap(n, () => this.tapEntry(def), { sound: 'tab' });
      this.entries.set(def.id, { def, node: n, icon, lock, dot, label, labelW: CELL - 10, named: false });
    });
    // 微信小游戏：顶栏挤在胶囊那一行，设置键放不下，接在左列下面
    if (!Screen.cap) return;
    const n = slice(root, 'skin/f_card', CELL, CELL, 'settings');
    at(n, x, this.colTop - defs.length * this.colStep);
    img(n, 'kit/ic_gear', 64, 64, 'icon');
    onTap(n, () => settingsPopup('home'));
  }

  /**
   * 右边：充值（能充值才有）、下面是去广告（卖得了、还没买才有）。商店的价钱常常比主页晚到（主页启动时就建好了），
   * 查到以后补上；买掉了去广告就撤掉。pop = 主页正开着，新出来的弹一下
   */
  private rightColumn(root: Node, pop: boolean): void {
    const appear = (n: Node): void => {
      if (pop && this.node.activeInHierarchy) fx.popIn(n, 0, 0.3);
    };
    if (!this.storeNode && storeOpen()) appear((this.storeNode = this.storeEntry(root)));
    const offer = noAdsOffer();
    if (offer && !this.noAdsNode) appear((this.noAdsNode = this.noAdsEntry(root)));
    else if (!offer && this.noAdsNode) {
      this.noAdsNode.destroy();
      this.noAdsNode = null;
    }
  }

  /** 充值：金黄的底、比别的入口大一圈、右上角一块红牌，图标隔一会儿晃一下、闪一下 */
  private storeEntry(root: Node): Node {
    const S = STORE_CELL;
    const n = box('store', root, S, S);
    at(n, Screen.right - CELL_MARGIN - S / 2, this.colTop - (S - CELL) / 2);
    const glow = img(n, 'kit/fx_glow', S * 1.75, S * 1.75, 'glow');
    (glow.getComponent(Sprite) as Sprite).color = new Color(255, 214, 92, 255);
    fx.breathe(glow, 0.1, 1.6);
    const tile = slice(n, 'skin/f_card', S, S, 'tile');
    const face = tile.getChildByName('skin')?.getComponent(Sprite);
    if (face) face.color = hex('#FFE08A');
    const icon = img(n, 'icon/gift', S * 0.76, S * 0.76, 'icon');
    at(icon, 0, 2);
    fx.wiggle(icon, 6, 2.6);
    const badge = slice(n, 'skin/j_btn_red', 92, 44, 'badge');
    at(badge, S / 2 - 34, S / 2 - 4);
    const hot = text(badge, tr('STORE_HOT'), 24, { color: COLOR.white, outline: null, shadow: false });
    at(hot.node, 0, 2);
    fit(hot, 80, 24, 14);
    const spark = (): void => {
      if (!n.isValid) return;
      if (n.activeInHierarchy) fx.sparkle(n, 0, 4, 4, S * 0.7, COLOR.yellow, 26);
      fx.delay(n, 3.2, spark);
    };
    fx.delay(n, 1.5, spark);
    onTap(n, () => ui.go('store'), { sound: 'tab' });
    return n;
  }

  /** 去广告：充值下面一个小一号的白格子，点了弹说明和价钱 */
  private noAdsEntry(root: Node): Node {
    const n = box('noads', root, CELL, CELL);
    at(n, Screen.right - CELL_MARGIN - STORE_CELL / 2, this.colTop - (STORE_CELL - CELL) / 2 - this.colStep - 20);
    const tile = slice(n, 'skin/f_card', CELL, CELL, 'tile');
    opacity(tile).opacity = 215;
    at(noAdsIcon(n, 70), 0, 6);
    const label = text(n, tr('NOADS_TITLE'), 20, { color: BROWN, outline: null, shadow: false });
    at(label.node, 0, -39);
    fit(label, CELL - 10, 20, 12);
    onTap(n, () => noAdsPopup(), { sound: 'tab' });
    return n;
  }

  /** 底部入口条：等分（这一版不做的功能不占格） */
  private dock(root: Node, y: number): void {
    const w = Screen.innerW - 20;
    const n = slice(root, 'skin/f_card', w, DOCK_H, 'dock');
    at(n, 0, y);
    setInk(n, { text: BROWN, accent: BROWN, glyph: null, outline: null });
    const all: EntryDef[] = [
      { id: 'shop', feature: null, icon: 'icon/tab_shop', name: 'UI_TAB_SHOP', open: () => ui.go('shop') },
      { id: 'album', feature: 'album', icon: 'icon/tab_collect', name: 'H_FEAT_COLLECTION', open: () => ui.go('collect') },
      { id: 'tasks', feature: 'tasks', icon: 'icon/tab_tasks', name: 'UI_TAB_TASKS', open: () => ui.go('tasks') },
      { id: 'levelSelect', feature: 'levelSelect', icon: 'icon/entry_levels', name: 'H_FEAT_LEVELS', open: () => ui.go('map') },
    ];
    const defs = all.filter((d) => d.feature === null || !App.featureOff(d.feature));
    const cw = w / defs.length;
    defs.forEach((def, i) => {
      const e = box(def.id, n, cw, DOCK_H);
      at(e, (i - (defs.length - 1) / 2) * cw, 0);
      const icon = img(e, def.icon, DOCK_ICON, DOCK_ICON, 'icon');
      at(icon, 0, 20);
      const label = text(e, '', DOCK_FONT);
      at(label.node, 0, -52);
      const lock = img(e, 'kit/ic_lock', 40, 40, 'lock');
      at(lock, 36, -8);
      const dot = redDot(e, 44, 60, 28);
      onTap(e, () => this.tapEntry(def), { sound: 'tab' });
      this.entries.set(def.id, { def, node: e, icon, lock, dot, label, labelW: cw - 14, named: true });
    });
  }

  private tapEntry(def: EntryDef): void {
    // 未开放：点进去是锁页（docs/01）
    if (def.feature && !App.featureOpen(def.feature)) ui.go('lock', { feature: def.feature });
    else def.open();
  }

  override show(): void {
    // 测试模式的试玩、代打用的是临时存档：回到主页就换回真存档（services/save.ts）
    App.save.leaveSandbox();
    // 进场动画会一起弹出来，这里不另弹
    this.rightColumn(this.node, false);
    this.refresh();
    this.showcase.show();
    this.enter();
    // 有红点的入口隔一会晃一下图标，提醒「这里有东西可领」
    for (const e of this.entries.values()) {
      Tween.stopAllByTarget(e.icon);
      e.icon.angle = 0;
      if (e.dot.active) fx.wiggle(e.icon, 7, 2.6);
    }
    // 过关新开放的功能（点「下一关」时攒着的也在里面）；技能这类主页上没有入口的不播
    const visible = Flow.takeUnlocks().filter((f) => this.entries.has(f));
    if (visible.length) fx.delay(this.node, App.config.ui.unlockGuide.delay, () => this.unlockGuide(visible));
    // 今天还没签到：自动弹签到，一天一次（刚开放新功能时让解锁引导先播，下次回主页再弹）
    else fx.delay(this.node, App.config.ui.signIn.autoDelay, () => autoSignIn());
  }

  override hide(): void {
    this.showcase.hide();
    Tween.stopAllByTarget(this.start.node);
  }

  /** 进场：左右两列、开始、底部入口依次弹出 */
  private enter(): void {
    const list = Array.from(this.entries.values());
    const left = list.filter((e) => !e.named).map((e) => e.node);
    const right = [this.storeNode, this.noAdsNode].filter((n): n is Node => n !== null);
    const dock = list.filter((e) => e.named).map((e) => e.node);
    enterStagger([...left, ...right, this.start.node, ...dock], 0.05);
    Tween.stopAllByTarget(this.start.node);
    fx.popIn(this.start.node, 0.15, 0.3);
    fx.delay(this.node, 0.7, () => {
      if (!this.node.active) return;
      this.start.node.setScale(1, 1, 1);
      fx.breathe(this.start.node, 0.03, 1.4);
    });
  }

  override refresh(): void {
    this.rightColumn(this.node, true);
    const eco = App.config.eco;
    const lvl = App.save.data.level;
    this.startLabel.string = tr('UI_LEVEL', lvl);
    // 难关、超难关：开始键的右上角压一块同色小牌子（docs/09）
    const kind = levelKind(lvl);
    this.tag?.destroy();
    this.tag = null;
    if (kind !== 'normal') {
      const t = (this.tag = kindTag(this.start.node, kind, 44, 'tag'));
      at(t, START_W / 2 - 18 - (t.getComponent(UITransform) as UITransform).width / 2, START_H / 2 - 4);
    }
    for (const e of this.entries.values()) {
      const f = e.def.feature;
      const open = f === null || App.featureOpen(f);
      e.lock.active = !open;
      (e.icon.getComponent(Sprite) as Sprite).grayscale = !open;
      opacity(e.icon).opacity = open ? 255 : 120;
      // 没开放时写「等级 N」/「Level N」；左列开放了就只有图标
      e.label.string = open ? (e.named ? tr(e.def.name) : '') : tr('H_ENTRY_LOCKED', Features.unlockLevel(eco, f as string));
      fit(e.label, e.labelW, e.named ? DOCK_FONT : 22, 16);
      if (!e.named) at(e.icon, 0, open ? 0 : 12);
      e.dot.active = open && this.hasNews(e.def.id);
    }
  }

  /** 这个入口里有没有东西可领、可做（红点） */
  private hasNews(id: string): boolean {
    const s = App.save.data;
    const eco = App.config.eco;
    const day = today();
    switch (id) {
      case 'signin':
        return SignIn.canClaim(s, day);
      case 'wheel':
        return Wheel.spinsLeft(s, eco, day) > 0;
      case 'daily':
        return DailyChallenge.canStartFree(s, day);
      case 'album':
        return Album.claimable(s, eco) > 0;
      case 'tasks':
        return Tasks.claimable(s, eco, day) > 0;
      default:
        return false;
    }
  }

  /** 功能开放的当关过关后，主页播一次解锁动画并引导点进去（docs/01） */
  private unlockGuide(features: string[]): void {
    const [f, ...rest] = features;
    const e = this.entries.get(f) as Entry;
    const p = openPopup({ w: 600, h: 560, title: tr('H_UNLOCK_TITLE'), onClose: () => rest.length && this.unlockGuide(rest) });
    const icon = img(p.body, e.def.icon, 200, 200, 'icon');
    at(icon, 0, 90);
    fx.rays(p.body, 320).setSiblingIndex(1);
    fx.sparkle(p.body, 0, 90, App.config.ui.unlockGuide.sparks, 200);
    const l = text(p.body, tr('H_UNLOCK_LINE', tr(e.def.name)), 40);
    at(l.node, 0, -60);
    const go = button(p.body, {
      color: 'green',
      w: 360,
      h: 100,
      label: tr('H_GO_LOOK'),
      onTap: () => {
        p.close();
        e.def.open();
      },
    });
    at(go.node, 0, -180);
    fx.ring(e.node.parent as Node, e.node.position.x, e.node.position.y, 100, 320);
    fx.breathe(e.node, 0.08, 0.8);
  }
}
