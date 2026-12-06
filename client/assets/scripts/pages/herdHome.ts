// 主页（照已确认的设计图 art/approved/design/home.jpg）：牧场背景、logo、中间的牛、左上金币、右上设置、两边各两个圆键、底下开始键和关号。
// 版式照参考游戏的路子另做，不用底座的主页。文字一律现场画（多语言）。
import { Color, Label, Node } from 'cc';
import { bigButton, buttonContent, capsTitle, circleKey, closeKey, darkCaps, darkPill, K, label, panel, tallScript, toggle } from '../game/herd/skin';
import * as TestMode from '../devtools/testMode';
import { App } from '../services/app';
import { applySettings } from '../services/audio';
import * as fx from '../ui/fx';
import { tr } from '../ui/i18n';
import { at, blockInput, box, fmtCoins, img, onTap, tint } from '../ui/kit';
import { Screen } from '../ui/screen';
import { Page, ui } from '../ui/shell';

/** 新档第一次打开直接进第 1 关（一次启动只跳一回） */
let jumped = false;

export class HerdHomePage extends Page {
  private coins!: Label;
  private play!: Label;
  private root!: Node;
  private overlay: Node | null = null;

  build(root: Node): void {
    this.root = root;
    tint(root, 3000, 4000, new Color(140, 210, 74, 255), 'grass');
    // 背景 1080×1920，按高铺满
    const h = Math.max(Screen.H, 1334) + 40;
    img(root, 'herd2/home_bg', (h * 1080) / 1920, h, 'bg');

    const logo = img(root, 'herd2/logo', 520, 418, 'logo');
    at(logo, 0, Screen.top - 300);
    fx.popIn(logo, 0.05, 0.4);

    const mascot = img(root, 'herd2/mascot_home', 470, 412, 'mascot');
    at(mascot, 20, -40);
    fx.bob(mascot, 8, 2.4);
    onTap(mascot, () => fx.punch(mascot, 1.06, 0.2), { sound: 'moo', press: 0 });

    // 左上金币
    const pill = darkPill(root, 186, 62, 'coins');
    at(pill, Screen.left + 136, Screen.top - 66);
    const coin = img(root, 'herd2/coin', 76, 76, 'coin');
    at(coin, Screen.left + 52, Screen.top - 66);
    this.coins = label(pill, '', 40, K.olive);
    at(this.coins.node, 20, 1);

    // 右上设置
    const set = img(root, 'herd2/btn_settings', 90, 90, 'settings');
    at(set, Screen.right - 64, Screen.top - 64);
    onTap(set, () => this.settings());

    // 两边的圆键：签到、礼包、集市、皮肤（这几样还没做，先提示「敬请期待」）
    const side = (path: string, x: number, y: number): void => {
      const b = img(root, path, 140, 142, path);
      at(b, x, y);
      onTap(b, () => ui.toast(tr('HERD_SOON')));
    };
    side('herd2/btn_icon_calendar', Screen.left + 94, 30);
    side('herd2/btn_icon_gift', Screen.left + 94, -140);
    side('herd2/btn_icon_shop', Screen.right - 94, 30);
    side('herd2/btn_icon_brush', Screen.right - 94, -140);

    // 开始键：绿色大键，键上写「开始」，下面写关号
    // 开始键：绿色大胶囊（home.jpg 量的：480 × 150），下面白字写关号
    const btn = bigButton(root, 500, 162, 'green', 'play');
    at(btn, 0, Screen.bottom + 262);
    buttonContent(btn, 500, 162, 'green', tr('HERD_PLAY'), null, tallScript() ? 76 : 116);
    fx.breathe(btn, 0.04, 1.4);
    onTap(btn, () => ui.go('game', { level: App.save.data.level }));
    this.play = label(root, '', 46, K.greenDark);
    at(this.play.node, 0, Screen.bottom + 118);
  }

  override show(): void {
    this.refresh();
    if (!jumped && App.save.data.level <= 1) {
      jumped = true;
      ui.go('game', { level: 1 });
    }
    jumped = true;
  }

  override refresh(): void {
    this.coins.string = fmtCoins(App.save.data.coins);
    this.play.string = tr('UI_LEVEL', App.save.data.level);
  }

  override back(): boolean {
    if (this.overlay) {
      this.closeSettings();
      return false;
    }
    return true;
  }

  /** 设置：音效、音乐两个开关（和暂停面板同一套样子） */
  private settings(): void {
    if (this.overlay) return;
    const o = box('overlay', this.root);
    const dim = tint(o, 3000, 4000, K.dim, 'dim');
    blockInput(dim);
    onTap(dim, () => this.closeSettings(), { sound: null, press: 0 });
    // 测试模式开着时下面多一排跳关键，面板高一截
    const ph = TestMode.isOn() ? 470 : 380;
    const top = ph / 2;
    const p = panel(o, 546, ph);
    at(p, 0, 40);
    fx.popIn(p, 0, 0.25);
    const rib = img(p, 'herd2/ribbon_green', 510, 138, 'ribbon');
    at(rib, 0, top + 9);
    at(capsTitle(rib, tr('HERD_SETTINGS'), 74, 'green', 380).node, 0, 16);
    // 隐藏入口（只有测试包有，devtools/testMode.ts）：标题 10 秒内连点 10 下开关测试模式；开着时下面出 1–5 关的跳关键
    if (TestMode.available()) {
      onTap(
        rib,
        () => {
          if (!TestMode.tap(Date.now())) return;
          TestMode.set(!TestMode.isOn());
          this.closeSettings();
          this.settings();
        },
        { sound: null, press: 0 },
      );
    }
    if (TestMode.isOn()) {
      for (let k = 1; k <= 5; k++) {
        const b = bigButton(p, 76, 76, 'blue', `jump${k}`, 22);
        at(b, (k - 3) * 92, top - 425);
        buttonContent(b, 76, 76, 'blue', String(k), null, 40);
        onTap(b, () => {
          this.closeSettings();
          ui.go('game', { level: k });
        });
      }
    }
    const s = App.save.data.settings;
    const row = (x: number, icon: string, name: string, on: boolean, fn: (v: boolean) => void): void => {
      at(circleKey(p, 124, 'green', icon), x, top - 145);
      at(darkCaps(p, name, 38).node, x, top - 231);
      at(toggle(p, on, tr('HERD_ON'), tr('HERD_OFF'), fn), x, top - 291);
    };
    row(-114, 'herd2/icon_sound', tr('HERD_SOUND'), s.sound, (v) => {
      s.sound = v;
      App.save.write();
      applySettings();
    });
    row(114, 'herd2/icon_music', tr('HERD_MUSIC'), s.music, (v) => {
      s.music = v;
      App.save.write();
      applySettings();
    });
    at(closeKey(p, 78, () => this.closeSettings()), 256, top - 3);
    this.overlay = o;
  }

  private closeSettings(): void {
    if (this.overlay?.isValid) this.overlay.destroy();
    this.overlay = null;
  }
}
