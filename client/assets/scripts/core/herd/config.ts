// 出圈玩法的数值（config/herd.json）。
import type { Ambience } from './ambience';
import type { ComboBonus } from './combo';
import type { HomeConfig } from './home';

export interface HerdConfig {
  /** 做好的关卡文件有几关；打完以后从 loopFrom 起循环 */
  levels: number;
  loopFrom: number;
  /** 放走一只给几个金币 */
  coinPerExit: number;
  /** 新档每种道具送几个：remove 移除、shuffle 洗牌、flip 翻转 */
  props: Record<string, number>;
  /** 道具用完了，花多少金币买一个（金币不够、或者不想花：看广告领一个） */
  propPrice: Record<string, number>;
  /** 洗牌一次最多让几只掉头 */
  shuffleMax: number;
  /** 移除道具用一次能拿走几只 */
  removeCount: number;
  /** 多少秒不点就提示一只 */
  hintIdle: number;
  /** 场上隔多少秒有一只叫一声：[最少, 最多] */
  mooEvery: [number, number];
  /** 局内的农场环境声：循环的底 + 隔一阵随机一声（鸟、母鸡、公鸡） */
  ambience: Ambience;
  /** 跑的速度（格 / 秒），场地里和环道上一样 */
  cellsPerSec: number;
  /** 小牛沿路一格格跳，每格多少秒 */
  hopSec: number;
  /** 机器人代打（测试模式）每隔几秒点一只 */
  botStep: number;
  /** 连击：放走一只后几秒内再放走算连上 */
  comboSec: number;
  /** 连击奖励：每连够几只额外给几个金币，越连给得越多（core/herd/combo.ts） */
  comboBonus: ComboBonus;
  /**
   * 局内底下（三个道具键的下面）放不放横幅广告。放的话道具键和场地往上让出横幅的位置；
   * 现在先不放（用户 2026-12-06：以后再加），界面按放了也排得下来做
   */
  bannerInGame: boolean;
  /** 开局出「难度提升」横幅的关：关号 → 档（1、2 难，3 很难） */
  hardLevels: Record<string, number>;
  /** 过关进度奖励在哪几关 */
  milestones: number[];
  /** 到了进度奖励给几个金币（参考游戏给皮肤，皮肤做了以后换掉） */
  milestoneCoins: number;
  /** 主页两边四个入口：签到、免费礼包、集市、装扮（core/herd/home.ts，docs/01 第 3.1 节） */
  home: HomeConfig;
}

/** 第 n 关读哪个关卡文件：做好的打完了从 loopFrom 起循环 */
export function levelFile(cfg: HerdConfig, n: number): number {
  if (n <= cfg.levels) return n;
  const span = cfg.levels - cfg.loopFrom + 1;
  return cfg.loopFrom + ((n - cfg.levels - 1) % span);
}

/** 过完第 done 关后的进度条：从上一个奖励关到下一个奖励关走到了哪（done 正好是奖励关时 got 为真） */
export function milestoneProgress(cfg: HerdConfig, done: number): { have: number; need: number; got: boolean } {
  let prev = 0;
  for (const m of cfg.milestones) {
    if (done <= m) return { have: done - prev, need: m - prev, got: done === m };
    prev = m;
  }
  return { have: 0, need: 0, got: false };
}
