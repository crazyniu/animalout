// 主页两边的四个入口：签到、免费礼包、集市、装扮（docs/01 第 3.1 节）。数值在 herd.json 的 home，存档在 save.herd。
// 纯逻辑：日期（自 1970-01-01 起的天数）由调用方传入，集市挑货用按日期播种的 Rng。
import { Rng } from '../rng/rng';
import { isNewDay } from '../meta/daily';
import { spendCoins } from '../meta/wallet';
import type { SaveData } from '../meta/save';
import type { HerdConfig } from './config';

export type SideId = 'signin' | 'gift' | 'market' | 'dress';

/** 一份奖励：金币、道具（道具 id → 个数）、饰品（已经有了换成 wearCoins 个金币） */
export interface Reward {
  coins?: number;
  tools?: Record<string, number>;
  wear?: string;
  wearCoins?: number;
}

/** 一件饰品怎么得：price 在集市卖、level 过第几关送、from 别的来路（dress 装扮开放时送、signin 签到） */
export interface WearDef {
  id: string;
  price?: number;
  level?: number;
  from?: string;
}

export interface Offer {
  tool: string;
  n: number;
  price: number;
}

export interface HomeConfig {
  open: Record<SideId, number>;
  signin: Reward[];
  gift: Reward[];
  market: { slots: number; sale: number; rerolls: number; offers: Offer[] };
  wears: WearDef[];
}

/** 发出去的东西（弹窗照着画） */
export interface Got {
  coins: number;
  tools: Record<string, number>;
  wears: string[];
}

const home = (cfg: HerdConfig): HomeConfig => cfg.home;

/** 入口开没开：存档里接着要打的那一关到了开放关 */
export function isOpen(cfg: HerdConfig, save: SaveData, id: SideId): boolean {
  return save.level >= home(cfg).open[id];
}

// ---------------------------------------------------------------- 发奖

/** 存档里道具的键；新档没记过的按 props 送的个数算（和局内 herdPage 的 propCount 一样） */
export function toolCount(save: SaveData, cfg: HerdConfig, id: string): number {
  return save.tools[`herd_${id}`] ?? cfg.props[id] ?? 0;
}

function addTool(save: SaveData, cfg: HerdConfig, id: string, n: number): void {
  save.tools[`herd_${id}`] = toolCount(save, cfg, id) + n;
}

function own(save: SaveData, id: string): boolean {
  const d = save.herd.dress;
  if (d.owned.includes(id)) return false;
  d.owned.push(id);
  return true;
}

/** 发一份奖励；times 是金币、道具发几份（看广告双倍 = 2），饰品只发一件 */
export function grant(save: SaveData, cfg: HerdConfig, r: Reward, times = 1, got: Got = { coins: 0, tools: {}, wears: [] }): Got {
  let coins = (r.coins ?? 0) * times;
  for (const [id, n] of Object.entries(r.tools ?? {})) {
    addTool(save, cfg, id, n * times);
    got.tools[id] = (got.tools[id] ?? 0) + n * times;
  }
  if (r.wear) {
    if (own(save, r.wear)) {
      got.wears.push(r.wear);
      // 这几个来路的弹窗里已经画了饰品，回主页不再弹「新饰品」
      save.herd.dress.told.push(r.wear);
    } else coins += (r.wearCoins ?? 0) * times;
  }
  save.coins += coins;
  got.coins += coins;
  return got;
}

/** 饰品已经有了的话，这一格实际发的是什么（签到第 7 天的格子照这个画） */
export function shown(save: SaveData, r: Reward): Reward {
  if (!r.wear || !save.herd.dress.owned.includes(r.wear)) return r;
  return { coins: (r.coins ?? 0) + (r.wearCoins ?? 0), tools: r.tools };
}

// ---------------------------------------------------------------- 签到

/** 今天还没签（日期往回调一天以内不算新的一天） */
export function signinReady(save: SaveData, day: number): boolean {
  return isNewDay(save.signin.lastDay, day);
}

/** 下一次领第几格（0 起）；今天签过了就是今天签的那格 */
export function signinIndex(save: SaveData, cfg: HerdConfig, day: number): number {
  const n = home(cfg).signin.length;
  const count = signinReady(save, day) ? save.signin.count : save.signin.count - 1;
  return ((count % n) + n) % n;
}

/** 签到；doubled 看完广告领两份（饰品不翻倍）。今天签过了返回 null */
export function claimSignin(save: SaveData, cfg: HerdConfig, day: number, doubled = false): Got | null {
  if (!signinReady(save, day)) return null;
  const r = home(cfg).signin[signinIndex(save, cfg, day)];
  save.signin.count += 1;
  save.signin.lastDay = day;
  if (doubled) save.signin.doubledDay = day;
  return grant(save, cfg, r, doubled ? 2 : 1);
}

/** 开放了、今天没签、今天还没自动弹过：主页该自动弹签到。问了就记下，一天只弹一次 */
export function signinAsk(save: SaveData, cfg: HerdConfig, day: number): boolean {
  if (!isOpen(cfg, save, 'signin') || !signinReady(save, day) || save.herd.signinAsk === day) return false;
  save.herd.signinAsk = day;
  return true;
}

// ---------------------------------------------------------------- 免费礼包

/** 今天开了几个（隔天清零） */
export function giftOpened(save: SaveData, day: number): number {
  const g = save.herd.gift;
  return isNewDay(g.day, day) ? 0 : g.opened;
}

/** 开下一个礼包（看完广告以后调）。今天开完了返回 null */
export function openGift(save: SaveData, cfg: HerdConfig, day: number): { index: number; got: Got } | null {
  const list = home(cfg).gift;
  const index = giftOpened(save, day);
  if (index >= list.length) return null;
  save.herd.gift = { day, opened: index + 1 };
  return { index, got: grant(save, cfg, list[index]) };
}

// ---------------------------------------------------------------- 集市

export interface Slot {
  /** 「道具:个数」或「wear:饰品」 */
  item: string;
  price: number;
  /** 原价（打折的那格画一道划掉的原价） */
  full: number;
  sale: boolean;
  sold: boolean;
}

/** 解析一格货：道具和个数，或者饰品 */
export function parseItem(item: string): { tool: string; n: number } | { wear: string } {
  const [a, b] = item.split(':');
  return a === 'wear' ? { wear: b } : { tool: a, n: Number(b) };
}

function fullPrice(cfg: HerdConfig, item: string): number {
  const it = parseItem(item);
  if ('wear' in it) return home(cfg).wears.find((w) => w.id === it.wear)?.price ?? 0;
  return home(cfg).market.offers.find((o) => o.tool === it.tool && o.n === it.n)?.price ?? 0;
}

/** 打折的价钱：取整到 10 */
export function salePrice(cfg: HerdConfig, full: number): number {
  return Math.round((full * home(cfg).market.sale) / 10) * 10;
}

/** 按日期和今天换过几次挑一批货：道具货单 + 还没有的能买的饰品（装扮开放以后才卖），打乱取前 slots 个，再挑一格打折 */
function stock(save: SaveData, cfg: HerdConfig, day: number, rerolls: number): void {
  const m = home(cfg).market;
  const pool = m.offers.map((o) => `${o.tool}:${o.n}`);
  if (isOpen(cfg, save, 'dress')) {
    for (const w of home(cfg).wears) if (w.price && !save.herd.dress.owned.includes(w.id)) pool.push(`wear:${w.id}`);
  }
  const rng = new Rng(day * 7919 + rerolls * 104729 + 17);
  rng.shuffle(pool);
  const items = pool.slice(0, m.slots);
  save.herd.market = { day, items, sale: items.length > 0 ? rng.rangeI(0, items.length - 1) : -1, bought: [], rerolls };
}

/** 今天的货（隔天换新；今天没开过集市就是在这一刻挑） */
export function marketSlots(save: SaveData, cfg: HerdConfig, day: number): Slot[] {
  const m = save.herd.market;
  if (isNewDay(m.day, day) || m.items.length === 0) stock(save, cfg, day, 0);
  const cur = save.herd.market;
  return cur.items.map((item, i) => {
    const full = fullPrice(cfg, item);
    const sale = i === cur.sale;
    const it = parseItem(item);
    const sold = cur.bought.includes(i) || ('wear' in it && save.herd.dress.owned.includes(it.wear));
    return { item, full, price: sale ? salePrice(cfg, full) : full, sale, sold };
  });
}

/** 今天的集市看过没有（没看过入口亮红点） */
export function marketSeen(save: SaveData, day: number): boolean {
  return !isNewDay(save.herd.market.day, day);
}

/** 今天还能看广告换几次 */
export function rerollsLeft(save: SaveData, cfg: HerdConfig, day: number): number {
  marketSlots(save, cfg, day);
  return Math.max(0, home(cfg).market.rerolls - save.herd.market.rerolls);
}

/** 看完广告换一批（买过的也换掉、都能再买）。次数用完返回 false */
export function reroll(save: SaveData, cfg: HerdConfig, day: number): boolean {
  if (rerollsLeft(save, cfg, day) <= 0) return false;
  stock(save, cfg, day, save.herd.market.rerolls + 1);
  return true;
}

/** 买第 i 格：金币不够、卖完了、没这格返回 null（调用方先用 Slot.price 查够不够） */
export function buy(save: SaveData, cfg: HerdConfig, day: number, i: number): Got | null {
  const s = marketSlots(save, cfg, day)[i];
  if (!s || s.sold || save.coins < s.price) return null;
  spendCoins(save, s.price);
  save.herd.market.bought.push(i);
  const it = parseItem(s.item);
  return grant(save, cfg, 'wear' in it ? { wear: it.wear } : { tools: { [it.tool]: it.n } });
}

// ---------------------------------------------------------------- 装扮

/** 补发该有的饰品：装扮开放了送牛铃（from: dress），过了第 level 关送那件。返回这次新补的 */
export function syncDress(save: SaveData, cfg: HerdConfig): string[] {
  const added: string[] = [];
  if (!isOpen(cfg, save, 'dress')) return added;
  const done = save.level - 1;
  for (const w of home(cfg).wears) {
    const due = w.from === 'dress' || (w.level !== undefined && done >= w.level);
    if (due && own(save, w.id)) added.push(w.id);
  }
  return added;
}

/** 有了、还没在主页弹过「新饰品」的（弹的时候调 markTold） */
export function untold(save: SaveData): string[] {
  const d = save.herd.dress;
  return d.owned.filter((id) => !d.told.includes(id));
}

export function markTold(save: SaveData, id: string): void {
  if (!save.herd.dress.told.includes(id)) save.herd.dress.told.push(id);
}

/** 有没看过的新饰品（装扮键亮红点） */
export function dressUnseen(save: SaveData): boolean {
  const d = save.herd.dress;
  return d.owned.some((id) => !d.seen.includes(id));
}

/** 打开了装扮：有的都算看过了 */
export function markSeen(save: SaveData): void {
  const d = save.herd.dress;
  for (const id of d.owned) if (!d.seen.includes(id)) d.seen.push(id);
}

/** 戴上 id；点的是正戴着的那件就摘下。没有这件返回 false */
export function toggleWear(save: SaveData, id: string): boolean {
  const d = save.herd.dress;
  if (!d.owned.includes(id)) return false;
  d.wear = d.wear === id ? '' : id;
  return true;
}

/** 现在戴着的（'' 不戴；存档里记的那件没有了也当不戴） */
export function wearing(save: SaveData): string {
  const d = save.herd.dress;
  return d.owned.includes(d.wear) ? d.wear : '';
}
