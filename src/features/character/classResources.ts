import { sourceEdition } from '@/data/compendium/sources';
import type { ClassEntry, ClassSubclass } from '@/data/compendium/types';
import type { SyncedClass } from './compendiumSync';
import {
  LIMITS,
  abilityModifier,
  clamp,
  uid,
  type AbilityKey,
  type KnownSpell,
  type Resource,
  type ResourceReset,
} from './model';

interface Context {
  cls: ClassEntry;
  level: number;
  modern: boolean;
  proficiency: number;
  modifier: (key: AbilityKey) => number;
  column: (header: string) => number;
}

interface Rule {
  key: string;
  cls: string;
  feature: string;
  column?: string;
  label?: string;
  suffix?: string;
  max: (context: Context) => number;
  reset: (context: Context) => ResourceReset;
}

const long = (): ResourceReset => 'long';
const short = (): ResourceReset => 'short';
const oneShort = (): ResourceReset => 'oneShort';
const modernOneShort =
  (older: ResourceReset) =>
  ({ modern }: Context): ResourceReset =>
    modern ? 'oneShort' : older;
const byColumn =
  (header: string) =>
  ({ column }: Context) =>
    column(header);
const steps =
  (...levels: number[]) =>
  ({ level }: Context) =>
    levels.filter((from) => level >= from).length;

const CHANNEL_DIVINITY = steps(2, 6, 18);

const RULES: readonly Rule[] = [
  {
    key: 'rage',
    cls: 'Barbarian',
    feature: 'Rage',
    max: byColumn('Rages'),
    reset: modernOneShort('long'),
  },
  {
    key: 'bardic-inspiration',
    cls: 'Bard',
    feature: 'Bardic Inspiration',
    max: ({ modifier }) => Math.max(1, modifier('cha')),
    reset: ({ level }) => (level >= 5 ? 'short' : 'long'),
  },
  {
    key: 'channel-divinity',
    cls: 'Cleric',
    feature: 'Channel Divinity',
    max: (context) =>
      context.modern ? context.column('Channel Divinity') : CHANNEL_DIVINITY(context),
    reset: modernOneShort('short'),
  },
  {
    key: 'wild-shape',
    cls: 'Druid',
    feature: 'Wild Shape',
    max: ({ modern, column }) => (modern ? column('Wild Shape') : 2),
    reset: modernOneShort('short'),
  },
  {
    key: 'second-wind',
    cls: 'Fighter',
    feature: 'Second Wind',
    max: ({ modern, column }) => (modern ? column('Second Wind') : 1),
    reset: modernOneShort('short'),
  },
  {
    key: 'action-surge',
    cls: 'Fighter',
    feature: 'Action Surge',
    max: steps(2, 17),
    reset: short,
  },
  {
    key: 'indomitable',
    cls: 'Fighter',
    feature: 'Indomitable',
    max: steps(9, 13, 17),
    reset: long,
  },
  {
    key: 'focus-points',
    cls: 'Monk',
    feature: "Monk's Focus",
    column: 'Focus Points',
    max: byColumn('Focus Points'),
    reset: short,
  },
  {
    key: 'ki-points',
    cls: 'Monk',
    feature: 'Ki',
    column: 'Ki Points',
    max: byColumn('Ki Points'),
    reset: short,
  },
  {
    key: 'lay-on-hands',
    cls: 'Paladin',
    feature: 'Lay on Hands',
    max: ({ level }) => level * 5,
    reset: long,
  },
  {
    key: 'paladin-channel-divinity',
    cls: 'Paladin',
    feature: 'Channel Divinity',
    max: byColumn('Channel Divinity'),
    reset: oneShort,
  },
  {
    key: 'oath-channel-divinity',
    cls: 'Paladin',
    feature: 'Sacred Oath',
    label: 'Channel Divinity',
    max: ({ modern }) => (modern ? 0 : 1),
    reset: short,
  },
  {
    key: 'favored-enemy',
    cls: 'Ranger',
    feature: 'Favored Enemy',
    max: ({ modern, column }) => (modern ? column('Favored Enemy') : 0),
    reset: long,
  },
  {
    key: 'innate-sorcery',
    cls: 'Sorcerer',
    feature: 'Innate Sorcery',
    max: () => 2,
    reset: long,
  },
  {
    key: 'sorcery-points',
    cls: 'Sorcerer',
    feature: 'Font of Magic',
    column: 'Sorcery Points',
    max: byColumn('Sorcery Points'),
    reset: long,
  },
  {
    key: 'magical-cunning',
    cls: 'Warlock',
    feature: 'Magical Cunning',
    max: () => 1,
    reset: long,
  },
  {
    key: 'contact-patron',
    cls: 'Warlock',
    feature: 'Contact Patron',
    max: () => 1,
    reset: long,
  },
  ...[6, 7, 8, 9].map((spellLevel, index): Rule => ({
    key: `mystic-arcanum-${spellLevel}`,
    cls: 'Warlock',
    feature: 'Mystic Arcanum',
    suffix: ` ${spellLevel}`,
    max: steps(11 + 2 * index),
    reset: long,
  })),
  {
    key: 'mystic-arcanum-6',
    cls: 'Warlock',
    feature: 'Mystic Arcanum (6th level)',
    max: () => 1,
    reset: long,
  },
  {
    key: 'mystic-arcanum-7',
    cls: 'Warlock',
    feature: 'Mystic Arcanum (7th level)',
    max: () => 1,
    reset: long,
  },
  {
    key: 'mystic-arcanum-8',
    cls: 'Warlock',
    feature: 'Mystic Arcanum (8th level)',
    max: () => 1,
    reset: long,
  },
  {
    key: 'mystic-arcanum-9',
    cls: 'Warlock',
    feature: 'Mystic Arcanum (9th level)',
    max: () => 1,
    reset: long,
  },
  {
    key: 'arcane-recovery',
    cls: 'Wizard',
    feature: 'Arcane Recovery',
    max: () => 1,
    reset: long,
  },
  {
    key: 'signature-spells',
    cls: 'Wizard',
    feature: 'Signature Spells',
    max: () => 2,
    reset: short,
  },
  {
    key: 'tinkers-magic',
    cls: 'Artificer',
    feature: "Tinker's Magic",
    max: ({ modifier }) => Math.max(1, modifier('int')),
    reset: long,
  },
  {
    key: 'magic-item-tinker',
    cls: 'Artificer',
    feature: 'Magic Item Tinker',
    label: 'Drain Magic Item',
    max: () => 1,
    reset: long,
  },
  {
    key: 'persistent-rage',
    cls: 'Barbarian',
    feature: 'Persistent Rage',
    max: ({ modern }) => Number(modern),
    reset: long,
  },
  {
    key: 'divine-intervention',
    cls: 'Cleric',
    feature: 'Divine Intervention',
    max: ({ modern }) => Number(modern),
    reset: long,
  },
  {
    key: 'uncanny-metabolism',
    cls: 'Monk',
    feature: 'Uncanny Metabolism',
    max: () => 1,
    reset: long,
  },
  {
    key: 'divine-sense',
    cls: 'Paladin',
    feature: 'Divine Sense',
    max: ({ modern, modifier }) => (modern ? 0 : Math.max(1, 1 + modifier('cha'))),
    reset: long,
  },
  {
    key: 'cleansing-touch',
    cls: 'Paladin',
    feature: 'Cleansing Touch',
    max: ({ modifier }) => Math.max(1, modifier('cha')),
    reset: long,
  },
  {
    key: 'tireless',
    cls: 'Ranger',
    feature: 'Tireless',
    max: ({ modifier }) => Math.max(1, modifier('wis')),
    reset: long,
  },
  {
    key: 'natures-veil',
    cls: 'Ranger',
    feature: "Nature's Veil",
    max: ({ modern, modifier }) => (modern ? Math.max(1, modifier('wis')) : 0),
    reset: long,
  },
  {
    key: 'stroke-of-luck',
    cls: 'Rogue',
    feature: 'Stroke of Luck',
    max: () => 1,
    reset: short,
  },
  {
    key: 'sorcerous-restoration',
    cls: 'Sorcerer',
    feature: 'Sorcerous Restoration',
    max: ({ modern }) => Number(modern),
    reset: long,
  },
  {
    key: 'flash-of-genius',
    cls: 'Artificer',
    feature: 'Flash of Genius',
    max: ({ modifier }) => Math.max(1, modifier('int')),
    reset: long,
  },
  {
    key: 'spell-storing-item',
    cls: 'Artificer',
    feature: 'Spell-Storing Item',
    max: ({ modifier }) => 2 * Math.max(1, modifier('int')),
    reset: long,
  },
  {
    key: 'wild-resurgence',
    cls: 'Druid',
    feature: 'Wild Resurgence',
    max: () => 1,
    reset: long,
  },
  {
    key: 'nature-magician',
    cls: 'Druid',
    feature: 'Archdruid',
    label: 'Nature Magician',
    max: ({ modern }) => Number(modern),
    reset: long,
  },
  {
    key: 'paladins-smite',
    cls: 'Paladin',
    feature: "Paladin's Smite",
    max: () => 1,
    reset: long,
  },
  {
    key: 'faithful-steed',
    cls: 'Paladin',
    feature: 'Faithful Steed',
    max: () => 1,
    reset: long,
  },
];

const FREE_CASTS: Readonly<Record<string, readonly string[]>> = {
  'paladins-smite': ['divine-smite'],
  'faithful-steed': ['find-steed'],
  'fey-reinforcements': ['summon-fey'],
  'phantasmal-creatures': ['summon-beast', 'summon-fey'],
};

export function isClassFreeCast(
  resource: Pick<Resource, 'key' | 'name'>,
  spell: Pick<KnownSpell, 'spellId' | 'level' | 'source' | 'extra'>,
): boolean {
  if (!resource.key || !spell.spellId) return false;
  return (
    (FREE_CASTS[resource.key]?.includes(spell.spellId) ?? false) ||
    (resource.key === `mystic-arcanum-${spell.level}` &&
      Boolean(spell.extra && spell.source && resource.name.startsWith(spell.source)))
  );
}

interface SubclassRule {
  key: string;
  feature: string;
  at?: number;
  max: (context: Context) => number;
  reset: (context: Context) => ResourceReset;
}

const byProficiency = ({ proficiency }: Context) => proficiency;
const byAbility =
  (key: AbilityKey) =>
  ({ modifier }: Context) =>
    Math.max(1, modifier(key));
const fixed = (count: number) => () => count;
const never = (): ResourceReset => 'none';
const psionicDice = ({ level }: Context) =>
  4 + 2 * [5, 9, 13, 17].filter((from) => level >= from).length;

const runes = ({ level }: Context) => {
  const known = 2 + [7, 10, 15].filter((from) => level >= from).length;
  return level >= 15 ? known * 2 : known;
};

const rule = (
  key: string,
  feature: string,
  max: SubclassRule['max'],
  reset: SubclassRule['reset'] = long,
  at?: number,
): SubclassRule => ({ key, feature, max, reset, ...(at ? { at } : {}) });

const SUPERIORITY = rule(
  'superiority-dice',
  'Superiority Dice',
  (context) => 3 + steps(1, 7, 15)(context),
  short,
);
const PORTENT = rule('portent', 'Portent', (context) => 1 + steps(1, 14)(context));
const HEALING_LIGHT = rule('healing-light', 'Healing Light', ({ level }) => level + 1);
const TIDES = rule('tides-of-chaos', 'Tides of Chaos', fixed(1));
const psionic = (max: SubclassRule['max']) =>
  rule('psionic-energy', 'Psionic Power', max, oneShort);

export const SUBCLASS_RULES: Readonly<Record<string, readonly SubclassRule[]>> = {
  'Aberrant Mind|TCE': [
    rule('warping-implosion', 'Warping Implosion', fixed(1), long, 18),
  ],
  'Aberrant Sorcery|XPHB': [
    rule('warping-implosion', 'Warping Implosion', fixed(1), long, 18),
  ],
  'Abjurer|XPHB': [rule('arcane-ward', 'Arcane Ward', fixed(1))],
  'Alchemist|EFA': [
    rule('restorative-reagents', 'Restorative Reagents', byAbility('int'), long, 9),
    rule('chemical-mastery', 'Conjured Cauldron', fixed(1), long, 15),
  ],
  'Alchemist|TCE': [
    rule('restorative-reagents', 'Restorative Reagents', byAbility('int'), long, 9),
    rule('chemical-mastery', 'Chemical Mastery', fixed(2), long, 15),
  ],
  'Arcane Archer|XGE': [rule('arcane-shot', 'Arcane Shot', fixed(2), short)],
  'Arcane Trickster|PHB': [rule('spell-thief', 'Spell Thief', fixed(1), long, 17)],
  'Arcane Trickster|XPHB': [rule('spell-thief', 'Spell Thief', fixed(1), long, 17)],
  'Archfey Patron|XPHB': [
    rule('steps-of-the-fey', 'Steps of the Fey', byAbility('cha')),
    rule('beguiling-defenses', 'Beguiling Defenses', fixed(1), long, 10),
  ],
  'Armorer|EFA': [
    rule('giant-stature', 'Giant Stature', byAbility('int')),
    rule('perfected-armor', 'Perfected Armor', byAbility('int'), long, 15),
  ],
  'Armorer|TCE': [rule('perfected-armor', 'Perfected Armor', byProficiency, long, 15)],
  'Artillerist|EFA': [rule('eldritch-cannon', 'Eldritch Cannon', fixed(1))],
  'Artillerist|TCE': [rule('eldritch-cannon', 'Eldritch Cannon', fixed(1))],
  'Banneret|FRHoF': [rule('group-recovery', 'Group Recovery', fixed(1), short)],
  'Battle Master|PHB': [SUPERIORITY],
  'Battle Master|XPHB': [
    SUPERIORITY,
    rule('know-your-enemy', 'Know Your Enemy', fixed(1), long, 7),
  ],
  'Battle Smith|EFA': [rule('arcane-jolt', 'Arcane Jolt', byAbility('int'), long, 9)],
  'Battle Smith|TCE': [rule('arcane-jolt', 'Arcane Jolt', byAbility('int'), long, 9)],
  'Bladesinger|FRHoF': [rule('bladesong', 'Bladesong', byAbility('int'))],
  'Bladesinging|TCE': [rule('bladesong', 'Bladesong', byProficiency)],
  'Cartographer|EFA': [
    rule('illuminated-cartography', 'Illuminated Cartography', byAbility('int')),
    rule('unerring-path', 'Unerring Path', fixed(1), long, 15),
  ],
  'Cavalier|XGE': [
    rule('unwavering-mark', 'Unwavering Mark', byAbility('str')),
    rule('warding-maneuver', 'Warding Maneuver', byAbility('con'), long, 7),
  ],
  'Celestial Patron|XPHB': [
    HEALING_LIGHT,
    rule('searing-vengeance', 'Searing Vengeance', fixed(1), long, 14),
  ],
  'Chronurgy Magic|EGW': [
    rule('chronal-shift', 'Chronal Shift', fixed(2)),
    rule('momentary-stasis', 'Momentary Stasis', byAbility('int'), long, 6),
    rule('arcane-abeyance', 'Arcane Abeyance', fixed(1), short, 10),
  ],
  'Circle of Dreams|XGE': [
    rule('balm-of-the-summer-court', 'Balm of the Summer Court', ({ level }) => level),
    rule('hidden-paths', 'Hidden Paths', byAbility('wis'), long, 10),
    rule('walker-in-dreams', 'Walker in Dreams', fixed(1), long, 14),
  ],
  'Circle of Spores|TCE': [
    rule('fungal-infestation', 'Fungal Infestation', byAbility('wis'), long, 6),
  ],
  'Circle of Stars|TCE': [
    rule('star-map', 'Star Map', byProficiency),
    rule('cosmic-omen', 'Cosmic Omen', byProficiency, long, 6),
  ],
  'Circle of Wildfire|TCE': [
    rule('cauterizing-flames', 'Cauterizing Flames', byProficiency, long, 10),
    rule('blazing-revival', 'Blazing Revival', fixed(1), long, 14),
  ],
  'Circle of the Land|PHB': [rule('natural-recovery', 'Natural Recovery', fixed(1))],
  'Circle of the Land|XPHB': [
    rule('natural-recovery', 'Natural Recovery', fixed(1), long, 6),
  ],
  'Circle of the Moon|XPHB': [
    rule('moonlight-step', 'Moonlight Step', byAbility('wis'), long, 10),
  ],
  'Circle of the Shepherd|XGE': [
    rule('spirit-totem', 'Spirit Totem', fixed(1), short),
    rule('faithful-summons', 'Faithful Summons', fixed(1), long, 14),
  ],
  'Circle of the Stars|XPHB': [
    rule('star-map', 'Star Map', byAbility('wis')),
    rule('cosmic-omen', 'Cosmic Omen', byAbility('wis'), long, 6),
  ],
  'Clockwork Sorcery|XPHB': [
    rule('restore-balance', 'Restore Balance', byAbility('cha')),
    rule('trance-of-order', 'Trance of Order', fixed(1), long, 14),
    rule('clockwork-cavalcade', 'Clockwork Cavalcade', fixed(1), long, 18),
  ],
  'Clockwork Soul|TCE': [
    rule('restore-balance', 'Restore Balance', byProficiency),
    rule('trance-of-order', 'Trance of Order', fixed(1), long, 14),
    rule('clockwork-cavalcade', 'Clockwork Cavalcade', fixed(1), long, 18),
  ],
  'College of Creation|TCE': [
    rule('performance-of-creation', 'Performance of Creation', fixed(1)),
    rule('animating-performance', 'Animating Performance', fixed(1), long, 6),
  ],
  'College of Eloquence|TCE': [
    rule('universal-speech', 'Universal Speech', fixed(1), long, 6),
    rule('infectious-inspiration', 'Infectious Inspiration', byAbility('cha'), long, 14),
  ],
  'College of Glamour|XGE': [
    rule('enthralling-performance', 'Enthralling Performance', fixed(1), short),
    rule('mantle-of-majesty', 'Mantle of Majesty', fixed(1), long, 6),
    rule('unbreakable-majesty', 'Unbreakable Majesty', fixed(1), short, 14),
  ],
  'College of Glamour|XPHB': [
    rule('beguiling-magic', 'Beguiling Magic', fixed(1)),
    rule('mantle-of-majesty', 'Mantle of Majesty', fixed(1), long, 6),
    rule('unbreakable-majesty', 'Unbreakable Majesty', fixed(1), short, 14),
  ],
  'College of Spirits|RHW': [
    rule('spiritual-manifestation', 'Spiritual Manifestation', fixed(1), short, 6),
  ],
  'College of Spirits|VRGR': [
    rule('spirit-session', 'Spirit Session', fixed(1), long, 6),
  ],
  'College of Whispers|XGE': [
    rule('words-of-terror', 'Words of Terror', fixed(1), short),
    rule('mantle-of-whispers', 'Mantle of Whispers', fixed(1), short, 6),
    rule('shadow-lore', 'Shadow Lore', fixed(1), long, 14),
  ],
  'College of the Moon|FRHoF': [
    rule('blessing-of-moonlight', 'Blessing of Moonlight', fixed(1), long, 6),
  ],
  'Divine Soul|XGE': [
    rule('favored-by-the-gods', 'Favored by the Gods', fixed(1), short),
    rule('unearthly-recovery', 'Unearthly Recovery', fixed(1), long, 18),
  ],
  'Diviner|XPHB': [PORTENT, rule('the-third-eye', 'The Third Eye', fixed(1), short, 10)],
  'Draconic Sorcery|XPHB': [rule('dragon-wings', 'Dragon Wings', fixed(1), long, 14)],
  'Drakewarden|FTD': [
    rule('drake-companion', 'Drake Companion', fixed(1)),
    rule('drakes-breath', "Drake's Breath", fixed(1), long, 11),
    rule('reflexive-resistance', 'Reflexive Resistance', byProficiency, long, 15),
  ],
  'Echo Knight|EGW': [
    rule('unleash-incarnation', 'Unleash Incarnation', byAbility('con')),
    rule('shadow-martyr', 'Shadow Martyr', fixed(1), short, 10),
    rule('reclaim-potential', 'Reclaim Potential', byAbility('con'), long, 15),
  ],
  'Fey Wanderer|TCE': [
    rule('misty-wanderer', 'Misty Wanderer', byAbility('wis'), long, 15),
  ],
  'Fey Wanderer|XPHB': [
    rule('fey-reinforcements', 'Fey Reinforcements', fixed(1), long, 11),
    rule('misty-wanderer', 'Misty Wanderer', byAbility('wis'), long, 15),
  ],
  'Fiend Patron|XPHB': [
    rule('own-luck', "Dark One's Own Luck", byAbility('cha'), long, 6),
    rule('hurl-through-hell', 'Hurl Through Hell', fixed(1), long, 14),
  ],
  'Forge Domain|XGE': [rule('blessing-of-the-forge', 'Blessing of the Forge', fixed(1))],
  'Gloom Stalker|XPHB': [rule('dreadful-strike', 'Dreadful Strike', byAbility('wis'))],
  'Grave Domain|RHW': [
    rule('eyes-of-the-grave', 'Eyes of the Grave', byAbility('wis')),
    rule(
      'sentinel-at-deaths-door',
      "Sentinel at Death's Door",
      byAbility('wis'),
      long,
      6,
    ),
    rule('keeper-of-souls', 'Keeper of Souls', fixed(1), short, 17),
  ],
  'Grave Domain|XGE': [
    rule('eyes-of-the-grave', 'Eyes of the Grave', byAbility('wis')),
    rule(
      'sentinel-at-deaths-door',
      "Sentinel at Death's Door",
      byAbility('wis'),
      long,
      6,
    ),
  ],
  'Graviturgy Magic|EGW': [
    rule('violent-attraction', 'Violent Attraction', byAbility('int'), long, 10),
    rule('event-horizon', 'Event Horizon', fixed(1), long, 14),
  ],
  'Great Old One Patron|XPHB': [
    rule('clairvoyant-combatant', 'Clairvoyant Combatant', fixed(1), short, 6),
  ],
  'Hollow Warden|RHW': [rule('persistent-wrath', 'Persistent Wrath', fixed(1), long, 15)],
  'Horizon Walker|XGE': [
    rule('detect-portal', 'Detect Portal', fixed(1), short),
    rule('ethereal-step', 'Ethereal Step', fixed(1), short, 7),
  ],
  'Illusionist|XPHB': [
    rule('phantasmal-creatures', 'Phantasmal Creatures', fixed(2), long, 6),
    rule('illusory-self', 'Illusory Self', fixed(1), short, 10),
  ],
  'Inquisitive|XGE': [rule('unerring-eye', 'Unerring Eye', byAbility('wis'), long, 13)],
  'Knowledge Domain|FRHoF': [
    rule('divine-foreknowledge', 'Divine Foreknowledge', fixed(1), long, 17),
  ],
  'Knowledge Domain|PHB': [
    rule('visions-of-the-past', 'Visions of the Past', fixed(1), short, 17),
  ],
  'Light Domain|PHB': [rule('warding-flare', 'Warding Flare', byAbility('wis'))],
  'Light Domain|XPHB': [
    rule('warding-flare', 'Warding Flare', byAbility('wis'), ({ level }) =>
      level >= 6 ? 'short' : 'long',
    ),
    rule('corona-of-light', 'Corona of Light', byAbility('wis'), long, 17),
  ],
  'Lunar Sorcery|DSotDQ': [
    rule('lunar-boons', 'Lunar Boons', byProficiency, long, 6),
    rule('lunar-phenomenon', 'Lunar Phenomenon', fixed(3), long, 18),
    rule('lunar-embodiment', 'Lunar Embodiment', fixed(1)),
  ],
  'Monster Slayer|XGE': [
    rule('hunters-sense', "Hunter's Sense", byAbility('wis')),
    rule('magic-users-nemesis', "Magic-User's Nemesis", fixed(1), short, 11),
  ],
  'Oath of Conquest|XGE': [
    rule('invincible-conqueror', 'Invincible Conqueror', fixed(1), long, 20),
  ],
  'Oath of Devotion|PHB': [rule('holy-nimbus', 'Holy Nimbus', fixed(1), long, 20)],
  'Oath of Devotion|XPHB': [rule('holy-nimbus', 'Holy Nimbus', fixed(1), long, 20)],
  'Oath of Glory|TCE': [
    rule('glorious-defense', 'Glorious Defense', byAbility('cha'), long, 15),
    rule('living-legend', 'Living Legend', fixed(1), long, 20),
  ],
  'Oath of Glory|XPHB': [
    rule('glorious-defense', 'Glorious Defense', byAbility('cha'), long, 15),
    rule('living-legend', 'Living Legend', fixed(1), long, 20),
  ],
  'Oath of Vengeance|PHB': [rule('avenging-angel', 'Avenging Angel', fixed(1), long, 20)],
  'Oath of Vengeance|XPHB': [
    rule('avenging-angel', 'Avenging Angel', fixed(1), long, 20),
  ],
  'Oath of the Ancients|PHB': [
    rule('undying-sentinel', 'Undying Sentinel', fixed(1), long, 15),
    rule('elder-champion', 'Elder Champion', fixed(1), long, 20),
  ],
  'Oath of the Ancients|XPHB': [
    rule('undying-sentinel', 'Undying Sentinel', fixed(1), long, 15),
    rule('elder-champion', 'Elder Champion', fixed(1), long, 20),
  ],
  'Oath of the Crown|SCAG': [
    rule('exalted-champion', 'Exalted Champion', fixed(1), long, 20),
  ],
  'Oath of the Noble Genies|FRHoF': [
    rule('elemental-rebuke', 'Elemental Rebuke', byAbility('cha'), long, 15),
    rule('noble-scion', 'Noble Scion', fixed(1), long, 20),
  ],
  'Oath of the Watchers|TCE': [
    rule('mortal-bulwark', 'Mortal Bulwark', fixed(1), long, 20),
  ],
  'Oathbreaker|DMG': [rule('dread-lord', 'Dread Lord', fixed(1), long, 20)],
  'Order Domain|TCE': [
    rule('embodiment-of-the-law', 'Embodiment of the Law', byAbility('wis'), long, 6),
  ],
  'Order of Scribes|TCE': [
    rule('awakened-spellbook', 'Awakened Spellbook', fixed(1)),
    rule('manifest-mind', 'Manifest Mind', byProficiency, long, 6),
    rule('one-with-the-word', 'One with the Word', fixed(1), long, 14),
  ],
  'Path of Wild Magic|TCE': [
    rule('magic-awareness', 'Magic Awareness', byProficiency),
    rule('bolstering-magic', 'Bolstering Magic', byProficiency, long, 6),
  ],
  'Path of the Ancestral Guardian|XGE': [
    rule('consult-the-spirits', 'Consult the Spirits', fixed(1), short, 10),
  ],
  'Path of the Beast|TCE': [
    rule('infectious-fury', 'Infectious Fury', byProficiency, long, 10),
    rule('call-the-hunt', 'Call the Hunt', byProficiency, long, 14),
  ],
  'Path of the Berserker|XPHB': [
    rule('intimidating-presence', 'Intimidating Presence', fixed(1), long, 14),
  ],
  'Path of the Zealot|XGE': [
    rule('zealous-presence', 'Zealous Presence', fixed(1), long, 10),
  ],
  'Path of the Zealot|XPHB': [
    rule(
      'warrior-of-the-gods',
      'Warrior of the Gods',
      (context) => 3 + steps(1, 6, 12, 17)(context),
    ),
    rule('zealous-presence', 'Zealous Presence', fixed(1), long, 10),
    rule('rage-of-the-gods', 'Rage of the Gods', fixed(1), long, 14),
  ],
  'Peace Domain|TCE': [rule('emboldening-bond', 'Emboldening Bond', byProficiency)],
  'Phantom|RHW': [
    rule('wails-from-the-grave', 'Wails from the Grave', byAbility('dex')),
    rule('ghost-walk', 'Ghost Walk', fixed(1), long, 13),
  ],
  'Phantom|TCE': [rule('wails-from-the-grave', 'Wails from the Grave', byProficiency)],
  'Psi Warrior|TCE': [
    psionic(({ proficiency }) => proficiency * 2),
    rule('telekinetic-movement', 'Telekinetic Movement', fixed(1), short),
    rule('psi-powered-leap', 'Psi-Powered Leap', fixed(1), short, 7),
    rule('bulwark-of-force', 'Bulwark of Force', fixed(1), long, 15),
    rule('telekinetic-master', 'Telekinetic Master', fixed(1), long, 18),
  ],
  'Psi Warrior|XPHB': [
    psionic(psionicDice),
    rule('telekinetic-movement', 'Telekinetic Movement', fixed(1), short),
    rule('psi-powered-leap', 'Psi-Powered Leap', fixed(1), short, 7),
    rule('bulwark-of-force', 'Bulwark of Force', fixed(1), long, 15),
    rule('telekinetic-master', 'Telekinetic Master', fixed(1), long, 18),
  ],
  'Reanimator|RHW': [
    rule('jolt-to-life', 'Jolt to Life', byAbility('int')),
    rule('facilitated-revival', 'Facilitated Revival', fixed(1), long, 15),
  ],
  'Rune Knight|TCE': [
    rule('giants-might', "Giant's Might", byProficiency),
    rule('rune-carver', 'Rune Carver', runes, short),
    rule('runic-shield', 'Runic Shield', byProficiency, long, 7),
  ],
  'Samurai|XGE': [
    rule('fighting-spirit', 'Fighting Spirit', fixed(3)),
    rule('strength-before-death', 'Strength before Death', fixed(1), long, 18),
  ],
  'School of Abjuration|PHB': [rule('arcane-ward', 'Arcane Ward', fixed(1))],
  'School of Conjuration|PHB': [
    rule('benign-transposition', 'Benign Transposition', fixed(1), long, 6),
  ],
  'School of Divination|PHB': [
    PORTENT,
    rule('the-third-eye', 'The Third Eye', fixed(1), short, 10),
  ],
  'School of Illusion|PHB': [rule('illusory-self', 'Illusory Self', fixed(1), short, 10)],
  'School of Transmutation|PHB': [
    rule('shapechanger', 'Shapechanger', fixed(1), short, 10),
  ],
  'Scion of the Three|FRHoF': [
    rule('bloodthirst', 'Bloodthirst', byAbility('int'), ({ level }) =>
      level >= 17 ? 'oneShort' : 'long',
    ),
  ],
  'Shadow Magic|XGE': [rule('strength-of-the-grave', 'Strength of the Grave', fixed(1))],
  'Shadow Sorcery|RHW': [
    rule('strength-of-the-grave', 'Strength of the Grave', fixed(1)),
    rule('umbral-form', 'Umbral Form', fixed(1), long, 18),
  ],
  'Soulknife|TCE': [
    psionic(({ proficiency }) => proficiency * 2),
    rule('psychic-veil', 'Psychic Veil', fixed(1), long, 13),
    rule('rend-mind', 'Rend Mind', fixed(1), long, 17),
  ],
  'Soulknife|XPHB': [
    psionic(psionicDice),
    rule('psychic-veil', 'Psychic Veil', fixed(1), long, 13),
    rule('rend-mind', 'Rend Mind', fixed(1), long, 17),
  ],
  'Spellfire Sorcery|FRHoF': [
    rule('crown-of-spellfire', 'Crown of Spellfire', fixed(1), long, 18),
  ],
  'Storm Sorcery|XGE': [rule('wind-soul', 'Wind Soul', fixed(1), short, 18)],
  'Swarmkeeper|TCE': [
    rule('writhing-tide', 'Writhing Tide', byProficiency, long, 7),
    rule('swarming-dispersal', 'Swarming Dispersal', byProficiency, long, 15),
  ],
  'Swashbuckler|XGE': [rule('master-duelist', 'Master Duelist', fixed(1), short, 17)],
  'Tempest Domain|PHB': [
    rule('wrath-of-the-storm', 'Wrath of the Storm', byAbility('wis')),
  ],
  'The Archfey|PHB': [
    rule('fey-presence', 'Fey Presence', fixed(1), short),
    rule('misty-escape', 'Misty Escape', fixed(1), short, 6),
  ],
  'The Celestial|XGE': [
    HEALING_LIGHT,
    rule('searing-vengeance', 'Searing Vengeance', fixed(1), long, 14),
  ],
  'The Fathomless|TCE': [
    rule('tentacle-of-the-deeps', 'Tentacle of the Deeps', byProficiency),
    rule('fathomless-plunge', 'Fathomless Plunge', fixed(1), short, 14),
  ],
  'The Fiend|PHB': [
    rule('own-luck', "Dark One's Own Luck", fixed(1), short, 6),
    rule('hurl-through-hell', 'Hurl Through Hell', fixed(1), long, 14),
  ],
  'The Genie|TCE': [
    rule('bottled-respite', 'Bottled Respite', fixed(1)),
    rule('elemental-gift', 'Elemental Gift', byProficiency, long, 6),
    rule('limited-wish', 'Limited Wish', fixed(1), never, 14),
  ],
  'The Great Old One|PHB': [rule('entropic-ward', 'Entropic Ward', fixed(1), short, 6)],
  'The Hexblade|XGE': [
    rule('hexblades-curse', "Hexblade's Curse", fixed(1), short),
    rule('accursed-specter', 'Accursed Specter', fixed(1), long, 6),
  ],
  'The Undead|VRGR': [
    rule('form-of-dread', 'Form of Dread', byProficiency),
    rule('necrotic-husk', 'Necrotic Husk', fixed(1), never, 10),
    rule('spirit-projection', 'Spirit Projection', fixed(1), long, 14),
  ],
  'The Undying|SCAG': [
    rule('defy-death', 'Defy Death', fixed(1), long, 6),
    rule('indestructible-life', 'Indestructible Life', fixed(1), short, 14),
  ],
  'Twilight Domain|TCE': [
    rule('eyes-of-night', 'Eyes of Night', fixed(1)),
    rule('steps-of-night', 'Steps of Night', byProficiency, long, 6),
  ],
  'Undead Patron|RHW': [
    rule('form-of-dread', 'Form of Dread', byAbility('cha')),
    rule('unholy-resuscitation', 'Unholy Resuscitation', fixed(1), short, 10),
  ],
  'War Domain|PHB': [rule('war-priest', 'War Priest', byAbility('wis'))],
  'War Domain|XPHB': [rule('war-priest', 'War Priest', byAbility('wis'), short)],
  'Warrior of Mercy|XPHB': [
    rule(
      'flurry-of-healing-and-harm',
      'Flurry of Healing and Harm',
      byAbility('wis'),
      long,
      11,
    ),
    rule('hand-of-ultimate-mercy', 'Hand of Ultimate Mercy', fixed(1), long, 17),
  ],
  'Warrior of the Open Hand|XPHB': [
    rule('wholeness-of-body', 'Wholeness of Body', byAbility('wis'), long, 6),
  ],
  'Way of Mercy|TCE': [
    rule('hand-of-ultimate-mercy', 'Hand of Ultimate Mercy', fixed(1), long, 17),
  ],
  'Way of the Ascendant Dragon|FTD': [
    rule('breath-of-the-dragon', 'Breath of the Dragon', byProficiency),
    rule('wings-unfurled', 'Wings Unfurled', byProficiency, long, 6),
    rule('aspect-of-the-wyrm', 'Aspect of the Wyrm', fixed(1), long, 11),
    rule('draconic-presence', 'Draconic Presence', fixed(1)),
  ],
  'Way of the Open Hand|PHB': [
    rule('wholeness-of-body', 'Wholeness of Body', fixed(1), long, 6),
  ],
  'Wild Magic Sorcery|XPHB': [
    TIDES,
    rule('tamed-surge', 'Tamed Surge', fixed(1), long, 18),
  ],
  'Wild Magic|PHB': [TIDES],
  'Winter Walker|FRHoF': [
    rule('fortifying-soul', 'Fortifying Soul', fixed(1), long, 7),
    rule('chilling-retribution', 'Chilling Retribution', byAbility('wis'), long, 11),
    rule('frozen-haunt', 'Frozen Haunt', fixed(1), long, 15),
  ],
};

interface NamedNode {
  name?: string;
  entries?: unknown[];
}

export function traitLabel(
  english: readonly unknown[],
  local: readonly unknown[],
  name: string,
): string | undefined {
  for (const [index, entry] of english.entries()) {
    if (typeof entry !== 'object') continue;
    const node = entry as NamedNode;
    const match = local[index];
    const twin = typeof match === 'object' ? (match as NamedNode) : undefined;
    if (node.name === name) return twin?.name ?? name;
    const nested = traitLabel(node.entries ?? [], twin?.entries ?? [], name);
    if (nested) return nested;
  }
  return undefined;
}

function subclassResources(
  subclass: ClassSubclass | undefined,
  english: ClassSubclass | undefined,
  context: Context,
): ClassResource[] {
  const base = english ?? subclass;
  if (!base) return [];
  const rules = SUBCLASS_RULES[`${base.englishName ?? base.name}|${base.source}`] ?? [];
  const first = Math.min(...base.features.map((feature) => feature.level));
  return rules.flatMap(({ key, feature, at, max, reset }) => {
    if (context.level < Math.max(first, at ?? 1)) return [];
    return [
      {
        key,
        name: traitLabel(base.features, subclass?.features ?? [], feature) ?? feature,
        max: clamp(max(context), LIMITS.resource.min, LIMITS.resource.max),
        reset: reset(context),
      },
    ];
  });
}

export type ClassResource = Omit<Resource, 'id' | 'used'> & { key: string };

export function classResources(
  classes: readonly SyncedClass[],
  abilities: Record<AbilityKey, number>,
): ClassResource[] {
  const total = classes.reduce((sum, entry) => sum + entry.level, 0);
  return classes.flatMap(({ cls: local, english, subclass, englishSubclass, level }) => {
    const cls = english ?? local;
    if (!cls || !local) return [];
    const row = cls.table?.rows[level - 1];
    const context: Context = {
      cls,
      level,
      modern: sourceEdition(cls.source) === '2024',
      proficiency: Math.floor((Math.max(1, total) - 1) / 4) + 2,
      modifier: (key) => abilityModifier(abilities[key]),
      column: (header) =>
        Number.parseInt(row?.[cls.table.headers.indexOf(header)] ?? '', 10) || 0,
    };
    const twin = (name: string) => traitLabel(cls.features, local.features, name);
    const own = RULES.flatMap((rule) => {
      if (rule.cls !== (cls.englishName ?? cls.name)) return [];
      const at = (cls.features ?? []).findIndex(
        (feature) => feature.name === rule.feature && feature.level <= level,
      );
      const max = at < 0 ? 0 : rule.max(context);
      if (max < 1) return [];
      const header = rule.column ? cls.table.headers.indexOf(rule.column) : -1;
      return [
        {
          key: rule.key,
          name:
            ((rule.label
              ? twin(rule.label)
              : header < 0
                ? local.features[at]?.name
                : local.table.headers[header]) ??
              rule.label ??
              rule.feature) + (rule.suffix ?? ''),
          max: clamp(max, LIMITS.resource.min, LIMITS.resource.max),
          reset: rule.reset(context),
        },
      ];
    });
    return [...own, ...subclassResources(subclass, englishSubclass, context)];
  });
}

function sameResource(own: Resource, computed: ClassResource): boolean {
  return own.key
    ? own.key === computed.key
    : own.name.trim().toLowerCase() === computed.name.toLowerCase();
}

export function keptResources(
  current: readonly Resource[],
  computed: readonly ClassResource[],
): readonly Resource[] {
  return current.filter(
    (resource) => !resource.key || computed.some((item) => item.key === resource.key),
  );
}

export function mergeResources(
  current: readonly Resource[],
  computed: readonly ClassResource[],
  previous: readonly ClassResource[] = [],
): Resource[] {
  const kept = keptResources(current, computed).map((resource) => {
    const next = computed.find((item) => sameResource(resource, item));
    return next
      ? {
          ...resource,
          key: next.key,
          max: next.max,
          reset: next.reset,
          used: Math.min(resource.used, next.max),
        }
      : resource;
  });
  const before = new Set(previous.map((item) => item.key));
  return [
    ...kept,
    ...computed
      .filter(
        (item) =>
          !before.has(item.key) &&
          !current.some((resource) => sameResource(resource, item)),
      )
      .map((item) => ({ ...item, id: uid(), used: 0 })),
  ];
}

export function resourcesOutdated(
  current: readonly Resource[],
  computed: readonly ClassResource[],
): boolean {
  if (keptResources(current, computed).length < current.length) return true;
  return computed.some((item) => {
    const own = current.find((resource) => sameResource(resource, item));
    return !own || own.max !== item.max || own.reset !== item.reset;
  });
}
