import { describe, expect, it } from 'vitest';
import {
  includesTerm,
  matchedWords,
  normalizeSearchText,
  withEnglishName,
} from './searchText';

describe('search text helpers', () => {
  it('normalizes Polish diacritics and ł', () => {
    expect(normalizeSearchText('Człowiek')).toBe('czlowiek');
  });

  it('matches words in any order and with other endings', () => {
    const has = (name: string, term: string) =>
      includesTerm(normalizeSearchText(name), normalizeSearchText(term));
    expect(has('Długi Miecz', 'miecz długi')).toBe(true);
    expect(has('Starożytny Czerwony Smok', 'smok czerwony')).toBe(true);
    expect(has('Usuń Klątwę', 'usuń klątwy')).toBe(true);
    expect(has('Klatka', 'klątwy')).toBe(false);
    expect(has('Długi Miecz', 'miecz krótki')).toBe(false);
    expect(has('Kula Ognia', 'ula og')).toBe(true);
    expect(has('Kot', 'kota')).toBe(false);
    expect(matchedWords('usun klatwe', 'zdjecie klatwy')).toBe(0.5);
    expect(matchedWords('usun klatwe', ' ')).toBe(0);
  });

  it('adds the original name to a translated result', () => {
    expect(withEnglishName({ name: 'Broń Ostrzegawcza' }, 'Weapon of Warning')).toEqual({
      name: 'Broń Ostrzegawcza',
      englishName: 'Weapon of Warning',
    });
  });

  it('does not replace an existing original name', () => {
    const withOriginal = { name: 'Translated', englishName: 'Existing' };
    expect(withEnglishName(withOriginal, 'New original')).toBe(withOriginal);
    const sameName = { name: 'Same' };
    expect(withEnglishName(sameName, 'Same')).toBe(sameName);
  });
});
