import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ClassEntry, FeatEntry, SpellEntry } from '@/data/compendium/types';
import {
  classOrders,
  emptyPick,
  featChoice,
  featSpellOptions,
  fixedFeatSpellSlugs,
  fixedList,
  onClassList,
  orderCantrips,
  orderTitle,
  pickComplete,
} from './grants';

const feats = (
  JSON.parse(
    readFileSync(join(process.cwd(), 'src/data/generated/feats.json'), 'utf8'),
  ) as { items: FeatEntry[] }
).items;
const feat = (id: string) => feats.find((entry) => entry.id === id)!;
const cls = (name: string, source = 'XPHB', englishName?: string) =>
  ({ name, source, ...(englishName ? { englishName } : {}) }) as ClassEntry;
const spell = (id: string, level: number, classes: string[], english?: string[]) =>
  ({
    id,
    name: id,
    level,
    classes,
    ...(english ? { _englishClasses: english } : {}),
  }) as SpellEntry;

describe('class orders', () => {
  it('offers Divine and Primal Order only for 2024 Clerics and Druids', () => {
    expect(classOrders(cls('Cleric'))).toEqual(['protector', 'thaumaturge']);
    expect(classOrders(cls('Druid'))).toEqual(['magician', 'warden']);
    expect(classOrders(cls('Druid', 'XPHB', 'Druid'))).toEqual(['magician', 'warden']);
    expect(classOrders(cls('Kapłan', 'XPHB', 'Cleric'))).toEqual([
      'protector',
      'thaumaturge',
    ]);
    expect(classOrders(cls('Druid', 'PHB'))).toEqual([]);
    expect(classOrders(cls('Wizard'))).toEqual([]);
    expect(classOrders(undefined)).toEqual([]);
  });

  it('names the order and counts its extra cantrips', () => {
    expect(orderTitle(['protector', 'thaumaturge'])).toBe('divine');
    expect(orderTitle(['magician', 'warden'])).toBe('primal');
    expect(orderCantrips('magician')).toBe(1);
    expect(orderCantrips('thaumaturge')).toBe(1);
    expect(orderCantrips('warden')).toBe(0);
    expect(orderCantrips('other')).toBe(0);
    expect(orderCantrips(undefined)).toBe(0);
  });
});

describe('feat spell choices', () => {
  it('knows which feats ask for spell picks', () => {
    expect(featChoice('magic-initiate')).toMatchObject({ cantrips: 2, spells: 1 });
    expect(featChoice('aberrant-dragonmark')).toMatchObject({ lists: ['Sorcerer'] });
    expect(featChoice('alert')).toBeNull();
    expect(featChoice('')).toBeNull();
    expect(featChoice(null)).toBeNull();
  });

  it('reads the spell list from the background label', () => {
    const initiate = featChoice('magic-initiate')!;
    expect(fixedList(initiate, 'Magic Initiate (Druid)')).toBe('Druid');
    expect(fixedList(initiate, 'Magic Initiate (wizard) ')).toBe('Wizard');
    expect(fixedList(initiate, 'Magic Initiate (Bard)')).toBeNull();
    expect(fixedList(initiate)).toBeNull();
    expect(fixedList(featChoice('aberrant-dragonmark')!)).toBe('Sorcerer');
  });

  it('checks that every pick is made from an allowed list', () => {
    const initiate = featChoice('magic-initiate')!;
    expect(emptyPick()).toEqual({ list: '', cantrips: [], spells: [] });
    expect(pickComplete(initiate, undefined)).toBe(false);
    expect(
      pickComplete(initiate, { list: 'Druid', cantrips: ['a', 'b'], spells: ['c'] }),
    ).toBe(true);
    expect(
      pickComplete(initiate, { list: 'Bard', cantrips: ['a', 'b'], spells: ['c'] }),
    ).toBe(false);
    expect(
      pickComplete(initiate, { list: 'Druid', cantrips: ['a'], spells: ['c'] }),
    ).toBe(false);
  });

  it('lists spells of one level from a class list', () => {
    const spells = [
      spell('guidance', 0, ['Cleric', 'Druid']),
      spell('druidcraft', 0, ['Druid']),
      spell('goodberry', 1, ['Druid']),
      spell('cure-wounds', 1, ['Kapłan'], ['Cleric']),
      spell('bare', 0, undefined as unknown as string[]),
    ];
    expect(featSpellOptions(spells, 'Druid', 0).map((item) => item.id)).toEqual([
      'guidance',
      'druidcraft',
    ]);
    expect(featSpellOptions(spells, 'Cleric', 1).map((item) => item.id)).toEqual([
      'cure-wounds',
    ]);
    expect(onClassList(spells[4]!, 'Druid')).toBe(false);
  });
});

describe('fixed feat spells', () => {
  it('reads spells a feat always grants, by character level', () => {
    expect(fixedFeatSpellSlugs(feat('mark-of-scribing'), 1)).toEqual([
      'message',
      'comprehend-languages',
    ]);
    expect(fixedFeatSpellSlugs(feat('mark-of-scribing'), 3)).toEqual([
      'message',
      'comprehend-languages',
      'magic-mouth',
    ]);
    expect(fixedFeatSpellSlugs(feat('mark-of-finding'), 1)).toEqual(['hunter-s-mark']);
    expect(fixedFeatSpellSlugs(feat('spellfire-spark'), 1)).toEqual(['sacred-flame']);
    expect(fixedFeatSpellSlugs(feat('shadowmoor-hexer'), 1)).toEqual(['hex']);
  });

  it('skips feats that ask for a choice or grant nothing', () => {
    expect(fixedFeatSpellSlugs(feat('magic-initiate'), 5)).toEqual([]);
    expect(fixedFeatSpellSlugs(feat('alert'), 5)).toEqual([]);
    expect(fixedFeatSpellSlugs(undefined, 5)).toEqual([]);
    expect(
      fixedFeatSpellSlugs(
        {
          id: 'x',
          entries: [
            { type: 'table', rows: [['You know the {@spell Light}.']] },
            { type: 'entries', name: 'Plain' },
            'You know one cantrip of your choice, such as {@spell Light}.',
          ],
        } as unknown as FeatEntry,
        1,
      ),
    ).toEqual([]);
  });
});
