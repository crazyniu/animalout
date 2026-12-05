// 出圈玩法的界面件，照已确认的设计图（art/approved/design/）用代码画：
// 黄色道具键（白边、下面一道金色厚边）、深色半透明的条、奶油色暂停键、绿 / 蓝 / 黄大按钮、粉色角标、面板。
// 图标和插画是图（resources/ui/herd2/），文字一律现场画（多语言），图里不带字。
import { Color, Graphics, Label, Node } from 'cc';
import { at, box, img, onTap, text } from '../../ui/kit';

export const K = {
  white: new Color(255, 255, 255, 255),
  brown: new Color(110, 56, 12, 255),
  navy: new Color(24, 52, 96, 255),
  dark: new Color(20, 36, 24, 150),
  yellow: new Color(255, 206, 46, 255),
  yellowTop: new Color(255, 226, 110, 255),
  gold: new Color(222, 150, 20, 255),
  orange: new Color(240, 130, 30, 255),
  cream: new Color(255, 248, 226, 255),
  pink: new Color(255, 92, 150, 255),
  pinkDark: new Color(200, 50, 110, 255),
  green: new Color(104, 200, 48, 255),
  greenTop: new Color(140, 224, 80, 255),
  greenDark: new Color(52, 140, 30, 255),
  blue: new Color(44, 150, 240, 255),
  blueTop: new Color(100, 186, 255, 255),
  blueDark: new Color(22, 92, 180, 255),
  amber: new Color(255, 190, 30, 255),
  amberTop: new Color(255, 214, 90, 255),
  amberDark: new Color(214, 132, 10, 255),
  panelEdge: new Color(240, 190, 70, 255),
  dim: new Color(10, 30, 10, 150),
};

export function g(parent: Node, name = 'g'): Graphics {
  return box(name, parent).addComponent(Graphics);
}

export function round(gr: Graphics, x: number, y: number, w: number, h: number, r: number, fill: Color | null, stroke?: Color, lw = 4): void {
  const rr = Math.min(r, w / 2, h / 2);
  gr.roundRect(x, y, w, h, rr);
  if (fill) {
    gr.fillColor = fill;
    gr.fill();
  }
  if (stroke) {
    gr.roundRect(x, y, w, h, rr);
    gr.strokeColor = stroke;
    gr.lineWidth = lw;
    gr.stroke();
  }
}

/** 白字 + 描边。字号不缩（docs/10 第 8 节）：给了 width 就按宽度折行，按钮上的字靠翻译写短 */
export function label(parent: Node, s: string, size: number, outline: Color = K.navy, color: Color = K.white, width?: number): Label {
  return text(parent, s, size, { color, outline, outlineWidth: Math.max(3, Math.round(size / 9)), bold: true, width, align: 'center' });
}

/** 有厚度的大按钮（绿 / 蓝 / 黄）：下面一道深色厚边、上半一层亮色 */
export function bigButton(parent: Node, w: number, h: number, tone: 'green' | 'blue' | 'amber', name = 'btn'): Node {
  const [face, top, edge] = tone === 'green' ? [K.green, K.greenTop, K.greenDark] : tone === 'blue' ? [K.blue, K.blueTop, K.blueDark] : [K.amber, K.amberTop, K.amberDark];
  const n = box(name, parent, w, h);
  const gr = n.addComponent(Graphics);
  const r = Math.min(h * 0.32, 34);
  round(gr, -w / 2, -h / 2 - 9, w, h + 9, r, edge);
  round(gr, -w / 2, -h / 2, w, h, r, face, K.white, 5);
  round(gr, -w / 2 + 8, 2, w - 16, h / 2 - 8, r * 0.7, top);
  return n;
}

/** 底栏的黄色道具键：圆角方块、白边、下面金色厚边；中间是道具图，下面是名字，右上角粉色角标 */
export function itemButton(parent: Node, w: number, h: number, icon: string, name: string): { node: Node; badge: Label } {
  const n = box('item', parent, w, h);
  const gr = n.addComponent(Graphics);
  round(gr, -w / 2, -h / 2 - 10, w, h + 10, 26, K.gold);
  round(gr, -w / 2, -h / 2, w, h, 26, K.yellow, K.white, 5);
  round(gr, -w / 2 + 8, h * 0.05, w - 16, h * 0.42, 20, K.yellowTop);
  const ic = img(n, icon, h * 0.62, h * 0.62, 'icon');
  at(ic, 0, h * 0.13);
  const l = label(n, name, 30, K.brown);
  at(l.node, 0, -h * 0.3);
  const b = box('badge', n, 50, 46);
  at(b, w / 2 - 10, h / 2 - 6);
  const bg = b.addComponent(Graphics);
  round(bg, -25, -23, 50, 46, 14, K.pink, K.white, 4);
  const bl = label(b, '', 28, K.pinkDark);
  return { node: n, badge: bl };
}

/** 深色半透明的长条（金币、关号底下） */
export function darkPill(parent: Node, w: number, h: number, name = 'pill'): Node {
  const n = box(name, parent, w, h);
  const gr = n.addComponent(Graphics);
  round(gr, -w / 2, -h / 2, w, h, h / 2, K.dark);
  return n;
}

/** 奶油色方块小键（暂停）：细橙边，两道橙色竖条 */
export function pauseKey(parent: Node, s: number, fn: () => void): Node {
  const n = box('pause', parent, s, s);
  const gr = n.addComponent(Graphics);
  round(gr, -s / 2, -s / 2 - 6, s, s + 6, s * 0.28, K.gold);
  round(gr, -s / 2, -s / 2, s, s, s * 0.28, K.cream, K.orange, 4);
  round(gr, -s * 0.2, -s * 0.22, s * 0.13, s * 0.44, 4, K.orange);
  round(gr, s * 0.07, -s * 0.22, s * 0.13, s * 0.44, 4, K.orange);
  onTap(n, fn);
  return n;
}

/** 弹窗的底：奶白面板，金色边 */
export function panel(parent: Node, w: number, h: number): Node {
  const n = box('panel', parent, w, h);
  const gr = n.addComponent(Graphics);
  round(gr, -w / 2, -h / 2 - 10, w, h + 10, 40, K.panelEdge);
  round(gr, -w / 2, -h / 2, w, h, 40, K.cream, K.white, 6);
  return n;
}

/** 开关（音效、音乐）：绿 = 开，灰 = 关 */
export function toggle(parent: Node, on: boolean, onText: string, offText: string, fn: (on: boolean) => void): Node {
  const w = 130;
  const h = 56;
  const n = box('toggle', parent, w, h);
  const gr = n.addComponent(Graphics);
  const knob = box('knob', n, 44, 44);
  const kg = knob.addComponent(Graphics);
  kg.circle(0, 0, 21);
  kg.fillColor = K.white;
  kg.fill();
  const l = label(n, '', 26, K.greenDark);
  let state = on;
  const draw = (): void => {
    gr.clear();
    round(gr, -w / 2, -h / 2, w, h, h / 2, state ? K.green : new Color(170, 176, 170, 255), K.white, 4);
    at(knob, state ? w / 2 - 30 : -w / 2 + 30, 0);
    l.string = state ? onText : offText;
    l.outlineColor = state ? K.greenDark : new Color(110, 116, 110, 255);
    at(l.node, state ? -18 : 18, 0);
  };
  draw();
  onTap(n, () => {
    state = !state;
    draw();
    fn(state);
  });
  return n;
}
