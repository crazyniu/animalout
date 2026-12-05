// 出圈玩法的数值（config/herd.json）。
export interface HerdConfig {
  /** 做好的关卡文件有几关；打完以后从 loopFrom 起循环 */
  levels: number;
  loopFrom: number;
  /** 放走一只给几个金币 */
  coinPerExit: number;
  /** 新档每种道具送几个：remove 移除、shuffle 洗牌、flip 翻转 */
  props: Record<string, number>;
  /** 洗牌一次最多让几只掉头 */
  shuffleMax: number;
  /** 移除道具用一次能拿走几只 */
  removeCount: number;
  /** 多少秒不点就提示一只 */
  hintIdle: number;
  /** 场上隔多少秒有一只叫一声：[最少, 最多] */
  mooEvery: [number, number];
  /** 跑的速度（格 / 秒），场地里和环道上一样 */
  cellsPerSec: number;
  /** 小牛沿路一格格跳，每格多少秒 */
  hopSec: number;
}

/** 第 n 关读哪个关卡文件：做好的打完了从 loopFrom 起循环 */
export function levelFile(cfg: HerdConfig, n: number): number {
  if (n <= cfg.levels) return n;
  const span = cfg.levels - cfg.loopFrom + 1;
  return cfg.loopFrom + ((n - cfg.levels - 1) % span);
}
