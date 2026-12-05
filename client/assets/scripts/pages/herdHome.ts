// 主页（出圈玩法）：中间一头牛，下面一个带关号的开始键，顶上金币和设置。版式照参考游戏的路子另做，不用底座的主页。
import { Color, Label, Node } from 'cc';
import { C, fillRound, gfx, pillFace } from '../game/herd/draw';
import { App } from '../services/app';
import * as fx from '../ui/fx';
import { tr } from '../ui/i18n';
import { at, fmtCoins, img, onTap, text, tint } from '../ui/kit';
import { settingsPopup } from '../ui/popups';
import { Screen } from '../ui/screen';
import { Page, ui } from '../ui/shell';

/** 新档第一次打开直接进第 1 关（一次启动只跳一回） */
let jumped = false;

export class HerdHomePage extends Page {
  private coins!: Label;
  private play!: Label;

  build(root: Node): void {
    tint(root, 3000, 4000, new Color(126, 200, 60, 255), 'grass');
    const h = Math.max(Screen.H, 1334) + 120;
    img(root, 'herd/bg', h / 1.5, h, 'bg');

    const title = text(root, tr('BOOT_NAME'), 92, { color: C.white, outline: C.outline, bold: true });
    at(title.node, 0, Screen.top - 250);

    // 中间的牛：脚下一团影子，上下浮
    const pad = gfx(root, 'shadow');
    at(pad.node, 0, -40);
    pad.ellipse(0, -190, 170, 46);
    pad.fillColor = new Color(60, 120, 40, 120);
    pad.fill();
    const cow = img(root, 'herd/cow_0_down', 300, 566, 'cow');
    at(cow, 0, -10);
    fx.bob(cow, 10, 2.4);
    onTap(cow, () => fx.punch(cow, 1.08, 0.2), { sound: 'moo', press: 0 });

    // 开始
    const btn = pillFace(root, 440, 130, C.green, C.greenDark, 'play');
    at(btn, 0, Screen.bottom + 300);
    this.play = text(btn, '', 54, { color: C.white, outline: C.outline, bold: true });
    fx.breathe(btn, 0.04, 1.4);
    onTap(btn, () => ui.go('game', { level: App.save.data.level }));

    // 金币
    const pill = pillFace(root, 190, 64, C.cream, C.wood, 'coins');
    at(pill, Screen.left + 120, Screen.top - 70);
    const icon = img(pill, 'herd/coin', 52, 52, 'coin');
    at(icon, -62, 0);
    this.coins = text(pill, '', 34, { color: C.outline, outline: null, bold: true });
    at(this.coins.node, 22, 0);

    // 设置：三道杠
    const set = pillFace(root, 84, 84, C.cream, C.wood, 'settings');
    at(set, Screen.right - 66, Screen.top - 70);
    const sg = gfx(set, 'bars');
    for (const y of [-16, 0, 16]) fillRound(sg, -20, y - 4, 40, 8, 4, C.wood);
    onTap(set, () => settingsPopup('home'));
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
}
