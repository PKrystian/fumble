import { describe, expect, it } from 'vitest';
import { polishPlaces, spellcastingEntries, spellcastingSections } from './spellcasting';

describe('spellcasting groups', () => {
  it('writes every group of a stat block', () => {
    const raw = {
      headerEntries: ['Casts:'],
      will: ['light', { entry: 'mending', hidden: true }],
      daily: { '1e': ['fly', 'wish'], '2': ['haste'] },
      rest: { '1': ['sleep'] },
      restLong: { '1e': ['web'] },
      weekly: { '1': ['gate'] },
      charges: { '1e': ['blight'], '2': ['harm'] },
      recharge: { '5': ['fear'], '6': ['fog'] },
      ritual: ['alarm'],
      spells: {
        '0': { spells: ['guidance'] },
        '1': { slots: 1, spells: ['bless'] },
        '2': { spells: ['aid'] },
        '5': { slots: 3, lower: 1, spells: ['hex'] },
      },
      footerEntries: ['Done.'],
    };
    expect(spellcastingEntries(raw, 'en')).toEqual([
      'Casts:',
      'At will: light',
      '2/day: haste',
      '1/day each: fly, wish',
      '1/rest: sleep',
      '1/Long Rest each: web',
      '1/week: gate',
      '2 charges: harm',
      '1 charge each: blight',
      'Recharge 5-6: fear',
      'Recharge 6: fog',
      'Rituals: alarm',
      'Cantrips (at will): guidance',
      'Level 1 (1 slot): bless',
      'Level 2: aid',
      'Levels 1-5 (3 level 5 slots): hex',
      'Done.',
    ]);
    expect(spellcastingEntries(raw, 'pl')).toEqual([
      'Casts:',
      'Do woli: light',
      '2/dzień: haste',
      '1/dzień każde: fly, wish',
      '1/odpoczynek: sleep',
      '1/długi odpoczynek każde: web',
      '1/tydzień: gate',
      'Ładunki: 2: harm',
      'Ładunki: 1 za każde: blight',
      'Ładowanie 5-6: fear',
      'Ładowanie 6: fog',
      'Rytuały: alarm',
      'Sztuczki (do woli): guidance',
      'Poziom 1 (1 miejsce): bless',
      'Poziom 2: aid',
      'Poziomy 1-5 (3 miejsca poziomu 5): hex',
      'Done.',
    ]);
  });

  it('leaves out hidden groups and keeps the place of a section', () => {
    const hidden = ['will', 'daily', 'ritual', 'spells'];
    const raw = {
      name: 'Gaze',
      will: ['light'],
      daily: { '1': ['fly'] },
      ritual: ['alarm'],
      spells: { '1': { spells: ['bless'] } },
      hidden,
      displayAs: 'bonus',
    };
    expect(spellcastingSections([raw, { displayAs: 'odd' }], 'pl')).toEqual([
      { name: 'Gaze', entries: [], displayAs: 'bonus' },
      { name: 'Rzucanie zaklęć', entries: [] },
    ]);
    expect(spellcastingSections([{}])).toEqual([{ name: 'Spellcasting', entries: [] }]);
    expect(spellcastingSections(undefined)).toEqual([]);
  });

  it('declines spell slots in Polish', () => {
    expect([1, 2, 5, 12, 22].map(polishPlaces)).toEqual([
      'miejsce',
      'miejsca',
      'miejsc',
      'miejsc',
      'miejsca',
    ]);
  });
});
