import type { MonsterEntry, StatBlockSection } from '@/data/compendium/types';
import { ABILITY_KEYS, type AbilityKey } from '@/features/character/model';
import { grantsInitiativeAdvantage, modeShift } from './initiativeRoll';
import {
  INITIATIVE_BONUS_LIMIT,
  LAIR_INITIATIVE,
  SAVE_BONUS_LIMIT,
  USE_LIMIT,
  type InitiativeMode,
  type NewCombatant,
  type SaveBonuses,
} from './model';

export interface MonsterCombat {
  saves: SaveBonuses;
  legendary: number;
  legendaryLair: number;
  resistance: number;
  resistanceLair: number;
  lairActions: boolean;
}

type CombatSource = Partial<
  Pick<
    MonsterEntry,
    | AbilityKey
    | 'saves'
    | '_englishSaves'
    | 'traits'
    | 'legendaryActions'
    | 'legendaryIntro'
    | 'lairActions'
  >
>;

const SAVE_PREFIX: Record<string, AbilityKey> = {
  str: 'str',
  sił: 'str',
  sil: 'str',
  dex: 'dex',
  zrc: 'dex',
  zrę: 'dex',
  zre: 'dex',
  con: 'con',
  kon: 'con',
  int: 'int',
  wis: 'wis',
  mdr: 'wis',
  mąd: 'wis',
  mad: 'wis',
  cha: 'cha',
};

const uses = (value: number) => Math.min(USE_LIMIT, Math.max(0, value));

export function isMonsterCombat(value: unknown): value is MonsterCombat {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const combat = value as Record<string, unknown>;
  const count = (key: string) =>
    Number.isSafeInteger(combat[key]) &&
    (combat[key] as number) >= 0 &&
    (combat[key] as number) <= USE_LIMIT;
  return (
    typeof combat.saves === 'object' &&
    combat.saves !== null &&
    !Array.isArray(combat.saves) &&
    Object.entries(combat.saves).every(
      ([key, bonus]) =>
        ABILITY_KEYS.includes(key as AbilityKey) &&
        Number.isSafeInteger(bonus) &&
        Math.abs(bonus as number) <= SAVE_BONUS_LIMIT,
    ) &&
    ['legendary', 'legendaryLair', 'resistance', 'resistanceLair'].every(count) &&
    typeof combat.lairActions === 'boolean'
  );
}

export function monsterSaves(
  text: string | undefined,
  scores: Partial<Record<AbilityKey, number>>,
): SaveBonuses {
  const saves: SaveBonuses = {};
  for (const key of ABILITY_KEYS) {
    const score = scores[key];
    if (typeof score === 'number' && Number.isFinite(score))
      saves[key] = Math.floor((score - 10) / 2);
  }
  for (const part of (typeof text === 'string' ? text : '').split(',')) {
    const match = /^\s*(\p{L}+)\S*\s*([+-])\s*(\d+)/u.exec(part);
    const key = match ? SAVE_PREFIX[match[1]!.slice(0, 3).toLowerCase()] : undefined;
    const bonus = match ? Number(match[2]! + match[3]!) : 0;
    if (key && Math.abs(bonus) <= SAVE_BONUS_LIMIT) saves[key] = bonus;
  }
  return Object.fromEntries(
    Object.entries(saves).filter(([, bonus]) => Math.abs(bonus) <= SAVE_BONUS_LIMIT),
  );
}

function counts(text: string, pattern: RegExp): [number, number] {
  const match = pattern.exec(text);
  if (!match) return [0, 0];
  const base = uses(Number(match[1]));
  return [base, match[2] ? uses(Number(match[2])) : base];
}

export function monsterCombat(monster: CombatSource): MonsterCombat {
  const hasLegendary =
    Array.isArray(monster.legendaryActions) && monster.legendaryActions.length > 0;
  const [legendary, legendaryLair] = hasLegendary
    ? counts(monster.legendaryIntro ?? '', /(\d+)(?:\s*\((\d+))?/)
    : [0, 0];
  const trait = (monster.traits ?? []).find(
    (section) => /legend/i.test(section?.name ?? '') && /\(\d+\s*\//.test(section.name),
  );
  const [resistance, resistanceLair] = trait
    ? counts(trait.name, /\((\d+)\s*\/[^,)]*(?:,\D*?(\d+)\s*\/)?/)
    : [0, 0];
  return {
    saves: monsterSaves(monster._englishSaves ?? monster.saves, monster),
    legendary: hasLegendary && !legendary ? 3 : legendary,
    legendaryLair: hasLegendary && !legendaryLair ? 3 : legendaryLair,
    resistance,
    resistanceLair,
    lairActions: Array.isArray(monster.lairActions) && monster.lairActions.length > 0,
  };
}

export function withMonsterCombat<T extends NewCombatant>(
  row: T,
  combat: MonsterCombat | undefined,
  inLair: boolean,
): T {
  if (!combat) return row;
  const legendary = inLair ? combat.legendaryLair : combat.legendary;
  const resistance = inLair ? combat.resistanceLair : combat.resistance;
  return {
    ...row,
    ...(Object.keys(combat.saves).length ? { saves: combat.saves } : {}),
    ...(legendary ? { legendary: { max: legendary, used: 0 } } : {}),
    ...(resistance ? { resistance: { max: resistance, used: 0 } } : {}),
  };
}

export function hasLairVariant(combat: MonsterCombat) {
  return (
    combat.lairActions ||
    combat.legendary !== combat.legendaryLair ||
    combat.resistance !== combat.resistanceLair
  );
}

export function lairCombatant(name: string, lairOf?: string): NewCombatant {
  return {
    name,
    initiative: LAIR_INITIATIVE,
    ac: null,
    hpCurrent: null,
    hpMax: null,
    conditions: '',
    isPlayer: false,
    lair: true,
    hidden: true,
    ...(lairOf ? { lairOf } : {}),
  };
}

export function fixedStat(value: string | undefined): number | null {
  const match = /^\s*(\d+)(?:\s*\([^)]*\))?\s*$/.exec(
    typeof value === 'string' ? value : '',
  );
  return match ? Number(match[1]) : null;
}

export function monsterInitiativeBonus(
  value: string | undefined,
  dex: number | undefined,
): number | null {
  const initiative = /^\s*([+-]?\d+)/.exec(typeof value === 'string' ? value : '');
  const bonus = initiative
    ? Number(initiative[1])
    : typeof dex === 'number' && Number.isFinite(dex)
      ? Math.floor((dex - 10) / 2)
      : null;
  return bonus !== null && Math.abs(bonus) <= INITIATIVE_BONUS_LIMIT ? bonus : null;
}

export function monsterInitiativeMode(
  traits: StatBlockSection[] | undefined,
): InitiativeMode {
  return Array.isArray(traits) &&
    traits.some(
      (trait) =>
        Array.isArray(trait?.entries) &&
        trait.entries.some(
          (entry) => typeof entry === 'string' && grantsInitiativeAdvantage(entry),
        ),
    )
    ? 'advantage'
    : 'normal';
}

export function monsterInitiative(value: string | undefined, dex: number | undefined) {
  const initiative = /^\s*([+-]?\d+)(?:\s*\((\d+)\))?/.exec(
    typeof value === 'string' ? value : '',
  );
  if (initiative)
    return initiative[2] ? Number(initiative[2]) : 10 + Number(initiative[1]);
  return typeof dex === 'number' && Number.isFinite(dex)
    ? 10 + Math.floor((dex - 10) / 2)
    : null;
}

export function monsterCombatant(
  monster: Pick<MonsterEntry, 'name' | 'initiative' | 'dex' | 'hp' | 'ac'> &
    CombatSource & { id?: string },
  inLair = false,
): NewCombatant {
  const hp = fixedStat(monster.hp);
  const score = monsterInitiative(monster.initiative, monster.dex);
  const mode = monsterInitiativeMode(monster.traits);
  return withMonsterCombat(
    {
      name: monster.name,
      initiative: score === null ? null : score + modeShift(mode),
      initiativeBonus: monsterInitiativeBonus(monster.initiative, monster.dex),
      initiativeMode: mode,
      ac: fixedStat(monster.ac),
      hpCurrent: hp,
      hpMax: hp,
      conditions: '',
      isPlayer: false,
      ...(monster.id ? { monsterId: monster.id } : {}),
    },
    monsterCombat(monster),
    inLair,
  );
}
