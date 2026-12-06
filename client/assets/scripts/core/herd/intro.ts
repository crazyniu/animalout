// 新面孔的引导：这一关里有玩家还没见过的体型或特殊的牛，开局用手指着一只、说一句它怎么走（docs/01 第 1 节）。
// 按「见没见过」判断（存档 seenTips 里记 herd_new_*），不按关号写死，关卡重排不用改代码。
import { Cage, CALF, TAG, Unit } from './rules';

export interface Newcomer {
  /** 存档 seenTips 里记的键 */
  key: string;
  /** 文案键 */
  text: string;
  /** 指着哪只（介绍笼子、拖拉机时是 -1，指着笼子 cage、拖拉机 mover） */
  unit: number;
  cage?: number;
  mover?: number;
}

/** 按这个顺序挑，一关只介绍一样（同一关里有两样没见过的，另一样下一关再说） */
const ORDER: { key: string; text: string; is: (u: Unit) => boolean }[] = [
  { key: 'herd_new_calf', text: 'HERD_CALF', is: (u) => u.kind === CALF },
  { key: 'herd_new_horse', text: 'HERD_NEW_HORSE', is: (u) => u.kind === 2 },
  { key: 'herd_new_bull', text: 'HERD_NEW_BULL', is: (u) => u.kind === 3 },
  { key: 'herd_new_lock', text: 'HERD_NEW_LOCK', is: (u) => u.tag === TAG.LOCK },
  { key: 'herd_new_rope', text: 'HERD_NEW_ROPE', is: (u) => u.tag === TAG.ROPE },
  { key: 'herd_new_bomb', text: 'HERD_NEW_BOMB', is: (u) => u.tag === TAG.BOMB },
  { key: 'herd_new_home', text: 'HERD_NEW_HOME', is: (u) => u.tag === TAG.HOME },
  { key: 'herd_new_timer', text: 'HERD_NEW_TIMER', is: (u) => u.tag === TAG.TIMER },
  { key: 'herd_new_sleep', text: 'HERD_NEW_SLEEP', is: (u) => u.tag === TAG.SLEEP },
  { key: 'herd_new_link', text: 'HERD_NEW_LINK', is: (u) => u.tag === TAG.LINK },
];

export function newcomer(units: readonly (Unit | null)[], seen: Record<string, boolean>, cages: readonly Cage[] = [], movers: readonly unknown[] = []): Newcomer | null {
  if (!seen.herd_new_tractor && movers.length > 0) return { key: 'herd_new_tractor', text: 'HERD_NEW_TRACTOR', unit: -1, mover: 0 };
  for (const o of ORDER) {
    if (seen[o.key]) continue;
    const unit = units.findIndex((u) => !!u && o.is(u));
    if (unit >= 0) return { key: o.key, text: o.text, unit };
  }
  const cage = cages.findIndex((c) => c.n > 0);
  if (!seen.herd_new_cage && cage >= 0) return { key: 'herd_new_cage', text: 'HERD_NEW_CAGE', unit: -1, cage };
  return null;
}
