import { describe, expect, it } from 'vitest';
import { sortedDamageTypes } from './damageOrder';

describe('damage type order', () => {
  it('starts with the physical types and sorts the rest by label', () => {
    const labels: Record<string, string> = {
      acid: 'Kwas',
      cold: 'Zimno',
      fire: 'Ogie\u0144',
      piercing: 'K\u0142ute',
      bludgeoning: 'Obuchowe',
    };
    expect(sortedDamageTypes(Object.keys(labels), (type) => labels[type]!, 'pl')).toEqual(
      ['bludgeoning', 'piercing', 'acid', 'fire', 'cold'],
    );
    expect(sortedDamageTypes([], String, 'en')).toEqual([]);
  });
});
