import { describe, expect, it } from 'vitest';
import {
  abilityHeading,
  featAbilityText,
  speciesAbilityText,
  withFeatAbility,
} from './abilityText';

const ALL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

describe('feat ability text', () => {
  it('names the ability, the amount, and the maximum', () => {
    expect(featAbilityText([{ str: 1 }])).toBe(
      'Increase your Strength score by 1, to a maximum of 20.',
    );
    expect(featAbilityText([{ str: 1 }], 'pl')).toBe(
      'Zwiększ Siłę o 1, maksymalnie do 20.',
    );
    expect(featAbilityText([{ choose: { from: ['str', 'dex'], amount: 1 } }])).toBe(
      'Increase your Strength or Dexterity score by 1, to a maximum of 20.',
    );
    expect(featAbilityText([{ choose: { from: ['int', 'wis', 'cha'] } }], 'pl')).toBe(
      'Zwiększ Inteligencję, Mądrość lub Charyzmę o 1, maksymalnie do 20.',
    );
    expect(featAbilityText([{ choose: { from: ALL }, max: 30 }])).toBe(
      'Increase one ability score of your choice by 1, to a maximum of 30.',
    );
    expect(featAbilityText([{ choose: { from: ALL }, max: 30 }], 'pl')).toBe(
      'Zwiększ jedną wybraną cechę o 1, maksymalnie do 30.',
    );
    expect(featAbilityText([{ choose: { from: ['luck', 'str', 'dex'] } }])).toBe(
      'Increase your luck, Strength, or Dexterity score by 1, to a maximum of 20.',
    );
    expect(featAbilityText([{ choose: { from: ['luck'] } }], 'pl')).toContain('luck');
  });

  it('uses the sentence from the source when there is one', () => {
    const entry = 'Increase the chosen ability score by 1, to a maximum of 20.';
    expect(featAbilityText([{ choose: { from: ALL, entry } }])).toBe(entry);
    expect(featAbilityText([{ choose: { from: ALL, entry } }], 'pl')).toBe(
      'Zwiększ wybraną cechę o 1, maksymalnie do 20.',
    );
    expect(featAbilityText([{ choose: { from: ALL, entry: 'Own.' } }], 'pl')).toBe(
      'Own.',
    );
  });

  it('skips hidden and empty increases', () => {
    expect(featAbilityText(undefined)).toBe('');
    expect(featAbilityText([{ str: 1, hidden: true }, {}, { choose: {} }])).toBe('');
  });
});

describe('species ability text', () => {
  it.each([
    [
      [{ con: 2 }],
      'Your Constitution score increases by 2.',
      'Twoja Kondycja zwiększa się o 2.',
    ],
    [
      [{ dex: 2, int: -2 }],
      'Your Dexterity score increases by 2 and your Intelligence score is reduced by 2.',
      'Twoja Zręczność zwiększa się o 2 i twoja Inteligencja zmniejsza się o 2.',
    ],
    [
      [{ str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 }],
      'Your ability scores each increase by 1.',
      'Wszystkie twoje cechy zwiększają się o 1.',
    ],
    [
      [{ cha: 2, choose: { from: ALL.slice(0, 5), count: 2 } }],
      'Your Charisma score increases by 2 and two other ability scores of your choice increase by 1.',
      'Twoja Charyzma zwiększa się o 2 i dwie inne wybrane cechy zwiększają się o 1.',
    ],
    [
      [{ cha: 2, choose: { from: ALL.slice(0, 5) } }],
      'Your Charisma score increases by 2 and one other ability score of your choice increases by 1.',
      'Twoja Charyzma zwiększa się o 2 i jedna inna wybrana cecha zwiększa się o 1.',
    ],
    [
      [{ choose: { from: ALL, count: 1, amount: 2 } }],
      'One ability score of your choice increases by 2.',
      'Jedna wybrana cecha zwiększa się o 2.',
    ],
    [
      [{ choose: { from: ALL, count: 3 } }],
      'Three different ability scores of your choice increase by 1.',
      'Trzy różne wybrane cechy zwiększają się o 1.',
    ],
    [
      [{ choose: { from: [...ALL, 'luck'], count: 7 } }],
      '7 different ability scores of your choice increase by 1.',
      '7 różne wybrane cechy zwiększają się o 1.',
    ],
    [
      [{ con: 2, choose: { from: ['str', 'luck'] } }],
      'Your Constitution score increases by 2 and your Strength or luck score (your choice) increases by 1.',
      'Twoja Kondycja zwiększa się o 2 i twoja Siła lub luck (do wyboru) zwiększa się o 1.',
    ],
    [
      [{ str: 1, dex: 1, con: 1 }],
      'Your Strength score increases by 1, your Dexterity score increases by 1, and your Constitution score increases by 1.',
      'Twoja Siła zwiększa się o 1, twoja Zręczność zwiększa się o 1 i twoja Kondycja zwiększa się o 1.',
    ],
    [
      [{ str: -1, dex: -1, con: -1, int: -1, wis: -1, cha: -1 }],
      'Your ability scores each are reduced by 1.',
      'Wszystkie twoje cechy zmniejszają się o 1.',
    ],
    [undefined, '', ''],
  ])('writes %j', (ability, english, polish) => {
    expect(speciesAbilityText(ability)).toBe(english);
    expect(speciesAbilityText(ability, 'pl')).toBe(polish);
  });
});

describe('feat entries with an ability increase', () => {
  it('names the section', () => {
    expect(abilityHeading('en')).toBe('Ability Score Increase');
    expect(abilityHeading('pl')).toBe('Zwiększenie Wartości Cech');
    expect(abilityHeading('pl', true)).toBe('Zwiększenie Wartości Cechy');
  });

  it('puts the text first in a list or before the first section', () => {
    expect(withFeatAbility(['Intro'], '')).toEqual(['Intro']);
    expect(
      withFeatAbility(['Intro', { type: 'list', items: ['A'] }, 'End'], 'Up.'),
    ).toEqual(['Intro', { type: 'list', items: ['Up.', 'A'] }, 'End']);
    const section = {
      type: 'entries',
      name: 'Ability Score Increase',
      entries: ['Up.'],
    };
    const trait = { type: 'entries', name: 'Trait', entries: ['A'] };
    expect(withFeatAbility(['Intro', trait], 'Up.')).toEqual(['Intro', section, trait]);
    expect(withFeatAbility(['Intro'], 'Up.')).toEqual(['Intro', section]);
  });
});
