// 出圈玩法的画法：场地、环道、牛棚、牛都先用代码画（之后换成正式美术时只改这个文件）。
import { Color, Graphics, Node } from 'cc';
import { box } from '../../ui/kit';

export const C = {
  grass: new Color(140, 204, 96, 255),
  grassDark: new Color(126, 192, 86, 255),
  grassEdge: new Color(92, 158, 66, 255),
  road: new Color(232, 205, 150, 255),
  roadEdge: new Color(201, 168, 110, 255),
  outline: new Color(74, 52, 40, 255),
  cream: new Color(255, 247, 228, 255),
  wood: new Color(150, 96, 58, 255),
  woodDark: new Color(110, 66, 38, 255),
  barn: new Color(214, 72, 60, 255),
  barnDark: new Color(160, 46, 40, 255),
  white: new Color(255, 255, 255, 255),
  pink: new Color(250, 178, 170, 255),
  coin: new Color(255, 200, 48, 255),
  coinEdge: new Color(212, 140, 20, 255),
  green: new Color(96, 196, 72, 255),
  greenDark: new Color(58, 150, 46, 255),
  dim: new Color(30, 20, 10, 150),
};

/** 花色：身体、斑、口鼻 */
const COATS: readonly { body: Color; spot: Color; muzzle: Color }[] = [
  { body: new Color(255, 253, 246, 255), spot: new Color(54, 50, 52, 255), muzzle: C.pink },
  { body: new Color(64, 58, 60, 255), spot: new Color(96, 90, 92, 255), muzzle: new Color(214, 170, 160, 255) },
  { body: new Color(214, 150, 96, 255), spot: new Color(250, 232, 204, 255), muzzle: C.pink },
  { body: new Color(246, 208, 110, 255), spot: new Color(214, 160, 70, 255), muzzle: C.pink },
];

export function gfx(parent: Node, name: string): Graphics {
  return box(name, parent).addComponent(Graphics);
}

export function fillRound(g: Graphics, x: number, y: number, w: number, h: number, r: number, fill: Color, stroke?: Color, lw = 4): void {
  g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  g.fillColor = fill;
  g.fill();
  if (stroke) {
    g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
    g.strokeColor = stroke;
    g.lineWidth = lw;
    g.stroke();
  }
}

function dot(g: Graphics, x: number, y: number, rx: number, ry: number, c: Color): void {
  g.ellipse(x, y, rx, ry);
  g.fillColor = c;
  g.fill();
}

/**
 * 画一头牛（俯视，头朝上）：占 across × along 格，画在节点中心。
 * kind：0 普通、1 小牛、2 长、3 大；skin：花色
 */
export function drawCow(g: Graphics, across: number, along: number, cell: number, kind: number, skin: number): void {
  const coat = COATS[skin % COATS.length];
  const w = across * cell - cell * 0.16;
  const h = along * cell - cell * 0.14;
  const lw = Math.max(2.5, cell * 0.05);
  const headR = Math.min(w * 0.36, cell * (kind === 3 ? 0.5 : 0.34));
  const bodyTop = h / 2 - headR * 0.9;
  // 尾巴
  g.moveTo(0, -h / 2 + 2);
  g.lineTo(0, -h / 2 - cell * 0.02);
  g.strokeColor = C.outline;
  g.lineWidth = lw;
  g.stroke();
  // 身体
  fillRound(g, -w / 2, -h / 2, w, bodyTop + h / 2, w * 0.42, coat.body, C.outline, lw);
  // 斑：位置按体型定死，同一种体型长一个样
  const bh = bodyTop + h / 2;
  if (kind !== 1) {
    dot(g, -w * 0.2, -h / 2 + bh * 0.3, w * 0.17, bh * 0.13, coat.spot);
    dot(g, w * 0.2, -h / 2 + bh * 0.62, w * 0.15, bh * 0.11, coat.spot);
    if (kind >= 2) dot(g, -w * 0.12, -h / 2 + bh * 0.82, w * 0.13, bh * 0.07, coat.spot);
  } else {
    dot(g, w * 0.14, -h / 2 + bh * 0.4, w * 0.14, bh * 0.16, coat.spot);
  }
  // 耳朵、角
  const hy = h / 2 - headR;
  dot(g, -headR * 1.05, hy + headR * 0.1, headR * 0.34, headR * 0.22, coat.spot);
  dot(g, headR * 1.05, hy + headR * 0.1, headR * 0.34, headR * 0.22, coat.spot);
  if (kind !== 1) {
    const horn = kind === 3 ? 0.3 : 0.2;
    dot(g, -headR * 0.62, hy + headR * 0.72, headR * horn * 0.6, headR * horn, C.cream);
    dot(g, headR * 0.62, hy + headR * 0.72, headR * horn * 0.6, headR * horn, C.cream);
  }
  // 头、口鼻、眼睛
  g.circle(0, hy, headR);
  g.fillColor = coat.body;
  g.fill();
  g.circle(0, hy, headR);
  g.strokeColor = C.outline;
  g.lineWidth = lw;
  g.stroke();
  dot(g, 0, hy + headR * 0.52, headR * 0.56, headR * 0.34, coat.muzzle);
  dot(g, -headR * 0.2, hy + headR * 0.6, headR * 0.07, headR * 0.09, C.outline);
  dot(g, headR * 0.2, hy + headR * 0.6, headR * 0.07, headR * 0.09, C.outline);
  dot(g, -headR * 0.42, hy - headR * 0.05, headR * 0.12, headR * 0.14, C.outline);
  dot(g, headR * 0.42, hy - headR * 0.05, headR * 0.12, headR * 0.14, C.outline);
}

/** 牛棚（正面小房子），画在节点中心，s 是边长 */
export function drawBarn(g: Graphics, s: number): void {
  const w = s;
  const h = s * 0.62;
  fillRound(g, -w / 2, -s / 2, w, h, 8, C.barn, C.outline, 4);
  // 屋顶
  g.moveTo(-w / 2 - 8, -s / 2 + h - 4);
  g.lineTo(0, s / 2);
  g.lineTo(w / 2 + 8, -s / 2 + h - 4);
  g.close();
  g.fillColor = C.barnDark;
  g.fill();
  g.moveTo(-w / 2 - 8, -s / 2 + h - 4);
  g.lineTo(0, s / 2);
  g.lineTo(w / 2 + 8, -s / 2 + h - 4);
  g.close();
  g.strokeColor = C.outline;
  g.lineWidth = 4;
  g.stroke();
  // 门
  fillRound(g, -w * 0.2, -s / 2, w * 0.4, h * 0.72, 6, C.woodDark, C.outline, 3);
  g.moveTo(-w * 0.2, -s / 2);
  g.lineTo(w * 0.2, -s / 2 + h * 0.72);
  g.moveTo(w * 0.2, -s / 2);
  g.lineTo(-w * 0.2, -s / 2 + h * 0.72);
  g.strokeColor = C.cream;
  g.lineWidth = 3;
  g.stroke();
}

/** 一颗五角星，圆心 (cx, cy)，外半径 r */
export function drawStar(g: Graphics, cx: number, cy: number, r: number, c: Color): void {
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.46;
    if (i === 0) g.moveTo(cx + Math.cos(a) * rr, cy - Math.sin(a) * rr);
    else g.lineTo(cx + Math.cos(a) * rr, cy - Math.sin(a) * rr);
  }
  g.close();
  g.fillColor = c;
  g.fill();
}

/** 金币 */
export function drawCoin(g: Graphics, r: number): void {
  g.circle(0, 0, r);
  g.fillColor = C.coin;
  g.fill();
  g.circle(0, 0, r);
  g.strokeColor = C.coinEdge;
  g.lineWidth = Math.max(2, r * 0.18);
  g.stroke();
  g.circle(0, 0, r * 0.5);
  g.strokeColor = C.coinEdge;
  g.lineWidth = Math.max(1.5, r * 0.12);
  g.stroke();
}

/** 一块圆角面板（奶油底、棕边） */
export function panel(parent: Node, w: number, h: number, name = 'panel'): Node {
  const g = gfx(parent, name);
  fillRound(g, -w / 2, -h / 2 - 8, w, h + 8, 36, C.woodDark);
  fillRound(g, -w / 2, -h / 2, w, h, 36, C.cream, C.wood, 6);
  return g.node;
}

/** 一个有厚度的圆角按钮面（不带字），画在节点中心 */
export function pillFace(parent: Node, w: number, h: number, face: Color, edge: Color, name = 'pill'): Node {
  const n = box(name, parent, w, h);
  const g = n.addComponent(Graphics);
  fillRound(g, -w / 2, -h / 2 - 8, w, h + 8, h / 2, edge);
  fillRound(g, -w / 2, -h / 2, w, h, h / 2, face, edge, 4);
  return n;
}
