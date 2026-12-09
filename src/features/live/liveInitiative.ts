import { armorClass, effectiveMaxHp, type Character } from '@/features/character/model';
import { EFFECT_NAME_LIMIT, type NewCombatant } from '@/features/initiative/model';
import { useInitiativeStore } from '@/features/initiative/store';

export function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

export function syncLiveCombatants(character: Character): void {
  const store = useInitiativeStore.getState();
  const next = {
    hpCurrent: character.hp.current,
    hpMax: effectiveMaxHp(character.hp),
    ac: armorClass(character),
    conditionIds: character.conditionIds,
    concentration: character.concentration.slice(0, EFFECT_NAME_LIMIT),
  } satisfies Partial<NewCombatant>;
  const patches = Object.fromEntries(
    store.combatants
      .filter(
        (row) =>
          row.characterId === character.id &&
          (row.hpCurrent !== next.hpCurrent ||
            row.hpMax !== next.hpMax ||
            row.ac !== next.ac ||
            (row.concentration ?? '') !== next.concentration ||
            !sameList(row.conditionIds ?? [], next.conditionIds)),
      )
      .map((row) => [row.id, next]),
  );
  if (Object.keys(patches).length) store.updateCombatants(patches);
}
