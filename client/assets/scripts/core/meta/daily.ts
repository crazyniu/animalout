// 每日 / 每周计数。日期序号由调用方传入（自 1970-01-01 起的天数），核心层不读时钟。
import { idiv } from '../util';
import type { DailySave, SaveData } from './save';

export const WEEK_DAYS = 7;

export function fresh(day: number): DailySave {
  return {
    day,
    firstWin: false,
    freeCoin: 0,
    wheelFree: 0,
    wheelAd: 0,
    lifeAd: 0,
    replay: 0,
    toolFree: {},
  };
}

/** day 是自 1970-01-01（周四）起的天数，+3 后整除 7 得到以周一为起点的周序号 */
export function weekOf(day: number): number {
  return idiv(day + 3, WEEK_DAYS);
}

/** 日期往回走多少天以内当作还是原来那天（跨时区往西飞、手机校时、零点前后来回调时区） */
export const BACK_TOLERANCE_DAYS = 1;

/**
 * 相对上次处理的日期 last，day 算不算新的一天：往后走算；往回走一天以内不算（只要「不相等就重置」，
 * 周一领满、调回周日再调回来又能领满一遍，周积分和已领的宝箱也被清掉）；往回走更多说明原来的时间是错的，按新的一天算，
 * 免得时间调错过的玩家要等到那天才重置
 */
export function isNewDay(last: number, day: number): boolean {
  return day > last || day < last - BACK_TOLERANCE_DAYS;
}

/** 跨天清零每日计数，跨周清零本周过关数、任务积分和已领的任务宝箱（规则同 isNewDay）。所有每日功能进来先调它（每日任务另由 Tasks.sync 换新） */
export function roll(save: SaveData, day: number): void {
  const last = save.daily.day ?? -1;
  const newDay = isNewDay(last, day);
  if (newDay) save.daily = fresh(day);
  const week = save.week;
  const id = weekOf(day);
  if (id > week.id || (id < week.id && newDay)) {
    week.id = id;
    week.cleared = 0;
    week.points = 0;
    week.taskClaimed = [];
  }
}
