// 出圈玩法输了（炸弹炸了，docs/01 第 1 节「炸弹」）：底座的复活窗、失败窗（docs/09 第 8 节），版式照 game/flow.ts 的 revivePopup / failPopup。
// 出圈玩法没有生命，失败窗不扣命；复活每关一次、看广告（rv_revive），没有广告直接是失败窗。
import { Sprite } from 'cc';
import * as fx from '../../ui/fx';
import { tr } from '../../ui/i18n';
import { at, button, img, text } from '../../ui/kit';
import { openPopup } from '../../ui/popup';
import { watchAd } from '../../ui/popups';

/** 复活窗：一句复活的效果 + 琥珀色「看广告复活」；不复活点右上角的叉，接着是失败窗 */
export function revivePopup(o: { line: string; onRevive: () => void; onGiveUp: () => void }): void {
  const p = openPopup({ w: 600, h: 480, title: tr('REVIVE_TITLE'), mascot: null, onX: o.onGiveUp });
  const orb = img(p.body, 'kit/orb', 220, 220, 'orb');
  at(orb, 0, 108);
  const hero = img(orb, 'icon/heart', 132, 132, 'hero');
  fx.bob(hero, 8, 1.6);
  const line = text(p.body, o.line, 34, { width: 520 });
  at(line.node, 0, -48);
  // 只复活一次：窗收起的那一小会儿里再点一下，不再放一次广告
  let done = false;
  const ad = button(p.body, {
    color: 'yellow',
    w: 420,
    h: 104,
    icon: 'kit/ic_video',
    label: tr('H_REVIVE_AD'),
    onTap: async () => {
      if (done || !(await watchAd('rv_revive')) || done) return;
      done = true;
      p.close();
      o.onRevive();
    },
  });
  at(ad.node, 0, -160);
}

/** 失败窗：难过的图 + 原因 + 绿色「重试」+ 蓝色「主页」 */
export function failPopup(o: { why: string; onRetry: () => void; onHome: () => void }): void {
  const p = openPopup({ w: 640, h: 640, title: tr('UI_LOSE'), noClose: true });
  const sad = img(p.body, 'icon/heart', 200, 200, 'sad');
  (sad.getComponent(Sprite) as Sprite).grayscale = true;
  at(sad, 0, 170);
  sad.angle = -8;
  fx.bob(sad, 6, 2);
  const why = text(p.body, o.why, 40);
  at(why.node, 0, 20);
  const retry = button(p.body, {
    color: 'green',
    w: 480,
    h: 112,
    fontSize: 44,
    label: tr('H_RETRY'),
    onTap: () => {
      p.close();
      o.onRetry();
    },
  });
  at(retry.node, 0, -118);
  const home = button(p.body, {
    color: 'blue',
    w: 440,
    h: 92,
    fontSize: 36,
    label: tr('H_TO_HOME'),
    onTap: () => {
      p.close();
      o.onHome();
    },
  });
  at(home.node, 0, -232);
}

/**
 * 进关没读出来（关卡文件、数值、场地读失败）：「加载失败」+ 绿色重试 + 蓝色回主页。不能关掉，免得留在一片空场地上没路走（issue #2）
 */
export function loadFailPopup(o: { onRetry: () => void; onHome: () => void }): void {
  const p = openPopup({ w: 600, h: 460, title: tr('BOOT_RETRY'), noClose: true });
  const why = text(p.body, tr('BOOT_FAIL'), 36, { width: 520 });
  at(why.node, 0, 90);
  const retry = button(p.body, {
    color: 'green',
    w: 440,
    h: 108,
    fontSize: 42,
    label: tr('BOOT_RETRY'),
    onTap: () => {
      p.close();
      o.onRetry();
    },
  });
  at(retry.node, 0, -40);
  const home = button(p.body, {
    color: 'blue',
    w: 440,
    h: 96,
    fontSize: 38,
    label: tr('H_TO_HOME'),
    onTap: () => {
      p.close();
      o.onHome();
    },
  });
  at(home.node, 0, -160);
}
