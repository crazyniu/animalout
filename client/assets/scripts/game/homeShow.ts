// 主页中间的展示区：**这一块是每个游戏自己的**，换成能代表这款游戏的画面（吉祥物、这一关的模型、装修中的场景……），
// 主页其余部分（左右入口、开始、底部入口条）照用（pages/home.ts、docs/09 第 6 节）。
// 现在是占位：一座代码画的浮岛，上面站着主角卡、两边飘着两张小卡（config/game_ui.json 的 homeDeco.hero：[卡 id, x, y, 尺寸]，
// x、y 相对展示区中心），点主角跳一下。
// 接口就这三个：build（建一次）、show（每次回主页）、hide（离开）。要用逐帧动画、3D 场景的自己在这三个里接。
import { Color, Graphics, Node, Sprite, Tween, Vec3, tween } from 'cc';
import { App } from '../services/app';
import { buzz, sfx } from '../services/audio';
import * as fx from '../ui/fx';
import { at, box, img, onTap, opacity } from '../ui/kit';

/** 展示区能用的范围（屏幕坐标）：上沿贴着顶栏下面，下沿在「开始」上面；k = 这个高度相对设计稿的倍数 */
export interface ShowArea {
  top: number;
  bottom: number;
  k: number;
}

const ISLAND_W = 420;
const GRASS = new Color(150, 215, 105, 255);
const GRASS_DARK = new Color(112, 184, 84, 255);
const SOIL = new Color(201, 143, 90, 255);

export class HomeShow {
  private root!: Node;
  /** 浮岛和上面的东西，整体上下浮 */
  private island!: Node;
  private heroes: { node: Node; home: Vec3 }[] = [];
  private land!: Graphics;
  private k = 1;

  build(parent: Node, area: ShowArea): void {
    const k = area.k;
    const cy = (area.top + area.bottom) / 2;
    this.root = box('show', parent);
    at(this.root, 0, cy);
    // 后面一团呼吸的光
    const glow = img(this.root, 'kit/fx_glow', 640 * k, 640 * k, 'glow');
    (glow.getComponent(Sprite) as Sprite).color = new Color(255, 246, 205, 255);
    const op = opacity(glow);
    op.opacity = 140;
    tween(op)
      .repeatForever(tween(op).to(2.4, { opacity: 210 }, { easing: 'sineInOut' }).to(2.4, { opacity: 120 }, { easing: 'sineInOut' }))
      .start();
    this.island = box('island', this.root);
    this.k = k;
    this.land = box('ground', this.island, ISLAND_W * k, ISLAND_W * k * 0.6).addComponent(Graphics);
    App.config.ui.homeDeco.hero.forEach(([id, x, y, s], i) => {
      const n = box(`hero_${id}`, this.island, s * k, s * k);
      at(n, x * k, y * k);
      img(n, `card/${id}`, s * k, s * k, 'art');
      if (i === 0) onTap(n, () => this.poke(n), { press: 0, sound: null });
      this.heroes.push({ node: n, home: n.position.clone() });
    });
  }

  /**
   * 浮岛：下面一块收尖的土，上面一层草。要在 show() 里画：页面 build 完马上被藏起来，
   * 那时画的 Graphics 在安卓真机上显示不出来（docs/12）
   */
  private ground(): void {
    const k = this.k;
    const w = ISLAND_W * k;
    const g = this.land;
    g.clear();
    const y = -120 * k;
    g.fillColor = SOIL;
    g.moveTo(-w / 2, y);
    g.bezierCurveTo(-w * 0.42, y - w * 0.3, -w * 0.12, y - w * 0.4, 0, y - w * 0.42);
    g.bezierCurveTo(w * 0.12, y - w * 0.4, w * 0.42, y - w * 0.3, w / 2, y);
    g.close();
    g.fill();
    g.fillColor = GRASS_DARK;
    g.ellipse(0, y - 12 * k, w / 2, w * 0.13);
    g.fill();
    g.fillColor = GRASS;
    g.ellipse(0, y, w / 2, w * 0.13);
    g.fill();
  }

  show(): void {
    this.ground();
    Tween.stopAllByTarget(this.island);
    this.island.setPosition(0, -60, 0);
    tween(this.island)
      .to(0.5, { position: new Vec3(0, 0, 0) }, { easing: 'quadOut' })
      .call(() => fx.bob(this.island, 8, 3.2))
      .start();
    this.heroes.forEach((h, i) => {
      Tween.stopAllByTarget(h.node);
      h.node.setPosition(h.home);
      h.node.setScale(1, 1, 1);
      if (i === 0) fx.breathe(h.node, 0.03, 1.6);
      else fx.bob(h.node, 14, 2.4 + i * 0.4, i * 0.7);
    });
  }

  hide(): void {
    Tween.stopAllByTarget(this.island);
    for (const h of this.heroes) Tween.stopAllByTarget(h.node);
  }

  private poke(n: Node): void {
    sfx('pop');
    buzz('light');
    fx.squash(n, 0.85);
    fx.sparkle(this.island, n.position.x, n.position.y, 8, 150);
  }
}
