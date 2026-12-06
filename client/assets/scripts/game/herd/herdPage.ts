// 出圈玩法的局内页：3D 场景在下面（world3d.ts），上面一层界面。
// 界面全用底座的部件（ui/kit.ts、ui/popup.ts、ui/popups.ts，docs/09）：左上金币条、挂在它下面的连击条，中间关号，右上设置键（暂停）；
// 底下三个蓝色道具键，再往下留给以后的横幅广告；提示、引导、过关页。玩法照参考游戏（docs/14）：闲 11 秒提示一只能走的、
// 没得走了手指指道具、连击 5 秒、移除一次两只、洗牌最多 5 只、第 1 关点按引导。广告位照底座（docs/01 第 7 节）。
import { Color, Node, Vec3, tween } from 'cc';
import { comboCoins, comboNext } from '../../core/herd/combo';
import { HerdConfig, levelFile, milestoneProgress } from '../../core/herd/config';
import { decode, LevelFile } from '../../core/herd/level';
import { newcomer, Newcomer } from '../../core/herd/intro';
import { elapse, exitable, GameEvent, GameState, HerdLevel, revive, Status, TAG, tap, useFlip, useRemove, useShuffle } from '../../core/herd/rules';
import { hint } from '../../core/herd/solver';
import * as Meta from '../../core/meta/meta';
import { spendCoins, spendTool } from '../../core/meta/wallet';
import * as TestMode from '../../devtools/testMode';
import { App } from '../../services/app';
import { ambienceTick, buzz, setAmbience, sfx } from '../../services/audio';
import { loadJson } from '../../services/config';
import { BANNER_GAP, bannerTop, hideBanner, loadBanner, showBanner } from '../../ui/banner';
import * as fx from '../../ui/fx';
import { tr } from '../../ui/i18n';
import { at, blockInput, box, Btn, button, Capsule, COLOR, fit, fmtCoins, hex, img, keyButton, opacity, plate, progressBar, size, sizeOf, text, textWidth, tint } from '../../ui/kit';
import { openPopup, popupCount } from '../../ui/popup';
import { interstitialAfterLevel, needCoins, offerAd, PAUSE_H, settingsPopup, watchAd } from '../../ui/popups';
import { Screen } from '../../ui/screen';
import { Page, reportError, ui } from '../../ui/shell';
import { CHIP_H, CHIP_W, coinBar, COIN_H, ComboChip, levelLabel, PROP_H, PROP_W, propKey, PropKey, textPill } from './hud';
import { failPopup, loadFailPopup, revivePopup } from './lose';
import { mascot3d } from './mascot3d';
import { preloadWorld, unitsWarm, warmUnits, World3D, worldLoaded } from './world3d';

export interface HerdArg {
  level: number;
}

type Prop = 'remove' | 'shuffle' | 'flip';
const PROPS: readonly Prop[] = ['remove', 'shuffle', 'flip'];
const PROP_NAME: Record<Prop, string> = { remove: 'HERD_REMOVE', shuffle: 'HERD_SHUFFLE', flip: 'HERD_FLIP' };
/**
 * 顶栏、底栏占的高度（设计单位）：3D 场地放在它们之间。
 * 顶栏里是金币条（上）和连击条（下），连击条的下沿不超过 TOP_BAR，压不到场地；
 * 底栏里是道具键和它上面的一行提示，底下放了横幅时整栏往上让（barBottom）
 */
const TOP_BAR = 170;
const BOTTOM_BAR = 214;
/** 道具键下沿离屏幕下沿（安全区上面）、离上面的场地各空多少 */
const PROP_FOOT = 16;
const PROP_HEAD = 66;
/** 顶栏那一行的中线离屏幕上沿多远 */
const HUD_ROW = 64;
/** 贴着左右边的东西离边多远 */
const EDGE = 20;
/**
 * 引导的手（ui/herd2/hand_point.png，206 × 260）：按原图的比例显示；指尖在图的右上角，
 * 离图的中心往右 HAND_TIP_X、往上 HAND_TIP_Y。换了手的图，这四个数跟着量一遍
 */
const HAND_W = 103;
const HAND_H = 130;
const HAND_TIP_X = 34;
const HAND_TIP_Y = 59;
/** 开局后过几秒在后台读下一关（等开局的牛蹦完，读图不抢这一段动画） */
const NEXT_PRELOAD = 1.5;

let cfg: HerdConfig | null = null;
export async function herdConfig(): Promise<HerdConfig> {
  if (!cfg) cfg = await loadJson<HerdConfig>('config/herd');
  return cfg;
}

/** 最近读过的几个关卡文件（原样的 JSON，用时再 decode）：这一关、下一关，重试和进下一关不用再等读文件 */
const LEVEL_KEEP = 4;
const levelFiles = new Map<number, LevelFile>();
async function loadLevelFile(file: number): Promise<LevelFile> {
  const hit = levelFiles.get(file);
  if (hit) return hit;
  const f = await loadJson<LevelFile>(`config/levels/level_${String(file).padStart(4, '0')}`);
  levelFiles.set(file, f);
  // 只留最近的几个（Map 按放进去的先后排）
  for (const old of levelFiles.keys()) {
    if (levelFiles.size <= LEVEL_KEEP) break;
    levelFiles.delete(old);
  }
  return f;
}

/**
 * 进一关之前，把这一关要用的备好：数值、关卡文件、牛和道具的模型、这个尺寸的整景读进来（levelLoaded），
 * 再把这一关的牛要用的模型、影子在池子里补够（levelReady；一帧建几个，画面不卡，game/herd/pool3d.ts）。
 * 备好了再进，点下去的那一帧场地就搭好了、几乎不卡；没备好就进也能玩，只是先卡一下或者先露一两秒空的。
 * 主页一出来就备当前这一关，局内开局后备下一关。读不出来不在这里报：真进关时 start() 再读一遍、照常报错
 */
export function prepareLevel(level: number): Promise<void> {
  return (async () => {
    const c = await herdConfig();
    const f = await loadLevelFile(levelFile(c, level));
    await preloadWorld(f.w, f.h);
    await warmUnits(decode(f).units);
  })().catch(() => undefined);
}

/** 只读进来、不等池子补够（启动页等的是这个：主页露出来以后池子在后台接着补） */
export function loadLevel(level: number): Promise<void> {
  return (async () => {
    const c = await herdConfig();
    const f = await loadLevelFile(levelFile(c, level));
    await preloadWorld(f.w, f.h);
  })().catch(() => undefined);
}

/** 第 level 关要用的都读进来了：现在进关当场就能搭（不用等读文件、读图） */
export function levelLoaded(level: number): boolean {
  if (!cfg) return false;
  const f = levelFiles.get(levelFile(cfg, level));
  return f !== undefined && worldLoaded(f.w, f.h);
}

/** 读进来了，牛的模型、影子在池子里也够了：现在进关，点下去的那一帧就摆完 */
export function levelReady(level: number): boolean {
  if (!cfg || !levelLoaded(level)) return false;
  return unitsWarm(decode(levelFiles.get(levelFile(cfg, level))!).units);
}

/** 存档里道具的键；新档按配置送 */
function propCount(c: HerdConfig, id: Prop): number {
  const tools = App.save.data.tools;
  const key = `herd_${id}`;
  if (tools[key] === undefined) tools[key] = c.props[id] ?? 0;
  return tools[key];
}

function levelOf(arg: unknown): number | null {
  const level = (arg as Partial<HerdArg>)?.level;
  return typeof level === 'number' ? level : null;
}

/** 一条黄色的小撇（过关页飘带上面的光、提示字两边）：底座的黄色圆头条转个角度 */
function streak(parent: Node, len: number, thick: number, x: number, y: number, angle: number): Node {
  const n = plate(parent, 'skin/f_bar_yellow', len, thick, 'streak');
  at(n, x, y);
  n.angle = angle;
  return n;
}

export class HerdPage extends Page {
  private root!: Node;
  /** 这一关的全部界面节点，换关时整个重建 */
  private stage: Node | null = null;
  /** 顶栏、道具键、连击条：窗口变了整块重建（relayout），场地和这一局不动 */
  private hud: Node | null = null;
  /** 道具键上面那行提示现在写的什么（重排后照样写回去） */
  private promptMsg: string | null = null;
  private world: World3D | null = null;
  private cfg!: HerdConfig;
  private level = 1;
  private lv!: HerdLevel;
  private s!: GameState;
  /** 这一关到现在挣的金币（放走的牛 + 连击奖励）：过关才入账，中途退出不给 */
  private earned = 0;
  /** 已经记进 earned、还没走进牛棚的（金币条先不显示它们，进棚飞币时再跟上） */
  private landing = 0;
  /** 其中连击奖励给了多少（过关页单列出来） */
  private comboEarned = 0;
  private bestCombo = 0;
  /** 这一关玩了几秒（暂停不算；统计用） */
  private seconds = 0;
  private ended = false;
  /** 暂停、购买道具的弹窗开着：不计时、不提示、连击不掉 */
  private paused = false;
  private mode: 'remove' | 'flip' | null = null;
  /** 移除道具这一次还能再拿走几只 */
  private picks = 0;
  private idle = 0;
  private hinting = false;
  /** 再过几秒叫一声 */
  private mooIn = 6;
  private combo = 0;
  private comboLeft = 0;
  private chip: ComboChip | null = null;
  private coins!: Capsule;
  private keys = new Map<Prop, PropKey>();
  /** 道具键那一排的中线、上沿（屏幕坐标） */
  private propY = 0;
  private propTop = 0;
  /** 场地要躲开的底栏高度（从屏幕下沿算，含安全区、横幅） */
  private barBottom = 0;
  /** 这一关底下放着横幅 */
  private bannerOn = false;
  private prompt: Node | null = null;
  /** 正在离开过关页（等插屏）：再点不走第二遍 */
  private leaving = false;
  /** 引导：第 1 关的手指、第 2 关的双指、没得走时指道具 */
  private guide: Node | null = null;
  private tutorialStep = -1;
  private stuckShown = false;
  /** 这一关看广告复活过了（每关一次） */
  private revived = false;
  /** 换关、离开后，上一关还没到的回调作废 */
  private run = 0;
  /** 最近开的这一局搭好没有（whenReady） */
  private ready: Promise<void> = Promise.resolve();

  build(root: Node): void {
    // 底下是 3D 场景，这一页不铺背景
    this.root = root;
  }

  override show(arg?: unknown): void {
    void this.start(levelOf(arg) ?? App.save.data.level);
  }

  /**
   * 最近开的这一局，场地搭好、牛摆上了才算好（没搭成、中途被下一局顶掉也算完，不会一直等）。
   * 冷启动直接进关时启动页等它再收（Boot.ts 按页面有没有这个方法来等，没有就不等），玩家看到的第一眼就是摆好牛的牧场
   */
  whenReady(): Promise<void> {
    return this.ready;
  }

  override hide(): void {
    // 出局换回背景音乐
    setAmbience(null);
    hideBanner();
    this.bannerOn = false;
    this.run++;
    this.world?.destroy();
    this.world = null;
    this.stage?.destroy();
    this.stage = null;
  }

  override back(): boolean {
    if (!this.busy) this.pause();
    return false;
  }

  /** 这会儿不接受操作：过关了、暂停着、有弹窗开着 */
  private get busy(): boolean {
    return this.ended || this.paused || popupCount() > 0;
  }

  /**
   * 开一局（进关、重试、下一关）。
   * 这一关要用的都读进来了（levelLoaded：主页上读当前关，局内读下一关）就当场搭完，中间一个 await 都没有：
   * 点按是在这一帧的更新里派发的，await 后面的要等这一帧画完才接着跑，那一帧页面已经换了、场地还没搭，露出来的是一屏空底色。
   * 没读进来的（冷启动直接进关、跳关）走 begin()：等读完再搭，这中间上一局的牧场留着（world.retire），冷启动时启动页盖着
   */
  private start(level: number): Promise<void> {
    if (cfg && levelLoaded(level)) {
      const run = ++this.run;
      try {
        this.cfg = cfg;
        setAmbience(cfg.ambience);
        this.setup(level, decode(levelFiles.get(levelFile(cfg, level))!));
        if (this.world!.buildNow(true)) {
          this.opening();
          this.preloadNext(level);
          this.ready = Promise.resolve();
          return this.ready;
        }
        // 当场搭不了（不该走到这里）：接着等它读完
        this.ready = this.finish(run, level);
      } catch (e) {
        this.loadFailed(run, level, e);
        this.ready = Promise.resolve();
      }
      return this.ready;
    }
    this.ready = this.begin(level);
    return this.ready;
  }

  private async begin(level: number): Promise<void> {
    const run = ++this.run;
    try {
      this.cfg = await herdConfig();
      // 局内不放背景音乐，换成农场环境声（照参考游戏）
      setAmbience(this.cfg.ambience);
      const lv = decode(await loadLevelFile(levelFile(this.cfg, level)));
      if (run !== this.run) return;
      this.setup(level, lv);
      await this.finish(run, level);
    } catch (e) {
      this.loadFailed(run, level, e);
    }
  }

  /** 等场地搭好，开局 */
  private async finish(run: number, level: number): Promise<void> {
    try {
      await this.world!.build(true);
      if (run !== this.run) return;
      this.opening();
      this.preloadNext(level);
    } catch (e) {
      this.loadFailed(run, level, e);
    }
  }

  /**
   * 这一关没读出来、没搭成：报错，弹「加载失败」让玩家重试或回主页（原来只记日志，留下一片没有牛、也没有按钮的空场地）。
   * 已经换关、离开了的不弹
   */
  private loadFailed(run: number, level: number, e: unknown): void {
    reportError('herd.start', e);
    if (run !== this.run || ui.pageName !== 'game') return;
    loadFailPopup({
      onRetry: () => {
        if (ui.pageName === 'game') void this.start(level);
      },
      onHome: () => ui.go('home'),
    });
  }

  /** 开局的牛蹦完了，在后台把下一关要用的读好、把不够的模型补上：过关点「下一关」当场就换 */
  private preloadNext(level: number): void {
    fx.delay(this.stage!, NEXT_PRELOAD, () => void prepareLevel(level + 1));
  }

  /** 这一局的状态清零，换上新的界面和场地（场地还没搭：接着调 world.buildNow / build） */
  private setup(level: number, lv: HerdLevel): void {
    this.level = level;
    this.lv = lv;
    this.s = GameState.from(lv);
    this.earned = 0;
    this.landing = 0;
    this.comboEarned = 0;
    this.bestCombo = 0;
    this.seconds = 0;
    this.ended = false;
    this.paused = false;
    this.leaving = false;
    this.mode = null;
    this.idle = 0;
    this.hinting = false;
    this.combo = 0;
    this.comboLeft = 0;
    this.chip = null;
    this.prompt = null;
    this.guide = null;
    this.stuckShown = false;
    this.revived = false;
    this.tutorialStep = -1;
    this.keys.clear();
    // 上一局的牧场画面留到这一局搭好再换（world3d 的 retire）：换关、重试时不闪一下空底色
    this.world?.retire();
    this.stage?.destroy();
    this.measure();
    this.stage = box('stage', this.root, Screen.W, Screen.H);
    this.world = new World3D(this.stage, lv, () => this.s, {
      cellsPerSec: this.cfg.cellsPerSec,
      hopSec: this.cfg.hopSec,
      fitTop: TOP_BAR + Screen.safeTop,
      fitBottom: this.barBottom,
      onTap: (i) => this.tapUnit(i),
      onHome: (i) => this.home(i),
      onBump: () => {
        sfx('bump');
        buzz('light');
      },
      onZoom: () => this.zoomed(),
      onDoors: (open) => sfx(open ? 'door_open' : 'door_shut', 0, open ? 0.5 : 0.8),
    });
    this.layout();
    this.track('level_start');
  }

  /**
   * 底栏怎么排：道具键贴着屏幕下沿（安全区上面）；局内底下放横幅时（herd.json 的 bannerInGame，现在关着）整排挪到横幅上面，
   * 场地跟着往上让。横幅没拉到的这一关不放、不留空（晚到的横幅突然冒出来会挤动道具键、容易误点），在后台拉着，下一关用
   */
  private measure(rest = true): void {
    let foot = Screen.bottom + PROP_FOOT;
    this.bannerOn = false;
    // 横幅在后台拉好：暂停、过关时用（前几关不出就不拉，ui/banner.ts）
    loadBanner(this.level);
    if (this.cfg.bannerInGame) {
      const top = bannerTop(this.level);
      if (top !== null) {
        foot = Math.max(foot, top + BANNER_GAP);
        this.bannerOn = true;
      }
    }
    this.propY = foot + PROP_H / 2;
    this.propTop = foot + PROP_H;
    this.barBottom = Math.max(BOTTOM_BAR + Screen.safeBottom, this.propTop + PROP_HEAD + Screen.H / 2);
    if (rest) this.restBanner();
  }

  /** 横幅回到这一关平时的样子（开局、暂停弹窗关掉以后）：局内放着横幅的接着放，没有的收起 */
  private restBanner(): void {
    if (this.bannerOn) showBanner('bn_result');
    else hideBanner();
  }

  /**
   * 窗口、安全区变了（折叠屏展开、换导航方式；Boot.ts 的 watchScreen）：只重排顶栏、道具键、提示和镜头，
   * 这一局（牛的位置、计时、挣到手的金币、用掉的道具）不动。返回 false 外壳会把这一页销毁重开，等于重打（issue #2）
   */
  override relayout(): boolean {
    if (!this.stage || !this.world) return false;
    size(this.stage, Screen.W, Screen.H);
    // 过关、失败的面板已经出来了：这一局结算完了，面板留着（不重开，不然过了的关又打一遍）
    if (this.ended) return true;
    this.clearGuide();
    this.stuckShown = false;
    const msg = this.promptMsg;
    // 暂停弹窗开着时横幅归弹窗管，这里不动它
    this.measure(!this.paused && popupCount() === 0);
    this.hud?.destroy();
    this.buildHud();
    this.world.refit(TOP_BAR + Screen.safeTop, this.barBottom);
    this.say(msg);
    if (this.s.status === Status.STUCK && !this.mode) this.showStuck();
    return true;
  }

  /** 顶栏、道具键、连击条（都在 this.hud 里，窗口变了整块重建） */
  private buildHud(): void {
    const hud = box('hud', this.stage!, Screen.W, Screen.H);
    this.hud = hud;
    const hudY = Screen.top - HUD_ROW;

    // 连击条先建（压在金币条下面一层）：平时收在金币条后面，连上了从它底下滑出来
    const word = tr('HERD_COMBO');
    this.chip = new ComboChip(hud, Screen.left + EDGE + CHIP_W / 2, hudY - COIN_H / 2 - 6 - CHIP_H / 2, hudY, this.cfg.comboBonus.every, word);

    // 顶栏：左边金币条，中间关号（白字深描边直接压在场景上），右边设置键（点了暂停）
    this.coins = coinBar(hud, '');
    const cw = sizeOf(this.coins.node).w;
    at(this.coins.node, Screen.left + EDGE + cw / 2, hudY);
    this.refreshCoins();
    const lv = levelLabel(hud, tr('UI_LEVEL', this.level), Screen.innerW - 2 * (cw + EDGE + 24));
    at(lv.node, 0, hudY + 2);
    at(keyButton(hud, 'blue', 'kit/ic_gear', 76, () => this.pause()), Screen.right - EDGE - 38, hudY);

    // 底下三个道具
    this.keys.clear();
    const gap = Math.min(18, (Screen.innerW - EDGE * 2 - PROP_W * 3) / 2);
    PROPS.forEach((id, k) => {
      const key = propKey(hud, `herd2/icon_${id}`, tr(PROP_NAME[id]), () => this.useProp(id));
      at(key.node, (k - 1) * (PROP_W + gap), this.propY);
      this.keys.set(id, key);
    });
    this.refreshProps();
  }

  private layout(): void {
    const stage = this.stage!;
    this.buildHud();

    // 机器人代打：隔一会儿点一只
    if (App.flags.autoplay) {
      tween(stage)
        .delay(1.2)
        .repeatForever(
          tween(stage)
            .call(() => this.botTap())
            .delay(this.cfg.botStep),
        )
        .start();
    }

    // 每秒：计闲置、叫一声；每 0.1 秒：连击条
    tween(stage)
      .repeatForever(
        tween(stage)
          .delay(1)
          .call(() => this.tick()),
      )
      .start();
    tween(stage)
      .repeatForever(
        tween(stage)
          .delay(0.1)
          .call(() => this.tickCombo(0.1)),
      )
      .start();
  }

  /** 开局：第 1 关点按引导、难关横幅、第一次大场地的双指引导 */
  private opening(): void {
    const hard = this.cfg.hardLevels[String(this.level)];
    if (hard) this.harder(hard);
    // 机器人代打不出引导
    if (App.flags.autoplay) return;
    if (this.level === 1) {
      this.tutorialStep = 0;
      this.pointNext();
    } else if (this.lv.w >= 10 && !App.save.data.seenTips.herd_pinch) {
      fx.delay(this.stage!, hard ? 1.6 : 0.6, () => this.pinchGuide());
    } else {
      const fresh = newcomer(this.s.units, App.save.data.seenTips, this.s.cages, this.s.movers);
      if (fresh) fx.delay(this.stage!, hard ? 1.6 : 0.6, () => this.introduce(fresh));
    }
  }

  /** 这一关有没见过的体型、特殊的牛：手指着一只说一句，几秒后收（点一下也收），记进存档不再出 */
  private introduce(f: Newcomer): void {
    if (!this.world || this.busy || this.ended) return;
    if (f.cage === undefined && f.mover === undefined && !this.s.units[f.unit]) return;
    const p =
      f.mover !== undefined ? this.world.tractorUi(f.mover, this.stage!) : f.cage !== undefined ? this.world.cageUi(f.cage, this.stage!) : this.world.unitUi(f.unit, this.stage!);
    if (!p) return;
    this.clearGuide();
    const n = this.hand(p.x, p.y, tr(f.text));
    this.guide = n;
    App.save.data.seenTips[f.key] = true;
    App.save.write();
    fx.delay(n, 4, () => {
      if (this.guide === n) this.clearGuide();
    });
  }

  private refreshProps(): void {
    for (const [id, key] of this.keys) key.set(propCount(this.cfg, id));
  }

  private refreshCoins(): void {
    this.coins.set(fmtCoins(App.save.data.coins + this.earned - this.landing * this.cfg.coinPerExit));
  }

  /** 金币条上金币图标的位置（舞台坐标）：金币都往这儿飞 */
  private coinSpot(): Vec3 {
    const p = this.coins.node.position;
    const i = this.coins.icon ? this.coins.icon.position : Vec3.ZERO;
    return new Vec3(p.x + i.x, p.y + i.y, 0);
  }

  /**
   * 一局的统计（Firebase 推荐的 level_start、level_end，docs/05 第 7 节）。机器人代打、测试模式、试关的临时存档不记，
   * 不混进真实玩家的数
   */
  private track(event: string, params: Record<string, string | number | boolean> = {}): void {
    if (App.flags.autoplay || App.save.inSandbox || TestMode.isOn()) return;
    App.platform.track(event, { level_name: String(this.level), level: this.level, coins: App.save.data.coins, ...params });
  }

  /**
   * 一只走进农舍：从门口飞一个金币到左上角。只管显示：金币在规则判定走出去时（play 的 exit）就记了，
   * 不等动画——快速清场时先出发、后进棚的那只可能比过关结算还晚到，等它就漏算（issue #2）
   */
  private home(_i: number): void {
    this.landing = Math.max(0, this.landing - 1);
    const stage = this.stage;
    if (!stage || !this.world) return;
    const from = this.world.doorUi(stage);
    const c = img(stage, 'herd2/coin', 46, 46, 'flycoin');
    at(c, from.x, from.y);
    const to = this.coinSpot();
    fx.flyArc(c, to.x, to.y, 0.45, 80, 'quadIn', () => {
      c.destroy();
      this.refreshCoins();
      if (this.coins.icon) fx.punch(this.coins.icon, 1.2, 0.14);
      sfx('coin');
    }, 0.62);
  }

  private tick(): void {
    // 农场的鸟叫、鸡叫：暂停、结算时也照常（只是背景）
    ambienceTick(1);
    if (this.busy) return;
    this.seconds++;
    // 计时炸弹走秒（第一下动了才走；暂停、弹窗、结算、点了道具在挑牛的时候不走）。只换数字，炸了照炸弹的输法
    const timer = this.mode ? [] : elapse(this.s, 1);
    if (timer.length && this.world) {
      const dur = this.world.play(timer);
      if (this.s.status === Status.LOST) this.blowUp(dur);
    }
    // 场上隔 6–10 秒有牛叫一声
    if (--this.mooIn <= 0) {
      const [lo, hi] = this.cfg.mooEvery;
      this.mooIn = lo + Math.floor(Math.random() * (hi - lo + 1));
      sfx('moo', 0, 0.45);
      this.world?.moo();
    }
    if (this.mode || this.hinting || this.tutorialStep >= 0) return;
    if (++this.idle < this.cfg.hintIdle) return;
    // 闲 11 秒：找一只能直接出去的，让它往前探（参考游戏 GameManager 计时回调）
    const can = exitable(this.s);
    if (can.length > 0) {
      this.world?.hint(can[0]);
      this.hinting = true;
    }
  }

  /**
   * 机器人代打（测试模式设置里的「机器人代打」，docs/10 第 9 节）：点求解器给的那一只；
   * 求解器说没路了就重打这一关
   */
  private botTap(): void {
    if (!App.flags.autoplay || this.busy || this.mode) return;
    const i = hint(this.s);
    if (i < 0) {
      void this.start(this.level);
      return;
    }
    this.tapUnit(i);
  }

  /** 代打过关：过一会儿自动下一关；打到 autoTo（不给就是做好的最后一关）回主页、停下 */
  private botNext(): void {
    const level = this.level;
    const last = App.flags.autoTo || this.cfg.levels;
    const run = this.run;
    fx.delay(this.root, 2.4, () => {
      if (run !== this.run || !App.flags.autoplay) return;
      if (level >= last) {
        App.flags.autoplay = false;
        ui.go('home');
      } else void this.start(level + 1);
    });
  }

  private touched(): void {
    this.idle = 0;
    if (this.hinting) this.world?.clearHint();
    this.hinting = false;
  }

  // ---------------------------------------------------------------- 点

  private tapUnit(i: number): void {
    if (this.busy) return;
    this.touched();
    this.clearStuck();
    if (this.mode) {
      const mode = this.mode;
      const ev = mode === 'remove' ? useRemove(this.s, i) : useFlip(this.s, i);
      if (ev.length === 0) return;
      // 移除用一次拿走两只：第一只时扣道具，拿够了（或者场上没了）才退出选择
      const first = mode === 'flip' || this.picks === this.cfg.removeCount;
      if (first) this.spend(mode);
      this.picks = mode === 'remove' ? this.picks - 1 : 0;
      if (this.picks <= 0 || this.s.left === 0) this.setMode(null);
      else this.say(tr('HERD_PICK_REMOVE_2'));
      sfx(mode === 'remove' ? 'blow' : 'shuffle');
      this.play(ev);
      return;
    }
    const ev = tap(this.s, i);
    if (ev.length === 0) return;
    const first = ev[0];
    if (first.type === 'refuse') {
      const why = first.why;
      const key = { lock: 'HERD_LOCKED', cage: 'HERD_CAGED', rope: 'HERD_ROPED', sleep: 'HERD_ASLEEP', calf: 'HERD_CALF' }[why];
      ui.toast(why === 'lock' || why === 'cage' ? tr(key, first.n ?? 0) : tr(key));
      sfx('moo', 0, 0.6);
    } else {
      sfx('hoof');
    }
    this.play(ev);
    if (this.tutorialStep >= 0) this.pointNext();
  }

  private useProp(id: Prop): void {
    if (this.busy) return;
    this.touched();
    this.clearStuck();
    // 用完了：弹购买（金币买，或者看广告领一个）
    if (propCount(this.cfg, id) <= 0) {
      this.buyProp(id);
      return;
    }
    if (id === 'shuffle') {
      this.setMode(null);
      const ev = useShuffle(this.s, this.cfg.shuffleMax);
      if (ev.length === 0) {
        ui.toast(tr('HERD_SHUFFLE_NONE'));
        return;
      }
      this.spend(id);
      sfx('shuffle');
      this.play(ev);
      return;
    }
    // 移除已经拿走一只了就不能反悔收回
    if (this.mode === 'remove' && this.picks < this.cfg.removeCount) return;
    this.setMode(this.mode === id ? null : id);
  }

  private spend(id: Prop): void {
    spendTool(App.save.data, `herd_${id}`);
    App.save.write();
    this.refreshProps();
  }

  /**
   * 道具用完了（docs/01 第 7 节，和底座买技能是同一个弹窗）：绿色键花金币买一个；金币不够弹「金币不足」，看广告直接领这一个；
   * 黄色键不花金币、看广告领一个（rv_tool）。这一版没有广告就只有金币买，弹窗矮一截
   */
  private buyProp(id: Prop): void {
    const price = this.cfg.propPrice[id] ?? 0;
    const hasAds = offerAd('rv_tool');
    const dy = hasAds ? 0 : -55;
    const icon = `herd2/icon_${id}`;
    this.paused = true;
    const p = openPopup({ w: 600, h: hasAds ? 560 : 450, title: tr('SKILL_BUY_TITLE', tr(PROP_NAME[id])), onClose: () => (this.paused = false) });
    // 道具图是横的：按高度给，宽度跟比例
    at(img(p.body, icon, undefined, 150, 'icon'), 0, 100 + dy);
    const grant = (): void => {
      App.save.data.tools[`herd_${id}`] = propCount(this.cfg, id) + 1;
      App.save.write();
      p.close();
      this.refreshProps();
      const key = this.keys.get(id);
      if (key) fx.punch(key.node, 1.12, 0.2);
    };
    const buy = button(p.body, {
      color: 'green',
      w: 420,
      h: 100,
      icon: 'herd2/coin',
      label: String(price),
      onTap: () => {
        const d = App.save.data;
        // 这一关挣到手还没入账的也算上（金币条上显示的就是加上它的数）
        const short = price - d.coins - this.earned;
        if (short > 0) {
          needCoins(short, undefined, { icon, placement: 'rv_tool', grant });
          return;
        }
        d.coins += this.earned;
        this.earned = 0;
        // 还在路上的那几只已经算进去了，金币条不再等它们
        this.landing = 0;
        spendCoins(d, price);
        sfx('coin');
        this.refreshCoins();
        grant();
      },
    });
    at(buy.node, 0, -60 + dy);
    if (!hasAds) return;
    const ad = button(p.body, {
      color: 'yellow',
      w: 420,
      h: 92,
      icon: 'kit/ic_video',
      label: tr('SKILL_AD'),
      onTap: async () => {
        if (!(await watchAd('rv_tool'))) return;
        grant();
      },
    });
    at(ad.node, 0, -170);
  }

  /** 选目标的状态：道具键上面出一条提示 */
  private setMode(mode: 'remove' | 'flip' | null): void {
    this.mode = mode;
    this.picks = mode === 'remove' ? this.cfg.removeCount : 0;
    this.say(mode === 'remove' ? tr('HERD_PICK_REMOVE_1') : mode === 'flip' ? tr('HERD_PICK_FLIP') : null);
  }

  /** 道具键上面一条提示（在底栏里，不压场地，也不挡左上的连击条）；null 收起 */
  private say(msg: string | null): void {
    if (this.prompt?.isValid) this.prompt.destroy();
    this.prompt = null;
    this.promptMsg = msg;
    if (!msg) return;
    const h = PROP_HEAD - 12;
    const n = textPill(this.stage!, 'skin/f_hud', msg, 28, h, Screen.innerW - EDGE * 2, 300);
    // 道具键右上角的数量牌比键顶高出 14，提示条让开它
    at(n, 0, this.propTop + 18 + h / 2);
    fx.popIn(n, 0, 0.2);
    this.prompt = n;
  }

  private play(ev: GameEvent[]): void {
    if (!this.world) return;
    const dur = this.world.play(ev);
    for (const e of ev) {
      if (e.type !== 'exit') continue;
      // 走出去就记账（进棚的飞币只管显示，见 home）
      this.earned += this.cfg.coinPerExit;
      this.landing++;
      this.addCombo();
    }
    const run = this.run;
    if (ev.some((e) => e.type === 'win')) {
      this.ended = true;
      this.say(null);
      this.clearGuide();
      // 最后一只进了棚：门关上（有门的场景），再出过关面板
      const shut = this.world.closeDoors(dur);
      fx.delay(this.stage!, dur + shut + 0.35, () => run === this.run && this.win());
    } else if (this.s.status === Status.LOST) {
      this.blowUp(dur);
    } else if (this.s.status === Status.STUCK) {
      // 没有能动的了：等动画停了，手指指道具（参考游戏 GameUI.ShowPropAutoPanel）
      fx.delay(this.stage!, dur + 0.3, () => run === this.run && this.s.status === Status.STUCK && !this.mode && this.showStuck());
    } else if (!this.mode) {
      this.say(null);
    }
  }

  // ---------------------------------------------------------------- 连击（连得多额外给金币，core/herd/combo.ts）

  /**
   * 放走一只算一击，comboSec 秒内再放走算连上。从第 2 击起左上金币条下面滑出连击条：每放走一只亮一格，
   * 亮满（每连够 comboBonus.every 只）额外给金币，金币从连击条飞进金币条。画面只动左上角这一小块，不盖场地、不挡操作
   */
  private addCombo(): void {
    this.combo++;
    this.comboLeft = this.cfg.comboSec;
    const n = this.combo;
    this.bestCombo = Math.max(this.bestCombo, n);
    // 第一只还不算连击
    if (n < 2 || !this.chip) return;
    const b = this.cfg.comboBonus;
    const every = Math.max(1, b.every);
    const got = comboCoins(b, n);
    const next = comboNext(b, n).coins;
    if (got > 0) {
      // 到一档：格子全亮，金币飞进金币条，「+N」换成下一档
      this.chip.set(n, every, got);
      this.chip.pay(next);
      this.payCombo(got);
      sfx('tier', Math.min(4, Math.round(n / every)));
      buzz('medium');
    } else {
      this.chip.set(n, n % every, next);
      // 命中音沿音阶一级级往上
      sfx('hit', n - 2);
      buzz('light');
    }
  }

  /** 连击奖励 n 个金币：从连击条的金币图标一个个飞进上面的金币条，到了金币条跳一下、数字跟上、旁边冒一个「+N」 */
  private payCombo(n: number): void {
    this.earned += n;
    this.comboEarned += n;
    const stage = this.stage;
    const chip = this.chip;
    if (!stage || !chip) return;
    const run = this.run;
    const to = this.coinSpot();
    const from = chip.coinSpot();
    const count = Math.min(n, 6);
    for (let i = 0; i < count; i++) {
      fx.delay(stage, 0.1 + i * 0.07, () => {
        if (run !== this.run) return;
        const c = img(stage, 'herd2/coin', 34, 34, 'combocoin');
        at(c, from.x, from.y);
        fx.flyArc(c, to.x, to.y, 0.32, 40, 'quadIn', () => {
          c.destroy();
          if (run !== this.run) return;
          if (this.coins.icon) fx.punch(this.coins.icon, 1.25, 0.14);
          sfx('coin');
          if (i === count - 1) this.refreshCoins();
        }, 1.3);
      });
    }
    // 金币条右边冒一个「+N」往上飘
    fx.delay(stage, 0.1 + count * 0.07 + 0.2, () => {
      if (run !== this.run) return;
      const plus = text(null, `+${n}`, 36, { color: COLOR.yellow });
      const p = this.coins.node.position;
      fx.floatUp(stage, plus.node, p.x + sizeOf(this.coins.node).w / 2 + 34, p.y - 2, 34, 0.8);
    });
  }

  private tickCombo(dt: number): void {
    // 暂停、弹窗开着的时候连击不掉
    if (this.comboLeft <= 0 || this.paused) return;
    this.comboLeft -= dt;
    this.chip?.time(this.comboLeft / this.cfg.comboSec);
    if (this.comboLeft > 0) return;
    this.combo = 0;
    this.chip?.hide();
  }

  // ---------------------------------------------------------------- 引导

  private clearGuide(): void {
    if (this.guide?.isValid) this.guide.destroy();
    this.guide = null;
  }

  /** 一句引导的话：白色圆头条、深蓝字（底座的信息条），宽度跟着字 */
  private tip(parent: Node, msg: string, x: number, y: number): Node {
    const n = textPill(parent, 'skin/f_dock', msg, 30, 76, Screen.innerW - EDGE * 2, 280);
    const w = sizeOf(n).w;
    // 贴着屏幕边的时候往里收，别伸出去
    at(n, Math.max(Screen.left + EDGE + w / 2, Math.min(Screen.right - EDGE - w / 2, x)), y);
    return n;
  }

  /**
   * 一只白色的手，指尖点在 (x, y) 上、一下一下点的样子，上面一句话。
   * down：手倒过来从上往下指（指屏幕最下面的道具键时用：手在键的上面，不压住键上的图标和字）
   */
  private hand(x: number, y: number, msg: string | null, down = false): Node {
    const n = box('guide', this.stage!);
    const h = img(n, 'herd2/hand_point', HAND_W, HAND_H, 'hand');
    const s = down ? -1 : 1;
    if (down) h.setScale(1, -1, 1);
    // 点下去时指尖正好在目标上；抬起来时顺着手指的方向退一点
    const on = new Vec3(x - HAND_TIP_X, y - s * HAND_TIP_Y, 0);
    const off = new Vec3(x - HAND_TIP_X - 8, y - s * (HAND_TIP_Y + 14), 0);
    h.setPosition(off);
    tween(h)
      .repeatForever(tween(h).to(0.35, { position: on }).to(0.35, { position: off }))
      .start();
    // 话放在顶栏下面一行：比连击条（顶栏里）低，两样同时出现时不叠
    if (msg) this.tip(n, msg, 0, Screen.top - TOP_BAR - 70);
    return n;
  }

  /** 第 1 关：先后指两只能走的牛，之后说一句目标（参考游戏 GameUI.showGuide、chageGuideFrame） */
  private pointNext(): void {
    this.clearGuide();
    if (!this.world || this.ended) return;
    if (this.tutorialStep >= 2) {
      this.tutorialStep = -1;
      const n = this.hand(-2000, 0, tr('HERD_GOAL'));
      this.guide = n;
      fx.delay(n, 2.5, () => n.isValid && this.clearGuide());
      return;
    }
    const can = exitable(this.s);
    if (can.length === 0) {
      this.tutorialStep = -1;
      return;
    }
    const p = this.world.unitUi(can[0], this.stage!);
    if (!p) return;
    this.guide = this.hand(p.x, p.y, this.tutorialStep === 0 ? tr('HERD_TAP_TO_MOVE') : null);
    this.tutorialStep++;
  }

  /** 第一次遇到大场地：两根手指往外张，提示能放大（不挡点，手指一捏就收） */
  private pinchGuide(): void {
    if (!this.world || this.busy) return;
    this.clearGuide();
    const n = box('guide', this.stage!);
    const dim = tint(n, 3000, 4000, new Color(0, 0, 0, 255), 'dim');
    opacity(dim).opacity = 70;
    const c = this.world.boardUi(this.stage!);
    const h = img(n, 'herd2/hand_pinch', 220, 220, 'hand');
    at(h, c.x, c.y);
    tween(h)
      .repeatForever(tween(h).to(0.5, { scale: new Vec3(1.12, 1.12, 1) }).to(0.5, { scale: new Vec3(1, 1, 1) }))
      .start();
    this.tip(n, tr('HERD_PINCH'), c.x, c.y + 190);
    this.guide = n;
    fx.delay(n, 4, () => {
      if (this.guide === n) this.clearGuide();
    });
  }

  private zoomed(): void {
    const tips = App.save.data.seenTips;
    if (!tips.herd_pinch) {
      tips.herd_pinch = true;
      App.save.write();
    }
    if (this.guide?.getChildByName('hand') && this.guide.name === 'guide' && this.tutorialStep < 0) this.clearGuide();
  }

  /** 没得走了：手从上往下指着中间那个道具键的上沿（不压住键上的图标和字），上面一句话 */
  private showStuck(): void {
    if (this.stuckShown || this.busy) return;
    this.stuckShown = true;
    this.clearGuide();
    this.guide = this.hand(0, this.propTop - 12, tr('HERD_STUCK'), true);
  }

  private clearStuck(): void {
    if (!this.stuckShown) return;
    this.stuckShown = false;
    this.clearGuide();
  }

  /** 开局横幅「难度提升」：从右边滑进来，停一下，滑出去（参考游戏 GameUI.DoDifficultyTipShowAction）。底座的琥珀色 / 红色牌子 */
  private harder(tier: number): void {
    const stage = this.stage!;
    const w = 580;
    const h = 108;
    const n = plate(stage, tier >= 3 ? 'skin/j_btn_red' : 'skin/j_btn_amber', w, h, 'harder');
    const l = text(n, tr('HERD_HARDER'), 48, { sharp: 2 });
    fit(l, (w - 60) / l.node.scale.x, 96, 44);
    at(l.node, 0, h * 0.055);
    const y = 160;
    n.setPosition(Screen.right + 400, y, 0);
    tween(n)
      .delay(0.1)
      .to(0.4, { position: new Vec3(0, y, 0) }, { easing: 'backOut' })
      .delay(1)
      .to(0.3, { position: new Vec3(Screen.left - 400, y, 0) }, { easing: 'quadIn' })
      .call(() => n.destroy())
      .start();
    sfx('warn');
  }

  // ---------------------------------------------------------------- 暂停、过关

  /**
   * 暂停：底座的暂停弹窗（ui/popups.ts 的 settingsPopup('pause')，docs/09 第 8 节）——音乐、音效、震动三个开关，
   * 下面「回主页」「重试」，右上角关掉接着玩
   */
  private pause(): void {
    if (this.busy) return;
    this.touched();
    this.paused = true;
    settingsPopup('pause', {
      onClose: () => {
        this.paused = false;
        this.restBanner();
        this.showKeys(true);
      },
      onHome: () => {
        // 机器人代打：暂停 → 回主页就停
        App.flags.autoplay = false;
        this.quit();
        ui.go('home');
      },
      onRetry: () => {
        this.quit();
        void this.start(this.level);
      },
    });
    // 暂停弹窗底下放横幅（docs/01 第 7 节，和底座一样；前几关不出）。没拉到、会挨着弹窗的不放。
    // 横幅正好盖在道具键那一排上（压暗了、这会儿也用不上）：压着半截不好看，收起来，关掉弹窗再放回去
    const top = bannerTop(this.level);
    if (top !== null && top + BANNER_GAP <= -PAUSE_H / 2) {
      showBanner('bn_result', 1);
      if (!this.bannerOn) this.showKeys(false);
    }
  }

  /** 道具键整排收起 / 放回去（暂停弹窗、过关页底下放横幅时收起） */
  private showKeys(on: boolean): void {
    for (const [, key] of this.keys) key.node.active = on;
  }

  /** 炸弹炸了（docs/01 第 1 节「炸弹」）：等炸完，出复活窗 / 失败窗 */
  private blowUp(dur: number): void {
    const run = this.run;
    this.say(null);
    this.clearGuide();
    fx.delay(this.stage!, dur + 0.5, () => run === this.run && this.s.status === Status.LOST && this.lose());
  }

  /**
   * 输了（炸弹炸了）：每关能看一次广告复活，炸了的炸弹补回开局的数接着玩；不复活、没有广告就是失败窗：重试 / 回主页。
   * 出圈玩法没有生命，输了不扣命。机器人代打不该碰上（求解器绕开炸弹），碰上了就重打这一关
   */
  private lose(): void {
    if (App.flags.autoplay) {
      const run = this.run;
      fx.delay(this.root, 1, () => run === this.run && void this.start(this.level));
      return;
    }
    this.paused = true;
    if (!this.revived && offerAd('rv_revive')) {
      // 计时炸弹炸的：说时间回满；背炸弹的炸的：说炸弹补满
      const timer = this.s.units.some((u) => u?.tag === TAG.TIMER && u.n === 0);
      revivePopup({
        line: tr(timer ? 'REVIVE_TIMER' : 'REVIVE_BOMB'),
        onRevive: () => {
          this.revived = true;
          this.paused = false;
          this.play(revive(this.s));
        },
        onGiveUp: () => this.fail(),
      });
    } else this.fail();
  }

  private fail(): void {
    this.ended = true;
    this.paused = true;
    this.track('level_end', { success: false, result: 'bomb', seconds: this.seconds, combo: this.bestCombo });
    failPopup({
      why: tr('UI_LOSE_BOMB'),
      onRetry: () => void this.start(this.level),
      onHome: () => ui.go('home'),
    });
  }

  /** 中途离开、重来：记一笔没过关 */
  private quit(): void {
    if (!this.ended) this.track('level_end', { success: false, result: 'quit', seconds: this.seconds, combo: this.bestCombo });
  }

  /** 盖一层压暗的底，挡住下面的点击 */
  private cover(): Node {
    const o = box('overlay', this.stage!);
    const dim = tint(o, 3000, 4000, COLOR.dim, 'dim');
    blockInput(dim);
    fx.fadeIn(dim, 0.2, 0, 255);
    return o;
  }

  /**
   * 过关：金色飘带「GREAT!」、这一关的金币（连击给的单列在旁边）、欢呼的牛、进度奖励条；
   * 按钮是底座的：绿色「下一关」，下面蓝色主页键和黄色「看广告领双倍」（rv_double_coin）；底下放横幅（bn_result）。
   * 离开时按频控出插屏（int_level_end，docs/01 第 7 节）
   */
  private win(): void {
    if (App.flags.autoplay) this.botNext();
    // 先结算、写存档，再出面板：出面板的时候划掉游戏，这一关不白打
    const d = App.save.data;
    const got = this.earned;
    const bonus = Math.min(got, this.comboEarned);
    d.coins += got;
    const first = this.level >= d.level;
    if (first) d.level = this.level + 1;
    const prog = milestoneProgress(this.cfg, this.level);
    if (first && prog.got) d.coins += this.cfg.milestoneCoins;
    this.track('level_end', { success: true, result: 'win', seconds: this.seconds, combo: this.bestCombo });
    App.save.write();
    App.reportMaxLevel();
    this.earned = 0;
    this.landing = 0;
    this.comboEarned = 0;
    this.refreshCoins();
    this.combo = 0;
    this.comboLeft = 0;
    this.chip?.hide();
    sfx('win');
    const o = this.cover();

    // 金币条再画一份在压暗的底上面（同一个位置）：领双倍时金币往这儿飞
    const purse = coinBar(o, fmtCoins(d.coins));
    at(purse.node, this.coins.node.position.x, this.coins.node.position.y);

    // 按钮在底下道具栏的上面，不压住道具：上面一排「下一关」，下面一排主页和领双倍
    const double = got > 0 && !App.flags.autoplay && offerAd('rv_double_coin');
    const rowB = this.propTop + 26 + 46;
    const rowA = double ? rowB + 46 + 18 + 58 : rowB;
    const buttonsTop = rowA + (double ? 58 : 46);
    // 过关页底下放横幅（docs/01 第 7 节，和底座的结算页一样；前几关不出）：拉到了、挨不着按钮才放。
    // 它盖在道具键那一排上，道具键这时已经用不上了，收起来
    const bn = this.bannerOn ? null : bannerTop(this.level);
    if (bn !== null && bn + BANNER_GAP <= rowB - 46) {
      showBanner('bn_result');
      this.showKeys(false);
    }

    // 飘带、金币、欢呼的牛、进度条、提示字是一组，放在顶栏和按钮之间的正中；放不下（矮屏）整组缩小
    const g = box('win', o);
    const groupTop = 210;
    const groupBottom = -790;
    const roomTop = Screen.top - 104;
    const roomBottom = buttonsTop + 24;
    const k = Math.min(1, (roomTop - roomBottom) / (groupTop - groupBottom));
    at(g, 0, (roomTop + roomBottom) / 2 - ((groupTop + groupBottom) / 2) * k);
    g.setScale(k, k, 1);
    fx.confetti(o, 0, g.position.y + 20 * k, 60);

    // 飘带上方放射的几道黄光
    const rays = box('rays', g);
    for (const a of [-34, 0, 34]) {
      const rad = (a * Math.PI) / 180;
      streak(rays, a === 0 ? 50 : 42, 17, Math.sin(rad) * 172, 6 + Math.cos(rad) * 172, 90 - a);
    }
    fx.popIn(rays, 0.25, 0.3);
    const ribbon = img(g, 'herd2/ribbon_gold', 680, 252, 'ribbon');
    fx.popIn(ribbon, 0.05, 0.35);
    // 「GREAT!」是图（client/tools/title_art.py），沿飘带的弧排字；常见的庆祝词各语言都不翻
    const title = img(ribbon, 'herd2/title_great', 680, 252, 'title');
    fx.popIn(title, 0.2, 0.3);

    // 这一关的金币：金币图 + 「+N」；连击给的单列成右边一个小牌子「COMBO +N」，让人看见连击挣了多少
    const line = box('coins', g);
    at(line, 0, -184);
    const coinW = 112;
    const coin = img(line, 'herd2/coin', coinW, coinW, 'coin');
    const plus = text(line, `+${got}`, 84, { outline: hex('#5A2C08'), sharp: 2 });
    let tag: Node | null = null;
    if (bonus > 0) {
      tag = textPill(line, 'skin/f_hud', `${tr('HERD_COMBO')} +${bonus}`, 26, 50, 320, 0, { color: COLOR.yellow });
      fx.popIn(tag, 0.55, 0.3);
    }
    const lineUp = (): void => {
      const pw = textWidth(plus);
      const tw = tag ? sizeOf(tag).w : 0;
      const total = coinW + 12 + pw + (tag ? 18 + tw : 0);
      let x = -total / 2;
      at(coin, x + coinW / 2, -2);
      x += coinW + 12;
      at(plus.node, x + pw / 2, 2);
      x += pw + 18;
      if (tag) at(tag, x + tw / 2, -2);
    };
    lineUp();

    // 3D 吉祥物（mascot3d.ts）：后腿站起来、举着前腿挥、一蹦一蹦；脚藏在进度条后面
    const mascot = mascot3d(g, 'cheer', 560, 560);
    at(mascot, 0, -460);
    fx.popIn(mascot, 0.15, 0.35);

    if (prog.need > 0) {
      const y = -680;
      const bar = progressBar(g, 520, 56, 'green');
      bar.set(prog.have / prog.need);
      at(bar.node, -40, y);
      at(text(bar.node, `${prog.have}/${prog.need}`, 34).node, 0, 2);
      const chest = img(g, 'herd2/chest', 150, 150, 'chest');
      at(chest, 262, y + 12);
      const left = prog.need - prog.have;
      const tip = prog.got ? `+${this.cfg.milestoneCoins}` : left === 1 ? tr('HERD_REWARD_IN_1') : tr('HERD_REWARD_IN', left);
      const tl = text(g, tip, 36, { outline: hex('#27461A') });
      fit(tl, 560, 36, 22);
      at(tl.node, 0, y - 74);
      if (prog.got) fx.punch(chest, 1.3, 0.3);
    }

    // 按钮（底座的平面按钮）。「下一关」放在一个壳里呼吸：按钮自己按下时要缩放，两样动画不能抢同一个节点
    const nextW = double ? 440 : 314;
    const shell = box('next', o);
    at(shell, double ? 0 : 63, rowA);
    button(shell, { color: 'green', w: nextW, h: double ? 116 : 92, label: tr('HERD_NEXT'), fontSize: double ? 48 : 40, onTap: () => void this.leaveWin(true) });
    fx.breathe(shell, 0.035, 1.2);
    // 主页：只放图标，不写字（各语言都认得，也不会放不下）
    const home = button(o, { color: 'blue', w: 112, h: 92, icon: 'herd2/icon_home', iconSize: 50, onTap: () => void this.leaveWin(false) });
    at(home.node, -164, rowB);
    if (!double) return;
    const ad: Btn = button(o, {
      color: 'yellow',
      w: 314,
      h: 92,
      icon: 'kit/ic_video',
      label: tr('WIN_DOUBLE'),
      fontSize: 38,
      onTap: async () => {
        if (!ad.enabled || !(await watchAd('rv_double_coin'))) return;
        // 看完再发一份同样多的；按钮灰掉，写上多领的数
        ad.setEnabled(false);
        if (ad.icon) ad.icon.active = false;
        ad.setLabel(`+${got}`);
        Meta.doubleCoins(App.save.data, got);
        App.save.write();
        fx.countUp(plus, got, got * 2, 0.6, (v) => `+${v}`);
        fx.delay(o, 0.65, lineUp);
        this.flyToPurse(o, g, line, coin, purse, fmtCoins(App.save.data.coins));
        this.refreshCoins();
      },
    });
    at(ad.node, 63, rowB);
  }

  /** 领双倍：金币从过关页那枚大金币飞进左上角的金币条，到了数字跟上 */
  private flyToPurse(o: Node, g: Node, line: Node, coin: Node, purse: Capsule, total: string): void {
    const k = g.scale.x;
    const from = new Vec3(g.position.x + (line.position.x + coin.position.x) * k, g.position.y + (line.position.y + coin.position.y) * k, 0);
    const pi = purse.icon ? purse.icon.position : Vec3.ZERO;
    const to = new Vec3(purse.node.position.x + pi.x, purse.node.position.y + pi.y, 0);
    const count = 8;
    for (let i = 0; i < count; i++) {
      const c = img(o, 'herd2/coin', 48, 48, 'flycoin');
      at(c, from.x + (Math.random() - 0.5) * 70, from.y + (Math.random() - 0.5) * 50);
      fx.flyArc(c, to.x, to.y, 0.5 + i * 0.05, 90, 'quadIn', () => {
        c.destroy();
        if (purse.icon?.isValid) fx.punch(purse.icon, 1.25, 0.14);
        if (i === 0) sfx('coin');
        if (i === count - 1 && purse.node.isValid) purse.set(total);
      });
    }
  }

  /**
   * 离开过关页（下一关 / 回主页）：先按频控看该不该出插屏（ads.json 的 interstitial：从第几关起、两次之间隔多少秒和几关、
   * 刚看完激励视频不出、买了去广告不出），出完再走。机器人代打不出
   */
  private async leaveWin(next: boolean): Promise<void> {
    if (this.leaving) return;
    this.leaving = true;
    const run = this.run;
    const level = this.level;
    try {
      if (!App.flags.autoplay) await interstitialAfterLevel(level);
    } finally {
      this.leaving = false;
    }
    // 等广告的时候已经换了关、离开了这一页（代打、返回键）：不再跳
    if (run !== this.run) return;
    if (next) void this.start(level + 1);
    else ui.go('home');
  }
}
