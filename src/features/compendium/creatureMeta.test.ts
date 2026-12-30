import { describe, expect, it } from 'vitest';
import {
  agreeSize,
  initiativeText,
  monsterKind,
  readSwarm,
  swarmType,
} from './creatureMeta';

describe('agreeSize', () => {
  it('keeps size without a creature type or known gender', () => {
    expect(agreeSize('Duży', undefined)).toBe('Duży');
    expect(agreeSize('Duży', 'Smok')).toBe('Duży');
  });

  it('agrees known forms and preserves unknown words', () => {
    expect(agreeSize('Malutki lub Wielki', 'Bestia (zmiennokształtny)')).toBe(
      'Malutka lub Wielka',
    );
    expect(agreeSize('Średni', 'Monstrum')).toBe('Średnie');
  });

  it('says what a swarm is made of', () => {
    const swarm = { size: 'Medium', creatureType: 'Beast', swarmSize: 'Tiny' };
    expect(monsterKind(swarm, 'en')).toEqual({
      size: 'Medium',
      type: 'Swarm of Tiny Beasts',
    });
    expect(monsterKind(swarm, 'pl')).toEqual({
      size: 'Średni',
      type: 'Rój Malutkich Bestii',
    });
    expect(swarmType('Czart (Diabeł)', 'Średni', 'pl')).toBe(
      'Rój Średnich Czartów (Diabeł)',
    );
    expect(swarmType('Wisp', 'Tiny', 'en')).toBe('Wisp');
    expect(swarmType('Bestia', 'Odd', 'pl')).toBe('Rój Odd Bestii');
    expect(monsterKind({ size: '', creatureType: 'Beast' }, 'pl')).toEqual({
      size: '',
      type: 'Bestia',
    });
  });

  it('reads a swarm back', () => {
    expect(readSwarm('Swarm of Small Fiends (Demon)')).toEqual({
      type: 'fiend',
      size: 'Small',
    });
    expect(readSwarm('rój malutkich nieumarłych')).toEqual({
      type: 'undead',
      size: 'Tiny',
    });
    expect(readSwarm('Swarm of angry wisps')).toBeNull();
    expect(readSwarm('Beast')).toBeNull();
  });

  it('names advantage on initiative in the language of the page', () => {
    expect(initiativeText('+2 (17), Advantage', 'pl')).toBe('+2 (17), przewaga');
    expect(initiativeText('+2 (7), Disadvantage', 'pl')).toBe('+2 (7), utrudnienie');
    expect(initiativeText('+2 (17), Advantage', 'en')).toBe('+2 (17), Advantage');
    expect(initiativeText('+2 (12)', 'pl')).toBe('+2 (12)');
  });
});
