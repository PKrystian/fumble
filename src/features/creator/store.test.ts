import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useCreatorStore } from './store';

const store = () => useCreatorStore.getState();
const pick = { list: 'Druid', cantrips: ['guidance'], spells: [] };

beforeEach(() => {
  localStorage.clear();
  act(() => store().reset());
});

describe('creator store feat spells and orders', () => {
  it('keeps feat picks per slot and clears them when the feat source changes', () => {
    act(() => {
      store().setFeatSpells('background', pick);
      store().setFeatSpells('origin', { ...pick, list: 'Wizard' });
    });
    expect(store().draft.featSpells).toEqual({
      background: pick,
      origin: { ...pick, list: 'Wizard' },
    });
    act(() => store().setOriginFeat('magic-initiate'));
    expect(store().draft).toMatchObject({
      originFeat: 'magic-initiate',
      featSpells: { background: pick },
    });
    act(() => store().setFeatSpells('origin', pick));
    act(() => store().setSpecies('human'));
    expect(store().draft.featSpells).toEqual({ background: pick });
    act(() => store().setCustom({ name: 'Mine' }));
    expect(store().draft.featSpells).toEqual({ background: pick });
    act(() => store().setCustom({ feat: 'alert' }));
    expect(store().draft.featSpells).toEqual({});
    act(() => store().setFeatSpells('background', pick));
    act(() => store().setBackground('sage'));
    expect(store().draft.featSpells).toEqual({});
  });

  it('clears the order with the class', () => {
    act(() => store().edit({ classId: 'druid', order: 'warden' }));
    act(() => store().setClass('cleric'));
    expect(store().draft.order).toBe('');
  });
});

describe('creator store resets for new choices', () => {
  it('clears class feature choices with the class or level', () => {
    const chosen = {
      classId: 'fighter',
      masteries: ['dagger'],
      fightingStyle: 'defense',
      expertise: ['history'],
      invocations: ['eldritch-mind'],
      metamagic: ['quickened-spell'],
      bookSpells: ['mage-armor'],
      improvements: [{ level: 4, feat: 'x', abilities: [] }],
      equipmentPicks: { 'class:2': 'lute', 'background:1': 'amulet' },
      featSpells: { style: pick, background: pick },
    };
    act(() => store().edit(chosen as never));
    act(() => store().setClass('bard'));
    expect(store().draft).toMatchObject({
      masteries: [],
      fightingStyle: '',
      expertise: [],
      invocations: [],
      metamagic: [],
      bookSpells: [],
      improvements: [],
      equipmentPicks: { 'background:1': 'amulet' },
      featSpells: { background: pick },
    });
    act(() => store().edit(chosen as never));
    act(() => store().setLevel(5));
    expect(store().draft).toMatchObject({ level: 5, masteries: [], invocations: [] });
  });

  it('clears background, species, lineage and equipment picks', () => {
    act(() =>
      store().edit({
        extraFeat: 'gift',
        toolPicks: { background: 'dice-set', species: 'lute' },
        spellAbilities: {
          background: 'int',
          species: 'wis',
          origin: 'cha',
          extra: 'int',
        },
        featPicks: { background: ['a'], origin: ['b'], extra: ['c'] },
        speciesSpells: ['fire-bolt'],
        equipmentPicks: { 'class:2': 'lute', 'background:1': 'amulet' },
      }),
    );
    act(() => store().setBackground('guard'));
    expect(store().draft).toMatchObject({
      extraFeat: '',
      toolPicks: { species: 'lute' },
      spellAbilities: { species: 'wis', origin: 'cha' },
      featPicks: { origin: ['b'] },
      equipmentPicks: { 'class:2': 'lute' },
    });
    act(() => store().setLineage('Drow'));
    expect(store().draft).toMatchObject({
      lineage: 'Drow',
      speciesSpells: [],
      spellAbilities: { origin: 'cha' },
    });
    act(() => store().setSpecies('elf'));
    expect(store().draft).toMatchObject({
      toolPicks: {},
      spellAbilities: {},
      featPicks: {},
    });
    act(() => store().setEquipment('class', 'B'));
    expect(store().draft).toMatchObject({ classEquipment: 'B', equipmentPicks: {} });
    act(() => store().setEquipment('background', 'A'));
    expect(store().draft.backgroundEquipment).toBe('A');
  });

  it('replaces the whole draft at once', () => {
    const draft = { ...store().draft, classId: 'bard', classTools: ['lute'] };
    act(() => store().replace(draft));
    expect(store().draft).toEqual(draft);
    act(() => store().setClass('monk'));
    expect(store().draft.classTools).toEqual([]);
  });

  it('clears school spells with the class, level or subclass', () => {
    const changes: (() => void)[] = [
      () => store().setClass('bard'),
      () => store().setLevel(4),
      () => store().setSubclass('Diviner|XPHB'),
    ];
    for (const change of changes) {
      store().reset();
      store().edit({ classId: 'wizard', level: 3, schoolSpells: ['fireball'] });
      change();
      expect(store().draft.schoolSpells).toEqual([]);
    }
  });
});
