import { rollExpression, type Rng } from '@/features/dice/engine';
import type { Combatant, InitiativeMode } from './model';

export interface InitiativeRoll {
  dice: number[];
  kept: number;
  bonus: number;
  total: number;
  mode: InitiativeMode;
}

export function rollInitiative(
  bonus: number,
  mode: InitiativeMode,
  rng?: Rng,
): InitiativeRoll {
  const group = rollExpression('1d20', mode, rng)!.groups[0]!;
  const kept = group.kept[0]!;
  return { dice: group.rolls, kept, bonus, total: kept + bonus, mode };
}

export function modeShift(mode: InitiativeMode) {
  return mode === 'advantage' ? 5 : mode === 'disadvantage' ? -5 : 0;
}

export function combatantMode(row: Pick<Combatant, 'initiativeMode'>): InitiativeMode {
  return row.initiativeMode ?? 'normal';
}

export function signed(value: number) {
  return value >= 0 ? '+' + value : String(value);
}

const CONDITIONAL =
  /\b(?:if|while|when|unless|as long as|jeśli|jeżeli|gdy|kiedy|dopóki|o ile|podczas)\b/i;
const ADVANTAGE = [
  /\b(?:has|you have) advantage on (?:its |your |their )?initiative (?:rolls?|checks?)\b/i,
  /(?:^|\s)(?:ma|masz) przewagę (?:na|w|przy) \S+(?: na)? inicjatyw/i,
];

export function grantsInitiativeAdvantage(text: string) {
  return text.split(/(?<=[.!?])\s+(?=[\p{Lu}{])/u).some((sentence) =>
    ADVANTAGE.some((pattern) => {
      const match = pattern.exec(sentence);
      return match !== null && !CONDITIONAL.test(sentence.slice(0, match.index));
    }),
  );
}

export function rollText(
  roll: InitiativeRoll,
  t: (key: string, values?: Record<string, string | number>) => string,
) {
  return t(roll.mode === 'normal' ? 'initiative.rolled' : 'initiative.rolledMode', {
    score: roll.total,
    dice: roll.dice.join(', '),
    kept: roll.kept,
    bonus: signed(roll.bonus),
    mode: t('initiative.modes.' + roll.mode),
  });
}

export function characterInitiativeMode(character: {
  conditionIds: readonly string[];
  features: readonly { name: string; notes: string }[];
}): InitiativeMode {
  return character.conditionIds.includes('invisible') ||
    character.features.some((feature) => grantsInitiativeAdvantage(feature.notes))
    ? 'advantage'
    : 'normal';
}
