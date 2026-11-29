// 存档写入（services/save.ts）：写失败后的重试，和测试模式的临时存档（sandbox）互不吞掉。
// 平台存储用替身（能设成写失败），计时器用 node:test 的假时钟。
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { Save, type SaveStore } from '../assets/scripts/services/save';
import { eco } from './helpers';

class FakeStore implements SaveStore {
  disk = '';
  broken = false;
  loadData(): string {
    return this.disk;
  }
  saveData(_key: string, value: string): void {
    if (this.broken) throw new Error('存储写不进去');
    this.disk = value;
  }
}

const ECO = eco();
const onDisk = (store: FakeStore) => JSON.parse(store.disk) as { level: number; coins: number };

function setup(): { store: FakeStore; save: Save } {
  const store = new FakeStore();
  const save = new Save(store);
  save.load(ECO, { boost: false, level: 0 });
  save.data.level = 12;
  save.data.coins = 100;
  assert.ok(save.write());
  return { store, save };
}

describe('存档写入：重试和临时存档', () => {
  it('真存档等着重试时进了临时存档：重试照样写真存档，临时存档的改动不进本机', () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const { store, save } = setup();
      save.data.coins = 140;
      store.broken = true;
      assert.equal(save.write(), false);
      save.sandbox();
      save.data.level = 100;
      save.data.coins = 99999;
      save.write();
      store.broken = false;
      mock.timers.tick(5000);
      assert.deepEqual([onDisk(store).level, onDisk(store).coins], [12, 140], '重试写的是真存档');
      save.leaveSandbox();
      assert.equal(save.data.coins, 140);
      // 重开游戏：读到的是真存档
      const again = new Save(store);
      again.load(ECO, { boost: false, level: 0 });
      assert.equal(again.data.level, 12);
      assert.equal(again.data.coins, 140);
    } finally {
      mock.timers.reset();
    }
  });

  it('重试的时候存储还坏着、到回主页才好：回主页时补写', () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const { store, save } = setup();
      save.data.coins = 140;
      store.broken = true;
      save.write();
      save.sandbox();
      save.data.coins = 99999;
      mock.timers.tick(5000);
      assert.equal(onDisk(store).coins, 100, '还坏着，没写成');
      store.broken = false;
      save.leaveSandbox();
      assert.equal(onDisk(store).coins, 140, '回主页补写了真存档');
    } finally {
      mock.timers.reset();
    }
  });

  it('真存档没欠着：临时存档里怎么写都不碰本机', () => {
    const { store, save } = setup();
    save.sandbox();
    save.data.level = 100;
    assert.ok(save.write());
    save.leaveSandbox();
    assert.deepEqual([onDisk(store).level, save.data.level], [12, 12]);
  });
});
