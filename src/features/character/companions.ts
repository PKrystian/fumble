import type { CompendiumEntryBase, MonsterEntry } from '@/data/compendium/types';
import {
  armorClass,
  fixedStat,
  monsterInitiativeBonus,
} from '@/features/initiative/monsterCombatant';
import {
  FORM_ABILITIES,
  uid,
  type Companion,
  type CompanionKind,
  type FormAbilities,
} from './model';

export function companionFromMonster(
  entry: CompendiumEntryBase,
  kind: CompanionKind,
): Companion {
  const monster = entry as Partial<MonsterEntry>;
  const hp = fixedStat(monster.hp) ?? 0;
  const abilities: FormAbilities = Object.fromEntries(
    FORM_ABILITIES.filter((key) => typeof monster[key] === 'number').map((key) => [
      key,
      monster[key],
    ]),
  );
  return {
    id: uid(),
    name: entry.name,
    kind,
    monsterId: entry.id,
    ac: armorClass(monster.ac),
    hpCurrent: hp,
    hpMax: hp,
    speed: monster.speed ?? '',
    initiativeBonus: monsterInitiativeBonus(monster.initiative, monster.dex),
    notes: '',
    ...(kind === 'form' && Object.keys(abilities).length ? { abilities } : {}),
  };
}
