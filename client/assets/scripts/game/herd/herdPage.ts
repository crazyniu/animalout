// 出圈玩法的局内页（照已确认的设计图 art/approved/design/ingame_a.jpg、win.jpg、pause.jpg、pinch_guide.jpg）：
// 3D 场景在下面（world3d.ts），上面一层界面：左上暂停键、金币条，中间关号；底下三个黄色道具键；连击条、提示、引导、过关和暂停面板。
// 玩法照参考游戏（docs/14）：闲 11 秒提示一只能走的、没得走了手指指道具、连击 5 秒、移除一次两只、洗牌最多 5 只、第 1 关点按引导。
import { Color, Label, Node, Vec3, tween } from 'cc';
import { HerdConfig, levelFile, milestoneProgress } from '../../core/herd/config';
import { decode, LevelFile } from '../../core/herd/level';
import { exitable, GameEvent, GameState, HerdLevel, Status, tap, useFlip, useRemove, useShuffle } from '../../core/herd/rules';
import { spendTool } from '../../core/meta/wallet';
import { App } from '../../services/app';
import { applySettings, buzz, sfx } from '../../services/audio';
import { loadJson } from '../../services/config';
import * as fx from '../../ui/fx';
import { tr } from '../../ui/i18n';
import { at, blockInput, box, fmtCoins, img, onTap, opacity, tint } from '../../ui/kit';
import { Screen } from '../../ui/screen';
import { Page, reportError, ui } from '../../ui/shell';
import { bigButton, darkPill, g, itemButton, K, label, panel, pauseKey, round, toggle } from './skin';
import { World3D } from './world3d';

export interface HerdArg {
  level: number;
}

type Prop = 'remove' | 'shuffle' | 'flip';
const PROPS: readonly Prop[] = ['remove', 'shuffle', 'flip'];
const PROP_NAME: Record<Prop, string> = { remove: 'HERD_REMOVE', shuffle: 'HERD_SHUFFLE', flip: 'HERD_FLIP' };
/** 顶栏、底栏占的高度（设计单位）：3D 场地放在它们之间 */
const TOP_BAR = 170;
const BOTTOM_BAR = 260;

let cfg: HerdConfig | null = null;
export async function herdConfig(): Promise<HerdConfig> {
  if (!cfg) cfg = await loadJson<HerdConfig>('config/herd');
  return cfg;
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

export class HerdPage extends Page {
  private root!: Node;
  /** 这一关的全部界面节点，换关时整个重建 */
  private stage: Node | null = null;
  private world: World3D | null = null;
  private cfg!: HerdConfig;
  private level = 1;
  private lv!: HerdLevel;
  private s!: GameState;
  private earned = 0;
  private ended = false;
  private mode: 'remove' | 'flip' | null = null;
  /** 移除道具这一次还能再拿走几只 */
  private picks = 0;
  private idle = 0;
  private hinting = false;
  /** 再过几秒叫一声 */
  private mooIn = 6;
  private combo = 0;
  private comboLeft = 0;
  private comboNode: Node | null = null;
  private comboLabel: Label | null = null;
  private comboBar: Node | null = null;
  private coinLabel!: Label;
  private coinIcon!: Node;
  private banner: Node | null = null;
  private badges = new Map<Prop, Label>();
  private overlay: Node | null = null;
  /** 引导：第 1 关的手指、第 2 关的双指、没得走时指道具 */
  private guide: Node | null = null;
  private tutorialStep = -1;
  private stuckShown = false;
  /** 换关、离开后，上一关还没到的回调作废 */
  private run = 0;

  build(root: Node): void {
    // 底下是 3D 场景，这一页不铺背景
    this.root = root;
  }

  override show(arg?: unknown): void {
    void this.start(levelOf(arg) ?? App.save.data.level);
  }

  override hide(): void {
    this.run++;
    this.world?.destroy();
    this.world = null;
    this.stage?.destroy();
    this.stage = null;
  }

  override back(): boolean {
    if (!this.overlay && !this.ended) this.pause();
    return false;
  }

  private async start(level: number): Promise<void> {
    const run = ++this.run;
    try {
      this.cfg = await herdConfig();
      const file = levelFile(this.cfg, level);
      const lv = decode(await loadJson<LevelFile>(`config/levels/level_${String(file).padStart(4, '0')}`));
      if (run !== this.run) return;
      this.level = level;
      this.lv = lv;
      this.s = GameState.from(lv);
      this.earned = 0;
      this.ended = false;
      this.mode = null;
      this.idle = 0;
      this.hinting = false;
      this.combo = 0;
      this.comboLeft = 0;
      this.banner = null;
      this.overlay = null;
      this.guide = null;
      this.stuckShown = false;
      this.tutorialStep = -1;
      this.badges.clear();
      this.world?.destroy();
      this.stage?.destroy();
      this.stage = box('stage', this.root, Screen.W, Screen.H);
      this.world = new World3D(this.stage, lv, () => this.s, {
        cellsPerSec: this.cfg.cellsPerSec,
        hopSec: this.cfg.hopSec,
        fitTop: TOP_BAR + Screen.safeTop,
        fitBottom: BOTTOM_BAR + Screen.safeBottom,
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
      await this.world.build(true);
      if (run !== this.run) return;
      this.opening();
    } catch (e) {
      reportError('herd.start', e);
    }
  }

  private layout(): void {
    const stage = this.stage!;
    const hudY = Screen.top - 64;

    // 顶栏：暂停、金币、关号
    at(pauseKey(stage, 78, () => this.pause()), Screen.left + 58, hudY);
    const pill = darkPill(stage, 170, 54, 'coins');
    at(pill, Screen.left + 214, hudY);
    this.coinIcon = img(stage, 'herd2/coin', 66, 66, 'coin');
    at(this.coinIcon, Screen.left + 134, hudY);
    this.coinLabel = label(pill, '', 34);
    at(this.coinLabel.node, 18, 0);
    this.refreshCoins();
    const lvPill = darkPill(stage, 230, 60, 'level');
    at(lvPill, 70, hudY);
    at(label(lvPill, tr('UI_LEVEL', this.level), 38).node, 0, 0);

    // 底下三个道具
    PROPS.forEach((id, k) => {
      const b = itemButton(stage, 200, 168, `herd2/icon_${id}`, tr(PROP_NAME[id]));
      at(b.node, (k - 1) * 226, Screen.bottom + 120);
      this.badges.set(id, b.badge);
      onTap(b.node, () => this.useProp(id));
    });
    this.refreshProps();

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
    if (this.level === 1) {
      this.tutorialStep = 0;
      this.pointNext();
    } else if (this.lv.w >= 10 && !App.save.data.seenTips.herd_pinch) {
      fx.delay(this.stage!, hard ? 1.6 : 0.6, () => this.pinchGuide());
    }
  }

  private refreshProps(): void {
    for (const [id, l] of this.badges) l.string = String(propCount(this.cfg, id));
  }

  private refreshCoins(): void {
    this.coinLabel.string = fmtCoins(App.save.data.coins + this.earned);
  }

  /** 一只走进农舍：从门口飞一个金币到左上角 */
  private home(_i: number): void {
    this.earned += this.cfg.coinPerExit;
    const stage = this.stage;
    if (!stage || !this.world) return;
    const from = this.world.doorUi(stage);
    const c = img(stage, 'herd2/coin', 46, 46, 'flycoin');
    at(c, from.x, from.y);
    const to = this.coinIcon.position;
    fx.flyArc(c, to.x, to.y, 0.45, 80, 'quadIn', () => {
      c.destroy();
      this.refreshCoins();
      fx.punch(this.coinIcon, 1.2, 0.14);
      sfx('coin');
    }, 0.62);
  }

  private tick(): void {
    if (this.ended || this.overlay) return;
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

  private touched(): void {
    this.idle = 0;
    if (this.hinting) this.world?.clearHint();
    this.hinting = false;
  }

  // ---------------------------------------------------------------- 点

  private tapUnit(i: number): void {
    if (this.ended || this.overlay) return;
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
    if (ev[0].type === 'refuse') {
      ui.toast(tr('HERD_CALF'));
      sfx('moo', 0, 0.6);
    } else {
      sfx('hoof');
    }
    this.play(ev);
    if (this.tutorialStep >= 0) this.pointNext();
  }

  private useProp(id: Prop): void {
    if (this.ended || this.overlay) return;
    this.touched();
    this.clearStuck();
    if (propCount(this.cfg, id) <= 0) {
      ui.toast(tr('HERD_NO_PROP'));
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

  /** 选目标的状态：场地上方出一条提示 */
  private setMode(mode: 'remove' | 'flip' | null): void {
    this.mode = mode;
    this.picks = mode === 'remove' ? this.cfg.removeCount : 0;
    this.say(mode === 'remove' ? tr('HERD_PICK_REMOVE_1') : mode === 'flip' ? tr('HERD_PICK_FLIP') : null);
  }

  /** 顶栏下面一条提示；null 收起 */
  private say(msg: string | null): void {
    if (this.banner?.isValid) this.banner.destroy();
    this.banner = null;
    if (!msg) return;
    const n = darkPill(this.stage!, 640, 70, 'banner');
    at(n, 0, Screen.top - TOP_BAR - 10);
    label(n, msg, 30, K.navy, K.white, 600);
    fx.popIn(n, 0, 0.2);
    this.banner = n;
  }

  private play(ev: GameEvent[]): void {
    if (!this.world) return;
    const dur = this.world.play(ev);
    for (const e of ev) if (e.type === 'exit') this.addCombo();
    const run = this.run;
    if (ev.some((e) => e.type === 'win')) {
      this.ended = true;
      this.say(null);
      this.clearGuide();
      // 最后一只进了棚：门关上（有门的场景），再出过关面板
      const shut = this.world.closeDoors(dur);
      fx.delay(this.stage!, dur + shut + 0.35, () => run === this.run && this.win());
    } else if (this.s.status === Status.STUCK) {
      // 没有能动的了：等动画停了，手指指道具（参考游戏 GameUI.ShowPropAutoPanel）
      fx.delay(this.stage!, dur + 0.3, () => run === this.run && this.s.status === Status.STUCK && !this.mode && this.showStuck());
    } else if (!this.mode) {
      this.say(null);
    }
  }

  // ---------------------------------------------------------------- 连击（只有表现，参考游戏 GameUI.RefreshComboTime）

  private addCombo(): void {
    this.combo++;
    this.comboLeft = this.cfg.comboSec;
    const stage = this.stage!;
    // 放在提示条、引导气泡（顶栏下 -10、-70，高 70～80）的下面，两样同时出现时不叠
    const y = Screen.top - TOP_BAR - 150;
    if (!this.comboNode?.isValid) {
      const n = box('combo', stage, 220, 74);
      const bg = g(n, 'bg');
      round(bg, -110, -37, 220, 74, 26, K.dark);
      const bar = box('bar', n, 180, 10);
      at(bar, 0, -24);
      const fill = g(bar, 'fill');
      round(fill, -90, -5, 180, 10, 5, K.yellow);
      this.comboBar = fill.node;
      this.comboLabel = label(n, '', 34, K.brown, K.yellow);
      at(this.comboLabel.node, 0, 8);
      n.setPosition(Screen.left - 140, y, 0);
      tween(n).to(0.3, { position: new Vec3(Screen.left + 126, y, 0) }, { easing: 'backOut' }).start();
      this.comboNode = n;
    }
    this.comboLabel!.string = `${tr('HERD_COMBO')} x${this.combo}`;
    fx.punch(this.comboLabel!.node, 1.15, 0.12);
    this.comboBar!.setScale(1, 1, 1);
  }

  private tickCombo(dt: number): void {
    if (this.comboLeft <= 0 || !this.comboNode?.isValid) return;
    this.comboLeft -= dt;
    this.comboBar?.setScale(Math.max(0, this.comboLeft / this.cfg.comboSec), 1, 1);
    if (this.comboLeft > 0) return;
    this.combo = 0;
    const n = this.comboNode;
    this.comboNode = null;
    tween(n)
      .to(0.3, { position: new Vec3(Screen.left - 160, n.position.y, 0) }, { easing: 'quadIn' })
      .call(() => n.destroy())
      .start();
  }

  // ---------------------------------------------------------------- 引导

  private clearGuide(): void {
    if (this.guide?.isValid) this.guide.destroy();
    this.guide = null;
  }

  /** 一只白色的手，指着 (x, y) 点两下的样子，上面一句话 */
  private hand(x: number, y: number, msg: string | null, path = 'herd2/hand_point'): Node {
    const n = box('guide', this.stage!);
    const h = img(n, path, 130, 130, 'hand');
    at(h, x + 30, y - 58);
    tween(h)
      .repeatForever(tween(h).to(0.35, { position: new Vec3(x + 22, y - 44, 0) }).to(0.35, { position: new Vec3(x + 30, y - 58, 0) }))
      .start();
    if (msg) {
      const b = box('bubble', n, 600, 80);
      at(b, 0, Screen.top - TOP_BAR - 70);
      const bg = g(b, 'bg');
      round(bg, -300, -40, 600, 80, 30, K.white, K.panelEdge, 4);
      label(b, msg, 32, K.white, K.brown, 560);
    }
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
    if (!this.world || this.ended || this.overlay) return;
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
    const b = box('bubble', n, 520, 80);
    at(b, c.x, c.y + 190);
    const bg = g(b, 'bg');
    round(bg, -260, -40, 520, 80, 30, K.white, K.panelEdge, 4);
    label(b, tr('HERD_PINCH'), 32, K.white, K.brown, 480);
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

  /** 没得走了：手指指着道具键，上面一句话 */
  private showStuck(): void {
    if (this.stuckShown || this.overlay) return;
    this.stuckShown = true;
    this.clearGuide();
    this.guide = this.hand(0, Screen.bottom + 150, tr('HERD_STUCK'));
  }

  private clearStuck(): void {
    if (!this.stuckShown) return;
    this.stuckShown = false;
    this.clearGuide();
  }

  /** 开局横幅「难度提升」：从右边滑进来，停一下，滑出去（参考游戏 GameUI.DoDifficultyTipShowAction） */
  private harder(tier: number): void {
    const stage = this.stage!;
    const n = box('harder', stage, 620, 120);
    const bg = g(n, 'bg');
    round(bg, -310, -60, 620, 120, 40, tier >= 3 ? new Color(230, 60, 60, 255) : K.orange, K.white, 6);
    label(n, tr('HERD_HARDER'), 50, K.brown);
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

  // ---------------------------------------------------------------- 面板

  /** 盖一层压暗的底，挡住下面的点击 */
  private cover(): Node {
    const o = box('overlay', this.stage!);
    const dim = tint(o, 3000, 4000, K.dim, 'dim');
    blockInput(dim);
    fx.fadeIn(dim, 0.2, 0, 255);
    this.overlay = o;
    return o;
  }

  private closeOverlay(): void {
    if (this.overlay?.isValid) this.overlay.destroy();
    this.overlay = null;
  }

  private bigBtn(parent: Node, x: number, y: number, w: number, h: number, tone: 'green' | 'blue' | 'amber', text: string, icon: string | null, fn: () => void): Node {
    const b = bigButton(parent, w, h, tone);
    at(b, x, y);
    const outline = tone === 'green' ? K.greenDark : tone === 'blue' ? K.blueDark : K.amberDark;
    if (icon) {
      const ic = img(b, icon, h * 0.5, h * 0.5, 'icon');
      at(ic, -w / 2 + h * 0.5, 4);
      at(label(b, text, Math.round(h * 0.38), outline).node, h * 0.2, 4);
    } else {
      at(label(b, text, Math.round(h * 0.42), outline).node, 0, 4);
    }
    onTap(b, fn);
    return b;
  }

  /** 过关（照 win.jpg）：金色飘带「太棒了」、这一关的金币、欢呼的牛、进度奖励条、主页和下一关 */
  private win(): void {
    // 先结算、写存档，再出面板：出面板的时候划掉游戏，这一关不白打
    const d = App.save.data;
    const got = this.earned;
    d.coins += got;
    const first = this.level >= d.level;
    if (first) d.level = this.level + 1;
    const prog = milestoneProgress(this.cfg, this.level);
    if (first && prog.got) d.coins += this.cfg.milestoneCoins;
    App.save.write();
    App.reportMaxLevel();
    this.earned = 0;
    this.refreshCoins();
    sfx('win');
    const o = this.cover();
    fx.confetti(o, 0, Screen.top - 260, 60);

    const top = Screen.top;
    const ribbon = img(o, 'herd2/ribbon_gold', 620, 230, 'ribbon');
    at(ribbon, 0, top - 250);
    fx.popIn(ribbon, 0.05, 0.35);
    const title = label(ribbon, tr('HERD_GREAT'), 72, new Color(200, 90, 0, 255));
    at(title.node, 0, 12);

    const coin = img(o, 'herd2/coin', 72, 72, 'coin');
    at(coin, -60, top - 420);
    at(label(o, `+${got}`, 56).node, 40, top - 420);

    const mascot = img(o, 'herd2/mascot_cheer', 420, 420, 'mascot');
    at(mascot, 0, top - 680);
    fx.popIn(mascot, 0.15, 0.35);
    fx.bob(mascot, 8, 1.6);

    if (prog.need > 0) {
      const y = top - 940;
      const bar = box('bar', o, 480, 46);
      at(bar, -30, y);
      const bb = g(bar, 'bg');
      round(bb, -240, -23, 480, 46, 23, new Color(80, 60, 30, 200), K.white, 4);
      const fill = g(bar, 'fill');
      const fw = Math.max(46, (480 * prog.have) / prog.need);
      round(fill, -240, -23, fw, 46, 23, K.green);
      at(label(bar, `${prog.have}/${prog.need}`, 30).node, 0, 0);
      const chest = img(o, 'herd2/chest', 110, 110, 'chest');
      at(chest, 250, y + 6);
      const left = prog.need - prog.have;
      const tip = prog.got ? `+${this.cfg.milestoneCoins}` : left === 1 ? tr('HERD_REWARD_IN_1') : tr('HERD_REWARD_IN', left);
      at(label(o, tip, 30, K.brown, K.yellow, 600).node, 0, y - 60);
      if (prog.got) fx.punch(chest, 1.3, 0.3);
    }

    const by = Screen.bottom + 230;
    this.bigBtn(o, -200, by, 150, 130, 'blue', '', 'herd2/icon_home', () => ui.go('home'));
    at(label(o, tr('HERD_HOME'), 26, K.blueDark).node, -200, by - 48);
    const next = this.bigBtn(o, 90, by, 340, 130, 'green', tr('HERD_NEXT'), null, () => void this.start(this.level + 1));
    fx.breathe(next, 0.04, 1.2);
  }

  /** 暂停（照 pause.jpg）：绿色飘带「暂停」、音效和音乐开关、继续 / 重来 / 主页，右上角关闭 */
  private pause(): void {
    if (this.overlay || this.ended) return;
    this.touched();
    const o = this.cover();
    const p = panel(o, 560, 720);
    at(p, 0, 40);
    fx.popIn(p, 0, 0.25);
    const rib = img(p, 'herd2/ribbon_green', 440, 130, 'ribbon');
    at(rib, 0, 360);
    at(label(rib, tr('HERD_PAUSED'), 50, K.greenDark).node, 0, 10);
    const close = bigButton(p, 76, 76, 'amber', 'close');
    at(close, 250, 330);
    img(close, 'herd2/icon_close', 40, 40, 'x');
    onTap(close, () => this.closeOverlay());

    const set = App.save.data.settings;
    const row = (x: number, icon: string, name: string, on: boolean, fn: (v: boolean) => void): void => {
      const ic = bigButton(p, 96, 96, 'green', 'icon');
      at(ic, x, 210);
      img(ic, icon, 54, 54, 'i');
      at(label(p, name, 28, K.greenDark).node, x, 138);
      at(toggle(p, on, tr('HERD_ON'), tr('HERD_OFF'), fn), x, 84);
    };
    row(-120, 'herd2/icon_sound', tr('HERD_SOUND'), set.sound, (v) => {
      set.sound = v;
      App.save.write();
      applySettings();
    });
    row(120, 'herd2/icon_music', tr('HERD_MUSIC'), set.music, (v) => {
      set.music = v;
      App.save.write();
      applySettings();
    });
    this.bigBtn(p, 0, -40, 420, 100, 'green', tr('HERD_RESUME'), 'herd2/icon_play', () => this.closeOverlay());
    this.bigBtn(p, 0, -170, 420, 100, 'amber', tr('HERD_RESTART'), 'herd2/icon_restart', () => void this.start(this.level));
    this.bigBtn(p, 0, -300, 420, 100, 'blue', tr('HERD_HOME'), 'herd2/icon_home', () => ui.go('home'));
  }
}
