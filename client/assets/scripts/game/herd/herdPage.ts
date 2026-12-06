// 出圈玩法的局内页（照已确认的设计图 art/approved/design/ingame_a.jpg、win.jpg、pause.jpg、pinch_guide.jpg）：
// 3D 场景在下面（world3d.ts），上面一层界面：左上暂停键、金币条，中间关号；底下三个黄色道具键；连击条、提示、引导、过关和暂停面板。
// 玩法照参考游戏（docs/14）：闲 11 秒提示一只能走的、没得走了手指指道具、连击 5 秒、移除一次两只、洗牌最多 5 只、第 1 关点按引导。
import { Color, Label, Node, Vec3, tween } from 'cc';
import { HerdConfig, levelFile, milestoneProgress } from '../../core/herd/config';
import { decode, LevelFile } from '../../core/herd/level';
import { exitable, GameEvent, GameState, HerdLevel, Status, tap, useFlip, useRemove, useShuffle } from '../../core/herd/rules';
import { hint } from '../../core/herd/solver';
import { spendTool } from '../../core/meta/wallet';
import { App } from '../../services/app';
import { ambienceTick, buzz, setAmbience, sfx } from '../../services/audio';
import { loadJson } from '../../services/config';
import * as fx from '../../ui/fx';
import { tr } from '../../ui/i18n';
import { at, blockInput, box, fit, fmtCoins, img, onTap, opacity, textWidth, tint } from '../../ui/kit';
import { Screen } from '../../ui/screen';
import { Page, reportError, ui } from '../../ui/shell';
import { banner, bigButton, bubble, buttonContent, capsSmall, capsTitle, closeKey, comboChip, darkPill, heroLabel, iconOn, itemButton, K, label, panel, pauseKey, progressBar, ray, Tone } from './skin';
import { mascot3d } from './mascot3d';
import { PANEL_W, soundBlock } from './settingsUi';
import { World3D } from './world3d';

export interface HerdArg {
  level: number;
}

type Prop = 'remove' | 'shuffle' | 'flip';
const PROPS: readonly Prop[] = ['remove', 'shuffle', 'flip'];
const PROP_NAME: Record<Prop, string> = { remove: 'HERD_REMOVE', shuffle: 'HERD_SHUFFLE', flip: 'HERD_FLIP' };
/** 顶栏、底栏占的高度（设计单位）：3D 场地放在它们之间 */
const TOP_BAR = 170;
const BOTTOM_BAR = 214;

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
  /** 连击全屏庆祝那一层（新的一击来了把上一层换掉） */
  private comboFx: Node | null = null;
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
    // 出局换回背景音乐
    setAmbience(null);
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
      // 局内不放背景音乐，换成农场环境声（照参考游戏）
      setAmbience(this.cfg.ambience);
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

    // 顶栏：左边金币，中间关号（没有底，白字深描边直接压在场景上），右边暂停
    const pill = darkPill(stage, 170, 54, 'coins');
    at(pill, Screen.left + 138, hudY);
    this.coinIcon = img(stage, 'herd2/coin', 66, 66, 'coin');
    at(this.coinIcon, Screen.left + 56, hudY);
    this.coinLabel = label(pill, '', 34, K.olive);
    at(this.coinLabel.node, 18, 0);
    this.refreshCoins();
    const lv = heroLabel(stage, tr('UI_LEVEL', this.level), 50, new Color(46, 72, 22, 255), new Color(30, 50, 12, 210), 330);
    fit(lv, 330);
    at(lv.node, 0, hudY + 2);
    at(pauseKey(stage, 78, () => this.pause()), Screen.right - 58, hudY);

    // 底下三个道具
    PROPS.forEach((id, k) => {
      const b = itemButton(stage, 184, 150, `herd2/icon_${id}`, tr(PROP_NAME[id]));
      at(b.node, (k - 1) * 212, Screen.bottom + 98);
      this.badges.set(id, b.badge);
      onTap(b.node, () => this.useProp(id));
    });
    this.refreshProps();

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
    // 农场的鸟叫、鸡叫：暂停、结算时也照常（只是背景）
    ambienceTick(1);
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

  /**
   * 机器人代打（测试模式设置里的「机器人代打」、网页版 ?autoplay=1，docs/10 第 9 节）：点求解器给的那一只；
   * 求解器说没路了就重打这一关
   */
  private botTap(): void {
    if (!App.flags.autoplay || this.ended || this.overlay || this.mode) return;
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
      const { node: n, label: cl, fill } = comboChip(stage);
      this.comboBar = fill;
      this.comboLabel = cl;
      n.setPosition(Screen.left - 140, y, 0);
      tween(n).to(0.3, { position: new Vec3(Screen.left + 126, y, 0) }, { easing: 'backOut' }).start();
      this.comboNode = n;
    }
    this.comboLabel!.string = `${tr('HERD_COMBO')} x${this.combo}`;
    fx.punch(this.comboLabel!.node, 1.15, 0.12);
    this.comboBar!.setScale(1, 1, 1);
    this.comboBar!.setPosition(0, 0, 0);
    this.comboBurst();
  }

  /**
   * 连击的全屏庆祝（只有表现，金币照旧一只一个）：屏幕四边一圈暖光亮一下、全屏微微一闪，
   * 中间偏上大字「COMBO ×N」砸出来，背后放射光和一圈光环、一圈星星，连得多两边再喷彩纸；
   * 越连颜色越热（黄 → 橙 → 粉 → 紫）、动静越大，声音沿音阶一级级往上走
   */
  private comboBurst(): void {
    const n = this.combo;
    const stage = this.stage;
    if (n < 2 || !stage) return;
    const tier = n >= 10 ? 3 : n >= 6 ? 2 : n >= 3 ? 1 : 0;
    const HOT = [new Color(255, 214, 64, 255), new Color(255, 150, 40, 255), new Color(255, 92, 130, 255), new Color(186, 110, 255, 255)];
    const DEEP = [new Color(170, 92, 0, 255), new Color(160, 60, 0, 255), new Color(150, 20, 70, 255), new Color(80, 30, 150, 255)];
    const hot = HOT[tier];
    sfx('hit', n - 2);
    if (n === 3 || n === 6 || n === 10 || n === 15) {
      sfx('tier', Math.min(4, tier + 1));
      buzz('medium');
    } else buzz('light');

    if (this.comboFx?.isValid) this.comboFx.destroy();
    const layer = box('comboFx', stage);
    this.comboFx = layer;
    const W = Screen.right - Screen.left + 40;
    const H = Screen.top - Screen.bottom + 40;
    // 四边的暖光：几层叠起来的半透明条，越靠边越亮
    const glow = box('glow', layer);
    const op = opacity(glow);
    for (let k = 1; k <= 5; k++) {
      const t = 18 * k;
      const col = new Color(hot.r, hot.g, hot.b, 34 + tier * 6);
      at(tint(glow, W, t, col), 0, H / 2 - t / 2);
      at(tint(glow, W, t, col), 0, -H / 2 + t / 2);
      at(tint(glow, t, H, col), -W / 2 + t / 2, 0);
      at(tint(glow, t, H, col), W / 2 - t / 2, 0);
    }
    op.opacity = 0;
    tween(op).to(0.08, { opacity: 255 }).delay(0.12).to(0.45, { opacity: 0 }, { easing: 'quadIn' }).start();
    fx.flash(layer, W, H, 26 + tier * 14, hot);

    const y = Screen.top * 0.32;
    fx.rayBurst(layer, 0, y, 560 + tier * 90, hot, 0.65, 190);
    fx.ring(layer, 0, y, 90, 520 + tier * 60, hot, 0.5);
    fx.sparkle(layer, 0, y, 10 + tier * 4, 230 + tier * 30, hot, 38);
    if (tier >= 1) {
      fx.cannon(layer, Screen.left + 20, Screen.bottom + 260, 68, 10 + tier * 8, 1000 + tier * 150, 40);
      fx.cannon(layer, Screen.right - 20, Screen.bottom + 260, 112, 10 + tier * 8, 1000 + tier * 150, 40);
    }

    // 大字：COMBO 在上、×N 在下，斜着砸进来、回正、停一下往上飘走
    const word = box('word', layer);
    at(word, 0, y);
    const top = heroLabel(word, tr('HERD_COMBO'), 64, DEEP[tier], new Color(DEEP[tier].r * 0.6, DEEP[tier].g * 0.6, DEEP[tier].b * 0.6, 230));
    at(top.node, 0, 58);
    const big = heroLabel(word, `×${n}`, 132 + tier * 12, DEEP[tier], new Color(DEEP[tier].r * 0.6, DEEP[tier].g * 0.6, DEEP[tier].b * 0.6, 230));
    big.color = new Color(255, 250, 225, 255);
    at(big.node, 0, -46);
    word.setScale(0.2, 0.2, 1);
    word.angle = -10;
    const wop = opacity(word);
    tween(word)
      .to(0.13, { scale: new Vec3(1.28, 1.28, 1), angle: 3 }, { easing: 'quadOut' })
      .to(0.12, { scale: new Vec3(1, 1, 1), angle: 0 }, { easing: 'backOut' })
      .delay(0.42)
      .to(0.32, { position: new Vec3(0, y + 80, 0), scale: new Vec3(0.9, 0.9, 1) }, { easing: 'quadIn' })
      .start();
    tween(wop).delay(0.67).to(0.32, { opacity: 0 }).call(() => {
      if (this.comboFx === layer) this.comboFx = null;
      if (layer.isValid) layer.destroy();
    }).start();
  }

  private tickCombo(dt: number): void {
    if (this.comboLeft <= 0 || !this.comboNode?.isValid) return;
    this.comboLeft -= dt;
    // 剩余时间条往左缩（左端不动）
    const k = Math.max(0, this.comboLeft / this.cfg.comboSec);
    this.comboBar?.setScale(k, 1, 1);
    this.comboBar?.setPosition(-88 * (1 - k), 0, 0);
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
      at(bubble(n, 600, 84, msg), 0, Screen.top - TOP_BAR - 70);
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
    at(bubble(n, 520, 84, tr('HERD_PINCH')), c.x, c.y + 190);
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
    const n = banner(stage, 620, 110, tier >= 3 ? 'red' : 'amber', tr('HERD_HARDER'), 52);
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

  private bigBtn(parent: Node, x: number, y: number, w: number, h: number, tone: Tone, text: string, icon: string | null, fn: () => void, r?: number): Node {
    const b = bigButton(parent, w, h, tone, 'btn', r);
    at(b, x, y);
    buttonContent(b, w, h, tone, text, icon);
    onTap(b, fn);
    return b;
  }

  /** 过关（照 win.jpg）：金色飘带「太棒了」、这一关的金币、欢呼的牛、进度奖励条、主页和下一关 */
  private win(): void {
    if (App.flags.autoplay) this.botNext();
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

    // 飘带、金币、欢呼的牛、进度条、提示字是一组，放在顶栏和底下两个键之间的正中；放不下（矮屏）整组缩小
    // 两个键在底下道具栏的上面（道具栏顶在 bottom + 204），不压住道具
    const by = Screen.bottom + 290;
    const g = box('win', o);
    const groupTop = 210;
    const groupBottom = -790;
    const roomTop = Screen.top - 104;
    const roomBottom = by + 86;
    const k = Math.min(1, (roomTop - roomBottom) / (groupTop - groupBottom));
    at(g, 0, (roomTop + roomBottom) / 2 - ((groupTop + groupBottom) / 2) * k);
    g.setScale(k, k, 1);
    fx.confetti(o, 0, g.position.y + 20 * k, 60);

    // 飘带上方放射的几道黄光
    const rays = box('rays', g);
    for (const a of [-34, 0, 34]) {
      const rad = (a * Math.PI) / 180;
      ray(rays, a === 0 ? 50 : 42, 17, Math.sin(rad) * 172, 6 + Math.cos(rad) * 172, a);
    }
    fx.popIn(rays, 0.25, 0.3);
    const ribbon = img(g, 'herd2/ribbon_gold', 680, 252, 'ribbon');
    fx.popIn(ribbon, 0.05, 0.35);
    // 「GREAT!」是图（client/tools/title_art.py），沿飘带的弧排字；常见的庆祝词各语言都不翻
    const title = img(ribbon, 'herd2/title_great', 680, 252, 'title');
    fx.popIn(title, 0.2, 0.3);

    const plus = heroLabel(g, `+${got}`, 88, new Color(110, 52, 12, 255), new Color(80, 34, 4, 255));
    const coinW = 118;
    const pw = textWidth(plus);
    const x0 = -(coinW + 14 + pw) / 2;
    at(img(g, 'herd2/coin', coinW, coinW, 'coin'), x0 + coinW / 2, -186);
    at(plus.node, x0 + coinW + 14 + pw / 2, -182);

    // 3D 吉祥物（mascot3d.ts）：后腿站起来、举着前腿挥、一蹦一蹦；脚藏在进度条后面
    const mascot = mascot3d(g, 'cheer', 560, 560);
    at(mascot, 0, -460);
    fx.popIn(mascot, 0.15, 0.35);

    if (prog.need > 0) {
      const y = -680;
      const bar = progressBar(g, 560, 80, prog.have / prog.need);
      at(bar, -34, y);
      at(label(bar, `${prog.have}/${prog.need}`, 46, K.greenDark).node, 0, 2);
      const chest = img(g, 'herd2/chest', 150, 150, 'chest');
      at(chest, 262, y + 12);
      const left = prog.need - prog.have;
      const tip = prog.got ? `+${this.cfg.milestoneCoins}` : left === 1 ? tr('HERD_REWARD_IN_1') : tr('HERD_REWARD_IN', left);
      const tl = label(g, tip, 38, K.brown, K.white);
      if (textWidth(tl) > 560) fit(tl, 560);
      at(tl.node, 0, y - 82);
      // 提示字两边各两道往外放射的小撇（win.jpg）
      const half = textWidth(tl) / 2 + 30;
      for (const side of [-1, 1]) {
        ray(g, 26, 11, side * half, y - 68, side * 62);
        ray(g, 26, 11, side * half, y - 96, side * 118);
      }
      if (prog.got) fx.punch(chest, 1.3, 0.3);
    }

    // 主页：蓝色圆角方块，图标在上、字在下；下一关：绿色大胶囊（win.jpg）
    const home = bigButton(o, 150, 136, 'blue', 'home', 34);
    at(home, -186, by);
    iconOn(home, 'herd2/icon_home', 70, 'blue', 0, 16);
    at(capsSmall(home, tr('HERD_HOME'), 'blue').node, 0, -38);
    onTap(home, () => ui.go('home'));
    const next = this.bigBtn(o, 86, by, 340, 128, 'green', tr('HERD_NEXT'), null, () => void this.start(this.level + 1));
    fx.breathe(next, 0.04, 1.2);
  }

  /** 暂停（照 pause.jpg）：绿色飘带「暂停」、音效和音乐开关、继续 / 重来 / 主页，右上角关闭 */
  private pause(): void {
    if (this.overlay || this.ended) return;
    this.touched();
    const o = this.cover();
    // 和设置同一套版式（settingsUi.ts）：上面音效、音乐、震动三个开关，下面继续、重来、回主页
    const h = 760;
    const p = panel(o, PANEL_W, h);
    at(p, 0, 0);
    fx.popIn(p, 0, 0.25);
    const rib = img(p, 'herd2/ribbon_green', 510, 138, 'ribbon');
    at(rib, 0, h / 2 + 9);
    at(capsTitle(rib, tr('HERD_PAUSED'), 76, 'green', 380).node, 0, 16);
    at(closeKey(p, 78, () => this.closeOverlay()), PANEL_W / 2 - 34, h / 2 - 3);
    soundBlock(p, 232);
    this.bigBtn(p, 0, -5, 450, 106, 'green', tr('HERD_RESUME'), 'herd2/icon_play', () => this.closeOverlay());
    this.bigBtn(p, 0, -135, 450, 106, 'amber', tr('HERD_RESTART'), 'herd2/icon_restart', () => void this.start(this.level));
    this.bigBtn(p, 0, -265, 450, 106, 'blue', tr('HERD_HOME'), 'herd2/icon_home', () => ui.go('home'));
  }
}
