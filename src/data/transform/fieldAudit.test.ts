import { describe, expect, it } from 'vitest';
import { newUnreadFields, tracked, unreadFields } from '../../../scripts/data/fieldAudit';

describe('source field audit', () => {
  it('lists the source fields that nothing reads', () => {
    const first = tracked('monster', { name: 'A', gear: [], tag: 1 });
    expect(first.name).toBe('A');
    expect(tracked('monster', { name: 'B', lost: 1 }).name).toBe('B');
    expect(first.gear).toEqual([]);
    expect(tracked('trap', { name: 'C' }).name).toBe('C');
    const unread = unreadFields();
    expect(unread).toEqual({ monster: ['lost', 'tag'] });
    expect(newUnreadFields(unread, { monster: ['tag'] })).toEqual(['monster.lost']);
    expect(newUnreadFields(unread, {})).toEqual(['monster.lost', 'monster.tag']);
  });
});
