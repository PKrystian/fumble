import { grantsInitiativeAdvantage } from '@/features/initiative/initiativeRoll';
import {
  activeForm,
  LEGACY_SYNC,
  abilityScore,
  combineRolls,
  effectBonus,
  hasMediumStealth,
  wornArmor,
  type AbilityKey,
  type ArmorType,
  type Character,
  type ConditionId,
  type EffectRoll,
  type InventoryItem,
} from './model';

export interface RollKind {
  target: 'save' | 'check' | 'attack' | 'initiative';
  ability?: AbilityKey;
  skill?: string;
  concentration?: boolean;
}

const EXHAUSTION_ROLL = 2;
const EXHAUSTION_SPEED = 5;
const HEAVY_ARMOR_SPEED = 10;

const BAD_ATTACKS: readonly ConditionId[] = [
  'blinded',
  'frightened',
  'poisoned',
  'prone',
  'restrained',
];
const BAD_CHECKS: readonly ConditionId[] = ['frightened', 'poisoned'];
const SLOW_INITIATIVE: readonly ConditionId[] = [
  'incapacitated',
  'paralyzed',
  'petrified',
  'stunned',
  'unconscious',
];
const NO_SPEED: readonly ConditionId[] = [
  'grappled',
  'paralyzed',
  'petrified',
  'restrained',
  'unconscious',
];
const FAILED_SAVES: readonly ConditionId[] = [
  'paralyzed',
  'petrified',
  'stunned',
  'unconscious',
];

const ARMOR_WORDS: Record<ArmorType, RegExp> = {
  light: /light|lekk/i,
  medium: /medium|\u015bredni/i,
  heavy: /heavy|ci\u0119\u017ck/i,
  shield: /shield|tarcz/i,
};
const ANY_ARMOR = /\b(?:all|any)\b|wszystk|ka\u017cd/i;

const STEADY_FEATS = new Set(['war-caster', 'war-caster-phb']);
const STEADY_FEATURES = new Set(['eldritch-mind', 'eldritch-mind-tce']);

export function keepsConcentration(character: Character): boolean {
  return character.features.some(
    (feature) =>
      STEADY_FEATS.has(feature.featId ?? '') ||
      STEADY_FEATURES.has(feature.optionalFeatureId ?? ''),
  );
}

const has = (character: Character, ids: readonly ConditionId[]) =>
  character.conditionIds.some((id) => ids.includes(id));

const isOld = (character: Character) => character.edition === '2014';

function armorTraining(character: Character): string | null {
  const { syncSignature } = character;
  const known =
    character.armorProficiencies.trim() !== '' ||
    (character.className !== '' &&
      character.autoSyncFeatures &&
      syncSignature !== '' &&
      syncSignature !== LEGACY_SYNC);
  return known && !ANY_ARMOR.test(character.armorProficiencies)
    ? character.armorProficiencies
    : null;
}

export function untrainedArmor(character: Character): string[] {
  const training = armorTraining(character);
  if (training === null) return [];
  return character.inventory.flatMap((item) =>
    item.equipped && item.armorType && !ARMOR_WORDS[item.armorType].test(training)
      ? [item.name]
      : [],
  );
}

export function addedItem(character: Character, item: InventoryItem): InventoryItem {
  const { armorType } = item;
  if (!armorType || !item.equipped) return item;
  const training = armorTraining(character);
  const taken = character.inventory.some(
    (worn) =>
      worn.equipped &&
      worn.armorType &&
      (worn.armorType === 'shield') === (armorType === 'shield'),
  );
  return taken || (training !== null && !ARMOR_WORDS[armorType].test(training))
    ? { ...item, equipped: false }
    : item;
}

export function wearItem(
  inventory: readonly InventoryItem[],
  id: string,
): InventoryItem[] {
  const worn = inventory.find((item) => item.id === id);
  if (!worn?.armorType) return [...inventory];
  const shield = worn.armorType === 'shield';
  return inventory.map((item) =>
    item.id !== id &&
    item.equipped &&
    item.armorType &&
    (item.armorType === 'shield') === shield
      ? { ...item, equipped: false }
      : item,
  );
}

export function heavyArmorPenalty(character: Character): number {
  const armor = wornArmor(character);
  return armor?.strength &&
    abilityScore(character, 'str') < armor.strength &&
    !character.features.some((feature) => feature.grants?.sturdy)
    ? HEAVY_ARMOR_SPEED
    : 0;
}

export function noisyArmor(character: Character): string | null {
  const armor = wornArmor(character);
  if (!armor?.stealth) return null;
  return armor.armorType === 'medium' && hasMediumStealth(character) ? null : armor.name;
}

export function d20Penalty(character: Character): number {
  return isOld(character) ? 0 : character.exhaustion * EXHAUSTION_ROLL;
}

export function situationRoll(character: Character, kind: RollKind): EffectRoll {
  const { target, ability, skill } = kind;
  const check = target === 'check' || target === 'initiative';
  const old = isOld(character);
  const bad =
    (target === 'attack' && has(character, BAD_ATTACKS)) ||
    (check && has(character, BAD_CHECKS)) ||
    (target === 'save' && ability === 'dex' && has(character, ['restrained'])) ||
    (target === 'initiative' && !old && has(character, SLOW_INITIATIVE)) ||
    (old && character.exhaustion >= (check ? 1 : 3)) ||
    (skill === 'stealth' && noisyArmor(character) !== null) ||
    ((ability === 'str' || ability === 'dex' || target === 'initiative') &&
      untrainedArmor(character).length > 0);
  const good =
    (kind.concentration && keepsConcentration(character)) ||
    (has(character, ['invisible']) &&
      (target === 'attack' || (target === 'initiative' && !old))) ||
    (target === 'initiative' &&
      character.features.some((feature) => grantsInitiativeAdvantage(feature.notes)));
  return combineRolls(bad ? 'disadvantage' : 'normal', good ? 'advantage' : 'normal');
}

export function walkingSpeed(character: Character): number {
  const formSpeed = /\d+/.exec(activeForm(character)?.speed ?? '');
  const speed = formSpeed
    ? Number(formSpeed[0]) + effectBonus(character, 'speed')
    : character.speed.walk +
      effectBonus(character, 'speed') -
      heavyArmorPenalty(character);
  const { exhaustion } = character;
  const old = isOld(character);
  if (has(character, NO_SPEED) || (old && has(character, ['stunned']))) return 0;
  if (old && exhaustion >= 5) return 0;
  if (old && exhaustion >= 2) return Math.max(0, Math.floor(speed / 2));
  return Math.max(0, speed - (old ? 0 : exhaustion * EXHAUSTION_SPEED));
}

export type SituationNote =
  | { key: 'untrained'; name: string }
  | { key: 'noisy'; name: string }
  | { key: 'tooHeavy'; name: string; count: number; feet: number }
  | { key: 'failedSaves' }
  | { key: 'badAttacks' }
  | { key: 'badChecks' }
  | { key: 'badDexSaves' }
  | { key: 'noSpeed' }
  | { key: 'penalty'; count: number };

export function situationNotes(character: Character): SituationNote[] {
  const untrained = untrainedArmor(character);
  const noisy = noisyArmor(character);
  const slow = heavyArmorPenalty(character);
  const armor = wornArmor(character);
  const attack = situationRoll({ ...character, inventory: [] }, { target: 'attack' });
  const check = situationRoll({ ...character, inventory: [] }, { target: 'check' });
  const penalty = d20Penalty(character);
  return [
    ...untrained.map((name) => ({ key: 'untrained' as const, name })),
    ...(noisy ? [{ key: 'noisy' as const, name: noisy }] : []),
    ...(slow && armor
      ? [
          {
            key: 'tooHeavy' as const,
            name: armor.name,
            count: armor.strength!,
            feet: slow,
          },
        ]
      : []),
    ...(penalty ? [{ key: 'penalty' as const, count: penalty }] : []),
    ...(attack === 'disadvantage' ? [{ key: 'badAttacks' as const }] : []),
    ...(check === 'disadvantage' ? [{ key: 'badChecks' as const }] : []),
    ...(has(character, ['restrained']) ? [{ key: 'badDexSaves' as const }] : []),
    ...(has(character, FAILED_SAVES) ? [{ key: 'failedSaves' as const }] : []),
    ...(walkingSpeed(character) === 0 && character.speed.walk > 0
      ? [{ key: 'noSpeed' as const }]
      : []),
  ];
}
