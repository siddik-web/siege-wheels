import { describe, expect, it } from 'vitest';
import { DAILY_COINS, dailyOffer, dayKey, shotCallout, winStreakBonus } from './rewards';

describe('daily reward', () => {
  it('offers day one to a new player', () => {
    expect(dailyOffer({ last: '', streak: 0 }, '2026-12-04')).toEqual({ streak: 1, day: 0, coins: DAILY_COINS[0] });
  });
  it('cannot be claimed twice, even if the clock goes backwards', () => {
    expect(dailyOffer({ last: '2026-12-04', streak: 1 }, '2026-12-04')).toBeNull();
    expect(dailyOffer({ last: '2026-12-04', streak: 1 }, '2026-12-03')).toBeNull();
  });
  it('grows on consecutive days across a year end and wraps after a week', () => {
    expect(dailyOffer({ last: '2026-12-31', streak: 2 }, '2027-01-01')?.streak).toBe(3);
    expect(dailyOffer({ last: '2026-12-04', streak: 7 }, '2026-12-05')?.day).toBe(0);
  });
  it('restarts after a missed day', () => {
    expect(dailyOffer({ last: '2026-12-01', streak: 5 }, '2026-12-04')?.streak).toBe(1);
  });
  it('formats local days', () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('streaks and call-outs', () => {
  it('caps the win streak bonus', () => {
    expect([0, 1, 2, 4, 20].map(winStreakBonus)).toEqual([0, 0, 10, 30, 50]);
  });
  it('rewards big hits and combos only', () => {
    expect(shotCallout({ kos: 0, blocks: 1, combo: 1 })).toBeNull();
    expect(shotCallout({ kos: 2, blocks: 0, combo: 1 })?.text).toBe('MULTI K.O.!');
    expect(shotCallout({ kos: 0, blocks: 1, combo: 3 })).toEqual({ text: 'COMBO x3', bonus: 9 });
  });
});
