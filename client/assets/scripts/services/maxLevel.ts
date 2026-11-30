// 最高关：过了的最高一关主线，发成统计的用户属性 max_level，看玩家都打到第几关（docs/05 第 7 节）。
// 只升不降：存档可能变回进度小的（版本不对开了新档），报过的最大值另外记在本机，不进存档、不上云。

/** 本机存储和发用户属性的地方（PlatformBase 就是它）。写成结构类型，不连带引擎类型，单测能直接用替身（tests/maxLevel.test.ts） */
export interface MaxLevelHost {
  loadData(key: string): string;
  saveData(key: string, value: string): void;
  setUserProperty(name: string, value: string): void;
}

const KEY = 'max_level';

/** 存档里过了的最高一关是 cleared（一关没过是 0）：和报过的取大的报上去 */
export function reportMaxLevel(host: MaxLevelHost, cleared: number): void {
  const told = Number(host.loadData(KEY)) || 0;
  const best = Math.max(told, cleared);
  if (best > told) {
    try {
      host.saveData(KEY, String(best));
    } catch (e) {
      // 存储满了：这次照报，下次打开游戏再记。不能抛给过关结算
      console.warn('最高关没记下来', e);
    }
  }
  host.setUserProperty(KEY, String(best));
}
