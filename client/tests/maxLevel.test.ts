// 最高关（services/maxLevel.ts，docs/05 第 7 节）：用户属性 max_level 只升不降，值是文字。
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { reportMaxLevel, type MaxLevelHost } from '../assets/scripts/services/maxLevel';

class FakeHost implements MaxLevelHost {
  disk = new Map<string, string>();
  broken = false;
  /** 报上去的值，按先后 */
  told: string[] = [];
  loadData(key: string): string {
    return this.disk.get(key) ?? '';
  }
  saveData(key: string, value: string): void {
    if (this.broken) throw new Error('存储写不进去');
    this.disk.set(key, value);
  }
  setUserProperty(name: string, value: string): void {
    assert.equal(name, 'max_level');
    this.told.push(value);
  }
}

it('过了更高的关才往上走；存档变回进度小的、重开游戏都不往下掉', () => {
  const host = new FakeHost();
  for (const cleared of [0, 1, 12, 3, 13]) reportMaxLevel(host, cleared);
  assert.deepEqual(host.told, ['0', '1', '12', '12', '13']);
  // 重开游戏，存档没了（开了新档）
  const again = new FakeHost();
  again.disk = host.disk;
  reportMaxLevel(again, 0);
  assert.deepEqual(again.told, ['13']);
});

it('存储写不进去：照报，不抛', () => {
  const host = new FakeHost();
  host.broken = true;
  reportMaxLevel(host, 7);
  assert.deepEqual(host.told, ['7']);
});
