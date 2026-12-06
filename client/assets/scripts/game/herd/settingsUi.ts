// 设置、暂停、语言三个面板共用的件（和 pause.jpg 同一套样子：奶白面板、粗金边、绿飘带标题、右上红色关闭键）。
// 设置（主页）从上到下：音效 / 音乐 / 震动三个圆键 + 开关；语言、恢复购买、隐私政策、隐私选项（欧洲等地的同意设置）一行一行；
// 测试模式下再多一块：跳关、机器人代打、广告测试（调试用，字直接写）。暂停面板用同一块开关，下面是继续 / 重来 / 主页。
import { Color, Label, Node } from 'cc';
import * as TestMode from '../../devtools/testMode';
import { App } from '../../services/app';
import { applySettings, buzz, sfx } from '../../services/audio';
import * as fx from '../../ui/fx';
import { LANGUAGE_NAMES, language, tr } from '../../ui/i18n';
import { at, blockInput, box, fit, img, onTap, text, textWidth, tint } from '../../ui/kit';
import { canRestorePurchases, restorePurchases, switchLanguage } from '../../ui/popups';
import { fontFor, uiFont } from '../../ui/res';
import { Screen } from '../../ui/screen';
import { ui } from '../../ui/shell';
import { chip, setChip } from './chip';
import { bigButton, buttonContent, buttonSpec, capsTitle, closeKey, darkCaps, iconOn, K, panel, toggle } from './skin';

/** 面板宽（设置、暂停一样宽：三列开关放得下） */
export const PANEL_W = 580;
/** 标题飘带压着面板上沿，内容从上沿往下这么多开始 */
const HEAD = 78;
/** 一行（语言、隐私……）的高和间距 */
const ROW_H = 80;
const ROW_GAP = 14;
/** 开关那一块的高：圆键中心往下到开关底 */
const BLOCK_H = 52 + 84 + 52 + 30;

const ROW_INK = new Color(92, 52, 14, 255);
const ROW_DIM = new Color(150, 104, 46, 255);

/** 压暗的底 + 面板 + 绿飘带标题 + 关闭键；返回 { overlay, panel } */
export function sheet(parent: Node, h: number, title: string, onClose: () => void, w = PANEL_W): { overlay: Node; panel: Node; ribbon: Node } {
  const o = box('sheet', parent);
  const dim = tint(o, 3000, 4000, K.dim, 'dim');
  blockInput(dim);
  onTap(dim, onClose, { sound: null, press: 0 });
  const p = panel(o, w, h);
  fx.popIn(p, 0, 0.25);
  const rib = img(p, 'herd2/ribbon_green', 510, 138, 'ribbon');
  at(rib, 0, h / 2 + 9);
  const t = capsTitle(rib, title, 76, 'green', 380);
  at(t.node, 0, 16);
  at(closeKey(p, 78, onClose), w / 2 - 34, h / 2 - 3);
  return { overlay: o, panel: p, ribbon: rib };
}

/** 音效、音乐、震动：圆键（开着绿、关了灰，点它也能开关）+ 名字 + 开关。y 是圆键中心，返回这一块底下的 y */
export function soundBlock(p: Node, y: number): number {
  const s = App.save.data.settings;
  const items: [string, string, 'sound' | 'music' | 'vibrate'][] = [
    ['herd2/icon_sound', 'HERD_SOUND', 'sound'],
    ['herd2/icon_music', 'HERD_MUSIC', 'music'],
    ['herd2/icon_vibrate', 'H_VIBRATION', 'vibrate'],
  ];
  const d = 104;
  items.forEach(([icon, key, field], i) => {
    const x = (i - 1) * 176;
    const k = bigButton(p, d, d, s[field] ? 'green' : 'grey', `key_${field}`);
    at(k, x, y);
    iconOn(k, icon, d * 0.5, 'green', 0, 2);
    const name = darkCaps(p, tr(key), 30);
    if (textWidth(name) > 168) fit(name, 168);
    at(name.node, x, y - 84);
    const apply = (v: boolean): void => {
      s[field] = v;
      setChip(k, buttonSpec(v ? 'green' : 'grey', d));
      tg.set(v);
      sfx(v ? 'toggleOn' : 'toggleOff');
      if (field === 'vibrate' && v) buzz('medium');
      App.save.write();
      applySettings();
    };
    const tg = toggle(p, s[field], tr('HERD_ON'), tr('HERD_OFF'), apply, 136, 52);
    at(tg.node, x, y - 136);
    onTap(k, () => apply(!s[field]), { sound: null });
  });
  return y - 136 - 26 - 6;
}

/** 一行：左边名字，右边可以写个值（当前语言），最右一个「›」；整行可点 */
export function menuRow(p: Node, y: number, w: number, name: string, value: string | null, fn: () => void): Label | null {
  const row = chip(p, w, ROW_H, { r: 26, top: new Color(246, 231, 196, 255), bottom: new Color(239, 219, 176, 255), lip: 4, lipTop: new Color(214, 184, 128, 255), lipBottom: new Color(200, 168, 110, 255) }, 'row');
  at(row, 0, y);
  const l = text(row, name, 32, { color: ROW_INK, outline: null, shadow: false, bold: true, align: 'left' });
  at(l.node, -w / 2 + 30, 2);
  const arrow = text(row, '›', 44, { color: ROW_DIM, outline: null, shadow: false, bold: true });
  at(arrow.node, w / 2 - 34, 4);
  let v: Label | null = null;
  let room = w - 60 - 40;
  if (value) {
    v = text(row, value, 30, { color: ROW_DIM, outline: null, shadow: false, bold: true, align: 'right' });
    at(v.node, w / 2 - 60, 2);
    room -= Math.min(textWidth(v), 200) + 20;
    if (textWidth(v) > 200) fit(v, 200);
  }
  if (textWidth(l) > room) fit(l, room);
  onTap(row, fn);
  return v;
}

/** 测试模式那一块：小标题 + 一排键（调试用，字直接写） */
function testKeys(p: Node, y: number, title: string, tone: 'blue' | 'green', fn: (k: number) => void): number {
  const t = text(p, title, 26, { color: ROW_DIM, outline: null, shadow: false, bold: true });
  at(t.node, 0, y);
  for (let k = 1; k <= 5; k++) {
    const b = bigButton(p, 76, 70, tone, `${title}${k}`, 22);
    at(b, (k - 3) * 92, y - 56);
    buttonContent(b, 76, 70, tone, String(k), null, 38);
    onTap(b, () => fn(k));
  }
  return y - 56 - 35 - 26;
}

/** 主页的设置面板。close 关掉自己；返回面板的根节点 */
export function settingsSheet(parent: Node, close: () => void, reopen: () => void): Node {
  const rows: [string, string | null, () => void][] = [];
  const langs = App.platform.languages;
  if (langs.length > 1) rows.push([tr('H_LANGUAGE'), LANGUAGE_NAMES[language()] ?? language(), () => languageSheet(parent)]);
  // 恢复购买：卖着买断的商品（去广告）就要有（苹果 3.1.1）
  if (canRestorePurchases()) rows.push([tr('STORE_RESTORE'), null, () => (close(), void restorePurchases())]);
  // 隐私政策：不管有没有广告都要能打开（苹果 5.1.1、Google Play 用户数据政策，docs/06 第 1 节）
  if (App.platform.hasCapability('privacy_policy')) rows.push([tr('UI_PRIVACY_POLICY'), null, () => App.platform.openPrivacyPolicy()]);
  // 广告的隐私选项（欧洲等地要能随时改同意，docs/10 第 5 节）
  if (App.platform.hasCapability('privacy_options')) rows.push([tr('UI_PRIVACY_OPTIONS'), null, () => App.platform.openPrivacyOptions()]);
  const test = TestMode.isOn();
  const adTest = test && App.platform.hasCapability('ad_test');
  const testH = test ? 117 * 2 + (adTest ? ROW_H + ROW_GAP : 0) + 20 : 0;
  const h = HEAD + BLOCK_H + 30 + rows.length * (ROW_H + ROW_GAP) + testH + 40;
  const { overlay, panel: p, ribbon } = sheet(parent, h, tr('HERD_SETTINGS'), close);
  at(p, 0, Math.min(40, (Screen.top - 120 - h / 2) * 0.5));
  // 隐藏入口（只有测试包有，devtools/testMode.ts）：标题 10 秒内连点 10 下开关测试模式；不弹任何字
  if (TestMode.available()) {
    onTap(
      ribbon,
      () => {
        if (!TestMode.tap(Date.now())) return;
        TestMode.set(!TestMode.isOn());
        reopen();
      },
      { sound: null, press: 0 },
    );
  }
  let y = soundBlock(p, h / 2 - HEAD - 52) - 30;
  for (const [name, value, fn] of rows) {
    menuRow(p, y - ROW_H / 2, PANEL_W - 80, name, value, fn);
    y -= ROW_H + ROW_GAP;
  }
  if (test) {
    y -= 10;
    // 试关、代打用临时存档（Save.sandbox，docs/10 第 9 节）：进度、金币只在内存里，回主页换回真存档
    y = testKeys(p, y, '跳到第几关', 'blue', (k) => {
      close();
      App.save.sandbox();
      ui.go('game', { level: k });
    });
    y = testKeys(p, y, '机器人代打（从这关起）', 'green', (k) => {
      close();
      App.save.sandbox();
      App.flags.autoplay = true;
      ui.go('game', { level: k });
    });
    if (adTest) menuRow(p, y - ROW_H / 2, PANEL_W - 80, tr('UI_AD_TEST'), null, () => (close(), ui.go('adtest')));
  }
  return overlay;
}

/** 选语言：两列，每种语言用它自己的文字写，当前的那个是绿色；点了换语言（界面整个重画） */
export function languageSheet(parent: Node): Node {
  const langs = App.platform.languages;
  const rows = Math.ceil(langs.length / 2);
  const bw = 236;
  const bh = 72;
  const gap = 16;
  const h = HEAD + rows * (bh + gap + 6) - gap + 50;
  let o: Node | null = null;
  const close = (): void => {
    if (o?.isValid) o.destroy();
  };
  const s = sheet(parent, h, tr('H_LANGUAGE'), close);
  o = s.overlay;
  const p = s.panel;
  at(p, 0, Math.min(0, Screen.top - 110 - h / 2));
  langs.forEach((c, i) => {
    const col = i % 2;
    const r = Math.floor(i / 2);
    const tone = c === language() ? 'green' : 'blue';
    const b = bigButton(p, bw, bh, tone, `lang_${c}`);
    at(b, (col - 0.5) * (bw + gap), h / 2 - HEAD - 20 - r * (bh + gap + 6) - bh / 2);
    const l = buttonContent(b, bw, bh, tone, LANGUAGE_NAMES[c] ?? c, null, 30);
    // 自称用那种语言自己的字体写（韩文、泰文等不在当前字体里）；不转大写，语言名照它自己的写法
    if (l) {
      l.string = LANGUAGE_NAMES[c] ?? c;
      void fontFor(c)
        .then((f) => {
          if (f !== uiFont() && l.node.isValid) l.font = f;
        })
        .catch(() => undefined);
    }
    onTap(b, () => {
      close();
      void switchLanguage(c);
    });
  });
  return o;
}
