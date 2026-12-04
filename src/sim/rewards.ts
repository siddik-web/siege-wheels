export const DAILY_COINS = [40, 50, 60, 75, 90, 110, 200];

export interface Daily { last: string; streak: number } // last = local day claimed, YYYY-MM-DD

export function dayKey(d: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

const dayNumber = (key: string) => Date.parse(`${key}T00:00:00Z`) / 86_400_000;

/** The gift waiting today, or null if it is already claimed. Missing a day restarts the week. */
export function dailyOffer(daily: Daily, today: string): { streak: number; day: number; coins: number } | null {
  const gap = daily.last ? dayNumber(today) - dayNumber(daily.last) : Infinity;
  if (gap <= 0) return null;
  const streak = gap === 1 ? daily.streak + 1 : 1;
  const day = (streak - 1) % DAILY_COINS.length;
  return { streak, day, coins: DAILY_COINS[day] };
}

/** Extra coins for the `streak`-th win in a row. */
export function winStreakBonus(streak: number): number {
  return Math.min(Math.max(streak - 1, 0), 5) * 10;
}

export interface ShotResult { kos: number; blocks: number; combo: number } // combo = damaging shots in a row

export function shotCallout({ kos, blocks, combo }: ShotResult): { text: string; bonus: number } | null {
  const chain = combo >= 2 ? Math.min(combo, 5) * 3 : 0;
  const [text, bonus] = kos >= 2 ? ['MULTI K.O.!', 30]
    : kos === 1 ? ['K.O.!', 12]
    : blocks >= 8 ? ['DEMOLISHED!', 15]
    : blocks >= 4 ? ['GREAT HIT!', 8]
    : ['', 0];
  if (!text && !chain) return null;
  return { text: [text, chain ? `COMBO x${combo}` : ''].filter(Boolean).join('  '), bonus: bonus + chain };
}
