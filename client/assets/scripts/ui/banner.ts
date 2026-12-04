// 底部横幅（docs/01 第 7 节的 bn_result：结算页、暂停弹窗底部）。
// 只有真拉到了（App.platform.bannerSpace() > 0）才显示、才给它留位置；没拉到就在后台拉，这一次不显示、不留空——
// 晚到的横幅突然冒出来会挤动按钮、容易误点。放不下（会挨着主要按钮）的也不显示。
// 弹窗盖着、放全屏广告时收起，都走了再按当前页放出来；离开页面就收。
import * as Meta from '../core/meta/meta';
import { App } from '../services/app';
import { onPopups, popupCount } from './popup';
import { Screen } from './screen';

/** 横幅和游戏里最近的东西之间至少空多少（设计单位） */
export const BANNER_GAP = 24;

/** 这会儿哪一页要横幅（广告位编号）；空串 = 没有 */
let place = '';
/** 要横幅的那一层在第几个弹窗上（结算页 0，暂停弹窗 1）：开着的弹窗比它多就是被盖住了 */
let layer = 0;
/** 全屏的遮罩（放广告、读关卡） */
let busy = false;
let shown = false;

function sync(): void {
  const on = place !== '' && !busy && popupCount() <= layer;
  if (on === shown) return;
  shown = on;
  if (on) App.platform.showBanner(place);
  else App.platform.hideBanner();
}

onPopups(sync);

/** 遮罩开了 / 撤了（ui.busy 调） */
export function bannerBusy(on: boolean): void {
  busy = on;
  sync();
}

/** 后台拉好：开局时调，前几关不出横幅就不拉 */
export function loadBanner(level: number): void {
  if (Meta.shouldShowBanner(App.save.data, App.config.ads, level) && App.platform.bannerSpace() <= 0) App.platform.loadBanner();
}

/** 这一关的横幅要占到多高（它的上沿，屏幕坐标 y）；前几关、没拉到返回 null（顺手在后台拉） */
export function bannerTop(level: number): number | null {
  if (!Meta.shouldShowBanner(App.save.data, App.config.ads, level)) return null;
  const part = App.platform.bannerSpace();
  if (part <= 0) {
    App.platform.loadBanner();
    return null;
  }
  return -Screen.H / 2 + Screen.H * part;
}

/** 放横幅。on = 要它的那一层在第几个弹窗上（页面 0，弹窗里 1） */
export function showBanner(id: string, on = 0): void {
  place = id;
  layer = on;
  sync();
}

export function hideBanner(): void {
  place = '';
  sync();
}
