import type { SpeciesEntry } from '@/data/compendium/types';
import { OPTION_SPELL_LIMITS } from './optionGains';
import { traitLabel, type ClassResource } from './classResources';
import {
  abilityModifier,
  type AbilityKey,
  type FeatureItem,
  type KnownSpell,
  type ResourceReset,
} from './model';

type Uses = 'proficiency' | 'constitution' | number;
type SpeciesLimit = readonly [
  trait: string,
  uses: Uses,
  reset: ResourceReset,
  species: string,
  level?: number,
];

const PB = 'proficiency';

export const SPECIES_LIMITS: readonly SpeciesLimit[] = [
  ['Acid Spit', 'constitution', 'long', 'simic-hybrid'],
  ['Adrenaline Rush', PB, 'short', 'orc'],
  ['Adrenaline Rush', PB, 'long', 'orc-mpmm'],
  ['Astral Spark', PB, 'long', 'giff'],
  ['Blessing of the Raven Queen', 1, 'long', 'elf-shadar-kai'],
  ['Blessing of the Raven Queen', PB, 'long', 'shadar-kai'],
  [
    'Breath Weapon',
    PB,
    'long',
    'dragonborn dragonborn-chromatic dragonborn-gem dragonborn-metallic',
  ],
  [
    'Breath Weapon',
    1,
    'short',
    'dragonborn-phb dragonborn-draconblood dragonborn-ravenite',
  ],
  ['Built for Success', PB, 'long', 'autognome'],
  ['Celestial Revelation', 1, 'long', 'aasimar aasimar-mpmm', 3],
  ['Chromatic Warding', 1, 'long', 'dragonborn-chromatic', 5],
  ['Daunting Roar', 1, 'short', 'leonin'],
  ['Draconic Cry', PB, 'long', 'kobold'],
  ['Draconic Flight', 1, 'long', 'dragonborn', 5],
  ['Eerie Token', 1, 'long', 'hexblood-vrgr'],
  ['Fearless', 1, 'long', 'kender'],
  ['Fey Gift', PB, 'long', 'hobgoblin'],
  ['Fey Step', 1, 'short', 'elf-eladrin'],
  ['Fey Step', PB, 'long', 'eladrin'],
  ['Forceful Presence', 1, 'short', 'dragonborn-draconblood'],
  ['Fortune from the Many', PB, 'long', 'hobgoblin'],
  ['Fury of the Small', 1, 'short', 'goblin-erlw goblin-ggr goblin-vgm'],
  ['Fury of the Small', PB, 'long', 'boggart goblin'],
  ['Gem Flight', 1, 'long', 'dragonborn-gem', 5],
  ['Giant Ancestry', PB, 'long', 'goliath'],
  ['Grovel, Cower, and Beg', 1, 'short', 'kobold-vgm'],
  ['Hadozee Dodge', PB, 'long', 'hadozee'],
  [
    'Healing Hands',
    1,
    'long',
    'aasimar aasimar-mpmm aasimar-vgm aasimar-fallen aasimar-protector aasimar-scourge',
  ],
  ['Hidden Step', 1, 'short', 'firbolg-vgm'],
  ['Hidden Step', PB, 'long', 'firbolg'],
  ['Howl', PB, 'long', 'lupin'],
  ['Hungry Jaws', 1, 'short', 'lizardfolk-vgm'],
  ['Hungry Jaws', PB, 'long', 'lizardfolk'],
  ['Kenku Recall', PB, 'long', 'kenku'],
  ['Knowledge from a Past Life', PB, 'long', 'reborn reborn-vrgr'],
  ['Large Form', 1, 'long', 'goliath', 5],
  ['Metallic Breath Weapon', 1, 'long', 'dragonborn-metallic', 5],
  ['Necrotic Shroud', 1, 'long', 'aasimar-fallen', 3],
  ['Rabbit Hop', PB, 'long', 'harengon harengon-wbtw'],
  ['Radiant Consumption', 1, 'long', 'aasimar-scourge', 3],
  ['Radiant Soul', 1, 'long', 'aasimar-protector', 3],
  ['Relentless Endurance', 1, 'long', 'orc orc-mpmm half-orc orc-ixalan'],
  ['Relentless Endurance', 1, 'long', 'minotaur-amonkhet'],
  ['Remote Viewing', 1, 'long', 'hexblood'],
  ['Saving Face', 1, 'short', 'hobgoblin-erlw hobgoblin-vgm'],
  [
    'Shifting',
    1,
    'short',
    'shifter-erlw shifter-beasthide shifter-longtooth shifter-swiftstride shifter-wildhunt',
  ],
  ['Shifting', PB, 'long', 'shifter shifter-mpmm'],
  ['Starlight Step', PB, 'long', 'astral-elf'],
  ["Stone's Endurance", 1, 'short', 'goliath-vgm'],
  ["Stone's Endurance", PB, 'long', 'goliath-mpmm'],
  ['Stonecunning', PB, 'long', 'dwarf'],
  ['Svirfneblin Camouflage', PB, 'long', 'deep-gnome'],
  ['Taunt', PB, 'long', 'kender'],
  ['Vampiric Bite', PB, 'long', 'dhampir dhampir-vrgr'],
  ['Vengeful Assault', 1, 'short', 'dragonborn-ravenite'],
  ['Vigilant Guardian', 1, 'long', 'human-mark-of-sentinel'],
];

type FeatLimit = readonly [uses: Uses, reset: ResourceReset, feats: string];

export const FEAT_LIMITS: readonly FeatLimit[] = [
  [
    PB,
    'long',
    'adept-of-the-red-robes agent-of-order baleful-scion bloodlust ember-of-the-fire-giant fairy-trickster fury-of-the-frost-giant gathered-whispers gift-of-the-chromatic-dragon gift-of-the-gem-dragon gift-of-the-metallic-dragon greater-aberrant-mark greater-mark-of-handling greater-mark-of-warding guile-of-the-cloud-giant keenness-of-the-stone-giant knight-of-the-crown knight-of-the-rose knight-of-the-sword living-shadow lucky mark-of-sentinel mist-walker mythal-touched purple-dragon-commandant righteous-heritor sharp-eye soul-of-the-storm-giant spellfire-spark squire-of-solamnia strike-of-the-giants symbiotic-being vampire-s-plaything',
  ],
  [PB, 'short', 'tireless-reveler'],
  [3, 'long', 'lucky-phb'],
  [2, 'long', 'fey-touched fey-touched-xphb shadow-touched shadow-touched-xphb'],
  [
    1,
    'long',
    'magic-initiate magic-initiate-phb aberrant-dragonmark boon-of-exquisite-radiance boon-of-fluid-forms boon-of-misty-escape boon-of-recovery genie-magic lordly-resolve planar-wanderer purple-dragon-rook strixhaven-mascot survivor',
  ],
  [
    1,
    'short',
    'boon-of-terror boon-of-the-soul-drinker cult-of-the-dragon-initiate delicious-pain fade-away love-bites mage-slayer orcish-fury putrefy rebuke second-chance vampire-hunter vampiric-exultation',
  ],
];

const TOUCHED = /^(?:fey|shadow)-touched/;

const includes = (ids: string, id: string) => ids.split(' ').includes(id);
const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/'/g, '')
    .replace(/[^a-z0-9]+/g, '-');

function count(uses: Uses, level: number, constitution: number): number {
  if (uses === 'proficiency') return Math.floor((Math.max(1, level) - 1) / 4) + 2;
  if (uses === 'constitution') return Math.max(1, abilityModifier(constitution));
  return uses;
}

export function speciesResources(
  local: SpeciesEntry | undefined,
  english: SpeciesEntry | undefined,
  level: number,
  abilities: Record<AbilityKey, number>,
): ClassResource[] {
  if (!local) return [];
  const base = english ?? local;
  return SPECIES_LIMITS.flatMap(([trait, uses, reset, species, from = 1]) =>
    includes(species, base.id) && level >= from
      ? [
          {
            key: `species-${slug(trait)}`,
            name: traitLabel(base.entries, local.entries, trait) ?? trait,
            max: count(uses, level, abilities.con),
            reset,
          },
        ]
      : [],
  );
}

export function speciesSpellResources(
  spells: readonly Pick<
    KnownSpell,
    'name' | 'level' | 'source' | 'spellId' | 'extra' | 'auto'
  >[],
  species: readonly (string | undefined)[],
  level: number,
): ClassResource[] {
  return spells.flatMap((spell) =>
    spell.extra &&
    !spell.auto &&
    spell.level > 0 &&
    spell.spellId &&
    spell.source &&
    species.includes(spell.source)
      ? [
          {
            key: `species-spell-${spell.spellId}`,
            name: spell.name,
            max: spell.spellId === 'speak-with-animals' ? count(PB, level, 10) : 1,
            reset: 'long' as const,
          },
        ]
      : [],
  );
}

export function featResources(
  features: readonly Pick<FeatureItem, 'featId' | 'name' | 'optionalFeatureId'>[],
  level: number,
  spells: readonly Pick<
    KnownSpell,
    'name' | 'level' | 'source' | 'spellId' | 'extra'
  >[] = [],
): ClassResource[] {
  const found = new Map<string, ClassResource>();
  for (const { featId, name, optionalFeatureId } of features) {
    const limited = spells.find(
      ({ extra, spellId }) =>
        extra && spellId && spellId === OPTION_SPELL_LIMITS[optionalFeatureId ?? ''],
    );
    if (limited)
      found.set(optionalFeatureId!, {
        key: `feat-spell-${limited.spellId}`,
        name: limited.name,
        max: 1,
        reset: 'long',
      });
    const limit = FEAT_LIMITS.find(([, , feats]) => featId && includes(feats, featId));
    if (!limit || !featId || found.has(featId)) continue;
    const own = TOUCHED.test(featId)
      ? spells.filter(
          (spell) =>
            spell.extra && spell.level > 0 && spell.spellId && spell.source === name,
        )
      : [];
    if (own.length) {
      for (const spell of own)
        found.set(`${featId}-${spell.spellId}`, {
          key: `feat-spell-${spell.spellId}`,
          name: spell.name,
          max: 1,
          reset: limit[1],
        });
      continue;
    }
    found.set(featId, {
      key: `feat-${featId}`,
      name,
      max: count(limit[0], level, 10),
      reset: limit[1],
    });
  }
  return [...found.values()];
}
