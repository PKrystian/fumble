import { diceText, plainDice } from '@/features/dice/diceText';
import {
  armorClass,
  characterModifier,
  classLevel,
  EFFECT_BONUS_MAX,
  EFFECT_DICE_PATTERN,
  EFFECT_NAME_MAX,
  formatModifier,
  uid,
  type ActiveEffect,
  type Character,
  type EffectModifier,
  type EffectTarget,
} from './model';

type Translate = (key: string, vars?: Record<string, string | number>) => string;

export const SCOPED_TARGETS: readonly EffectTarget[] = [
  'attack',
  'damage',
  'save',
  'check',
];
export const DICE_TARGETS: readonly EffectTarget[] = [
  'attack',
  'damage',
  'save',
  'check',
  'initiative',
];
export const ROLL_TARGETS: readonly EffectTarget[] = [
  'attack',
  'save',
  'check',
  'initiative',
];

export function modifier(
  target: EffectTarget,
  patch: Partial<Omit<EffectModifier, 'target'>> = {},
): EffectModifier {
  return { target, scope: 'all', bonus: 0, dice: '', roll: 'normal', ...patch };
}

export function rageDamage(level: number): number {
  return level >= 16 ? 4 : level >= 9 ? 3 : 2;
}

const BARBARIAN = /^barba/i;

export function barbarianLevel(character: Character): number {
  if (BARBARIAN.test(character.className)) return classLevel(character);
  const other = character.multiclass.find((entry) => BARBARIAN.test(entry.className));
  return other ? other.level : classLevel(character);
}

function mageArmorBonus(character: Character): number {
  const bare = armorClass({
    ...character,
    acOverride: null,
    activeForm: null,
    effects: [],
    inventory: [],
  });
  return Math.max(0, 13 + characterModifier(character, 'dex') - bare);
}

export const EFFECT_PRESETS = [
  {
    id: 'rage',
    concentration: false,
    modifiers: (character: Character) => [
      modifier('damage', { scope: 'str', bonus: rageDamage(barbarianLevel(character)) }),
      modifier('check', { scope: 'str', roll: 'advantage' }),
      modifier('save', { scope: 'str', roll: 'advantage' }),
    ],
  },
  {
    id: 'recklessAttack',
    concentration: false,
    modifiers: () => [modifier('attack', { scope: 'str', roll: 'advantage' })],
  },
  {
    id: 'bless',
    concentration: true,
    modifiers: () => [
      modifier('attack', { dice: '1d4' }),
      modifier('save', { dice: '1d4' }),
    ],
  },
  {
    id: 'bane',
    concentration: true,
    modifiers: () => [
      modifier('attack', { dice: '-1d4' }),
      modifier('save', { dice: '-1d4' }),
    ],
  },
  {
    id: 'guidance',
    concentration: true,
    modifiers: () => [modifier('check', { dice: '1d4' })],
  },
  {
    id: 'shieldOfFaith',
    concentration: true,
    modifiers: () => [modifier('ac', { bonus: 2 })],
  },
  {
    id: 'mageArmor',
    concentration: false,
    modifiers: (character: Character) => [
      modifier('ac', { bonus: mageArmorBonus(character), unarmored: true }),
    ],
  },
  { id: 'shield', concentration: false, modifiers: () => [modifier('ac', { bonus: 5 })] },
  {
    id: 'haste',
    concentration: true,
    modifiers: (character: Character) => [
      modifier('ac', { bonus: 2 }),
      modifier('save', { scope: 'dex', roll: 'advantage' }),
      modifier('speed', { bonus: Math.min(EFFECT_BONUS_MAX, character.speed.walk) }),
    ],
  },
  {
    id: 'huntersMark',
    concentration: true,
    modifiers: () => [modifier('damage', { dice: '1d6' })],
  },
  {
    id: 'hex',
    concentration: true,
    modifiers: () => [modifier('damage', { dice: '1d6' })],
  },
  {
    id: 'divineFavor',
    concentration: false,
    modifiers: () => [modifier('damage', { dice: '1d4' })],
  },
  {
    id: 'longstrider',
    concentration: false,
    modifiers: () => [modifier('speed', { bonus: 10 })],
  },
] as const;

export type EffectPresetId = (typeof EFFECT_PRESETS)[number]['id'];

const PRESET_SPELLS: Partial<Record<EffectPresetId, string>> = {
  bless: 'bless',
  bane: 'bane',
  guidance: 'guidance',
  shieldOfFaith: 'shield-of-faith',
  haste: 'haste',
  huntersMark: 'hunter-s-mark',
  hex: 'hex',
};

export function presetConcentrates(id: EffectPresetId): boolean {
  return EFFECT_PRESETS.find((entry) => entry.id === id)!.concentration;
}

export function castsPreset(character: Character, id: EffectPresetId): boolean {
  const spell = PRESET_SPELLS[id];
  return character.spells.some(
    ({ spellId }) => spell !== undefined && spellId?.replace(/-phb$/, '') === spell,
  );
}

export function presetEffect(
  id: EffectPresetId,
  character: Character,
  name: string,
  castByOther = false,
): ActiveEffect {
  const preset = EFFECT_PRESETS.find((entry) => entry.id === id)!;
  return {
    id: uid(),
    name,
    active: true,
    concentration: preset.concentration && !castByOther,
    modifiers: [...preset.modifiers(character)],
  };
}

export function setEffectActive(
  character: Character,
  id: string,
  active: boolean,
): Partial<Character> {
  const effect = character.effects.find((entry) => entry.id === id);
  if (!effect) return {};
  const effects = character.effects.map((entry) =>
    entry.id === id ? { ...entry, active } : entry,
  );
  if (!effect.concentration) return { effects };
  if (active) return { effects, concentration: effect.name.trim() };
  return character.concentration.trim() === effect.name.trim()
    ? { effects, concentration: '' }
    : { effects };
}

export function removeEffect(character: Character, id: string): Partial<Character> {
  return {
    ...setEffectActive(character, id, false),
    effects: character.effects.filter((entry) => entry.id !== id),
  };
}

export function saveEffect(
  character: Character,
  effect: ActiveEffect,
): Partial<Character> {
  const exists = character.effects.some((entry) => entry.id === effect.id);
  const next = {
    ...character,
    effects: exists
      ? character.effects.map((entry) => (entry.id === effect.id ? effect : entry))
      : [...character.effects, effect],
  };
  return setEffectActive(next, effect.id, effect.active);
}

export function cleanEffect(effect: ActiveEffect): ActiveEffect | null {
  const name = effect.name.trim();
  if (!name || name.length > EFFECT_NAME_MAX) return null;
  const modifiers: EffectModifier[] = [];
  for (const entry of effect.modifiers) {
    const dice = DICE_TARGETS.includes(entry.target)
      ? plainDice(entry.dice.toLowerCase())
      : '';
    if (
      (dice && !EFFECT_DICE_PATTERN.test(dice)) ||
      !Number.isSafeInteger(entry.bonus) ||
      Math.abs(entry.bonus) > EFFECT_BONUS_MAX
    )
      return null;
    const clean: EffectModifier = {
      target: entry.target,
      scope: SCOPED_TARGETS.includes(entry.target) ? entry.scope : 'all',
      bonus: entry.bonus,
      dice,
      roll: ROLL_TARGETS.includes(entry.target) ? entry.roll : 'normal',
      ...(entry.unarmored && entry.target === 'ac' ? { unarmored: true } : {}),
    };
    if (clean.bonus || clean.dice || clean.roll !== 'normal') modifiers.push(clean);
  }
  return modifiers.length ? { ...effect, name, modifiers } : null;
}

export function describeModifier(
  entry: EffectModifier,
  t: Translate,
  locale: string,
): string {
  const dice = diceText(entry.dice, locale);
  const target = t(`character.effects.targets.${entry.target}`);
  const scope =
    entry.scope === 'all' ? '' : ` (${t(`character.sheet.abilityAbbr.${entry.scope}`)})`;
  const parts = [
    entry.bonus ? formatModifier(entry.bonus) : '',
    dice && (dice.startsWith('-') ? dice : `+${dice}`),
    entry.roll !== 'normal' ? t(`character.effects.rolls.${entry.roll}`) : '',
    entry.unarmored ? t('character.effects.unarmored') : '',
  ].filter(Boolean);
  return `${target}${scope} ${parts.join(' ')}`;
}

export function describeEffect(
  effect: ActiveEffect,
  t: Translate,
  locale: string,
): string {
  return effect.modifiers.map((entry) => describeModifier(entry, t, locale)).join(', ');
}
