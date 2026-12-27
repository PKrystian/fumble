import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { localizeItems, type CategoryOverlay } from '@/data/compendium/localize';
import {
  localizeCompendiumValue,
  POLISH_LANGUAGE_LABELS,
} from '@/data/compendium/localizeValue';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import { translate } from '@/i18n/translate';
import { categories } from './categories';
import {
  actionTimeRank,
  actionTimeValues,
  alignmentValues,
  FACET_NAMES,
  featFacet,
  skillFacet,
  toolFacet,
} from './facetValues';
import { displayValue, filterValuesFor } from './filterSort';

function read(id: string): CompendiumEntryBase[] {
  return JSON.parse(readFileSync(`src/data/generated/${id}.json`, 'utf8')).items;
}

function overlay(id: string): CategoryOverlay {
  return JSON.parse(readFileSync(`src/data/generated/pl/${id}.json`, 'utf8'));
}

function polishNames(id: string): Map<string, string> {
  const localized = localizeItems(read(id), overlay(id), 'pl');
  return new Map(
    read(id).map((item, index) => [item.name.toLowerCase(), localized[index]!.name]),
  );
}

function facet(category: string, id: string) {
  const source = categories.find((entry) => entry.id === category)!;
  const filter = source.filters!.find((entry) => entry.id === id)!;
  const items = localizeItems(read(category), overlay(category), 'pl');
  const values = [...new Set(items.flatMap((item) => filterValuesFor(filter, item)))];
  const label = (value: string) =>
    displayValue(filter, value, (key) => translate('pl', key), 'pl');
  return { filter, values, labels: values.map(label) };
}

describe('facet values', () => {
  it('reads choices as single options in both languages', () => {
    expect(skillFacet.valuesFor('choose 1 from Arcana, Nature; History')).toEqual([
      'Arcana',
      'Nature',
      'History',
    ]);
    expect(skillFacet.valuesFor('Zwinne dłonie, Skradanie się')).toEqual([
      'Sleight of Hand',
      'Stealth',
    ]);
    expect(toolFacet.valuesFor("choose 1 from any Artisan's Tools, Gaming Set")).toEqual([
      "Any Artisan's Tools",
      'Gaming Set',
    ]);
    expect(toolFacet.valuesFor('1 z: dowolne narzędzia rzemieślnicze')).toEqual([
      "Any Artisan's Tools",
    ]);
    expect(featFacet.valuesFor('Magic Initiate (Cleric)')).toEqual(['Magic Initiate']);
    expect(featFacet.valuesFor('Mark Of Making')).toEqual(['Mark of Making']);
    expect(featFacet.valuesFor('Own Feat')).toEqual(['Own Feat']);
    expect(featFacet.labelFor('Own Feat', 'pl')).toBe('Own Feat');
    expect(featFacet.labelFor('Alert', 'en')).toBe('Alert');
    expect(featFacet.labelFor('Alert', 'pl')).toBe('Czujność');
  });

  it('turns alignment groups into alignments and drops jokes', () => {
    expect(alignmentValues('Any Evil Alignment')).toEqual([
      'Lawful Evil',
      'Neutral Evil',
      'Chaotic Evil',
    ]);
    expect(alignmentValues('Any Non-Good Alignment')).toHaveLength(6);
    expect(alignmentValues('Any Non-Lawful Alignment')).toHaveLength(6);
    expect(alignmentValues('Any Chaotic Alignment')).toHaveLength(3);
    expect(alignmentValues('Neutral or Any Neutral Alignment')).toEqual(
      [
        'Neutral Good',
        'Lawful Neutral',
        'Neutral',
        'Chaotic Neutral',
        'Neutral Evil',
      ].sort((a, b) => (a === 'Neutral' ? -1 : b === 'Neutral' ? 1 : 0)),
    );
    expect(alignmentValues('Neutral Good or Neutral Evil')).toEqual([
      'Neutral Good',
      'Neutral Evil',
    ]);
    expect(alignmentValues('lawful grumpy')).toEqual([]);
  });

  it('splits action times', () => {
    expect(actionTimeValues('1 action or 1 bonus action')).toEqual([
      '1 action',
      '1 bonus action',
    ]);
    expect(actionTimeRank('1 action')).toBeLessThan(actionTimeRank('1 minute'));
    expect(localizeCompendiumValue('1 reaction or 1 action', 'pl', 'actionTime')).toBe(
      '1 reakcja lub 1 akcja',
    );
  });

  it('names feats, masteries, tools, and languages like the Compendium', () => {
    for (const [names, id] of [
      [FACET_NAMES.feats, 'feats'],
      [FACET_NAMES.masteries, 'masteries'],
      [FACET_NAMES.tools, 'items'],
      [POLISH_LANGUAGE_LABELS, 'languages'],
    ] as const) {
      const polish = polishNames(id);
      for (const [name, label] of Object.entries(names)) {
        const known = polish.get(name.toLowerCase());
        if (known && name !== 'Gaming Set') expect(label, name).toBe(known);
      }
    }
  });

  it('shows no English label in the Polish filters', () => {
    const same = new Set([
      'Gith',
      'Loross',
      'Shou',
      'Qualith',
      'Yeti',
      'Bothii',
      'Humanoid',
      'Yikaria',
      'Ixitxachitl',
    ]);
    for (const [category, id] of [
      ['backgrounds', 'skills'],
      ['backgrounds', 'tools'],
      ['backgrounds', 'feat'],
      ['items', 'mastery'],
      ['items', 'weaponCategory'],
      ['bestiary', 'alignment'],
      ['bestiary', 'type'],
      ['bestiary', 'languages'],
      ['classes', 'hitDie'],
      ['spells', 'components'],
      ['actions', 'time'],
      ['facilities', 'space'],
      ['vehicles', 'terrain'],
    ] as const) {
      const { values, labels } = facet(category, id);
      expect(values.length, `${category}/${id}`).toBeGreaterThan(1);
      expect(
        values.filter((value, index) => labels[index] === value && !same.has(value)),
        `${category}/${id}`,
      ).toEqual([]);
    }
  });

  it('orders dice, levels, sizes, and alignments by meaning', () => {
    const sorted = (category: string, id: string) => {
      const { filter, values } = facet(category, id);
      return values.sort((a, b) => filter.sortKey!(a) - filter.sortKey!(b));
    };
    expect(sorted('classes', 'hitDie')).toEqual(['d6', 'd8', 'd10', 'd12']);
    expect(sorted('facilities', 'level')).toEqual(['5', '9', '13', '17']);
    expect(sorted('facilities', 'space')).toEqual(['Cramped', 'Roomy', 'Vast']);
    expect(sorted('spells', 'components')).toEqual(['V', 'S', 'M']);
    expect(sorted('bestiary', 'alignment')[0]).toBe('Lawful Good');
    expect(sorted('actions', 'time')[0]).toBe('1 action');
  });

  it('gathers unusual creature types and missing challenge ratings', () => {
    const type = facet('bestiary', 'type');
    expect(type.values).toContain('Other');
    expect(type.labels).toContain('Inny typ');
    const cr = facet('bestiary', 'cr');
    expect(cr.values).not.toContain('Unknown');
    expect(cr.labels).toContain('Bez SW');
    expect(cr.labels).toContain('1/4');
  });
});
