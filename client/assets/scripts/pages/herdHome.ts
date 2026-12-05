// 主页（照已确认的设计图 art/approved/design/home.jpg）：牧场背景、logo、中间的牛、左上金币、右上设置、两边各两个圆键、底下开始键和关号。
// 版式照参考游戏的路子另做，不用底座的主页。文字一律现场画（多语言）。
import { Color, Label, Node } from 'cc';
import { bigButton, darkPill, K, label, panel, toggle } from '../game/herd/skin';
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
    const pill = darkPill(root, 170, 54, 'coins');
    at(pill, Screen.left + 130, Screen.top - 64);
    const coin = img(root, 'herd2/coin', 66, 66, 'coin');
    at(coin, Screen.left + 50, Screen.top - 64);
    this.coins = label(pill, '', 34);
    at(this.coins.node, 18, 0);

    // 右上设置
    const set = img(root, 'herd2/btn_settings', 90, 90, 'settings');
    at(set, Screen.right - 64, Screen.top - 64);
    onTap(set, () => this.settings());

    // 两边的圆键：签到、礼包、集市、皮肤（这几样还没做，先提示「敬请期待」）
    const side = (path: string, x: number, y: number): void => {
      const b = img(root, path, 120, 122, path);
      at(b, x, y);
      onTap(b, () => ui.toast(tr('HERD_SOON')));
    };
    side('herd2/btn_icon_calendar', Screen.left + 86, 20);
    side('herd2/btn_icon_gift', Screen.left + 86, -130);
    side('herd2/btn_icon_shop', Screen.right - 86, 20);
    side('herd2/btn_icon_brush', Screen.right - 86, -130);

    // 开始键：绿色大键，键上写「开始」，下面写关号
    const btn = bigButton(root, 400, 140, 'green', 'play');
    at(btn, 0, Screen.bottom + 260);
    const t = label(btn, tr('HERD_PLAY'), 64, K.greenDark);
    at(t.node, 0, 6);
    fx.breathe(btn, 0.04, 1.4);
    onTap(btn, () => ui.go('game', { level: App.save.data.level }));
    this.play = label(root, '', 34, K.greenDark);
    at(this.play.node, 0, Screen.bottom + 160);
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
    const p = panel(o, 520, 420);
    at(p, 0, 40);
    fx.popIn(p, 0, 0.25);
    const rib = img(p, 'herd2/ribbon_green', 420, 124, 'ribbon');
    at(rib, 0, 200);
    at(label(rib, tr('HERD_SETTINGS'), 46, K.greenDark).node, 0, 10);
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
        const b = bigButton(p, 76, 76, 'blue', `jump${k}`);
        at(b, (k - 3) * 92, -170);
        label(b, String(k), 36, K.blueDark);
        onTap(b, () => {
          this.closeSettings();
          ui.go('game', { level: k });
        });
      }
    }
    const s = App.save.data.settings;
    const row = (x: number, icon: string, name: string, on: boolean, fn: (v: boolean) => void): void => {
      const ic = bigButton(p, 96, 96, 'green', 'icon');
      at(ic, x, 60);
      img(ic, icon, 54, 54, 'i');
      at(label(p, name, 28, K.greenDark).node, x, -12);
      at(toggle(p, on, tr('HERD_ON'), tr('HERD_OFF'), fn), x, -70);
    };
    row(-110, 'herd2/icon_sound', tr('HERD_SOUND'), s.sound, (v) => {
      s.sound = v;
      App.save.write();
      applySettings();
    });
    row(110, 'herd2/icon_music', tr('HERD_MUSIC'), s.music, (v) => {
      s.music = v;
      App.save.write();
      applySettings();
    });
    const close = bigButton(p, 76, 76, 'amber', 'close');
    at(close, 230, 180);
    img(close, 'herd2/icon_close', 40, 40, 'x');
    onTap(close, () => this.closeSettings());
    this.overlay = o;
  }

  private closeSettings(): void {
    if (this.overlay?.isValid) this.overlay.destroy();
    this.overlay = null;
  }
}
