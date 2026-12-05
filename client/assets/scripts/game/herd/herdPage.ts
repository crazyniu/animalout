// 出圈玩法的局内页：顶上暂停、金币、关号，中间场地，底下三个道具；过关、卡住、暂停的面板。
// 版式照参考游戏的路子另做，不用底座的局内外壳（CLAUDE.md）。
import { Color, Graphics, Label, Node, tween } from 'cc';
import { HerdConfig, levelFile } from '../../core/herd/config';
import { decode, LevelFile } from '../../core/herd/level';
import { GameEvent, GameState, HerdLevel, Status, tap, useFlip, useRemove, useShuffle } from '../../core/herd/rules';
import { hint } from '../../core/herd/solver';
import { spendTool } from '../../core/meta/wallet';
import { App } from '../../services/app';
import { buzz, sfx } from '../../services/audio';
import { loadJson } from '../../services/config';
import * as fx from '../../ui/fx';
import { tr } from '../../ui/i18n';
import { at, blockInput, box, fmtCoins, img, onTap, text, tint } from '../../ui/kit';
import { Screen } from '../../ui/screen';
import { Page, reportError, ui } from '../../ui/shell';
import { C, fillRound, gfx, panel, pillFace } from './draw';
import { Field } from './field';

export interface HerdArg {
  level: number;
}

type Prop = 'remove' | 'shuffle' | 'flip';
const PROPS: readonly Prop[] = ['remove', 'shuffle', 'flip'];
const PROP_NAME: Record<Prop, string> = { remove: 'HERD_REMOVE', shuffle: 'HERD_SHUFFLE', flip: 'HERD_FLIP' };
const INK = { color: C.outline, outline: null } as const;
const ON_DARK = { color: C.white, outline: C.outline } as const;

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
  /** 这一关的全部节点，换关时整个重建 */
  private stage: Node | null = null;
  private cfg!: HerdConfig;
  private level = 1;
  private lv!: HerdLevel;
  private s!: GameState;
  private field!: Field;
  private earned = 0;
  private ended = false;
  private mode: 'remove' | 'flip' | null = null;
  /** 移除道具这一次还能再拿走几只 */
  private picks = 0;
  private idle = 0;
  /** 再过几秒叫一声 */
  private mooIn = 6;
  private hintNode: Node | null = null;
  private coinLabel!: Label;
  private coinIcon!: Node;
  private banner: Node | null = null;
  private badges = new Map<Prop, Label>();
  private overlay: Node | null = null;
  /** 换关、离开后，上一关还没到的回调作废 */
  private run = 0;

  build(root: Node): void {
    this.root = root;
    tint(root, 3000, 4000, new Color(126, 200, 60, 255), 'grass');
    // 背景是 2:3 的整幅画，按高铺满，中间的空草地留给场地
    const h = Math.max(Screen.H, 1334) + 120;
    img(root, 'herd/bg', h / 1.5, h, 'bg');
  }

  override show(arg?: unknown): void {
    void this.start(levelOf(arg) ?? App.save.data.level);
  }

  override hide(): void {
    this.run++;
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
      this.hintNode = null;
      this.banner = null;
      this.overlay = null;
      this.badges.clear();
      this.stage?.destroy();
      this.stage = box('stage', this.root);
      this.layout();
    } catch (e) {
      reportError('herd.start', e);
    }
  }

  private layout(): void {
    const stage = this.stage!;
    const hudY = Screen.top - 70;
    const hudBottom = Screen.top - 150;
    const propsTop = Screen.bottom + 210;
    // 场地：牛棚从右上角冒出去一截，上面多留一点
    this.field = new Field(stage, this.lv, {
      cy: (hudBottom + propsTop) / 2 - 16,
      maxW: Screen.innerW - 16,
      maxH: hudBottom - propsTop - 60,
      cellsPerSec: this.cfg.cellsPerSec,
      hopSec: this.cfg.hopSec,
      onTap: (i) => this.tapUnit(i),
      onHome: () => this.home(),
      onBump: () => {
        sfx('bump');
        buzz('light');
      },
    });
    this.field.build(true);

    // 顶栏：暂停、金币、关号
    const pause = pillFace(stage, 84, 84, C.cream, C.wood, 'pause');
    at(pause, Screen.left + 66, hudY);
    const pg = gfx(pause, 'bars');
    fillRound(pg, -18, -20, 12, 40, 4, C.wood);
    fillRound(pg, 6, -20, 12, 40, 4, C.wood);
    onTap(pause, () => this.pause());

    const pill = pillFace(stage, 190, 64, C.cream, C.wood, 'coins');
    at(pill, Screen.left + 222, hudY);
    this.coinIcon = img(pill, 'herd/coin', 52, 52, 'coin');
    at(this.coinIcon, -62, 0);
    this.coinLabel = text(pill, '', 34, { ...INK, bold: true });
    at(this.coinLabel.node, 22, 0);
    this.refreshCoins();

    const title = text(stage, tr('UI_LEVEL', this.level), 46, { ...ON_DARK, bold: true });
    at(title.node, 60, hudY);

    // 底下三个道具
    PROPS.forEach((id, k) => this.propButton(id, (k - 1) * 220, Screen.bottom + 112));

    // 每秒记一次闲置，够久了提示一只
    tween(stage)
      .repeatForever(
        tween(stage)
          .delay(1)
          .call(() => this.tick()),
      )
      .start();
  }

  private propButton(id: Prop, x: number, y: number): void {
    const b = pillFace(this.stage!, 190, 132, C.cream, C.wood, id);
    at(b, x, y);
    const icon = img(b, `herd/icon_${id}`, 84, 84, 'icon');
    at(icon, 0, 20);
    const name = text(b, tr(PROP_NAME[id]), 26, { ...INK, bold: true });
    at(name.node, 0, -40);
    // 右上角的个数
    const badge = box('badge', b);
    at(badge, 78, 54);
    const bg = badge.addComponent(Graphics);
    bg.circle(0, 0, 24);
    bg.fillColor = C.greenDark;
    bg.fill();
    const n = text(badge, '', 28, { ...ON_DARK, bold: true });
    this.badges.set(id, n);
    onTap(b, () => this.useProp(id));
    this.refreshProps();
  }

  private refreshProps(): void {
    for (const [id, l] of this.badges) l.string = String(propCount(this.cfg, id));
  }

  private refreshCoins(): void {
    this.coinLabel.string = fmtCoins(App.save.data.coins + this.earned);
  }

  /** 一只走进牛棚：记金币 */
  private home(): void {
    this.earned += this.cfg.coinPerExit;
    this.refreshCoins();
    fx.punch(this.coinIcon, 1.25, 0.16);
    sfx('coin');
  }

  private tick(): void {
    // 场上隔一阵有牛叫一声
    if (!this.ended && !this.overlay && --this.mooIn <= 0) {
      const [lo, hi] = this.cfg.mooEvery;
      this.mooIn = lo + Math.floor(Math.random() * (hi - lo + 1));
      sfx('moo', 0, 0.45);
    }
    if (this.ended || this.overlay || this.mode || this.hintNode) return;
    if (++this.idle < this.cfg.hintIdle) return;
    const i = hint(this.s);
    if (i >= 0) this.hintNode = this.field.hint(i);
  }

  private touched(): void {
    this.idle = 0;
    if (this.hintNode?.isValid) this.hintNode.destroy();
    this.hintNode = null;
  }

  private tapUnit(i: number): void {
    if (this.ended || this.overlay) return;
    this.touched();
    if (this.mode) {
      const mode = this.mode;
      const ev = mode === 'remove' ? useRemove(this.s, i) : useFlip(this.s, i);
      if (ev.length === 0) return;
      // 移除用一次能拿走几只：第一只时扣道具，拿够了（或者场上没了）才退出选择
      const first = mode === 'flip' || this.picks === this.cfg.removeCount;
      if (first) this.spend(mode);
      this.picks = mode === 'remove' ? this.picks - 1 : 0;
      if (this.picks <= 0 || this.s.left === 0) this.setMode(null);
      sfx(mode === 'remove' ? 'blow' : 'shuffle');
      this.play(ev);
      return;
    }
    const ev = tap(this.s, i);
    if (ev.length === 0) return;
    const first = ev[0].type;
    if (first === 'refuse') {
      ui.toast(tr('HERD_CALF'));
      sfx('moo', 0, 0.6);
    } else {
      sfx('hoof');
    }
    this.play(ev);
  }

  private useProp(id: Prop): void {
    if (this.ended || this.overlay) return;
    this.touched();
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
    this.say(mode === 'remove' ? tr('HERD_PICK_REMOVE') : mode === 'flip' ? tr('HERD_PICK_FLIP') : null);
  }

  /** 场地上方的一条提示；null 收起 */
  private say(msg: string | null): void {
    if (this.banner?.isValid) this.banner.destroy();
    this.banner = null;
    if (!msg) return;
    const n = pillFace(this.stage!, 620, 70, C.cream, C.wood, 'banner');
    at(n, 0, Screen.top - 168);
    const l = text(n, msg, 28, { ...INK, bold: true });
    void l;
    fx.popIn(n, 0, 0.2);
    this.banner = n;
  }

  private play(ev: GameEvent[]): void {
    const dur = this.field.play(ev);
    const run = this.run;
    if (ev.some((e) => e.type === 'win')) {
      this.ended = true;
      this.say(null);
      fx.delay(this.stage!, dur + 0.35, () => run === this.run && this.win());
    } else if (this.s.status === Status.STUCK) {
      fx.delay(this.stage!, dur + 0.2, () => run === this.run && this.s.status === Status.STUCK && !this.mode && this.say(tr('HERD_STUCK')));
    } else if (!this.mode) {
      this.say(null);
    }
  }

  /** 盖一层压暗的底，上面放面板 */
  private cover(w: number, h: number): Node {
    const o = box('overlay', this.stage!);
    const dim = tint(o, 3000, 4000, C.dim, 'dim');
    blockInput(dim);
    const p = panel(o, w, h);
    fx.popIn(p, 0, 0.25);
    this.overlay = o;
    return p;
  }

  private closeOverlay(): void {
    if (this.overlay?.isValid) this.overlay.destroy();
    this.overlay = null;
  }

  private bigButton(parent: Node, y: number, label: string, green: boolean, fn: () => void): void {
    const b = pillFace(parent, 380, 100, green ? C.green : C.cream, green ? C.greenDark : C.wood, 'btn');
    at(b, 0, y);
    text(b, label, 40, green ? { ...ON_DARK, bold: true } : { ...INK, bold: true });
    onTap(b, fn);
  }

  private win(): void {
    // 先结算、写存档，再出面板：出面板的时候划掉游戏，这一关不白打
    const d = App.save.data;
    d.coins += this.earned;
    if (this.level >= d.level) d.level = this.level + 1;
    App.save.write();
    App.reportMaxLevel();
    const got = this.earned;
    this.earned = 0;
    sfx('win');
    fx.confetti(this.stage!, 0, 260, 50);
    const p = this.cover(580, 560);
    const title = text(p, tr('HERD_WIN'), 56, { ...INK, bold: true });
    at(title.node, 0, 190);
    const coin = img(p, 'herd/coin', 96, 96, 'coin');
    at(coin, -70, 60);
    const n = text(p, `+${got}`, 64, { ...INK, bold: true });
    at(n.node, 40, 60);
    this.bigButton(p, -90, tr('UI_NEXT_LEVEL'), true, () => void this.start(this.level + 1));
    this.bigButton(p, -210, tr('HERD_HOME'), false, () => ui.go('home'));
  }

  private pause(): void {
    if (this.overlay || this.ended) return;
    this.touched();
    const p = this.cover(580, 560);
    const title = text(p, tr('HERD_PAUSED'), 52, { ...INK, bold: true });
    at(title.node, 0, 190);
    this.bigButton(p, 60, tr('HERD_RESUME'), true, () => this.closeOverlay());
    this.bigButton(p, -70, tr('HERD_RESTART'), false, () => void this.start(this.level));
    this.bigButton(p, -200, tr('HERD_HOME'), false, () => ui.go('home'));
  }
}
