// 「去广告」的图标（主页入口、充值页）：金黄圆底上一个白色视频记号，外面一圈红环、一道红斜杠。代码画的，不用图。
// 页面开着以后再调（show() 里、弹窗里）：页面 build 里画的 Graphics 在安卓真机上显示不出来（docs/12）。
import { Color, Graphics, Node } from 'cc';
import { at, box, img } from './kit';

const BLUE = new Color(247, 167, 14, 255);
const RED = new Color(240, 65, 62, 255);

/** s = 直径 */
export function noAdsIcon(parent: Node, s: number): Node {
  const n = box('noAds', parent, s, s);
  const back = box('back', n, s, s).addComponent(Graphics);
  back.fillColor = BLUE;
  back.circle(0, 0, s / 2);
  back.fill();
  at(img(n, 'kit/ic_video', s * 0.6, s * 0.6, 'video'), 0, 0);
  const g = box('ban', n, s, s).addComponent(Graphics);
  g.strokeColor = RED;
  g.lineWidth = s * 0.11;
  g.circle(0, 0, s * 0.45);
  g.stroke();
  const d = s * 0.45 * Math.SQRT1_2;
  g.moveTo(-d, d);
  g.lineTo(d, -d);
  g.stroke();
  return n;
}
