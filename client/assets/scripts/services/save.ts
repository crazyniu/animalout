// 存档读写。内容结构见 core/meta/playerData（core/meta/save.ts），存在平台的本地存储里。
// 关键节点（过关、消费、领奖）调 write() 立即写本地；云存档接平台时在 platform/ 里做。
import type { EconomyConfig } from '../core/config';
import * as PlayerData from '../core/meta/playerData';
import { deepCopy } from '../core/util';
import type { SaveData } from '../core/meta/save';

/** 存档用到的平台本地存储（PlatformBase 就是它）。写成结构类型，存档不连带引擎类型，单测能直接用替身（tests/save.test.ts） */
export interface SaveStore {
  loadData(key: string): string;
  saveData(key: string, value: string): void;
}

/** 启动参数里存档要的两项（LaunchFlags 就是它） */
export interface SaveFlags {
  boost: boolean;
  level: number;
}

const KEY = 'save';
/** 写失败后隔几秒再试一次 */
const RETRY_SECONDS = 5;

export class Save {
  data!: SaveData;

  constructor(private readonly platform: SaveStore) {}

  load(eco: EconomyConfig, flags: SaveFlags): void {
    const text = this.platform.loadData(KEY);
    let parsed: unknown = null;
    try {
      parsed = text !== '' ? JSON.parse(text) : null;
    } catch {
      console.warn('存档损坏，重新开始');
    }
    // 测试开发版不导入旧存档：版本不对就开新档（docs/09）
    const bad: string[] = [];
    this.data = PlayerData.load(parsed, eco, bad);
    if (bad.length > 0) console.warn('存档里有字段类型不对，已经改好', bad.join(' '));
    if (flags.boost) this.applyBoost(flags);
  }

  /** 试玩模式：金币和技能加满，可直接跳关。正式构建不会进这里（见 launch.ts） */
  private applyBoost(flags: SaveFlags): void {
    if (flags.level > 0) this.data.level = flags.level;
    this.data.coins = Math.max(this.data.coins, 99999);
    for (const id of Object.keys(this.data.tools)) this.data.tools[id] = Math.max(this.data.tools[id], 99);
  }

  /** 写失败时调（Boot 接上提示）。存储满了、平台存储报错时不能把异常抛给调用方：过关时会卡在结算前 */
  onFail: (() => void) | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;

  /** 真存档：试玩用的临时存档（sandbox）开着时，data 是它的一份拷贝 */
  private real: SaveData | null = null;

  /**
   * 换成一份临时存档：之后的改动（进度、金币、生命、星级）只在内存里，不写本机；回主页时（leaveSandbox）换回真存档。
   * 上架包里打开测试模式试玩、机器人代打用：直接把进度写进真存档的话，第 12 关的玩家试了第 100 关，进度就成了 100
   */
  sandbox(): void {
    if (this.real) return;
    this.real = this.data;
    this.data = deepCopy(this.data);
  }

  get inSandbox(): boolean {
    return this.real !== null;
  }

  /** 换回真存档（临时存档里的改动全丢掉）；真存档还有一次没写成的，马上补写 */
  leaveSandbox(): void {
    if (!this.real) return;
    this.data = this.real;
    this.real = null;
    if (this.pending) this.write();
  }

  /** 真存档有一次没写成、还欠着（写成功才清） */
  private pending = false;

  /**
   * 写本地。失败不抛：提示一次，几秒后自动再写一次（内存里的进度还在，奖励不会重复发）。
   * 临时存档开着时不写临时的那份；但真存档还欠着一次（之前写失败、正等重试）时照样写真存档——
   * 直接返回的话，重试就这样被吃掉了，回主页也不补写，之前的奖励可能丢
   */
  write(): boolean {
    if (this.real && !this.pending) return true;
    return this.writeLocal(this.real ?? this.data);
  }

  /** 写本机。失败时提示一次、几秒后重试（见 write） */
  private writeLocal(target: SaveData): boolean {
    try {
      this.platform.saveData(KEY, JSON.stringify(target));
      this.pending = false;
      if (this.retry) {
        clearTimeout(this.retry);
        this.retry = null;
      }
      return true;
    } catch (e) {
      this.pending = true;
      console.error('存档写入失败', e);
      if (!this.retry) {
        this.onFail?.();
        this.retry = setTimeout(() => {
          this.retry = null;
          this.write();
        }, RETRY_SECONDS * 1000);
      }
      return false;
    }
  }
}
