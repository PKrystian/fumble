import { describe, expect, it } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { subclassChoices } from './subclassChoices';

const classes = generatedItems('classes') as ClassEntry[];
const fighter = classes.find((entry) => entry.id === 'fighter')!;
const sub = (name: string, source: string, id?: string) => ({
  name,
  source,
  features: [],
  ...(id ? { id } : {}),
});

describe('subclass choices', () => {
  it('shows each subclass once and labels the ones from another edition', () => {
    const labels = subclassChoices(fighter, fighter).map((item) => item.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toContain('Champion');
    expect(labels).not.toContain('Champion (PHB)');
    expect(labels.some((label) => /^Samurai \(/.test(label))).toBe(true);
    expect(
      subclassChoices(fighter, fighter, { mode: '2024' }).every(
        (item) => !/\(/.test(item.label),
      ),
    ).toBe(true);
    expect(subclassChoices(undefined, undefined)).toEqual([]);
  });

  it('matches translated lists by position and keeps the selected one', () => {
    const local = {
      ...fighter,
      subclasses: [sub('Czempion', 'PHB'), sub('Mistrz', 'XPHB')],
    };
    const english = {
      ...fighter,
      subclasses: [sub('Champion', 'PHB'), sub('Champion', 'XPHB')],
    };
    expect(subclassChoices(local, english)).toMatchObject([
      { label: 'Mistrz', english: { source: 'XPHB' } },
    ]);
    expect(
      subclassChoices(local, english, { selected: local.subclasses[0] }),
    ).toMatchObject([{ label: "Czempion (PHB'14)", english: { name: 'Champion' } }]);
    expect(
      subclassChoices(local, { ...english, subclasses: [] }).map(
        (item) => item.english.name,
      ),
    ).toEqual(['Czempion', 'Mistrz']);
  });

  it('keeps own subclasses in every edition and respects the filter', () => {
    const cls = {
      ...fighter,
      subclasses: [sub('Own', 'Homebrew', 'own'), sub('Old', 'PHB')],
    };
    expect(subclassChoices(cls, cls, { mode: '2024' }).map((item) => item.label)).toEqual(
      ['Own'],
    );
    expect(
      subclassChoices(cls, cls, { allowed: (item) => item.id !== 'own' }).map(
        (item) => item.label,
      ),
    ).toEqual(["Old (PHB'14)"]);
  });
});
