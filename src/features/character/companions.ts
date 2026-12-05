import type { CompendiumEntryBase, MonsterEntry } from '@/data/compendium/types';
import {
  fixedStat,
  monsterInitiativeBonus,
} from '@/features/initiative/monsterCombatant';
import { uid, type Companion, type CompanionKind } from './model';

export function companionFromMonster(
  entry: CompendiumEntryBase,
  kind: CompanionKind,
): Companion {
  const monster = entry as Partial<MonsterEntry>;
  const hp = fixedStat(monster.hp) ?? 0;
  return {
    id: uid(),
    name: entry.name,
    kind,
    monsterId: entry.id,
    ac: fixedStat(monster.ac),
    hpCurrent: hp,
    hpMax: hp,
    speed: monster.speed ?? '',
    initiativeBonus: monsterInitiativeBonus(monster.initiative, monster.dex),
    notes: '',
  };
}
