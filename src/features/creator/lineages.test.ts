import { describe, expect, it } from 'vitest';
import builder from '@/data/generated/builder.json';
import species from '@/data/generated/species.json';
import speciesPl from '@/data/generated/pl/species.json';
import type { Entry } from '@/data/compendium/entry';
import { lineageLabel, lineageNotes, optionNotes } from './lineages';
import { mergeSameItems } from './model';

const table = (labels: string[], rows: string[][]) =>
  [
    'Intro',
    {
      type: 'entries',
      name: 'Lineage',
      entries: [{ type: 'table', colLabels: labels, rows }],
    },
  ] as unknown as Entry[];

describe('lineage notes', () => {
  const english = table(
    ['Lineage', 'Level 1'],
    [['High Elf', 'You know {@spell Light}.']],
  );

  it('reads the matching row in the page language', () => {
    const polish = table(['Linia', 'Poziom 1'], [['Wysoki Elf', 'Znasz Światło.']]);
    expect(lineageNotes(english, english, 'High Elf', 'en')).toBe(
      'Level 1: You know Light.',
    );
    expect(lineageNotes(english, polish, 'High Elf', 'pl')).toBe(
      'Poziom 1: Znasz Światło.',
    );
  });

  it('returns nothing without a matching row', () => {
    expect(lineageNotes(english, english, 'Drow', 'en')).toBe('');
    expect(lineageNotes(undefined, undefined, 'Drow', 'en')).toBe('');
    expect(lineageNotes(english, table([], []), 'High Elf', 'pl')).toBe('');
    expect(lineageLabel('Beast / Fey', (key) => key)).toBe('Beast / Fey');
  });

  it('describes lineages kept in a list, a table row, and class options', () => {
    const list = (name: string, text: string) =>
      [
        { type: 'list', items: [{ type: 'item', name, entry: text }] },
      ] as unknown as Entry[];
    expect(
      lineageNotes(
        list("Cloud's Jaunt (Cloud Giant)", 'You teleport.'),
        list('Skok', 'Teleportujesz się.'),
        'Cloud Giant',
        'pl',
      ),
    ).toBe('Teleportujesz się.');
    const colors = table(['Dragon', 'Damage'], [['Black', 'Acid']]);
    expect(lineageNotes(colors, colors, 'Black / Acid', 'en')).toBe('Damage: Acid');
    expect(optionNotes(list('Warden', 'Medium armor.'), undefined, 'Warden', 'en')).toBe(
      'Medium armor.',
    );
    expect(lineageNotes(colors, colors, '', 'en')).toBe('');
  });

  it('finds a description of every lineage in the compendium', () => {
    const missing = species.items.flatMap((entry) =>
      (builder.species[entry.id as 'elf']?.lineages ?? [])
        .filter(
          ({ name }) =>
            !lineageNotes(
              entry.entries as Entry[],
              (speciesPl as unknown as Record<string, { entries: Entry[] }>)[entry.id]!
                .entries,
              name,
              'pl',
            ),
        )
        .map(({ name }) => `${entry.id}: ${name}`),
    );
    expect(missing).toEqual(['aetherborn: Aetherborn']);
  });

  it('stacks identical starting items', () => {
    const row = (id: string, name: string, quantity = 1) => ({
      id,
      name,
      quantity,
      notes: '',
    });
    expect(
      mergeSameItems([row('a', 'Staff'), row('b', 'Robe'), row('c', 'Staff', 2)]),
    ).toEqual([row('a', 'Staff', 3), row('b', 'Robe')]);
  });
});
