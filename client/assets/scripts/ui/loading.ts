// 加载页（版式见 docs/03 第 3 节的「加载页」）：整屏铺牧场主视觉（上半是天空），游戏 logo 在天空里，后面一圈慢慢转的白色光芒；
// 下面草地上一条黄色进度条，图标里那只牛坐在进度条上跟着走；进度条下一行小提示；
// 微信版（hasCapability('health_notice')）中文下最底下两行健康游戏忠告。下载失败时进度条换成提示和「重试」。
// 加载页出来时 resources 还没读（微信版要从网上下），所以只用本地 boot 包里的图、文案和字体，按钮自己画。
// 字体读到之前的一瞬间用系统字体，读到后换成游戏字体。logo 读到之前先摆游戏名的字（boot 包读不出来时也有名字）。
// 冷启动时上面先盖着工作室启动画面（studio/splash.ts）：盖着的时候进度条不走（hold），启动画面开始淡出时放开（release），
// 玩家看到的进度从 0 走起，logo 也在这时弹出来；真实加载照样在下面并行，不等它。只管画出来的进度，不碰加载的先后和失败重试。
import { AssetManager, Color, Font, Graphics, JsonAsset, Label, Node, Sprite, SpriteFrame, UIOpacity, UITransform, tween, Tween, Vec3 } from 'cc';
import { loadFont, uiFont } from './res';
import { Screen } from './screen';

type Table = Record<string, Record<string, string>>;

const BAR_W = 540;
const BAR_H = 40;
/** 进度条外圈深色描边的宽 */
const BAR_LINE = 5;
/** 和 logo 一样的深炭色描边 */
const INK = new Color(38, 38, 46, 255);
const TRACK = new Color(255, 255, 255, 205);
const FILL = new Color(255, 205, 40, 255);
const FILL_LIGHT = new Color(255, 232, 128, 255);
const GREEN = new Color(93, 203, 60, 255);
const WHITE = Color.WHITE;
const SKY = new Color(46, 166, 255, 255);
/** logo 最宽多少、最高占可见高度的几成、离顶多远（占可见高度） */
const LOGO_MAX_W = 640;
const LOGO_MAX_H = 0.34;
const LOGO_GAP = 0.045;
/** logo 图的高宽比（boot/logo.png 900×770）：图读到之前先按它排版 */
const LOGO_RATIO = 770 / 900;
/** 光芒：几道、转一圈几秒、半径是 logo 宽的几倍 */
const RAYS = 16;
const RAY_TURN = 40;
const RAY_R = 0.78;
/** 进度条上那只牛的高 */
const RUNNER_H = 110;
/** 进度条离底（占可见高度） */
const BAR_Y = 0.155;
/** 小提示几秒换一条 */
const TIP_SECONDS = 3;
/** 进度条每秒最多走多少（0–1）：加载太快也让条走完，不闪一下就没了（从 0 走满至少约 0.8 秒；启动画面后也一样） */
const BAR_SPEED = 1.25;
/** 落后多少就按它的几倍追（每秒），和 BAR_SPEED 取大的：启动画面淡出时真实进度往往已经过半，从 0 追上去先快后慢，0 到满约 0.7 秒 */
const CATCH_UP = 4;
/** 资源读完、等第一页搭 3D 场景的时候（creep）：目标进度自己往 CREEP_TO 挪，越近越慢（时间常数 CREEP_TIME 秒），条不停在一处 */
const CREEP_TO = 0.97;
const CREEP_TIME = 1.5;
/** 收尾淡出时整页的透明度（0–1）：Graphics 不跟着 UIOpacity 淡，画的时候直接乘进颜色（不然淡出时底色、光芒和进度条不淡，闪一下） */
let fade = 1;

function node(name: string, parent: Node, w = 0, h = 0): Node {
  const n = new Node(name);
  n.layer = parent.layer;
  n.addComponent(UITransform).setContentSize(w, h);
  parent.addChild(n);
  return n;
}

function label(parent: Node, s: string, size: number, color: Color, outline: Color | null = null): Label {
  const l = node('text', parent).addComponent(Label);
  l.string = s;
  l.fontSize = size;
  l.lineHeight = Math.round(size * 1.3);
  const f = uiFont();
  if (f) {
    l.useSystemFont = false;
    l.font = f;
  } else {
    l.isBold = true;
  }
  l.color = color;
  l.horizontalAlign = Label.HorizontalAlign.CENTER;
  if (outline) {
    l.enableOutline = true;
    l.outlineColor = outline;
    l.outlineWidth = Math.max(2, Math.round(size / 10));
  }
  return l;
}

function faded(c: Color): Color {
  return new Color(c.r, c.g, c.b, Math.round(c.a * fade));
}

function roundRect(g: Graphics, x: number, y: number, w: number, h: number, c: Color, r = h / 2): void {
  g.fillColor = faded(c);
  g.roundRect(x, y, w, h, r);
  g.fill();
}

export class LoadingView {
  readonly root: Node;
  private table: Table = {};
  private lang = 'zh_CN';
  private health = false;
  private bar: Graphics;
  private barNode: Node;
  private pct: Label;
  private tip: Label;
  private name: Label;
  private notice: Label;
  private version: Label;
  private fail: Node | null = null;
  private tipIndex = 0;
  /** 目标进度和画出来的进度（画的追着目标走，不倒退） */
  private target = 0;
  private shown = 0;
  private finishing: (() => void) | null = null;
  /** 等第一页的时候目标进度自己慢慢往前挪 */
  private creeping = false;
  /** 被启动画面盖着：画出来的进度停在 0，也不收尾，logo 先不弹 */
  private held = false;
  /** 底色（背景图读到之前露着）：收尾淡出时按透明度重画 */
  private fill: Graphics;
  /** logo 后面的光芒（慢慢转） */
  private rays: Graphics;
  private logoW: number;
  private logoY: number;
  private logo: Node | null = null;
  private popped = false;
  /** 进度条上那只牛：外层跟着进度横着走，里层上下颠 */
  private runner: Node;

  constructor(canvas: Node) {
    const root = node('loading', canvas, Screen.W, Screen.H);
    this.root = root;
    fade = 1;
    this.fill = node('fill', root).addComponent(Graphics);
    this.drawFill();

    // logo 在天空里：按可见高度定大小，顶上留一点
    const H = Screen.H;
    this.logoW = Math.min(Screen.innerW - 70, LOGO_MAX_W, (H * LOGO_MAX_H) / LOGO_RATIO);
    const logoH = this.logoW * LOGO_RATIO;
    this.logoY = Screen.top - Math.max(H * LOGO_GAP, 30) - logoH / 2;

    const raysNode = node('rays', root);
    raysNode.setPosition(0, this.logoY, 0);
    this.rays = raysNode.addComponent(Graphics);
    this.drawRays();
    tween(raysNode)
      .repeatForever(tween(raysNode).by(RAY_TURN, { angle: -360 }))
      .start();

    this.name = label(root, '', 72, WHITE, INK);
    this.name.node.setPosition(0, this.logoY, 0);

    const barY = Screen.bottom + H * BAR_Y;
    this.barNode = node('bar', root, BAR_W, BAR_H);
    this.barNode.setPosition(0, barY, 0);
    this.bar = this.barNode.addComponent(Graphics);
    this.runner = node('runner', this.barNode);
    this.pct = label(this.barNode, '0%', 26, WHITE, INK);

    this.tip = label(root, '', 30, WHITE, INK);
    const tipT = this.tip.node.getComponent(UITransform) as UITransform;
    tipT.width = Screen.innerW - 100;
    tipT.setAnchorPoint(0.5, 1);
    this.tip.overflow = Label.Overflow.RESIZE_HEIGHT;
    this.tip.node.setPosition(0, barY - BAR_H / 2 - BAR_LINE - 22, 0);

    this.notice = label(root, '', 20, WHITE, new Color(10, 40, 90, 200));
    this.notice.node.setPosition(0, Screen.bottom + 70, 0);
    this.version = label(root, '', 20, new Color(255, 255, 255, 220), new Color(38, 38, 46, 160));
    this.version.horizontalAlign = Label.HorizontalAlign.RIGHT;
    (this.version.node.getComponent(UITransform) as UITransform).setAnchorPoint(1, 0.5);
    this.version.node.setPosition(Screen.right - 24, Screen.bottom + 24, 0);

    this.drawBar();
    // 进度条追着目标走；小提示定时换
    tween(root)
      .repeatForever(tween(root).delay(1 / 30).call(() => this.step(1 / 30)))
      .start();
    tween(root)
      .repeatForever(tween(root).delay(TIP_SECONDS).call(() => this.nextTip()))
      .start();
  }

  /** 本地 boot 包读到后：铺背景、放 logo 和进度条上的牛、读文案、换游戏字体 */
  useBundle(b: AssetManager.Bundle): void {
    loadFont()
      .then((f) => this.useFont(f))
      .catch((e: unknown) => console.warn('字体读不出来', e));
    b.load('bg/spriteFrame', SpriteFrame, (err: Error | null, sf: SpriteFrame) => {
      if (err || !this.root.isValid) return;
      const n = node('bg', this.root);
      n.setSiblingIndex(1);
      const sp = n.addComponent(Sprite);
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.spriteFrame = sf;
      // 铺满：按宽高里放大得多的那个（主视觉的东西都在中间，长屏手机两边各裁掉一点）
      const k = Math.max(Screen.W / sf.originalSize.width, Screen.H / sf.originalSize.height);
      (n.getComponent(UITransform) as UITransform).setContentSize(sf.originalSize.width * k, sf.originalSize.height * k);
    });
    b.load('logo/spriteFrame', SpriteFrame, (err: Error | null, sf: SpriteFrame) => {
      if (err || !this.root.isValid) return;
      const h = (this.logoW * sf.originalSize.height) / sf.originalSize.width;
      const n = node('logo', this.root, this.logoW, h);
      n.setPosition(0, this.logoY, 0);
      const sp = n.addComponent(Sprite);
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.spriteFrame = sf;
      // 字的名字只在 logo 读到之前垫着
      this.name.node.active = false;
      this.logo = n;
      // 盖着启动画面时先藏着，放开时弹出来
      n.addComponent(UIOpacity).opacity = 0;
      this.popLogo();
    });
    b.load('runner/spriteFrame', SpriteFrame, (err: Error | null, sf: SpriteFrame) => {
      if (err || !this.root.isValid) return;
      const w = (RUNNER_H * sf.originalSize.width) / sf.originalSize.height;
      const body = node('cow', this.runner, w, RUNNER_H);
      const sp = body.addComponent(Sprite);
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.spriteFrame = sf;
      // 蹄子搭在进度条上沿，一路小跑地颠
      const y = BAR_H / 2 + BAR_LINE + RUNNER_H / 2 - 12;
      body.setPosition(0, y, 0);
      tween(body)
        .repeatForever(
          tween(body)
            .to(0.18, { position: new Vec3(0, y + 7, 0) }, { easing: 'sineOut' })
            .to(0.18, { position: new Vec3(0, y, 0) }, { easing: 'sineIn' }),
        )
        .start();
      // 进度数字盖在牛前面
      this.pct.node.setSiblingIndex(this.barNode.children.length - 1);
      this.placeRunner();
    });
    b.load('strings', JsonAsset, (err: Error | null, a: JsonAsset) => {
      if (err || !this.root.isValid) return;
      this.table = a.json as Table;
      this.refreshText();
    });
  }

  private useFont(f: Font): void {
    if (!this.root.isValid) return;
    for (const l of this.root.getComponentsInChildren(Label)) {
      l.useSystemFont = false;
      l.font = f;
      // 字体本身就是粗体，不再加粗
      l.isBold = false;
    }
  }

  /** 语言定了（读到存档以后）；health：要不要显示健康游戏忠告（微信版，只在中文下） */
  setLanguage(lang: string, health: boolean): void {
    this.lang = lang;
    this.health = health;
    this.refreshText();
  }

  setVersion(v: string): void {
    this.version.string = v ? `v${v}` : '';
  }

  /** 上面盖着启动画面：先别走进度条（真实进度照样记着），logo 先不弹 */
  hold(): void {
    this.held = true;
  }

  /** 启动画面开始淡出了：进度条从现在画着的地方（0）追着真实进度走，追满了再收尾；logo 弹出来 */
  release(): void {
    this.held = false;
    this.popLogo();
  }

  /** 0–1；不倒退 */
  setProgress(p: number): void {
    this.target = Math.max(this.target, Math.min(1, p));
  }

  /** 等第一页准备好的时候开着：进度条往 CREEP_TO 慢慢挪；等完关掉 */
  creep(on: boolean): void {
    this.creeping = on;
  }

  /** 挪到最上层，盖住下面已经搭起来的页面（等第一页准备好、收尾淡出时） */
  cover(): void {
    const parent = this.root.parent;
    if (parent) this.root.setSiblingIndex(parent.children.length - 1);
  }

  /** 下载失败：进度条换成一行提示和「重试」，点了调 retry */
  showFail(retry: () => void): void {
    this.barNode.active = false;
    this.tip.node.active = false;
    this.fail?.destroy();
    const f = node('fail', this.root);
    f.setPosition(0, this.barNode.position.y, 0);
    this.fail = f;
    label(f, this.t('BOOT_FAIL'), 32, WHITE, INK).node.setPosition(0, 50, 0);
    const btn = node('retry', f, 260, 96);
    btn.setPosition(0, -50, 0);
    const g = btn.addComponent(Graphics);
    roundRect(g, -130 - BAR_LINE, -48 - BAR_LINE, 260 + BAR_LINE * 2, 96 + BAR_LINE * 2, INK, 30 + BAR_LINE);
    roundRect(g, -130, -48, 260, 96, GREEN, 30);
    label(btn, this.t('BOOT_RETRY'), 40, WHITE, INK);
    btn.on(Node.EventType.TOUCH_END, () => {
      this.hideFail();
      retry();
    });
  }

  /** 收起失败提示，换回进度条（自动重试时调；点「重试」也走这里） */
  hideFail(): void {
    if (!this.fail) return;
    this.fail.destroy();
    this.fail = null;
    this.barNode.active = true;
    this.tip.node.active = true;
  }

  /** 进度条走到头、停一下，整页淡出后销毁（主页已经在下面搭好，加载页先挪到最上层盖着它） */
  finish(): Promise<void> {
    this.cover();
    this.setProgress(1);
    return new Promise((resolve) => {
      this.finishing = () => {
        const op = this.root.addComponent(UIOpacity);
        tween(op)
          .delay(0.2)
          .to(
            0.25,
            { opacity: 0 },
            {
              onUpdate: () => {
                fade = op.opacity / 255;
                this.drawFill();
                this.drawRays();
                this.drawBar();
              },
            },
          )
          .call(() => {
            Tween.stopAllByTarget(this.root);
            this.root.destroy();
            resolve();
          })
          .start();
      };
    });
  }

  /** logo 读到了、启动画面也放开了：淡入同时从小弹到原大，再一直轻轻上下浮 */
  private popLogo(): void {
    const n = this.logo;
    if (!n || this.popped || this.held) return;
    this.popped = true;
    const op = n.getComponent(UIOpacity) as UIOpacity;
    tween(op).to(0.18, { opacity: 255 }).start();
    n.setScale(0.6, 0.6, 1);
    const y = this.logoY;
    tween(n)
      .to(0.45, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
      .call(() => {
        tween(n)
          .repeatForever(
            tween(n)
              .to(1.4, { position: new Vec3(0, y + 12, 0) }, { easing: 'sineInOut' })
              .to(1.4, { position: new Vec3(0, y, 0) }, { easing: 'sineInOut' }),
          )
          .start();
      })
      .start();
  }

  private step(dt: number): void {
    if (this.held) return;
    if (this.creeping && this.target < CREEP_TO) this.target += (CREEP_TO - this.target) * (1 - Math.exp(-dt / CREEP_TIME));
    if (this.shown < this.target) {
      this.shown = Math.min(this.target, this.shown + Math.max(BAR_SPEED, CATCH_UP * (this.target - this.shown)) * dt);
      this.drawBar();
    }
    if (this.finishing && this.shown >= 1) {
      const f = this.finishing;
      this.finishing = null;
      f();
    }
  }

  /** 底色（背景图读到之前、读不出来时）：天蓝 */
  private drawFill(): void {
    const g = this.fill;
    g.clear();
    g.fillColor = faded(SKY);
    g.rect(-Screen.W / 2, -Screen.H / 2, Screen.W, Screen.H);
    g.fill();
  }

  /** logo 后面的光芒：16 道白色的扇条，往外分三段越来越淡；中间再叠几层扁圆，像一团柔光 */
  private drawRays(): void {
    const g = this.rays;
    g.clear();
    const R = this.logoW * RAY_R;
    const steps: [number, number, number][] = [
      [0, 0.5, 34],
      [0.5, 0.78, 22],
      [0.78, 1, 10],
    ];
    for (let i = 0; i < RAYS; i++) {
      const a0 = (i * 2 * Math.PI) / RAYS;
      const a1 = a0 + Math.PI / RAYS;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);
      for (const [r0, r1, a] of steps) {
        g.fillColor = faded(new Color(255, 255, 255, a));
        g.moveTo(R * r0 * c0, R * r0 * s0);
        g.lineTo(R * r1 * c0, R * r1 * s0);
        g.lineTo(R * r1 * c1, R * r1 * s1);
        g.lineTo(R * r0 * c1, R * r0 * s1);
        g.close();
        g.fill();
      }
    }
    for (let j = 0; j < 6; j++) {
      const r = this.logoW * (0.52 - j * 0.07);
      g.fillColor = faded(new Color(255, 255, 255, 16));
      g.ellipse(0, 0, r, r * 0.8);
      g.fill();
    }
  }

  private drawBar(): void {
    const g = this.bar;
    g.clear();
    const x = -BAR_W / 2;
    const y = -BAR_H / 2;
    roundRect(g, x - BAR_LINE, y - BAR_LINE, BAR_W + BAR_LINE * 2, BAR_H + BAR_LINE * 2, INK);
    roundRect(g, x, y, BAR_W, BAR_H, TRACK);
    if (this.shown > 0) {
      const w = Math.max(BAR_H, BAR_W * this.shown);
      roundRect(g, x, y, w, BAR_H, FILL);
      // 上半一道浅色，像哑光的塑料条
      const hh = BAR_H * 0.38;
      if (w > 24) roundRect(g, x + 8, BAR_H / 2 - 5 - hh, w - 16, hh, FILL_LIGHT, hh / 2);
    }
    this.pct.string = `${Math.floor(this.shown * 100)}%`;
    this.placeRunner();
  }

  /** 牛站在进度的最前面（两头留一点，不出条） */
  private placeRunner(): void {
    const edge = 30;
    const x = -BAR_W / 2 + Math.min(BAR_W - edge, Math.max(edge, BAR_W * this.shown));
    this.runner.setPosition(x, 0, 0);
  }

  private t(key: string): string {
    return this.table[this.lang]?.[key] ?? this.table.zh_CN?.[key] ?? '';
  }

  private tips(): string[] {
    const all = this.table[this.lang] ?? {};
    return Object.keys(all)
      .filter((k) => k.startsWith('BOOT_TIP_'))
      .map((k) => all[k]);
  }

  private nextTip(): void {
    const list = this.tips();
    if (list.length === 0) return;
    this.tipIndex = (this.tipIndex + 1) % list.length;
    this.tip.string = list[this.tipIndex];
  }

  private refreshText(): void {
    this.name.string = this.t('BOOT_NAME');
    const list = this.tips();
    if (list.length) this.tip.string = list[this.tipIndex % list.length];
    this.notice.string = this.health && this.lang === 'zh_CN' ? this.t('BOOT_HEALTH') : '';
  }
}
