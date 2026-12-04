// 充值（docs/01 第 6 节、docs/10 第 5.3 节）：买金币、买道具（消耗型），和付费去广告（一次买断）。
// 这里只有「买到了发什么」的纯逻辑；付款走平台层（platform 的 purchase），商品表在 economy.json 的 iap.products。
import type { EconomyConfig } from '../config';
import * as PlayerData from './playerData';
import type { SaveData } from './save';
import * as Skills from './skills';

export interface IapProduct {
  /** 商店后台的商品编号 */
  id: string;
  /** 默认显示的价钱（网页试玩用；真机用商店给的当地价钱） */
  price: string;
  coins?: number;
  /** 每样道具各几个 */
  skills?: Record<string, number>;
  /** 角标：hot 热卖、best 最划算 */
  tag?: 'hot' | 'best';
  /** 一个存档只卖一次（新手礼包）：买过就不再摆出来 */
  once?: boolean;
  /**
   * 去广告（一次买断，商店后台建成非消耗型）：买了以后不弹插屏、不出横幅，看广告领奖的入口照旧（那是玩家自己要看的）。
   * 这种商品不带金币、道具：恢复购买、换机时会再交一次，带东西的话就能反复领
   */
  noAds?: boolean;
}

export function products(eco: EconomyConfig): IapProduct[] {
  return eco.iap?.products ?? [];
}

export function find(eco: EconomyConfig, id: string): IapProduct | undefined {
  return products(eco).find((p) => p.id === id);
}

/** 现在摆出来卖的：只卖一次的买过就没有了，去广告买过也没有了 */
export function forSale(save: SaveData, eco: EconomyConfig): IapProduct[] {
  return products(eco).filter((p) => !(p.noAds && save.noAds) && !(p.once && PlayerData.tipSeen(save, `iap_${p.id}`)));
}

/** 记多少笔发过货的（平台没来得及走完的那笔会再交一次，认得出就不重复发） */
const SEEN = 60;

/**
 * 平台交来一笔付过款的（刚买的、上次没走完的、恢复购买的）：没发过就发货、记下单号。返回新发了什么（发过了、没有这个商品是 null）。
 * 去广告只认「有没有」，不记单号：商店每次启动、恢复购买都可能换个单号再交一次
 */
export function deliver(save: SaveData, eco: EconomyConfig, id: string, token: string): IapProduct | null {
  const p = find(eco, id);
  if (!p) return null;
  if (p.noAds) return save.noAds ? null : grant(save, eco, id);
  if (save.iap.includes(token)) return null;
  grant(save, eco, id);
  record(save, token, id, p.coins ?? 0, p.skills ?? {});
  return p;
}

/** 记下一笔：单号、买的哪件、这笔的金币和道具还剩多少没花（花的时候 Wallet 往下扣） */
function record(save: SaveData, token: string, id: string, coins: number, tools: Record<string, number>): void {
  save.iap.push(token);
  save.bought[token] = id;
  save.paid[token] = Math.max(0, Math.floor(coins));
  for (const [skill, n] of Object.entries(tools)) if (n > 0) save.paidTools[`${token}|${skill}`] = Math.floor(n);
  for (const old of save.iap.splice(0, Math.max(0, save.iap.length - SEEN))) {
    delete save.bought[old];
    delete save.paid[old];
    for (const k of Object.keys(save.paidTools)) if (k.startsWith(`${old}|`)) delete save.paidTools[k];
  }
}

/**
 * 两份存档只留一份（云存档，docs/04 第 6 节）时调：把 from 里付过钱、keep 不知道的充值带给 keep。
 * 去广告：哪一份买过都算买过。
 * 金币、道具每笔只带它在 from 上还没花掉的那些（Wallet 花钱时先扣充值来的）：在 from 上花掉的不会冒出来，两边本来都有的旧余额也不会被当成充值多带；
 * 加起来也不超过 from 现在的余额、道具数。没记「还剩多少」的那笔按整笔算（仍受余额封顶）。
 * 单号一起记下（同一笔不会带两次，平台再交过来也不重发）；只卖一次的记成买过。带过东西返回 true
 */
export function carry(keep: SaveData, from: SaveData, eco: EconomyConfig): boolean {
  const noAds = from.noAds && !keep.noAds;
  if (noAds) keep.noAds = true;
  const list: { token: string; p: IapProduct; coins: number; tools: Record<string, number> }[] = [];
  for (const token of from.iap) {
    if (keep.iap.includes(token)) continue;
    const p = find(eco, from.bought[token]);
    if (!p) continue;
    const unknown = !(token in from.paid);
    const tools: Record<string, number> = {};
    for (const [skill, n] of Object.entries(p.skills ?? {})) tools[skill] = unknown ? n : (from.paidTools[`${token}|${skill}`] ?? 0);
    list.push({ token, p, coins: unknown ? (p.coins ?? 0) : from.paid[token], tools });
  }
  if (list.length === 0) return noAds;
  // 余额、道具封顶：从最新的一笔往前分（和花的时候先扣最新的一致）
  let coinCap = Math.max(0, Math.floor(from.coins));
  const toolCap: Record<string, number> = {};
  for (const it of [...list].reverse()) {
    it.coins = Math.min(Math.floor(it.coins), coinCap);
    coinCap -= it.coins;
    for (const skill of Object.keys(it.tools)) {
      toolCap[skill] ??= Math.max(0, Math.floor(Skills.count(from, skill)));
      it.tools[skill] = Math.min(Math.floor(it.tools[skill]), toolCap[skill]);
      toolCap[skill] -= it.tools[skill];
    }
  }
  for (const it of list) {
    if (it.p.once) PlayerData.markTip(keep, `iap_${it.p.id}`);
    keep.coins += it.coins;
    const tools: Record<string, number> = {};
    for (const [skill, n] of Object.entries(it.tools)) {
      if (n <= 0 || !Skills.ids(eco).includes(skill)) continue;
      Skills.add(keep, skill, n);
      tools[skill] = n;
    }
    // 带过来的就是 keep 上这笔还剩的
    record(keep, it.token, it.p.id, it.coins, tools);
  }
  return true;
}

/** 发货：金币、道具入账，去广告记上；没有这个商品返回 null */
export function grant(save: SaveData, eco: EconomyConfig, id: string): IapProduct | null {
  const p = find(eco, id);
  if (!p) return null;
  if (p.once) PlayerData.markTip(save, `iap_${p.id}`);
  if (p.noAds) save.noAds = true;
  save.coins += Math.max(0, Math.floor(p.coins ?? 0));
  for (const [skill, n] of Object.entries(p.skills ?? {})) if (Skills.ids(eco).includes(skill)) Skills.add(save, skill, Math.max(0, Math.floor(n)));
  return p;
}
