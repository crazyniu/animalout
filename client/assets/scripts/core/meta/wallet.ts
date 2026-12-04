// 花金币、用掉道具都从这里走：顺手记下「充值买来、还没花掉的」还剩多少（docs/04 第 6 节）。
// 两份存档只能留一份（云存档冲突）时，另一份里留下的那份不知道的充值，只带这一份过去（Iap.carry）：
// 已经花掉的充值不会在另一台设备上冒出来，也不会因为两边本来都有的旧余额被当成「充值剩下的」多带。
// 先花充值来的（最新的那笔先花）：这样算只会少带、不会多带。
import type { SaveData } from './save';

/** 花 n 个金币（调用方先查够不够） */
export function spendCoins(save: SaveData, n: number): void {
  save.coins -= n;
  let left = n;
  for (let i = save.iap.length - 1; i >= 0 && left > 0; i--) {
    const t = save.iap[i];
    const has = save.paid[t] ?? 0;
    if (has <= 0) continue;
    const take = Math.min(has, left);
    save.paid[t] = has - take;
    left -= take;
  }
  clampPaid(save);
}

/** 用掉 n 个道具 id（调用方先查够不够） */
export function spendTool(save: SaveData, id: string, n = 1): void {
  save.tools[id] = (save.tools[id] ?? 0) - n;
  let left = n;
  for (let i = save.iap.length - 1; i >= 0 && left > 0; i--) {
    const k = `${save.iap[i]}|${id}`;
    const has = save.paidTools[k] ?? 0;
    if (has <= 0) continue;
    const take = Math.min(has, left);
    save.paidTools[k] = has - take;
    left -= take;
  }
}

/** 记的「充值还剩」加起来不超过手上的余额（别的地方直接改了金币时兜底） */
export function clampPaid(save: SaveData): void {
  let over = Object.values(save.paid).reduce((a, b) => a + b, 0) - Math.max(0, save.coins);
  for (let i = save.iap.length - 1; i >= 0 && over > 0; i--) {
    const t = save.iap[i];
    const take = Math.min(save.paid[t] ?? 0, over);
    if (take > 0) save.paid[t] -= take;
    over -= take;
  }
}
