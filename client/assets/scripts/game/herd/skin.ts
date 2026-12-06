// 出圈玩法的界面件，照已确认的设计图（art/approved/design/）：哑光的黏土质感——
// 正面上浅下深的柔和渐变、顶上一道细亮边、底下一道同色深边、柔和投影，没有反光的高光块、没有白描边。
// 皮在 chip.ts 里逐像素算（不用 Graphics、不用图片）。颜色从设计图上取的。
// 按钮、标题的字一律大写、白字、下面一道同色系的深色投影（caps / capsLabel）；图标和插画是图（resources/ui/herd2/），图里不带字。
import { Color, Label, Node, Sprite, UITransform, Vec2 } from 'cc';
import { language } from '../../ui/i18n';
import { at, box, fit, img, onTap, text, textWidth } from '../../ui/kit';
import { chip, ChipSpec, setChip } from './chip';

const c = (hex: string, a = 255): Color => {
  const n = parseInt(hex, 16);
  return new Color((n >> 16) & 255, (n >> 8) & 255, n & 255, a);
};

export const K = {
  white: c('ffffff'),
  ink: c('fffef6'),
  brown: c('6e380c'),
  navy: c('183460'),
  olive: c('344000'),
  dark: c('24381a', 190),
  yellow: c('ffce2e'),
  gold: c('de9614'),
  orange: c('f0821e'),
  cream: c('fff3d6'),
  pink: c('ff4f8c'),
  pinkDark: c('c82e6e'),
  green: c('6ebb04'),
  greenDark: c('3f8a00'),
  blue: c('22a6ea'),
  blueDark: c('0866b8'),
  amber: c('fdbd03'),
  amberDark: c('c27a00'),
  red: c('f05a2c'),
  redDark: c('b8381a'),
  panelEdge: c('f0be46'),
  dim: c('0a1e0a', 110),
};

export type Tone = 'green' | 'blue' | 'amber' | 'red' | 'grey';

/** 各色按钮：亮边、正面上 / 下、底边上 / 下、字下面的投影色 */
const TONE: Record<Tone, { rim: Color; top: Color; bottom: Color; lipTop: Color; lipBottom: Color; depth: Color }> = {
  green: { rim: c('b4ea3c'), top: c('88cf0f'), bottom: c('6cba03'), lipTop: c('5aa702'), lipBottom: c('3f8a00'), depth: c('3a7d00') },
  amber: { rim: c('ffec62'), top: c('fed318'), bottom: c('fdbc03'), lipTop: c('dc9000'), lipBottom: c('c27a00'), depth: c('c27200') },
  blue: { rim: c('72e0ff'), top: c('3ec4fb'), bottom: c('22a5ea'), lipTop: c('0c7ad0'), lipBottom: c('0864b4'), depth: c('0a5ea8') },
  red: { rim: c('ff9a72'), top: c('fe7b4f'), bottom: c('f2582c'), lipTop: c('d8482a'), lipBottom: c('b8381a'), depth: c('a83216') },
  // 关着的开关、圆键
  grey: { rim: c('e4e6de'), top: c('c6cabe'), bottom: c('aab0a2'), lipTop: c('8e9486'), lipBottom: c('787e70'), depth: c('5e6458') },
};

export function depthOf(tone: Tone): Color {
  return TONE[tone].depth;
}

/** 按钮、标题上的字：按当前语言转大写（中日韩、阿拉伯、泰文等没有大小写的原样） */
export function caps(s: string): string {
  try {
    return s.toLocaleUpperCase(language().replace('_', '-'));
  } catch {
    return s.toUpperCase();
  }
}

/** 普通的字：白字、细描边、下面一道硬投影（关号、金币数、提示）。字号不缩（docs/10 第 8 节）：给了 width 就按宽度折行 */
export function label(parent: Node, s: string, size: number, outline: Color = K.navy, color: Color = K.white, width?: number): Label {
  return text(parent, s, size, { color, outline, outlineWidth: Math.max(2, Math.round(size / 12)), bold: true, width, align: 'center', sharp: size >= 40 ? 2 : 1 });
}

/** 按钮、标题上的大写字：白字，细的同色系描边，下面一道柔和的深色投影（照 pause.jpg 的 RESUME） */
export function capsLabel(parent: Node, s: string, size: number, depth: Color, width?: number): Label {
  const sharp = size >= 40 ? 2 : 1;
  const l = text(parent, caps(s), size, { color: K.ink, outline: null, shadow: false, bold: true, width, align: 'center', sharp });
  l.enableOutline = true;
  l.outlineColor = new Color(depth.r, depth.g, depth.b, 110);
  l.outlineWidth = Math.max(1, Math.round((size * sharp) / 26));
  l.enableShadow = true;
  l.shadowColor = new Color(depth.r, depth.g, depth.b, 230);
  l.shadowOffset = new Vec2(0, -Math.max(2, Math.round((size * sharp) / 15)));
  l.shadowBlur = 2;
  return l;
}

/** 深色的小标题（开关上面的 SOUND / MUSIC）：不描边 */
export function darkCaps(parent: Node, s: string, size: number, color: Color = K.olive): Label {
  return text(parent, caps(s), size, { color, outline: null, shadow: false, bold: true, align: 'center', sharp: size >= 40 ? 2 : 1 });
}

/** 有厚度的大按钮（绿 / 蓝 / 黄 / 红）：默认两头全圆；r 给了是圆角方块（过关页的主页键） */
export function bigButton(parent: Node, w: number, h: number, tone: Tone, name = 'btn', r = h / 2): Node {
  return chip(parent, w, h, buttonSpec(tone, h, r), name);
}

/** 大按钮的皮（换颜色时用 setChip(按钮, buttonSpec(…))） */
export function buttonSpec(tone: Tone, h: number, r = h / 2): ChipSpec {
  const t = TONE[tone];
  return { r, top: t.top, bottom: t.bottom, rim: t.rim, rimW: Math.max(3, h * 0.05), lip: Math.max(5, Math.round(h * 0.09)), lipTop: t.lipTop, lipBottom: t.lipBottom, shadow: 0.28, shadowY: 4 };
}

/** 按钮里的「图标 + 大写字」，一起居中（pause.jpg）；没有字就只放图标 */
/** 中日韩、泰、阿拉伯等没有大写的文字：字形本身高，按钮上的字号小一档 */
export function tallScript(): boolean {
  return /^(zh|ja|ko|th|ar|hi|bn)/.test(language());
}

export function buttonContent(b: Node, w: number, h: number, tone: Tone, s: string, icon: string | null, size = Math.round(h * (tallScript() ? 0.48 : 0.66))): Label | null {
  const depth = TONE[tone].depth;
  if (!s) {
    if (icon) iconShadowed(b, icon, h * 0.6, depth, 0, 2);
    return null;
  }
  const l = capsLabel(b, s, size, depth);
  if (!icon) {
    if (textWidth(l) > w - h * 0.6) fit(l, w - h * 0.6);
    at(l.node, 0, 2);
    return l;
  }
  const isz = h * 0.62;
  const gap = h * 0.2;
  const room = w - isz - gap - h * 0.6;
  if (textWidth(l) > room) fit(l, room);
  const tw = textWidth(l);
  const x0 = -(isz + gap + tw) / 2;
  iconShadowed(b, icon, isz, depth, x0 + isz / 2, 2);
  at(l.node, x0 + isz + gap + tw / 2, 2);
  return l;
}

/** 白色图标，下面压一道同色系的投影（和字一样立起来） */
export function iconShadowed(parent: Node, icon: string, s: number, depth: Color, x: number, y: number): Node {
  const g = box('icon', parent);
  at(g, x, y);
  // 按高度给大小，宽度按图的比例（图标不都是方的，硬塞成方的会压扁）
  const sh = img(g, icon, undefined, s, 'shadow');
  at(sh, 0, -Math.max(2, s * 0.06));
  const sp = sh.getComponent(Sprite);
  if (sp) sp.color = new Color(depth.r, depth.g, depth.b, 200);
  img(g, icon, undefined, s, 'face');
  return g;
}

/** 圆形的图标键（音效、音乐） */
export function circleKey(parent: Node, d: number, tone: Tone, icon: string, name = 'key'): Node {
  const b = bigButton(parent, d, d, tone, name);
  iconShadowed(b, icon, d * 0.5, TONE[tone].depth, 0, 2);
  return b;
}

/** 右上角的关闭键：红色圆键、奶油色外圈、白叉（pause.jpg） */
export function closeKey(parent: Node, d: number, fn: () => void): Node {
  const t = TONE.red;
  const ring = Math.max(4, Math.round(d * 0.08));
  const b = chip(parent, d, d, { r: d / 2, top: t.top, bottom: t.bottom, rim: t.rim, rimW: 3, ring, ringTop: c('fffaea'), ringBottom: c('f6e6bc'), lip: 4, lipTop: c('e0b050'), lipBottom: c('c89028'), shadow: 0.3, shadowY: 4 }, 'close');
  iconShadowed(b, 'herd2/icon_close', d * 0.42, t.depth, 0, 1);
  onTap(b, fn);
  return b;
}

/** 底栏的黄色道具键：圆角方块、奶油色细边、下面金色厚边；中间是道具图，下面是名字（大写、白字棕边），右上角粉色角标 */
export function itemButton(parent: Node, w: number, h: number, icon: string, name: string): { node: Node; badge: Label } {
  const n = chip(parent, w, h, { r: 30, top: c('ffdc52'), bottom: c('ffc41e'), rim: c('fff2a0'), rimW: 4, ring: 5, ringTop: c('fff6c4'), ringBottom: c('ffe58a'), lip: 10, lipTop: c('eaa012'), lipBottom: c('d0850a'), shadow: 0.32, shadowY: 5 }, 'item');
  // 按高度给大小、宽度按图的比例（道具图是横的，硬塞成方的会压扁）；太宽就再按宽缩
  const ic = img(n, icon, undefined, h * 0.5, 'icon');
  const t = ic.getComponent(UITransform);
  if (t && t.width > w * 0.8) ic.setScale((w * 0.8) / t.width, (w * 0.8) / t.width, 1);
  at(ic, 0, h * 0.13);
  const l = text(n, caps(name), 28, { color: K.ink, outline: c('5a2c08'), outlineWidth: 4, bold: true, align: 'center', sharp: 1 });
  if (textWidth(l) > w - 24) fit(l, w - 24);
  at(l.node, 0, -h * 0.3);
  const b = chip(n, 50, 50, { r: 25, top: c('ff6ea4'), bottom: c('f2407e'), ring: 4, ringTop: c('ffffff'), ringBottom: c('fff0f4'), lip: 3, lipTop: c('c82e6e'), shadow: 0.25, shadowY: 3 }, 'badge');
  at(b, w / 2 - 12, h / 2 - 8);
  const bl = text(b, '', 28, { color: K.ink, outline: null, shadow: false, bold: true, align: 'center' });
  at(bl.node, 0, 1);
  return { node: n, badge: bl };
}

/** 深色半透明的长条（金币、关号底下） */
export function darkPill(parent: Node, w: number, h: number, name = 'pill'): Node {
  return chip(parent, w, h, { r: h / 2, top: c('2c4418', 200), bottom: c('22380f', 200), ring: 2, ringTop: c('6a8a3a', 150), ringBottom: c('2c4418', 160) }, name);
}

/** 奶油色方块小键（暂停）：橙色细边、下面金色厚边，两道橙色竖条（ingame_a.jpg） */
export function pauseKey(parent: Node, s: number, fn: () => void): Node {
  const n = chip(parent, s, s, { r: s * 0.26, top: c('fff6d6'), bottom: c('ffe6a8'), ring: 4, ringTop: c('f8b844'), ringBottom: c('e8962a'), lip: 6, lipTop: c('d07a14'), lipBottom: c('b8640c'), shadow: 0.3, shadowY: 4 }, 'pause');
  for (const x of [-s * 0.14, s * 0.14]) {
    const bar = chip(n, s * 0.14, s * 0.42, { r: s * 0.07, top: c('f59a28'), bottom: c('e57a12') }, 'bar');
    at(bar, x, 0);
  }
  onTap(n, fn);
  return n;
}

/** 弹窗的底：奶白面板、一圈粗金边、底下金色厚边（pause.jpg） */
export function panel(parent: Node, w: number, h: number): Node {
  const spec: ChipSpec = { r: 50, top: c('fef6e0'), bottom: c('fef1cf'), ring: 12, ringTop: c('ffcd38'), ringBottom: c('ffc21e'), lip: 6, lipTop: c('e29400'), lipBottom: c('c8820e'), shadow: 0.35, shadowY: 8, stretchY: true };
  return chip(parent, w, h, spec, 'panel');
}

/** 进度条（过关页）：奶油色槽、绿色进度 */
export function progressBar(parent: Node, w: number, h: number, frac: number): Node {
  // 外面一圈粗的奶白边，里面浅棕的槽，绿色的进度（win.jpg）
  const ring = Math.max(4, Math.round(h * 0.13));
  const n = chip(parent, w, h, { r: h / 2, top: c('dcc28a'), bottom: c('ecd9ac'), ring, ringTop: c('fffbf0'), ringBottom: c('fbefd2'), lip: 5, lipTop: c('d2b47a'), lipBottom: c('c4a466'), shadow: 0.3, shadowY: 4 }, 'bar');
  const inner = h - ring * 2;
  const fw = Math.max(inner, (w - ring * 2) * Math.min(1, frac));
  const t = TONE.green;
  const fill = chip(n, fw, inner, { r: inner / 2, top: c('9ee02a'), bottom: t.bottom, rim: c('c8f070'), rimW: 3 }, 'fill');
  at(fill, -(w - ring * 2) / 2 + fw / 2, 0);
  return n;
}

/** 大标题字（过关的「太棒了」）：白字、粗的深橙描边、下面一道深棕投影（win.jpg） */
export function heroLabel(parent: Node, s: string, size: number, outline: Color, shadow: Color, width?: number): Label {
  const sharp = 2;
  const l = text(parent, s, size, { color: K.ink, outline: null, shadow: false, bold: true, width, align: 'center', sharp });
  l.enableOutline = true;
  l.outlineColor = outline;
  l.outlineWidth = Math.round((size * sharp) / 9);
  l.enableShadow = true;
  l.shadowColor = shadow;
  l.shadowOffset = new Vec2(0, -Math.round((size * sharp) / 11));
  l.shadowBlur = 2;
  return l;
}

/** 一道黄色的短光（标题上方放射的光、提示字两边的小撇）：圆头小条，angle 是朝向（度，0 朝上） */
export function ray(parent: Node, len: number, thick: number, x: number, y: number, angle: number): Node {
  const n = chip(parent, thick, len, { r: thick / 2, top: c('ffe34a'), bottom: c('ffc61a'), lip: 0 }, 'ray');
  at(n, x, y);
  n.angle = -angle;
  return n;
}

/** 开关（音效、音乐）：绿色胶囊 + 白色圆钮；关了是灰色 */
export function toggle(parent: Node, on: boolean, onText: string, offText: string, fn: (on: boolean) => void, w = 154, h = 58): { node: Node; set: (on: boolean) => void } {
  const t = TONE.green;
  const g = TONE.grey;
  const lip = Math.max(4, Math.round(h * 0.1));
  const onSpec: ChipSpec = { r: h / 2, top: t.top, bottom: t.bottom, rim: t.rim, rimW: 3, lip, lipTop: t.lipTop, lipBottom: t.lipBottom, shadow: 0.25, shadowY: 3 };
  const offSpec: ChipSpec = { r: h / 2, top: g.top, bottom: g.bottom, rim: g.rim, rimW: 3, lip, lipTop: g.lipTop, lipBottom: g.lipBottom, shadow: 0.25, shadowY: 3 };
  const n = chip(parent, w, h, on ? onSpec : offSpec, 'toggle');
  const kd = h - 12;
  const knob = chip(n, kd, kd, { r: kd / 2, top: c('ffffff'), bottom: c('f2f0e6'), lip: 3, lipTop: c('c8ccbc'), shadow: 0.25, shadowY: 2 }, 'knob');
  const l = capsLabel(n, '', Math.round(h * 0.6), t.depth);
  let state = on;
  const draw = (): void => {
    setChip(n, state ? onSpec : offSpec);
    at(knob, state ? w / 2 - kd / 2 - 6 : -w / 2 + kd / 2 + 6, 0);
    l.string = caps(state ? onText : offText);
    l.outlineColor = new Color((state ? t : g).depth.r, (state ? t : g).depth.g, (state ? t : g).depth.b, 110);
    l.shadowColor = (state ? t : g).depth;
    at(l.node, state ? -kd / 2 + 2 : kd / 2 - 2, 2);
  };
  draw();
  onTap(n, () => {
    state = !state;
    draw();
    fn(state);
  });
  return {
    node: n,
    set: (v: boolean): void => {
      state = v;
      draw();
    },
  };
}

/** 提示气泡（引导、卡住、双指缩放）：奶白底、细金边，字是深棕色 */
export function bubble(parent: Node, w: number, h: number, msg: string, size = 32): Node {
  const n = chip(parent, w, h, { r: Math.min(h / 2, 34), top: c('fffdf4'), bottom: c('fff1d0'), ring: 4, ringTop: c('ffd25a'), ringBottom: c('f0b030'), lip: 5, lipTop: c('d89418'), lipBottom: c('c07c10'), shadow: 0.3, shadowY: 4 }, 'bubble');
  const l = text(n, msg, size, { color: c('5a3210'), outline: null, shadow: false, bold: true, align: 'center', width: w - 40 });
  at(l.node, 0, 1);
  return n;
}

/** 有厚度的彩色横幅（「难度提升」） */
export function banner(parent: Node, w: number, h: number, tone: Tone, msg: string, size: number): Node {
  const n = bigButton(parent, w, h, tone, 'banner', Math.min(h / 2, 40));
  at(capsLabel(n, msg, size, TONE[tone].depth, w - 40).node, 0, 2);
  return n;
}

/** 连击条：深色长条，下面一道黄色的剩余时间 */
export function comboChip(parent: Node): { node: Node; label: Label; fill: Node } {
  const n = darkPill(parent, 220, 74, 'combo');
  const track = chip(n, 176, 12, { r: 6, top: c('1a2a0c', 200), bottom: c('1a2a0c', 200) }, 'track');
  at(track, 0, -22);
  const fill = chip(track, 176, 12, { r: 6, top: c('ffe36a'), bottom: c('ffc21e') }, 'fill');
  const l = label(n, '', 34, c('8a4a00'), c('ffd84a'));
  at(l.node, 0, 8);
  return { node: n, label: l, fill };
}

/** 飘带、按钮上的大写标题（字下面的投影按这一色系） */
export function capsTitle(parent: Node, s: string, size: number, tone: Tone, width?: number): Label {
  return capsLabel(parent, s, size, TONE[tone].depth, width);
}

/** 按钮里图标下面的小字（过关页的主页键） */
export function capsSmall(parent: Node, s: string, tone: Tone): Label {
  return capsLabel(parent, s, 28, TONE[tone].depth);
}

/** 按钮上的白色图标（带同色系投影） */
export function iconOn(parent: Node, icon: string, size: number, tone: Tone, x = 0, y = 0): Node {
  return iconShadowed(parent, icon, size, TONE[tone].depth, x, y);
}
