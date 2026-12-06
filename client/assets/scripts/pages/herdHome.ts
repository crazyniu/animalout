// 主页：牧场背景、中间的 3D 吉祥物牛、左上金币、右上设置、两边各两个入口键、底下开始键和关号。
// 不放游戏名的标题图（用户 2026-12-06 定），上半边就是背景里的天、山坡和牛棚。
// 版式是这款游戏自己的（不用底座的主页版式），部件用底座的（ui/kit.ts，docs/09）：金币条、设置键、开始键是平面按钮（底下一道深色粗边），
// 设置是底座的设置弹窗。文字一律现场画（多语言）。
import { Color, Label, Node } from 'cc';
import { lab } from '../devtools/levelLab';
import * as TestMode from '../devtools/testMode';
import { herdConfig, levelReady, loadLevel, prepareLevel } from '../game/herd/herdPage';
import { coinBar, levelLabel } from '../game/herd/hud';
import { mascot3d, mascotLoaded } from '../game/herd/mascot3d';
import { hurry } from '../game/herd/pool3d';
import { App } from '../services/app';
import * as fx from '../ui/fx';
import { tr } from '../ui/i18n';
import { at, blockInput, box, button, Capsule, fmtCoins, img, keyButton, opacity, redDot, sizeOf, text, tint } from '../ui/kit';
import { openPopup } from '../ui/popup';
import { settingsPopup, storeOpen } from '../ui/popups';
import { Screen } from '../ui/screen';
import { Page, ui } from '../ui/shell';
import { arriveHome, openSide, sideState, SideId } from './herdSide';

/** 新档第一次打开直接进第 1 关（一次启动只跳一回） */
let jumped = false;

/** 入口键的边长 */
const SIDE = 124;
/**
 * 点「开始」时这一关要用的还没读完：先挡住操作等着，等过 ENTER_SPIN 秒还没好才压暗、出转圈（等得短的不闪一下）；
 * 最多等 ENTER_WAIT 秒，到点照样进
 */
const ENTER_SPIN = 0.3;
const ENTER_WAIT = 5;

export class HerdHomePage extends Page {
  private coins!: Capsule;
  private play!: Label;
  /** 测试模式开着才有的键：跳关、机器人代打 */
  private testKey!: Node;
  /** 测试弹窗上次选到第几关（0 = 还没选过） */
  private testLevel = 0;
  /** 入口键右上角的红点 */
  private dots = new Map<SideId, Node>();
  /** 入口键：还没开放的压暗图标、右下角一把小锁 */
  private sides = new Map<SideId, { glyph: Node; lock: Node }>();
  private root!: Node;
  /** 正等着进关（这一关要用的还在读）：再点不进第二遍 */
  private entering = false;
  /** 主页上的东西到齐没有（whenReady） */
  private ready: Promise<void> = Promise.resolve();

  build(root: Node): void {
    this.root = root;
    tint(root, 3000, 4000, new Color(140, 210, 74, 255), 'grass');
    // 背景 1080×1920，按高铺满
    const h = Math.max(Screen.H, 1334) + 40;
    img(root, 'herd2/home_bg', (h * 1080) / 1920, h, 'bg');

    // 3D 吉祥物（game/herd/mascot3d.ts）：站着呼吸、甩尾，隔几秒随机做个动作；点它跳起来转一圈、哞一声
    at(mascot3d(root, 'home', 640, 680, { w: 400, h: 380, dy: -62 }), 30, 21);

    // 左上金币条、右上设置键：和局内顶栏同一套（game/herd/hud.ts）
    const hudY = Screen.top - 64;
    // 金币条点了进充值页（金币包、礼包、去广告、恢复购买都在那页，pages/store.ts）
    this.coins = coinBar(root, '', storeOpen() ? () => ui.go('store') : undefined);
    at(this.coins.node, Screen.left + 20 + sizeOf(this.coins.node).w / 2, hudY);
    at(keyButton(root, 'blue', 'kit/ic_gear', 76, () => this.settings()), Screen.right - 58, hudY);
    const test = button(root, { color: 'blue', w: 116, h: 64, label: '测试', fontSize: 28, onTap: () => void this.testPopup() });
    this.testKey = test.node;
    at(this.testKey, Screen.right - 78, hudY - 84);

    // 两边的入口键：签到、礼包、集市、装扮（docs/01 第 3.1 节，pages/herdSide.ts）。底座的蓝色方键（keyButton，下面一道深色粗边，
    // 和设置键、局内道具键一家），上面的图标是从原来的黄色圆牌里抠出来的（client/tools/home_icons.py）。
    // 右上角一个红点，有东西可领时亮（setDot）；还没开放的图标压暗、右下角一把小锁，点了提示第几关开放
    const side = (id: SideId, x: number, y: number): void => {
      const b = keyButton(root, 'blue', `herd2/home_${id}`, SIDE, () => void openSide(id, () => this.sideChanged()), 0.72);
      at(b, x, y);
      const lock = img(b, 'kit/ic_lock', 46, 46, 'lock');
      at(lock, SIDE / 2 - 18, -SIDE / 2 + 22);
      lock.active = false;
      this.sides.set(id, { glyph: b.getChildByName('glyph')!, lock });
      const dot = redDot(b, SIDE / 2 - 8, SIDE / 2 - 6, 28);
      dot.active = false;
      this.dots.set(id, dot);
    };
    const sx = 24 + SIDE / 2;
    side('signin', Screen.left + sx, 30);
    side('gift', Screen.left + sx, 30 - SIDE - 26);
    side('market', Screen.right - sx, 30);

    // 开始键：底座的绿色主按钮，下面白字写关号。放在一个壳里呼吸（按钮自己按下时要缩放，两样动画不能抢同一个节点）
    const shell = box('play', root);
    at(shell, 0, Screen.bottom + 262);
    button(shell, { color: 'green', w: 460, h: 140, label: tr('HERD_PLAY'), fontSize: 64, onTap: () => this.enter(App.save.data.level) });
    fx.breathe(shell, 0.04, 1.4);
    this.play = levelLabel(root, '', 520);
    at(this.play.node, 0, Screen.bottom + 132);
  }

  override show(): void {
    // 试关、机器人代打用的临时存档回到主页就换回真存档，代打也停下（docs/10 第 9 节）
    App.save.leaveSandbox();
    App.flags.autoplay = false;
    this.refresh();
    if (!jumped && App.save.data.level <= 1) {
      jumped = true;
      ui.go('game', { level: 1 });
      return;
    }
    jumped = true;
    // 入口键的锁和红点；补发该有的饰品，有新饰品弹「新饰品」，今天没签到自动弹签到（pages/herdSide.ts）
    void arriveHome(() => this.sideChanged());
    // 当前这一关要用的在后台备好（关卡、模型、整景读进来，牛的模型在池子里补够）：点「开始」当场进
    const level = App.save.data.level;
    void prepareLevel(level);
    this.ready = Promise.all([mascotLoaded(), loadLevel(level)]).then(() => undefined);
  }

  /**
   * 主页上的东西到齐没有：吉祥物的模型摆上了，当前这一关要用的也读进来了。
   * 冷启动时启动页等它再收（Boot.ts 按页面有没有这个方法来等，没有就不等），主页一露出来就是完整的；
   * 牛的模型在池子里补够不在这里等（要一两秒），主页露出来以后在后台接着补
   */
  whenReady(): Promise<void> {
    return this.ready;
  }

  /**
   * 进一关：这一关要用的备好了才切过去（多半主页一出来就在后台备完了，当场进）——切过去的那一帧场地已经搭好、牛开始往外蹦，
   * 不先露出一片只有顶栏的空底色，也不卡（game/herd/herdPage.ts 的 prepareLevel）。还没备完就点了的，挡住操作等一下
   * （这时候池子每帧多补一点），等过 ENTER_SPIN 秒还没好才压暗、出转圈；最多等 ENTER_WAIT 秒，到点照样进
   */
  private enter(level: number): void {
    if (this.entering) return;
    if (levelReady(level)) {
      ui.go('game', { level });
      return;
    }
    this.entering = true;
    hurry(true);
    const guard = box('entering', this.root, Screen.W, Screen.H);
    blockInput(guard);
    const nav = ui.navs;
    let done = false;
    let dimmed = false;
    const go = (): void => {
      if (done) return;
      done = true;
      this.entering = false;
      hurry(false);
      if (guard.isValid) guard.destroy();
      if (dimmed) ui.busy(false);
      // 等的时候已经不在主页了、或者主页重开过（返回键、换语言、云端存档换上来）：不进
      if (ui.navs === nav && ui.pageName === 'home') ui.go('game', { level });
    };
    fx.delay(guard, ENTER_SPIN, () => {
      if (done) return;
      dimmed = true;
      ui.busy(true, true);
    });
    fx.delay(guard, ENTER_WAIT, go);
    void prepareLevel(level).then(go);
  }

  override refresh(): void {
    this.coins.set(fmtCoins(App.save.data.coins));
    this.play.string = tr('UI_LEVEL', App.save.data.level);
    this.testKey.active = TestMode.isOn();
  }

  /** 入口弹窗里存档变了：金币、入口键的锁和红点跟着刷新 */
  private sideChanged(): void {
    if (!this.root?.isValid) return;
    this.refresh();
    // 道具、金币变了：下一关先备好（点「开始」当场进）
    void prepareLevel(App.save.data.level);
    void herdConfig().then((c) => {
      if (!this.root?.isValid) return;
      for (const [id, n] of this.sides) {
        const st = sideState(c, id);
        n.lock.active = !st.open;
        opacity(n.glyph).opacity = st.open ? 255 : 120;
        this.setDot(id, st.dot);
      }
    });
  }

  /** 入口键的红点：有东西可领时亮 */
  setDot(id: SideId, on: boolean): void {
    const dot = this.dots.get(id);
    if (dot) dot.active = on;
  }

  /**
   * 设置：底座的设置弹窗（ui/popups.ts 的 settingsPopup('home')）——音乐、音效、震动，语言、恢复购买、隐私政策、隐私选项。
   * 测试包里标题 10 秒内连点 10 下开关测试模式（devtools/testMode.ts）：开着时主页右上多一个「测试」键
   */
  private settings(): void {
    settingsPopup('home', { onClose: () => (this.testKey.active = TestMode.isOn()) });
  }

  /**
   * 测试模式的键（调试用，字直接写）：选一关，跳过去，或者让机器人从这关起代打；测试包再加「金币 +1000」（真存档）和难度调试页。
   * 关多了一关一个键摆不下（70 关时弹窗比屏幕还高、关闭键都出了屏幕），所以是加减着选关：-10 / -1 / +1 / +10。
   * 用临时存档（Save.sandbox，docs/10 第 9 节）：进度、金币只在内存里，回主页换回真存档
   */
  private async testPopup(): Promise<void> {
    const levels = (await herdConfig()).levels;
    const clamp = (k: number): number => Math.min(levels, Math.max(1, k));
    // 金币 +1000 只在能作弊的包（开发版、package.sh 打的测试包，docs/10 第 9 节）；难度调试页看 game.json 的 levelLab
    const coins = App.platform.testCheats();
    const labOn = lab.enabled;
    const extra = coins || labOn ? 124 : 0;
    const p = openPopup({ w: 620, h: 440 + extra, title: '测试' });
    const dy = extra / 2;
    // 上次选到哪一关接着用；第一次从真存档打到的那一关起
    let n = clamp(this.testLevel || App.save.data.level);
    const label = text(p.body, '', 56);
    at(label.node, 0, 112 + dy);
    const show = (): void => {
      this.testLevel = n;
      label.string = `第 ${n} 关 / 共 ${levels} 关`;
    };
    const steps = [-10, -1, 1, 10];
    steps.forEach((d, i) => {
      const b = button(p.body, { color: 'blue', w: 124, h: 88, label: d > 0 ? `+${d}` : String(d), fontSize: 38, onTap: () => {
        n = clamp(n + d);
        show();
      } });
      at(b.node, (i - 1.5) * 140, 2 + dy);
    });
    const start = (bot: boolean): void => {
      p.close();
      App.save.sandbox();
      App.flags.autoplay = bot;
      this.enter(n);
    };
    at(button(p.body, { color: 'green', w: 270, h: 104, label: '跳到这一关', fontSize: 36, onTap: () => start(false) }).node, -143, -128 + dy);
    at(button(p.body, { color: 'yellow', w: 270, h: 104, label: '机器人代打', fontSize: 36, onTap: () => start(true) }).node, 143, -128 + dy);
    const row = [
      coins && { label: '金币 +1000', tap: (): void => {
        App.save.data.coins += 1000;
        App.save.write();
        this.refresh();
        ui.toast('+1000');
      } },
      labOn && { label: '难度调试', tap: (): void => {
        p.close();
        ui.go('lab');
      } },
    ].filter((x): x is { label: string; tap: () => void } => !!x);
    row.forEach((r, i) => {
      const x = row.length === 1 ? 0 : (i - 0.5) * 286;
      at(button(p.body, { color: 'blue', w: 270, h: 96, label: r.label, fontSize: 34, onTap: r.tap }).node, x, -128 - dy);
    });
    show();
  }
}
