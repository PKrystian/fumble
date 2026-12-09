import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import {
  CHARACTER_ID_LIMIT,
  EFFECT_NAME_LIMIT,
  INITIATIVE_VERSION,
  readInitiative,
} from '@/features/initiative/model';
import { useInitiativeStore } from '@/features/initiative/store';
import { syncLiveCombatants } from './liveInitiative';

const hero = {
  ...createCharacter('Ayla'),
  id: 'hero',
  hp: { current: 9, max: 12, temp: 0 },
};

function row(patch: object = {}) {
  return {
    id: 'row',
    name: 'Ayla',
    initiative: 12,
    ac: 10,
    hpCurrent: 9,
    hpMax: 12,
    conditions: '',
    isPlayer: true,
    characterId: 'hero',
    ...patch,
  };
}

describe('live initiative sync', () => {
  beforeEach(() => {
    useInitiativeStore.setState({ combatants: [], round: 0, turnId: null });
  });

  it('updates linked rows only when something changed', () => {
    const update = vi.spyOn(useInitiativeStore.getState(), 'updateCombatants');
    useInitiativeStore.setState({
      combatants: [row(), row({ id: 'other', characterId: 'someone' })],
    });
    syncLiveCombatants(hero);
    expect(update).not.toHaveBeenCalled();
    update.mockRestore();

    syncLiveCombatants({
      ...hero,
      hp: { ...hero.hp, current: 4 },
      conditionIds: ['prone'],
      concentration: 'x'.repeat(EFFECT_NAME_LIMIT + 5),
    });
    const [linked, other] = useInitiativeStore.getState().combatants;
    expect(linked).toMatchObject({
      hpCurrent: 4,
      hpMax: 12,
      conditionIds: ['prone'],
      concentration: 'x'.repeat(EFFECT_NAME_LIMIT),
    });
    expect(other).toMatchObject({ hpCurrent: 9 });
  });

  it.each([
    [{ hpMax: 20 }],
    [{ ac: 15 }],
    [{ concentration: 'Bless' }],
    [{ conditionIds: ['prone'] }],
  ])('notices a difference in %o', (patch) => {
    useInitiativeStore.setState({ combatants: [row(patch)] });
    syncLiveCombatants(hero);
    expect(useInitiativeStore.getState().combatants[0]).toMatchObject({
      hpMax: 12,
      ac: 10,
    });
    expect(useInitiativeStore.getState().combatants[0]!.concentration).toBeUndefined();
    expect(useInitiativeStore.getState().combatants[0]!.conditionIds).toBeUndefined();
  });

  it('compares conditions one by one', () => {
    useInitiativeStore.setState({ combatants: [row({ conditionIds: ['blinded'] })] });
    syncLiveCombatants({ ...hero, conditionIds: ['blinded'] });
    syncLiveCombatants({ ...hero, conditionIds: ['prone'] });
    expect(useInitiativeStore.getState().combatants[0]!.conditionIds).toEqual(['prone']);
  });

  it('keeps a valid character link in stored initiative', () => {
    const stored = (characterId: unknown) =>
      readInitiative({
        version: INITIATIVE_VERSION,
        state: { combatants: [row({ characterId })], round: 0, turnId: null },
      });
    expect(stored('hero')?.combatants[0]?.characterId).toBe('hero');
    expect(stored(undefined)?.combatants[0]).not.toHaveProperty('characterId');
    expect(stored(5)).toBeNull();
    expect(stored('x'.repeat(CHARACTER_ID_LIMIT + 1))).toBeNull();
  });
});
