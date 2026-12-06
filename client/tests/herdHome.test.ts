// 主页四个入口（core/herd/home.ts，docs/01 第 3.1 节）：签到、免费礼包、集市、装扮。
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { join } from 'node:path';
import type { HerdConfig } from '../assets/scripts/core/herd/config';
import * as Home from '../assets/scripts/core/herd/home';
import * as PlayerData from '../assets/scripts/core/meta/playerData';
import { CONFIG, eco, fresh, readJson } from './helpers';

const cfg = (): HerdConfig => readJson<HerdConfig>(join(CONFIG, 'herd.json'));
const DAY = 20000;

describe('主页入口：开放', () => {
  it('按 home.open 的关开', () => {
    const c = cfg();
    const s = fresh(eco(), c.home.open.market - 1);
    assert.equal(Home.isOpen(c, s, 'signin'), true);
    assert.equal(Home.isOpen(c, s, 'market'), false);
    s.level = c.home.open.market;
    assert.equal(Home.isOpen(c, s, 'market'), true);
  });

  it('老存档没有 herd：读档时补上默认值', () => {
    const raw = JSON.parse(JSON.stringify(fresh(eco(), 30))) as Record<string, unknown>;
    delete raw.herd;
    const s = PlayerData.load(raw, eco());
    assert.deepEqual(s.herd.dress.owned, []);
    assert.equal(s.herd.market.day, -1);
  });

  it('herd 里装文字的数组读档时保留文字', () => {
    const s = fresh(eco(), 30);
    s.herd.dress.owned = ['bell', 'crown'];
    s.herd.market.items = ['flip:1'];
    const bad: string[] = [];
    const back = PlayerData.load(JSON.parse(JSON.stringify(s)), eco(), bad);
    assert.deepEqual(bad, []);
    assert.deepEqual(back.herd.dress.owned, ['bell', 'crown']);
    assert.deepEqual(back.herd.market.items, ['flip:1']);
  });
});

describe('签到', () => {
  it('一天一格，断签不清零，七天一轮', () => {
    const c = cfg();
    const s = fresh(eco(), 5);
    const coins0 = s.coins;
    const g1 = Home.claimSignin(s, c, DAY)!;
    assert.equal(g1.coins, c.home.signin[0].coins);
    assert.equal(s.coins, coins0 + g1.coins);
    assert.equal(Home.claimSignin(s, c, DAY), null, '同一天不能再签');
    // 隔了三天再来：接着第 2 格
    const flip = Home.toolCount(s, c, 'flip');
    const g2 = Home.claimSignin(s, c, DAY + 3)!;
    assert.deepEqual(g2.tools, { flip: 1 });
    assert.equal(Home.toolCount(s, c, 'flip'), flip + 1);
    for (let d = 4; d <= 8; d++) Home.claimSignin(s, c, DAY + d);
    assert.equal(s.signin.count, 7);
    assert.equal(Home.signinIndex(s, c, DAY + 9), 0, '第 8 天回到第 1 格');
  });

  it('第 7 天送草帽；已经有了换成金币；双倍只翻金币和道具', () => {
    const c = cfg();
    const s = fresh(eco(), 5);
    s.signin.count = 6;
    s.signin.lastDay = DAY - 1;
    const g = Home.claimSignin(s, c, DAY, true)!;
    assert.deepEqual(g.wears, ['straw_hat']);
    assert.equal(g.coins, 0);
    assert.ok(s.herd.dress.owned.includes('straw_hat'));
    assert.ok(s.herd.dress.told.includes('straw_hat'), '签到弹窗里画过了，回主页不再弹');
    s.signin.count = 13;
    const coins = s.coins;
    const g2 = Home.claimSignin(s, c, DAY + 1, true)!;
    assert.deepEqual(g2.wears, []);
    assert.equal(g2.coins, 2 * c.home.signin[6].wearCoins!);
    assert.equal(s.coins, coins + g2.coins);
    assert.equal(s.herd.dress.owned.filter((w) => w === 'straw_hat').length, 1);
  });

  it('签到格子已经有饰品的照金币画', () => {
    const c = cfg();
    const s = fresh(eco(), 5);
    const r = c.home.signin[6];
    assert.equal(Home.shown(s, r), r);
    s.herd.dress.owned.push('straw_hat');
    assert.equal(Home.shown(s, r).coins, r.wearCoins);
  });

  it('自动弹：开放了、今天没签、今天没弹过才弹', () => {
    const c = cfg();
    const s = fresh(eco(), c.home.open.signin - 1);
    assert.equal(Home.signinAsk(s, c, DAY), false, '还没开放');
    s.level = c.home.open.signin;
    assert.equal(Home.signinAsk(s, c, DAY), true);
    assert.equal(Home.signinAsk(s, c, DAY), false, '一天只弹一次');
    Home.claimSignin(s, c, DAY + 1);
    assert.equal(Home.signinAsk(s, c, DAY + 1), false, '签过了不弹');
    assert.equal(Home.signinAsk(s, c, DAY + 2), true);
  });
});

describe('免费礼包', () => {
  it('按顺序开，每天三个，隔天重来', () => {
    const c = cfg();
    const s = fresh(eco(), 6);
    const got = [0, 1, 2].map(() => Home.openGift(s, c, DAY)!);
    assert.deepEqual(got.map((g) => g.index), [0, 1, 2]);
    assert.equal(got[0].got.coins, c.home.gift[0].coins);
    assert.deepEqual(got[1].got.tools, c.home.gift[1].tools);
    assert.equal(Home.openGift(s, c, DAY), null);
    assert.equal(Home.giftOpened(s, DAY), 3);
    assert.equal(Home.giftOpened(s, DAY + 1), 0);
    assert.equal(Home.openGift(s, c, DAY + 1)!.index, 0);
  });
});

describe('集市', () => {
  it('同一天同一批货，6 格不重样，一格打折', () => {
    const c = cfg();
    const s = fresh(eco(), 12);
    const a = Home.marketSlots(s, c, DAY);
    const b = Home.marketSlots(s, c, DAY);
    assert.deepEqual(a, b);
    assert.equal(a.length, c.home.market.slots);
    assert.equal(new Set(a.map((x) => x.item)).size, a.length);
    const sale = a.filter((x) => x.sale);
    assert.equal(sale.length, 1);
    assert.equal(sale[0].price, Home.salePrice(c, sale[0].full));
    assert.ok(sale[0].price < sale[0].full);
  });

  it('隔天换新；装扮没开放时不卖饰品', () => {
    const c = cfg();
    const s = fresh(eco(), c.home.open.dress - 1);
    for (let d = 0; d < 20; d++) {
      assert.ok(Home.marketSlots(s, c, DAY + d).every((x) => !x.item.startsWith('wear:')));
    }
    s.level = c.home.open.dress;
    let saw = false;
    for (let d = 0; d < 20; d++) saw ||= Home.marketSlots(s, c, DAY + d).some((x) => x.item.startsWith('wear:'));
    assert.ok(saw, '装扮开了以后饰品会上架');
  });

  it('买：扣金币、发货、盖已售；金币不够买不了', () => {
    const c = cfg();
    const s = fresh(eco(), 12);
    const slots = Home.marketSlots(s, c, DAY);
    const i = slots.findIndex((x) => !x.item.startsWith('wear:'));
    const it = Home.parseItem(slots[i].item) as { tool: string; n: number };
    s.coins = slots[i].price - 1;
    assert.equal(Home.buy(s, c, DAY, i), null);
    s.coins = slots[i].price + 5;
    const before = Home.toolCount(s, c, it.tool);
    const g = Home.buy(s, c, DAY, i)!;
    assert.deepEqual(g.tools, { [it.tool]: it.n });
    assert.equal(s.coins, 5);
    assert.equal(Home.toolCount(s, c, it.tool), before + it.n);
    assert.equal(Home.marketSlots(s, c, DAY)[i].sold, true);
    s.coins = 99999;
    assert.equal(Home.buy(s, c, DAY, i), null, '一天只能买一次');
  });

  it('买饰品：有了以后不再上架', () => {
    const c = cfg();
    const s = fresh(eco(), 12);
    s.coins = 99999;
    let day = DAY;
    let slots = Home.marketSlots(s, c, day);
    while (!slots.some((x) => x.item === 'wear:cowboy_hat')) slots = Home.marketSlots(s, c, ++day);
    const i = slots.findIndex((x) => x.item === 'wear:cowboy_hat');
    assert.deepEqual(Home.buy(s, c, day, i)!.wears, ['cowboy_hat']);
    for (let d = 1; d < 20; d++) assert.ok(Home.marketSlots(s, c, day + d).every((x) => x.item !== 'wear:cowboy_hat'));
  });

  it('看广告换一批：每天 rerolls 次，买过的也换掉', () => {
    const c = cfg();
    const s = fresh(eco(), 12);
    s.coins = 99999;
    const a = Home.marketSlots(s, c, DAY);
    Home.buy(s, c, DAY, 0);
    assert.equal(Home.rerollsLeft(s, c, DAY), c.home.market.rerolls);
    assert.equal(Home.reroll(s, c, DAY), true);
    const b = Home.marketSlots(s, c, DAY);
    assert.notDeepEqual(b.map((x) => x.item), a.map((x) => x.item));
    assert.ok(b.every((x) => !x.sold || x.item.startsWith('wear:')));
    assert.equal(Home.reroll(s, c, DAY), false);
    assert.equal(Home.rerollsLeft(s, c, DAY + 1), c.home.market.rerolls);
  });

  it('红点：今天没看过亮', () => {
    const c = cfg();
    const s = fresh(eco(), 12);
    assert.equal(Home.marketSeen(s, DAY), false);
    Home.marketSlots(s, c, DAY);
    assert.equal(Home.marketSeen(s, DAY), true);
    assert.equal(Home.marketSeen(s, DAY + 1), false);
  });

  it('货单的价钱都配了', () => {
    const c = cfg();
    for (const o of c.home.market.offers) assert.ok(o.price > 0);
    assert.ok(c.home.wears.some((w) => w.price));
  });
});

describe('装扮', () => {
  it('开放送牛铃，过了第 N 关送那件；没开放不送', () => {
    const c = cfg();
    const s = fresh(eco(), c.home.open.dress - 1);
    assert.deepEqual(Home.syncDress(s, c), []);
    s.level = c.home.open.dress;
    assert.deepEqual(Home.syncDress(s, c), ['bell']);
    assert.deepEqual(Home.syncDress(s, c), []);
    s.level = 21;
    assert.deepEqual(Home.syncDress(s, c), ['bandana']);
    s.level = 201;
    assert.deepEqual(Home.syncDress(s, c), ['sunglasses', 'party_hat', 'crown']);
  });

  it('新饰品：弹过的不再弹，看过的不亮红点', () => {
    const c = cfg();
    const s = fresh(eco(), c.home.open.dress);
    Home.syncDress(s, c);
    assert.deepEqual(Home.untold(s), ['bell']);
    Home.markTold(s, 'bell');
    assert.deepEqual(Home.untold(s), []);
    assert.equal(Home.dressUnseen(s), true);
    Home.markSeen(s);
    assert.equal(Home.dressUnseen(s), false);
  });

  it('一次戴一件，再点摘下；没有的戴不上', () => {
    const c = cfg();
    const s = fresh(eco(), c.home.open.dress);
    Home.syncDress(s, c);
    assert.equal(Home.toggleWear(s, 'crown'), false);
    assert.equal(Home.wearing(s), '');
    Home.toggleWear(s, 'bell');
    assert.equal(Home.wearing(s), 'bell');
    Home.toggleWear(s, 'bell');
    assert.equal(Home.wearing(s), '');
    s.herd.dress.wear = 'crown';
    assert.equal(Home.wearing(s), '', '存档里记的那件没有就当不戴');
  });

  it('八件饰品 id 不重样，每件都有来路', () => {
    const c = cfg();
    const ids = c.home.wears.map((w) => w.id);
    assert.equal(new Set(ids).size, 8);
    for (const w of c.home.wears) assert.ok(w.price || w.level || w.from, w.id);
    for (const r of c.home.signin) if (r.wear) assert.ok(ids.includes(r.wear));
  });
});
