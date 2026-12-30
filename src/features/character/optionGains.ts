import { ANY_LIST } from '@/features/creator/grants';
import type { KnownSpell, Character, FeatureItem } from './model';
import type { GainStep } from './trainingRules';

const AT_WILL: Readonly<Record<string, string>> = {
  'armor-of-shadows': 'mage-armor',
  'armor-of-shadows-phb': 'mage-armor-phb',
  'ascendant-step': 'levitate',
  'ascendant-step-phb': 'levitate-phb',
  'beast-speech': 'speak-with-animals-phb',
  'eldritch-sight': 'detect-magic-phb',
  'fiendish-vigor': 'false-life',
  'fiendish-vigor-phb': 'false-life-phb',
  'mask-of-many-faces': 'disguise-self',
  'mask-of-many-faces-phb': 'disguise-self-phb',
  'master-of-myriad-forms': 'alter-self',
  'master-of-myriad-forms-phb': 'alter-self-phb',
  'misty-visions': 'silent-image',
  'misty-visions-phb': 'silent-image-phb',
  'one-with-shadows': 'invisibility',
  'otherworldly-leap': 'jump',
  'otherworldly-leap-phb': 'jump-phb',
  'pact-of-the-chain': 'find-familiar',
  'shroud-of-shadow': 'invisibility-phb',
  'visions-of-distant-realms': 'arcane-eye',
  'visions-of-distant-realms-phb': 'arcane-eye-phb',
  'whispers-of-the-grave': 'speak-with-dead',
  'whispers-of-the-grave-phb': 'speak-with-dead-phb',
};

export const OPTION_SPELL_LIMITS: Readonly<Record<string, string>> = {
  'gift-of-the-depths': 'water-breathing',
  'gift-of-the-depths-xge': 'water-breathing-phb',
  'trickster-s-escape': 'freedom-of-movement-phb',
};

export const TOME = 'pact-of-the-tome';

const CHOICES: Readonly<Record<string, readonly GainStep[]>> = {
  'lessons-of-the-first-ones': [{ originFeat: true }],
  [TOME]: [
    {
      spellChoices: [
        { count: 3, lists: [ANY_LIST], levels: [0] },
        { count: 2, lists: [ANY_LIST], levels: [1], ritual: true },
      ],
    },
  ],
};

export function optionGains(id: string): readonly GainStep[] {
  const spell = AT_WILL[id] ?? OPTION_SPELL_LIMITS[id];
  return CHOICES[id] ?? (spell ? [{ spells: [spell] }] : []);
}

export function castsAtWill(
  character: Pick<Character, 'features'>,
  spell: Pick<KnownSpell, 'spellId'>,
): boolean {
  return character.features.some(
    ({ optionalFeatureId }) =>
      optionalFeatureId !== undefined && AT_WILL[optionalFeatureId] === spell.spellId,
  );
}

export function withoutOption(
  character: Character,
  feature: FeatureItem,
): Pick<Character, 'features' | 'spells'> {
  return {
    features: character.features.filter(
      (item) => item !== feature && (item.auto || item.source !== feature.name),
    ),
    spells: character.spells.filter(
      (spell) => !spell.extra || spell.source !== feature.name,
    ),
  };
}
