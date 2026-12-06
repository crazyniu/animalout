// 连击奖励：一口气连着放走的牛越多，额外给的金币越多（docs/01 第 1 节）。
// 连击数、还剩几秒由局内页自己数；这里只管「连到第几只给几个」。

export interface ComboBonus {
  /** 每连够几只给一次 */
  every: number;
  /** 这一串连击里第 1、2、3… 次各给几个金币；次数超过了一直按最后一个给 */
  coins: number[];
}

/** 连到第 n 只的这一下额外给几个金币（没到整数档是 0） */
export function comboCoins(b: ComboBonus, n: number): number {
  if (b.every <= 0 || b.coins.length === 0 || n <= 0 || n % b.every !== 0) return 0;
  return b.coins[Math.min(n / b.every, b.coins.length) - 1];
}

/** 现在连到第 n 只：下一次奖励在第几只、给几个 */
export function comboNext(b: ComboBonus, n: number): { at: number; coins: number } {
  if (b.every <= 0 || b.coins.length === 0) return { at: 0, coins: 0 };
  const at = (Math.floor(Math.max(0, n) / b.every) + 1) * b.every;
  return { at, coins: comboCoins(b, at) };
}

/** 一口气从第 1 只连到第 n 只，一共额外给了几个（结算、数值模拟用） */
export function comboTotal(b: ComboBonus, n: number): number {
  let sum = 0;
  for (let k = b.every; b.every > 0 && k <= n; k += b.every) sum += comboCoins(b, k);
  return sum;
}
