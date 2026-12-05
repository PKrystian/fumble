import { abilityMod, type MonsterDraft } from './model';
import { crRow } from './cr';

export const DAMAGE_TYPES = [
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder',
] as const;
export type DamageType = (typeof DAMAGE_TYPES)[number];

export const DICE = [4, 6, 8, 10, 12] as const;

export interface AttackInput {
  name: string;
  ranged: boolean;
  ability: 'str' | 'dex';
  distance: number;
  count: number;
  die: number;
  type: DamageType;
}

export function attackNumbers(draft: MonsterDraft, input: AttackInput) {
  const mod = abilityMod(draft.abilities[input.ability]);
  const bonus = mod + crRow(draft.cr).pb;
  const average = Math.max(1, Math.floor((input.count * (input.die + 1)) / 2) + mod);
  const dice =
    mod === 0
      ? `${input.count}d${input.die}`
      : `${input.count}d${input.die} ${mod > 0 ? '+' : '-'} ${Math.abs(mod)}`;
  return { bonus, average, dice };
}
