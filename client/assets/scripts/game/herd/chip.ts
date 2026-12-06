// 界面件的皮（按钮、面板、开关、角标……），照 art/approved/design/ 的哑光黏土质感：
// 正面上浅下深的柔和渐变、顶上一道细亮边、底下一道同色的深边（厚度感）、下面一团柔和的投影，没有反光的高光块。
// 在代码里逐像素算出来做成九宫格的 SpriteFrame（同样的规格只算一次）：
// - 不用 Graphics：画不出渐变和柔和的影子；安卓上页面建好就藏起来时 Graphics 画的不显示（docs/12）；
// - 不用图片：不占包体（硬性约束 13）。
import { Color, Node, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';
import { box, size } from '../../ui/kit';

/** 每个设计单位算几个像素（设计宽 750，测试机 1080 宽是 1.44 倍；2 倍在平板上也清楚） */
const S = 2;

export interface ChipSpec {
  /** 圆角半径（设计单位）；比高的一半大就是两头全圆 */
  r: number;
  /** 正面上、下两端的颜色 */
  top: Color;
  bottom: Color;
  /** 底下深色厚边：厚度、颜色（上、下两端） */
  lip?: number;
  lipTop?: Color;
  lipBottom?: Color;
  /** 正面顶上一道亮边：颜色、宽度 */
  rim?: Color;
  rimW?: number;
  /** 外圈的边（面板的金边、道具键的奶油边、关闭键的白圈）：宽度、上下颜色 */
  ring?: number;
  ringTop?: Color;
  ringBottom?: Color;
  /** 投影的浓淡（0–1）和往下错开多少 */
  shadow?: number;
  shadowY?: number;
  /** 高度也能拉伸（面板）；不给时按 chip() 传进来的高度算，高度固定 */
  stretchY?: boolean;
}

const cache = new Map<string, SpriteFrame>();

function key(s: ChipSpec, h: number): string {
  const c = (x?: Color): string => (x ? x.toHEX('#rrggbbaa') : '-');
  return [s.r, c(s.top), c(s.bottom), s.lip ?? 0, c(s.lipTop), c(s.lipBottom), c(s.rim), s.rimW ?? 0, s.ring ?? 0, c(s.ringTop), c(s.ringBottom), s.shadow ?? 0, s.shadowY ?? 0, s.stretchY ? 'y' : h].join('|');
}

/** 圆角矩形的有向距离（里面是负的）：中心 (cx, cy)、半宽半高 (bx, by)、圆角 r */
function sdf(x: number, y: number, cx: number, cy: number, bx: number, by: number, r: number): number {
  const qx = Math.abs(x - cx) - bx + r;
  const qy = Math.abs(y - cy) - by + r;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - r;
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function pad(s: ChipSpec): number {
  return s.shadow ? Math.ceil(7 + (s.shadowY ?? 4)) : 2;
}

/** 算一张皮：w × h 是正面（含外圈）的大小，底边另加在下面 */
function paint(s: ChipSpec, w: number, h: number): { data: Uint8Array; tw: number; th: number } {
  const P = pad(s);
  const lip = s.lip ?? 0;
  const tw = Math.round((w + 2 * P) * S);
  const th = Math.round((h + lip + 2 * P) * S);
  const data = new Uint8Array(tw * th * 4);
  const ring = s.ring ?? 0;
  const r = Math.min(s.r, w / 2, h / 2);
  const ri = Math.max(1, r - ring);
  const rimW = s.rimW ?? 3;
  const sy = s.shadowY ?? 4;
  const blur = 6;
  const cx = w / 2;
  // 合成用：从下往上一层层盖（直通 alpha）
  let R = 0;
  let G = 0;
  let B = 0;
  let A = 0;
  const over = (cr: number, cg: number, cb: number, ca: number): void => {
    if (ca <= 0) return;
    const na = ca + A * (1 - ca);
    R = (cr * ca + R * A * (1 - ca)) / na;
    G = (cg * ca + G * A * (1 - ca)) / na;
    B = (cb * ca + B * A * (1 - ca)) / na;
    A = na;
  };
  const mix = (a: Color, b: Color, t: number): [number, number, number, number] => [
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t,
    (a.a + (b.a - a.a) * t) / 255,
  ];
  for (let ty = 0; ty < th; ty++) {
    // 设计单位，y 朝下，正面顶上是 0
    const y = (ty + 0.5) / S - P;
    for (let tx = 0; tx < tw; tx++) {
      const x = (tx + 0.5) / S - P;
      R = s.top.r;
      G = s.top.g;
      B = s.top.b;
      A = 0;
      if (s.shadow) {
        const d = sdf(x, y, cx, (h + lip) / 2 + sy, w / 2, (h + lip) / 2, r);
        over(40, 46, 20, s.shadow * (1 - smooth(-blur, blur, d)));
      }
      if (lip > 0) {
        const d = sdf(x, y, cx, h / 2 + lip, w / 2, h / 2, r);
        const cov = Math.min(1, Math.max(0, 0.5 - d * S));
        if (cov > 0) {
          const t = Math.min(1, Math.max(0, (y - h + r * 0.2) / (lip + r * 0.2)));
          const [cr, cg, cb, ca] = mix(s.lipTop ?? s.bottom, s.lipBottom ?? s.lipTop ?? s.bottom, t);
          over(cr, cg, cb, ca * cov);
        }
      }
      const dOuter = sdf(x, y, cx, h / 2, w / 2, h / 2, r);
      if (ring > 0) {
        const cov = Math.min(1, Math.max(0, 0.5 - dOuter * S));
        if (cov > 0) {
          const [cr, cg, cb, ca] = mix(s.ringTop ?? s.top, s.ringBottom ?? s.ringTop ?? s.top, Math.min(1, Math.max(0, y / h)));
          over(cr, cg, cb, ca * cov);
        }
      }
      const d = ring > 0 ? sdf(x, y, cx, h / 2, w / 2 - ring, h / 2 - ring, ri) : dOuter;
      const cov = Math.min(1, Math.max(0, 0.5 - d * S));
      if (cov > 0) {
        const t = Math.min(1, Math.max(0, (y - ring) / Math.max(1, h - 2 * ring)));
        let [cr, cg, cb, ca] = mix(s.top, s.bottom, t);
        if (s.rim) {
          // 顶上的亮边：贴着正面上沿、往里 rimW 渐渐没了；只在上半截
          const inside = -d;
          const k = (1 - smooth(0, rimW, inside)) * (1 - smooth(h * 0.25, h * 0.5, y)) * (s.rim.a / 255);
          cr += (s.rim.r - cr) * k;
          cg += (s.rim.g - cg) * k;
          cb += (s.rim.b - cb) * k;
        }
        over(cr, cg, cb, ca * cov);
      }
      const o = (ty * tw + tx) * 4;
      data[o] = Math.round(R);
      data[o + 1] = Math.round(G);
      data[o + 2] = Math.round(B);
      data[o + 3] = Math.round(A * 255);
    }
  }
  return { data, tw, th };
}

/** 这种皮（同样的规格只算一次）。w、h 是正面大小；九宫格横向从中间拉，stretchY 的竖向也从中间拉 */
function frameFor(s: ChipSpec, h: number): SpriteFrame {
  const k = key(s, h);
  let f = cache.get(k);
  if (f) return f;
  const r = Math.min(s.r, h / 2);
  // 只算两个圆角加中间 2 个像素，横向拉伸只拉中间那两列；高度固定的按实际高度算
  const c = Math.ceil(r * S);
  const vw = (2 * c + 2) / S;
  const vh = s.stretchY ? (2 * c + 2) / S : h;
  const { data, tw, th } = paint(s, vw, vh);
  const tex = new Texture2D();
  tex.reset({ width: tw, height: th, format: Texture2D.PixelFormat.RGBA8888 });
  tex.uploadData(data);
  tex.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
  f = new SpriteFrame();
  f.texture = tex;
  const side = Math.floor(tw / 2) - 1;
  f.insetLeft = side;
  f.insetRight = tw - side - 2;
  if (s.stretchY) {
    const P = pad(s);
    f.insetTop = c + P * S;
    f.insetBottom = th - f.insetTop - 2;
  } else {
    f.insetTop = Math.floor(th / 2) - 1;
    f.insetBottom = th - f.insetTop - 2;
  }
  cache.set(k, f);
  return f;
}

/**
 * 一个带皮的界面件：节点 w × h 是正面（布局、点按、放子节点都按它），底边和投影画在外面。
 * 皮是第一个子节点，后加的图标、字盖在上面
 */
export function chip(parent: Node, w: number, h: number, s: ChipSpec, name = 'chip'): Node {
  const n = box(name, parent, w, h);
  const P = pad(s);
  const lip = s.lip ?? 0;
  const skin = box('skin', n);
  skin.setScale(1 / S, 1 / S, 1);
  const sp = skin.addComponent(Sprite);
  sp.sizeMode = Sprite.SizeMode.CUSTOM;
  sp.type = Sprite.Type.SLICED;
  sp.spriteFrame = frameFor(s, h);
  size(skin, (w + 2 * P) * S, (h + lip + 2 * P) * S);
  skin.setPosition(0, -lip / 2, 0);
  return n;
}

/** 换皮（开关的开、关两种颜色） */
export function setChip(n: Node, s: ChipSpec): void {
  const skin = n.getChildByName('skin');
  const sp = skin?.getComponent(Sprite);
  const t = n.getComponent(UITransform);
  if (sp && t) sp.spriteFrame = frameFor(s, t.height);
}
