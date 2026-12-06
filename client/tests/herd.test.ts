// 出圈玩法（core/herd）的规则、求解器和关卡。
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { blockers, decode, encode, generate, GenParams, LevelFile, TIMER_PACE } from '../assets/scripts/core/herd/level';
import { calfPath, Dir, elapse, exitable, footprint, GameState, HerdLevel, revive, route, Status, TAG, tap, Unit, useFlip, useRemove, useShuffle } from '../assets/scripts/core/herd/rules';
import { hint, solve } from '../assets/scripts/core/herd/solver';
import { newcomer } from '../assets/scripts/core/herd/intro';
import { CONFIG } from './helpers';

const unit = (x: number, y: number, dir: Dir, kind = 0): Unit => ({ x, y, ...footprint(kind, dir), dir, kind, skin: 0 });
const board = (w: number, h: number, ...units: Unit[]): GameState => GameState.from({ id: 0, w, h, units, solution: [] } as HerdLevel);
const tagged = (u: Unit, tag: number, n = 0): Unit => ({ ...u, tag, n });
const reachOut = (s: GameState, i: number): boolean => exitable(s).includes(i);

describe('规则', () => {
  it('前面没东西挡：走出场地，离场后下标不变', () => {
    const s = board(6, 6, unit(2, 2, 0), unit(4, 2, 2));
    assert.deepEqual(tap(s, 0), [{ type: 'exit', unit: 0, steps: 2 }]);
    assert.equal(s.units[0], null);
    assert.equal(s.left, 1);
    assert.deepEqual(tap(s, 0), []);
  });

  it('前面有东西挡：走到挨着它为止，停在新位置', () => {
    // 0 朝右，隔两格是竖着的 1
    const s = board(8, 6, unit(0, 2, 1), unit(4, 1, 0));
    assert.deepEqual(tap(s, 0), [{ type: 'bump', unit: 0, steps: 2, hit: 1 }]);
    assert.equal(s.units[0]!.x, 2);
    assert.equal(s.bumps, 1);
    // 已经挨着了再点：原地撞一下
    assert.deepEqual(tap(s, 0), [{ type: 'bump', unit: 0, steps: 0, hit: 1 }]);
  });

  it('撞完换了位置，原来被它挡住的能走了', () => {
    // 1 朝下，被横着的 0 挡住；0 往右走两格后撞上 2，让开了 1 的路
    const s = board(8, 6, unit(1, 3, 1), unit(1, 0, 2), unit(5, 3, 0));
    assert.deepEqual(exitable(s), [2]);
    tap(s, 0);
    assert.deepEqual(exitable(s), [1, 2]);
  });

  it('大体型占两条道：两条道都空才能走', () => {
    const s = board(8, 8, unit(2, 4, 0, 3), unit(3, 1, 1));
    assert.equal(tap(s, 0)[0].type, 'bump');
    assert.equal(s.units[0]!.y, 2);
  });

  it('全部离场就赢；一只都动不了就卡住', () => {
    const win = board(4, 4, unit(1, 1, 0));
    assert.deepEqual(tap(win, 0), [{ type: 'exit', unit: 0, steps: 1 }, { type: 'win' }]);
    assert.equal(win.status, Status.WON);
    // 两只脸对脸、挨着：谁也动不了
    const stuck = board(6, 3, unit(1, 1, 1), unit(3, 1, 3));
    assert.equal(stuck.status, Status.STUCK);
  });

  it('小牛点不动；空格子连到它那一行最左边时自己走，一只走了带走下一只', () => {
    // 一行：1–2 是朝左的普通牛，3、5 是小牛
    const s = board(6, 1, unit(3, 0, 3, 1), unit(5, 0, 3, 1), unit(1, 0, 3));
    assert.deepEqual(tap(s, 0), [{ type: 'refuse', unit: 0, why: 'calf' }]);
    assert.deepEqual(tap(s, 2), [
      { type: 'exit', unit: 2, steps: 1 },
      { type: 'exit', unit: 0, steps: 0, auto: true, path: [2, 0, 1, 0, 0, 0] },
      { type: 'exit', unit: 1, steps: 0, auto: true, path: [4, 0, 3, 0, 2, 0, 1, 0, 0, 0] },
      { type: 'win' },
    ]);
  });

  it('小牛的路可以绕：只走空格子，终点是它那一行最左边一格；那一格被占着就没有路', () => {
    // 小牛在 (3, 0)，正左边被 1–2 的牛挡着，从下面一行绕过去
    const s = board(4, 2, unit(3, 0, 0, 1), unit(1, 0, 3));
    assert.deepEqual(calfPath(s, 0), [3, 1, 2, 1, 1, 1, 0, 1, 0, 0]);
    // 最左边一格被占着：下面一行空着也没用，一只都动不了就卡住
    const t = board(3, 2, unit(2, 0, 3, 1), unit(0, 0, 1));
    assert.equal(calfPath(t, 0), null);
    assert.equal(t.status, Status.STUCK);
  });

  it('道具：移除、翻转、洗牌', () => {
    const s = board(6, 3, unit(1, 1, 1), unit(3, 1, 3));
    assert.deepEqual(useFlip(s, 0), [{ type: 'flip', units: [0] }]);
    assert.equal(s.status, Status.PLAYING);
    assert.equal(tap(s, 0)[0].type, 'exit');
    assert.deepEqual(useRemove(s, 1), [{ type: 'remove', unit: 1 }, { type: 'win' }]);

    const t = board(6, 3, unit(1, 1, 1), unit(3, 1, 3));
    // 两只掉头后都能直接出去；最多 1 只时只掉第一只
    assert.deepEqual(useShuffle(t, 1), [{ type: 'flip', units: [0] }]);
    assert.equal(t.units[0]!.dir, 3);
    assert.equal(t.units[1]!.dir, 3);
  });
});

describe('求解器', () => {
  it('要撞一下才解得开的局面：解里有碰撞，照着点能清空', () => {
    // 0、1、2 互相挡成一圈，谁也出不去；撞一下换了位置才解得开
    const s = board(8, 7, unit(1, 3, 1), unit(4, 2, 0), unit(3, 1, 3), unit(1, 0, 2));
    assert.equal(solve(s, { depth: 0, cap: 1 }).left, 4);
    const sol = solve(s);
    assert.equal(sol.left, 0);
    assert.equal(sol.bumps, 1);
    const play = s.clone();
    for (const i of sol.steps) tap(play, i);
    assert.equal(play.status, Status.WON);
    assert.equal(play.bumps, sol.bumps);
  });

  it('提示先给能直接出去的；没招返回 -1', () => {
    assert.equal(hint(board(6, 6, unit(2, 2, 0), unit(2, 0, 1))), 1);
    assert.equal(hint(board(6, 3, unit(1, 1, 1), unit(3, 1, 3))), -1);
  });
});

describe('特殊的牛', () => {
  it('上锁的：数字没到 0 点不动、走不掉；别的离场一只减 1，到 0 能走', () => {
    // 0 锁着（还要放走 2 只），朝上本来能直接出去；1、2 朝下能直接出去
    const s = board(6, 6, tagged(unit(0, 2, 0), TAG.LOCK, 2), unit(2, 2, 2), unit(4, 2, 2));
    assert.deepEqual(tap(s, 0), [{ type: 'refuse', unit: 0, why: 'lock', n: 2 }]);
    assert.deepEqual(exitable(s), [1, 2]);
    assert.deepEqual(tap(s, 1), [{ type: 'exit', unit: 1, steps: 2 }, { type: 'count', unit: 0, n: 1, by: 1 }]);
    assert.deepEqual(useRemove(s, 2), [{ type: 'remove', unit: 2 }, { type: 'count', unit: 0, n: 0, by: 2 }]);
    assert.deepEqual(tap(s, 0), [{ type: 'exit', unit: 0, steps: 2 }, { type: 'win' }]);
  });

  it('锁着的挡路：别的撞上它停下；只剩锁着的又没有别的能走就是卡住', () => {
    const s = board(8, 3, unit(0, 1, 1), tagged(unit(4, 1, 1), TAG.LOCK, 5));
    const ev = tap(s, 0);
    assert.equal(ev[0].type, 'bump');
    assert.equal(s.status, Status.STUCK);
  });

  it('拴着的：剪刀牛离场一头剪一圈（每头拴着的都剪），剪完能走；别的牛离场不剪', () => {
    const s = board(
      10,
      6,
      tagged(unit(0, 2, 0), TAG.ROPE, 2),
      tagged(unit(2, 2, 0), TAG.ROPE, 1),
      tagged(unit(4, 2, 2), TAG.SCISSORS),
      unit(6, 2, 2),
      tagged(unit(8, 2, 2), TAG.SCISSORS),
    );
    assert.deepEqual(tap(s, 0), [{ type: 'refuse', unit: 0, why: 'rope', n: 2 }]);
    assert.deepEqual(tap(s, 3), [{ type: 'exit', unit: 3, steps: 2 }]);
    assert.deepEqual(tap(s, 2), [
      { type: 'exit', unit: 2, steps: 2 },
      { type: 'count', unit: 0, n: 1, by: 2 },
      { type: 'count', unit: 1, n: 0, by: 2 },
    ]);
    assert.equal(tap(s, 1)[0].type, 'exit');
    assert.equal(tap(s, 0)[0].type, 'refuse');
    tap(s, 4);
    assert.deepEqual(tap(s, 0), [{ type: 'exit', unit: 0, steps: 2 }, { type: 'win' }]);
  });

  it('洗牌不挑锁着拴着的；提示不提示它们', () => {
    // 0 锁着、朝下被 1 挡住，掉头就能出去，但锁着不挑；1 朝左能直接出去
    const s = board(6, 6, tagged(unit(0, 2, 2), TAG.LOCK, 3), unit(0, 4, 3));
    assert.deepEqual(useShuffle(s, 5), []);
    assert.equal(hint(s), 1);
  });

  it('求解器算得清锁和剪刀：先放剪刀，再放拴着的', () => {
    // 0 拴着 1 圈、朝上能出去；1 背剪刀但朝右被 2 挡着；2 朝下能出去
    const s = board(8, 6, tagged(unit(0, 1, 0), TAG.ROPE, 1), tagged(unit(2, 2, 1), TAG.SCISSORS), unit(5, 1, 2));
    const sol = solve(s);
    assert.equal(sol.left, 0);
    const play = s.clone();
    for (const i of sol.steps) tap(play, i);
    assert.equal(play.status, Status.WON);
  });

  it('笼子：里面的点不动、外面的走不进去；放走一只减 1，到 0 打开', () => {
    // 笼子圈住 (2,2)–(4,4)，里面 0 朝上；外面 1 朝右会撞上笼子；2、3 能直接走
    const lv: HerdLevel = {
      id: 0,
      w: 8,
      h: 8,
      units: [unit(3, 2, 0), unit(0, 3, 1), unit(6, 0, 2), unit(7, 0, 2)],
      cages: [{ x: 2, y: 2, w: 3, h: 3, n: 2, look: 0 }],
      solution: [],
    };
    const s = GameState.from(lv);
    assert.deepEqual(tap(s, 0), [{ type: 'refuse', unit: 0, why: 'cage', n: 2 }]);
    const ev = tap(s, 1);
    assert.deepEqual(ev[0], { type: 'bump', unit: 1, steps: 0, hit: 4 });
    assert.deepEqual(tap(s, 2), [{ type: 'exit', unit: 2, steps: 6 }, { type: 'cage', cage: 0, n: 1 }]);
    assert.deepEqual(tap(s, 3), [{ type: 'exit', unit: 3, steps: 6 }, { type: 'cage', cage: 0, n: 0 }]);
    assert.equal(s.units[0]!.cage, undefined);
    assert.equal(tap(s, 0)[0].type, 'exit');
    assert.equal(tap(s, 1)[0].type, 'exit');
    assert.equal(s.status, Status.WON);
  });

  it('笼子：求解器等它开了再放里面的；生成的关卡笼子不骑牛、读写一样', () => {
    const p: GenParams = { w: 12, h: 19, padX: 0, padY: 0, spread: 12, count: 90, mix: [1, 0, 0, 0], skins: [1], cages: [{ n: 30 }, { n: 20, look: 1 }] };
    for (const seed of [1, 2, 3, 4]) {
      const lv = generate(p, 1, seed);
      if (!lv) continue;
      assert.equal(lv.cages?.length, 2);
      for (const c of lv.cages!) {
        for (const u of lv.units) {
          const overlap = u.x < c.x + c.w && c.x < u.x + u.w && u.y < c.y + c.h && c.y < u.y + u.h;
          const within = u.x >= c.x && u.y >= c.y && u.x + u.w <= c.x + c.w && u.y + u.h <= c.y + c.h;
          assert.ok(!overlap || within, '骑在围栏上');
        }
      }
      assert.deepEqual(decode(encode(lv)), lv);
      const s = GameState.from(lv);
      for (const i of lv.solution) tap(s, i);
      assert.equal(s.status, Status.WON);
      return;
    }
    assert.fail('四个种子都没摆出来');
  });

  it('炸弹：撞别人、被撞都减 1，到 0 炸了这一局输；复活补回开局的数', () => {
    // 0 背炸弹（2 次）朝右，挨着 1；2 朝左会撞上 1… 用 0 自己撞两下
    const s = board(8, 3, tagged(unit(0, 1, 1), TAG.BOMB, 2), unit(3, 1, 0), unit(6, 0, 2));
    assert.deepEqual(tap(s, 0), [{ type: 'bump', unit: 0, steps: 1, hit: 1 }, { type: 'count', unit: 0, n: 1 }]);
    assert.deepEqual(tap(s, 0), [{ type: 'bump', unit: 0, steps: 0, hit: 1 }, { type: 'count', unit: 0, n: 0 }, { type: 'boom', unit: 0 }]);
    assert.equal(s.status, Status.LOST);
    assert.deepEqual(tap(s, 2), [], '输了点什么都不动');
    assert.deepEqual(revive(s), [{ type: 'count', unit: 0, n: 2 }]);
    assert.equal(s.status, Status.PLAYING);
    assert.equal(tap(s, 2)[0].type, 'exit');
  });

  it('炸弹：被撞也算；求解器不走会炸的那一步', () => {
    // 1 背炸弹（1 次）挡在 0 前面：0 撞它就炸。0 朝右，1 朝下能直接走
    const s = board(8, 4, unit(0, 1, 1), tagged(unit(4, 0, 2), TAG.BOMB, 1));
    const t = s.clone();
    assert.equal(tap(t, 0).some((e) => e.type === 'boom'), true);
    const sol = solve(s);
    assert.equal(sol.left, 0);
    assert.equal(sol.steps[0], 1, '先放走炸弹');
    // 两只炸弹各 1 次、只能互撞才解得开：求解器解不开
    const dead = board(6, 3, tagged(unit(0, 1, 1), TAG.BOMB, 1), tagged(unit(3, 0, 2), TAG.BOMB, 1), unit(3, 2, 3));
    const play = dead.clone();
    for (const i of solve(dead).steps) tap(play, i);
    assert.notEqual(play.status, Status.LOST);
  });

  it('拴在木桩上：走不出去时撞一下被拉回原地，位置不变；路通了照常走', () => {
    const s = board(8, 3, tagged(unit(0, 1, 1), TAG.HOME), unit(4, 1, 0), unit(6, 0, 1));
    assert.deepEqual(tap(s, 0), [{ type: 'bump', unit: 0, steps: 2, hit: 1, back: true }]);
    assert.equal(s.units[0]!.x, 0);
    assert.equal(s.bumps, 1);
    assert.equal(tap(s, 1)[0].type, 'exit');
    assert.deepEqual(tap(s, 0)[0], { type: 'exit', unit: 0, steps: 6 });
  });

  it('拴在木桩上：只剩它能往前挪也算卡住（挪了也被拉回来）；求解器不拿它撞', () => {
    const tied = board(5, 1, tagged(unit(0, 0, 1), TAG.HOME), tagged(unit(3, 0, 3), TAG.LOCK, 5));
    assert.equal(tied.status, Status.STUCK);
    assert.equal(board(5, 1, unit(0, 0, 1), tagged(unit(3, 0, 3), TAG.LOCK, 5)).status, Status.PLAYING);
    // 1 挡着 0 的路，1 朝下撞上 2 才能挪开；0 拴着，撞它没用
    const s = board(6, 4, tagged(unit(0, 1, 1), TAG.HOME), unit(3, 0, 1), unit(0, 3, 1));
    for (const i of solve(s).steps) if (s.units[i]?.tag === TAG.HOME) assert.equal(reachOut(s, i), true, '拴着的只在走得出去时点');
  });

  it('计时炸弹：动了第一下才走秒，攒够一秒减 1，到 0 炸了；离场的不算；复活时间回满', () => {
    const s = board(6, 3, tagged(unit(0, 1, 1), TAG.TIMER, 2), unit(3, 1, 0), unit(5, 0, 0));
    assert.deepEqual(elapse(s, 5), [], '还没动');
    assert.equal(tap(s, 2)[0].type, 'exit');
    assert.deepEqual(elapse(s, 0.6), []);
    assert.deepEqual(elapse(s, 0.6), [{ type: 'count', unit: 0, n: 1 }]);
    assert.deepEqual(elapse(s, 1), [{ type: 'count', unit: 0, n: 0 }, { type: 'boom', unit: 0 }]);
    assert.equal(s.status, Status.LOST);
    assert.deepEqual(elapse(s, 1), [], '输了不再走');
    assert.deepEqual(revive(s), [{ type: 'count', unit: 0, n: 2 }]);
    assert.equal(s.status, Status.PLAYING);
    assert.equal(tap(s, 1)[0].type, 'exit');
    assert.equal(tap(s, 0)[0].type, 'exit');
    assert.equal(s.status, Status.WON);
  });

  it('挡路的：顺着出路追下去，连挡着挡路的也算；路上有锁着的返回 null', () => {
    // 0 朝右，路上 1（朝下，被 2 挡着）；2 朝右能走
    const s = board(8, 4, unit(0, 1, 1), unit(4, 0, 2), unit(3, 3, 1));
    assert.deepEqual([...blockers(s, 0)!].sort(), [1, 2]);
    const locked = board(8, 4, unit(0, 1, 1), tagged(unit(4, 0, 2), TAG.LOCK, 3));
    assert.equal(blockers(locked, 0), null);
  });

  it('生成：拴在木桩上的照只数挂；计时炸弹挂在挡路的不多、开局走不了的牛上', () => {
    const p: GenParams = { w: 12, h: 19, padX: 0, padY: 0, spread: 12, count: 70, mix: [1, 0, 0, 0], skins: [1], tags: { home: 3, timer: [60, 90] } };
    let made = 0;
    for (const seed of [1, 2, 3, 4]) {
      const lv = generate(p, 1, seed);
      if (!lv) continue;
      made++;
      assert.equal(lv.units.filter((u) => u.tag === TAG.HOME).length, 3);
      const timers = lv.units.map((u, i) => [u, i] as const).filter(([u]) => u.tag === TAG.TIMER);
      assert.deepEqual(timers.map(([u]) => u.n).sort(), [60, 90]);
      const open = exitable(GameState.from(lv));
      const start = GameState.from(lv);
      for (const [u, i] of timers) {
        const b = blockers(start, i);
        assert.ok(b && (b.size + 1) * TIMER_PACE <= (u.n ?? 0), '挡路的放得完');
        assert.ok(!open.includes(i), '开局就能走的不挂');
      }
      const play = GameState.from(lv);
      for (const i of lv.solution) tap(play, i);
      assert.equal(play.status, Status.WON);
    }
    assert.ok(made > 0);
  });

  it('睡觉的：点不动；别的撞上它就醒，醒了照常走；求解器会去撞醒它', () => {
    const s = board(6, 1, unit(0, 0, 1), tagged(unit(4, 0, 1), TAG.SLEEP, 1));
    assert.deepEqual(tap(s, 1), [{ type: 'refuse', unit: 1, why: 'sleep', n: 1 }]);
    assert.deepEqual(tap(s, 0), [{ type: 'bump', unit: 0, steps: 2, hit: 1 }, { type: 'count', unit: 1, n: 0 }]);
    assert.equal(tap(s, 1)[0].type, 'exit');
    assert.equal(tap(s, 0)[0].type, 'exit');
    assert.equal(s.status, Status.WON);
    const fresh = board(6, 1, unit(0, 0, 1), tagged(unit(4, 0, 1), TAG.SLEEP, 1));
    const sol = solve(fresh);
    assert.equal(sol.left, 0);
    for (const i of sol.steps) tap(fresh, i);
    assert.equal(fresh.status, Status.WON);
    // 没有谁能撞到它：卡住
    assert.equal(board(6, 1, tagged(unit(4, 0, 1), TAG.SLEEP, 1)).status, Status.STUCK);
  });

  const linked = (a: Unit, j: number): Unit => tagged(a, TAG.LINK, j + 1);

  it('拴在一起的：并排的两只一起走，走得少的那只领头撞上，另一只跟着停；两只都通了一起出去', () => {
    const s = board(6, 3, linked(unit(0, 0, 1), 1), linked(unit(0, 1, 1), 0), unit(4, 1, 0));
    assert.deepEqual(exitable(s), [2], '一只通一只不通：不算能出去');
    assert.deepEqual(tap(s, 0), [{ type: 'bump', unit: 1, steps: 2, hit: 2 }, { type: 'drag', unit: 0, steps: 2 }]);
    assert.equal(s.units[0]!.x, 2);
    assert.equal(s.units[1]!.x, 2);
    assert.equal(tap(s, 2)[0].type, 'exit');
    const ev = tap(s, 1);
    assert.deepEqual(ev.slice(0, 2), [{ type: 'exit', unit: 1, steps: 2 }, { type: 'exit', unit: 0, steps: 2 }]);
    assert.equal(s.status, Status.WON);
    assert.equal(s.exits, 3);
  });

  it('拴在一起的：前后的两只互相不挡，前面那只领头；求解器照着点能清空', () => {
    const s = board(1, 7, linked(unit(0, 2, 0), 1), linked(unit(0, 4, 0), 0), tagged(unit(0, 0, 0), TAG.LOCK, 1));
    assert.deepEqual(tap(s, 1).slice(0, 2), [{ type: 'bump', unit: 0, steps: 0, hit: 2 }, { type: 'drag', unit: 1, steps: 0 }]);
    const open = board(1, 6, linked(unit(0, 2, 0), 1), linked(unit(0, 4, 0), 0));
    assert.deepEqual(exitable(open), [0, 1]);
    assert.deepEqual(tap(open, 1).slice(0, 2), [{ type: 'exit', unit: 1, steps: 4 }, { type: 'exit', unit: 0, steps: 2 }]);
    assert.equal(open.status, Status.WON);
    const q = board(6, 3, linked(unit(0, 0, 1), 1), linked(unit(0, 1, 1), 0), unit(4, 1, 0));
    const sol = solve(q);
    assert.equal(sol.left, 0);
    for (const i of sol.steps) tap(q, i);
    assert.equal(q.status, Status.WON);
  });

  it('拴在一起的：翻转两只一起掉头；洗牌不挑；移除一只，绳子断开、另一只各走各的', () => {
    const s = board(6, 3, linked(unit(2, 0, 1), 1), linked(unit(2, 1, 1), 0), unit(0, 2, 1));
    assert.deepEqual(useFlip(s, 1)[0], { type: 'flip', units: [1, 0] });
    assert.equal(s.units[0]!.dir, 3);
    assert.equal(s.units[1]!.dir, 3);
    assert.equal(useShuffle(s, 5).length, 0);
    const ev = useRemove(s, 0);
    assert.deepEqual(ev.slice(0, 2), [{ type: 'remove', unit: 0 }, { type: 'unlink', unit: 1 }]);
    assert.equal(s.units[1]!.tag, TAG.NONE);
    assert.deepEqual(tap(s, 1), [{ type: 'exit', unit: 1, steps: 2 }]);
  });

  it('生成：睡觉的照只数挂；拴几对就几对，两只挨着、朝向一样，照参考解点完清空', () => {
    const p: GenParams = { w: 12, h: 19, padX: 0, padY: 0, spread: 4, count: 70, mix: [1, 0, 0, 0], skins: [1], tags: { sleep: 4, link: 5 } };
    let made = 0;
    for (const seed of [1, 2, 3, 4]) {
      const lv = generate(p, 1, seed);
      if (!lv) continue;
      made++;
      assert.equal(lv.units.filter((u) => u.tag === TAG.SLEEP).length, 4);
      const pairs = lv.units.map((u, i) => [u, i] as const).filter(([u]) => u.tag === TAG.LINK);
      assert.equal(pairs.length, 10);
      for (const [u, i] of pairs) {
        const v: Unit = lv.units[u.n! - 1];
        assert.equal(v.n, i + 1, '互相拴着');
        assert.equal(v.dir, u.dir);
        const gap = Math.abs(u.x - v.x) + Math.abs(u.y - v.y);
        assert.ok(gap === 1 || gap === 2, '挨着');
      }
      const play = GameState.from(lv);
      for (const i of lv.solution) tap(play, i);
      assert.equal(play.status, Status.WON);
      assert.deepEqual(decode(encode(lv)).units, lv.units);
    }
    assert.ok(made > 0);
  });

  const road = (w: number, h: number, path: number[], ...units: Unit[]): GameState =>
    GameState.from({ id: 0, w, h, units, solution: [], movers: [{ path }] } as HerdLevel);

  it('拖拉机：路线按拐角点一格格连起来；挡路，点一下牛（撞了也算）它往前开一格，到头掉头', () => {
    assert.deepEqual(route([0, 2, 2, 2, 2, 0], 3), [6, 7, 8, 5, 2]);
    const s = road(3, 4, [0, 2, 2, 2], unit(0, 0, 2));
    assert.deepEqual(tap(s, 0), [{ type: 'bump', unit: 0, steps: 0, hit: 1 }, { type: 'drive', mover: 0, at: 1 }]);
    assert.deepEqual(tap(s, 0), [{ type: 'exit', unit: 0, steps: 2 }, { type: 'drive', mover: 0, at: 2 }, { type: 'win' }]);
    // 到头掉头：开到第 2 格以后往回开
    const back = road(4, 4, [0, 2, 1, 2], unit(3, 0, 2), tagged(unit(3, 2, 2), TAG.LOCK, 9));
    tap(back, 0);
    assert.equal(back.movers[0].at, 1);
    tap(back, 0);
    assert.equal(back.movers[0].at, 0);
  });

  it('拖拉机：这一下有牛刚踩过的格子不进，等一下；前面有牛也等', () => {
    const s = road(3, 4, [0, 2, 2, 2], unit(0, 0, 2), unit(1, 0, 2));
    assert.deepEqual(tap(s, 1), [{ type: 'exit', unit: 1, steps: 2 }], '1 刚从 (1, 2) 过：拖拉机不动');
    assert.equal(s.movers[0].at, 0);
    const wait = road(3, 4, [0, 2, 2, 2], unit(0, 0, 2), unit(1, 2, 3));
    assert.equal(tap(wait, 0).some((e) => e.type === 'drive'), false, '前面那格站着牛');
  });

  it('拖拉机：求解器把它开一格也算进去，照着点能清空；关卡文件读写一样', () => {
    const s = road(3, 4, [0, 2, 2, 2], unit(0, 0, 2), unit(2, 0, 2));
    const sol = solve(s);
    assert.equal(sol.left, 0);
    for (const i of sol.steps) tap(s, i);
    assert.equal(s.status, Status.WON);
    const lv: HerdLevel = { id: 1, w: 3, h: 4, units: [unit(0, 0, 2)], solution: [0], movers: [{ path: [0, 2, 2, 2] }] };
    assert.deepEqual(decode(encode(lv)), lv);
  });

  it('生成：拖拉机的路上不摆牛，照参考解点完清空', () => {
    const path = [3, 17, 11, 17, 11, 2];
    const p: GenParams = { w: 12, h: 19, padX: 0, padY: 0, spread: 4, count: 70, mix: [1, 0, 0, 0], skins: [1], movers: [path] };
    let made = 0;
    for (const seed of [1, 2, 3]) {
      const lv = generate(p, 1, seed);
      if (!lv) continue;
      made++;
      const cells = new Set(route(path, 12));
      for (const u of lv.units) for (let y = u.y; y < u.y + u.h; y++) for (let x = u.x; x < u.x + u.w; x++) assert.ok(!cells.has(y * 12 + x), '路上没有牛');
      const play = GameState.from(lv);
      for (const i of lv.solution) tap(play, i);
      assert.equal(play.status, Status.WON);
    }
    assert.ok(made > 0);
  });

  it('新面孔引导：挑第一样没见过的，指着它；见过的不再出', () => {
    const units = [unit(0, 0, 2), unit(2, 0, 2, 2), tagged(unit(4, 0, 2), TAG.LOCK, 5), unit(6, 0, 2, 3)];
    assert.deepEqual(newcomer(units, {}), { key: 'herd_new_horse', text: 'HERD_NEW_HORSE', unit: 1 });
    assert.deepEqual(newcomer(units, { herd_new_horse: true }), { key: 'herd_new_bull', text: 'HERD_NEW_BULL', unit: 3 });
    assert.equal(newcomer(units, { herd_new_horse: true, herd_new_bull: true })?.unit, 2);
    assert.equal(newcomer(units, { herd_new_horse: true, herd_new_bull: true, herd_new_lock: true }), null);
    assert.equal(newcomer([unit(0, 0, 2)], {}), null);
    assert.deepEqual(newcomer([unit(0, 0, 2), tagged(unit(2, 0, 2), TAG.BOMB, 3)], {}), { key: 'herd_new_bomb', text: 'HERD_NEW_BOMB', unit: 1 });
  });

  it('关卡文件：特殊的牛写成 [x, y, 朝向, 体型, 花色, TAG, 数]，读回来一样', () => {
    const p: GenParams = { w: 12, h: 19, padX: 0, padY: 0, spread: 12, count: 80, mix: [1, 0, 0, 0], skins: [1], tags: { lock: [20], rope: [3], scissors: 3 } };
    for (const seed of [1, 2, 3, 4]) {
      const lv = generate(p, 1, seed);
      if (!lv) continue;
      const count = (tag: number): number => lv.units.filter((u) => u.tag === tag).length;
      assert.equal(count(TAG.LOCK), 1);
      assert.equal(count(TAG.ROPE), 1);
      assert.equal(count(TAG.SCISSORS), 3);
      const back = decode(encode(lv));
      assert.deepEqual(back, lv);
      const s = GameState.from(back);
      for (const i of back.solution) tap(s, i);
      assert.equal(s.status, Status.WON);
      return;
    }
    assert.fail('四个种子都没摆出来');
  });
});

describe('关卡', () => {
  const files = readdirSync(join(CONFIG, 'levels')).filter((f) => /^level_\d{4}\.json$/.test(f)).sort();
  const load = (f: string): HerdLevel => decode(JSON.parse(readFileSync(join(CONFIG, 'levels', f), 'utf8')) as LevelFile);

  it('进包的关卡：不重叠、不出界、按参考解点完清空', () => {
    assert.ok(files.length > 0);
    for (const f of files) {
      const lv = load(f);
      const seen = new Set<number>();
      for (const u of lv.units) {
        assert.ok(u.x >= 0 && u.y >= 0 && u.x + u.w <= lv.w && u.y + u.h <= lv.h, `${f} 出界`);
        for (let y = u.y; y < u.y + u.h; y++) {
          for (let x = u.x; x < u.x + u.w; x++) {
            assert.ok(!seen.has(y * lv.w + x), `${f} 重叠`);
            seen.add(y * lv.w + x);
          }
        }
      }
      const s = GameState.from(lv);
      for (const i of lv.solution) tap(s, i);
      assert.equal(s.status, Status.WON, f);
    }
  });

  it('herd.json 的 levels 和关卡文件数对得上，循环起点在里面', () => {
    const cfg = JSON.parse(readFileSync(join(CONFIG, 'herd.json'), 'utf8')) as { levels: number; loopFrom: number };
    assert.equal(cfg.levels, files.length);
    assert.equal(files[files.length - 1], `level_${String(files.length).padStart(4, '0')}.json`, '关号连着、不缺');
    assert.ok(cfg.loopFrom >= 1 && cfg.loopFrom <= cfg.levels);
  });

  it('马第 11 关、大公牛第 21 关才出现', () => {
    for (const f of files) {
      const id = Number(f.slice(6, 10));
      const kinds = new Set(load(f).units.map((u) => u.kind));
      if (id < 11) assert.ok(!kinds.has(2), `${f} 出现了马`);
      if (id < 21) assert.ok(!kinds.has(3), `${f} 出现了大公牛`);
    }
  });

  it('第 1 关是教学：不用撞就能清空', () => {
    const lv = load(files[0]);
    assert.equal(solve(GameState.from(lv), { depth: 0, cap: 1 }).left, 0);
  });

  it('同一个种子生成的关一样；生成出来的没有脸对脸', () => {
    const p: GenParams = { w: 12, h: 19, padX: 0, padY: 2, count: 60, mix: [8, 1, 1, 0], skins: [1] };
    const a = generate(p, 1, 7)!;
    const b = generate(p, 1, 7)!;
    assert.deepEqual(a, b);
    const open = exitable(GameState.from(a));
    assert.ok(open.every((i) => a.units[i].kind !== 1), '开局没有能自己走掉的小牛');
    for (const u of a.units) {
      for (const v of a.units) {
        if (u === v || (u.dir + 2) % 4 !== v.dir) continue;
        const sameLane = u.dir % 2 === 1 ? u.y < v.y + v.h && v.y < u.y + u.h : u.x < v.x + v.w && v.x < u.x + u.w;
        if (!sameLane) continue;
        const facing = u.dir === 1 ? u.x < v.x : u.dir === 3 ? u.x > v.x : u.dir === 2 ? u.y < v.y : u.y > v.y;
        assert.ok(!facing, '脸对脸');
      }
    }
  });

  it('fixed 定死的只数：马、大公牛一只不差，小牛不少于定的数', () => {
    const p: GenParams = { w: 12, h: 19, padX: 0, padY: 0, spread: 12, count: 100, mix: [1, 0, 0, 0], fixed: [0, 12, 4, 2], skins: [1] };
    for (const seed of [1, 2, 3]) {
      const lv = generate(p, 1, seed);
      if (!lv) continue;
      const n = [0, 0, 0, 0];
      for (const u of lv.units) n[u.kind]++;
      assert.equal(lv.units.length, 100);
      assert.equal(n[2], 4);
      assert.equal(n[3], 2);
      assert.ok(n[1] >= 12);
      const s = GameState.from(lv);
      for (const i of lv.solution) tap(s, i);
      assert.equal(s.status, Status.WON);
      return;
    }
    assert.fail('三个种子都没摆出来');
  });

  it('spread 摆得匀：同样的只数，身子两边紧挨着别的牛的少；小牛的比例不跟着变多', () => {
    /** 每只牛的两条长边外面挨着几格别的牛，全场加起来 */
    const sideBySide = (lv: { w: number; h: number; units: { x: number; y: number; w: number; h: number }[] }): number => {
      const grid = new Uint8Array(lv.w * lv.h);
      for (const u of lv.units) for (let y = u.y; y < u.y + u.h; y++) for (let x = u.x; x < u.x + u.w; x++) grid[y * lv.w + x] = 1;
      const occ = (x: number, y: number): number => (x < 0 || y < 0 || x >= lv.w || y >= lv.h ? 0 : grid[y * lv.w + x]);
      let n = 0;
      for (const u of lv.units) {
        if (u.h > u.w) for (let y = u.y; y < u.y + u.h; y++) n += occ(u.x - 1, y) + occ(u.x + u.w, y);
        else if (u.w > u.h) for (let x = u.x; x < u.x + u.w; x++) n += occ(x, u.y - 1) + occ(x, u.y + u.h);
      }
      return n;
    };
    const base: GenParams = { w: 12, h: 19, padX: 0, padY: 0, count: 76, mix: [7, 1, 0, 0], skins: [1] };
    let loose = 0;
    let even = 0;
    let calves = 0;
    for (const seed of [3, 5, 11]) {
      const a = generate(base, 1, seed)!;
      const b = generate({ ...base, spread: 12 }, 1, seed)!;
      assert.equal(b.units.length, 76);
      loose += sideBySide(a);
      even += sideBySide(b);
      calves += b.units.filter((u) => u.kind === 1).length;
    }
    assert.ok(even < loose * 0.8, `匀着摆 ${even}，随手摆 ${loose}`);
    assert.ok(calves <= 76 * 3 * 0.2, `小牛 ${calves}`);
  });
});

describe('局内环境声', () => {
  it('按 herd.json 的间隔响：每种都会响、文件名在版本数以内、开局第一声按 first', async () => {
    const { AmbienceClock } = await import('../assets/scripts/core/herd/ambience');
    const { Rng } = await import('../assets/scripts/core/rng/rng');
    const cfg = JSON.parse(readFileSync(join(__dirname, '../assets/resources/config/herd.json'), 'utf8'));
    const a = cfg.ambience;
    const clock = new AmbienceClock(a, new Rng(7));
    const heard = new Map<string, number[]>();
    for (let t = 1; t <= 600; t++) {
      for (const d of clock.tick(1)) {
        const name = d.file.replace(/_\d+$/, '');
        const shot = a.shots.find((s: { name: string }) => s.name === name);
        assert.ok(shot, d.file);
        assert.ok(Number(d.file.slice(name.length + 1)) < shot.count, d.file);
        heard.set(name, [...(heard.get(name) ?? []), t]);
      }
    }
    for (const s of a.shots) {
      const times = heard.get(s.name) ?? [];
      assert.ok(times[0] <= Math.ceil((s.first ?? s.every)[1]), `${s.name} 第一声太晚`);
      for (let i = 1; i < times.length; i++) {
        const gap = times[i] - times[i - 1];
        assert.ok(gap >= Math.floor(s.every[0]) && gap <= Math.ceil(s.every[1]) + 1, `${s.name} 间隔 ${gap}`);
      }
      assert.ok(times.length >= Math.floor(600 / s.every[1]) - 1, `${s.name} 响得太少`);
    }
  });
});

describe('连击奖励', () => {
  it('每连够 every 只给一次，越连给得越多，超过表长按最后一个', async () => {
    const { comboCoins, comboNext, comboTotal } = await import('../assets/scripts/core/herd/combo');
    const b = { every: 5, coins: [2, 3, 4, 5] };
    assert.deepEqual([1, 4, 5, 6, 9, 10, 15, 20, 25, 100].map((n) => comboCoins(b, n)), [0, 0, 2, 0, 0, 3, 4, 5, 5, 5]);
    assert.deepEqual(comboNext(b, 0), { at: 5, coins: 2 });
    assert.deepEqual(comboNext(b, 4), { at: 5, coins: 2 });
    assert.deepEqual(comboNext(b, 5), { at: 10, coins: 3 });
    assert.deepEqual(comboNext(b, 23), { at: 25, coins: 5 });
    assert.equal(comboTotal(b, 4), 0);
    assert.equal(comboTotal(b, 20), 14);
    assert.equal(comboTotal(b, 61), 2 + 3 + 4 + 5 * 9);
    // 没配、配成 0：一个都不给，也不出错
    assert.equal(comboCoins({ every: 0, coins: [2] }, 5), 0);
    assert.equal(comboCoins({ every: 5, coins: [] }, 5), 0);
    assert.deepEqual(comboNext({ every: 0, coins: [] }, 3), { at: 0, coins: 0 });
  });

  it('herd.json：连击奖励越连越多、道具三种都有价，一关的连击奖励不超过放牛的金币', async () => {
    const { comboTotal } = await import('../assets/scripts/core/herd/combo');
    const cfg = JSON.parse(readFileSync(join(__dirname, '../assets/resources/config/herd.json'), 'utf8'));
    const b = cfg.comboBonus;
    assert.ok(b.every >= 2, '太密了：每放一两只就飞一次金币');
    for (let i = 1; i < b.coins.length; i++) assert.ok(b.coins[i] >= b.coins[i - 1], '越连给得越多');
    for (const id of ['remove', 'shuffle', 'flip']) assert.ok(cfg.propPrice[id] > 0, `${id} 没有价`);
    // 一口气从头连到尾也不比放牛本身给得多：连击是加成，不是主要来源
    for (const n of [61, 76, 88, 93]) assert.ok(comboTotal(b, n) <= n * cfg.coinPerExit, `${n} 只连击给了 ${comboTotal(b, n)}`);
  });
});
