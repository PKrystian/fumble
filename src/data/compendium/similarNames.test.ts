import { describe, expect, it } from 'vitest';
import { normalizeSearchText, similarNames } from './searchText';

const names = ['Kula Ognia', 'Kula Ognia', 'Tarcza', 'Magiczny Pocisk', 'Lód'].map(
  (name) => ({ name, text: normalizeSearchText(name) }),
);

describe('similar names', () => {
  it('finds names despite swapped, missing and wrong letters', () => {
    expect(similarNames('kula ogina', names)).toEqual(['Kula Ognia']);
    expect(similarNames('magczny pocisk', names)).toEqual(['Magiczny Pocisk']);
    expect(similarNames('tarcca', names)).toEqual(['Tarcza']);
  });

  it('stays silent for short or unrelated words', () => {
    expect(similarNames('lod', names)).toEqual([]);
    expect(similarNames('', names)).toEqual([]);
    expect(similarNames('zupełnie inne', names)).toEqual([]);
  });
});
