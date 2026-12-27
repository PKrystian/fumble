import { describe, expect, it } from 'vitest';
import { parseHitPoints } from './combatStats';
import { copies, isDefeated, nextUp } from './model';

describe('hit point changes in the queue', () => {
  it('reads a change as damage or healing within the limits', () => {
    expect(parseHitPoints('-7', 20, 30)).toBe(13);
    expect(parseHitPoints(' - 50 ', 20, 30)).toBe(0);
    expect(parseHitPoints('+5', 20, 30)).toBe(25);
    expect(parseHitPoints('+50', 20, 30)).toBe(30);
    expect(parseHitPoints('+5', 35, 30)).toBe(35);
    expect(parseHitPoints('+5', 20, null)).toBe(25);
    expect(parseHitPoints('-5', null, 30)).toBeUndefined();
    expect(parseHitPoints('12', 20, 30)).toBe(12);
    expect(parseHitPoints('', 20, 30)).toBeNull();
  });

  it('numbers copies and marks defeated enemies only', () => {
    const goblin = {
      name: 'Goblin',
      initiative: 1,
      ac: 15,
      hpCurrent: 0,
      hpMax: 7,
      conditions: '',
      isPlayer: false,
    };
    expect(copies(goblin, 1)).toEqual([goblin]);
    expect(copies(goblin, 2).map((row) => row.name)).toEqual(['Goblin 1', 'Goblin 2']);
    expect(copies(goblin, 99)).toHaveLength(20);
    expect(isDefeated(goblin)).toBe(true);
    expect(isDefeated({ ...goblin, isPlayer: true })).toBe(false);
    expect(isDefeated({ ...goblin, hpCurrent: 3 })).toBe(false);
  });

  it('announces the next combatant without hidden and defeated ones', () => {
    const row = (id: string, changes = {}) => ({
      id,
      name: id,
      initiative: 1,
      ac: null,
      hpCurrent: 5,
      hpMax: 7,
      conditions: '',
      isPlayer: false,
      ...changes,
    });
    const queue = [
      row('a'),
      row('b', { hpCurrent: 0 }),
      row('c', { hidden: true }),
      row('d', { hpCurrent: 0, isPlayer: true }),
    ];
    expect(nextUp(queue, 'a')?.id).toBe('d');
    expect(nextUp(queue, 'd')?.id).toBe('a');
    expect(nextUp(queue, null)).toBeUndefined();
    expect(nextUp(queue.slice(0, 2), 'a')).toBeUndefined();
  });
});
