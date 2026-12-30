import type { ToolChoice } from '@/data/transform/builder';
import {
  DAMAGE_TYPES,
  type AbilityKey,
  type DamageType,
  type FeatureGrants,
  type UnarmedGrant,
  type UnarmoredDefense,
} from './model';

export const PROFICIENCY_LABELS = [
  'light',
  'medium',
  'heavy',
  'shields',
  'simple',
  'martial',
  'shortswords',
  'scimitar',
  'rangedMartial',
  'bladesinger',
  'thievesTools',
  'tinkersTools',
  'alchemistsSupplies',
  'brewersSupplies',
  'calligraphersSupplies',
  'cartographersTools',
  'cooksUtensils',
  'disguiseKit',
  'forgeryKit',
  'herbalismKit',
  'poisonersKit',
  'smithsTools',
  'woodcarversTools',
] as const;
export type ProficiencyLabel = (typeof PROFICIENCY_LABELS)[number];

export const TOOL_ITEMS: Readonly<Partial<Record<ProficiencyLabel, string>>> = {
  thievesTools: 'thieves-tools',
  tinkersTools: 'tinker-s-tools',
  alchemistsSupplies: 'alchemist-s-supplies',
  brewersSupplies: 'brewer-s-supplies',
  calligraphersSupplies: 'calligrapher-s-supplies',
  cartographersTools: 'cartographer-s-tools',
  cooksUtensils: 'cook-s-utensils',
  disguiseKit: 'disguise-kit',
  forgeryKit: 'forgery-kit',
  herbalismKit: 'herbalism-kit',
  poisonersKit: 'poisoner-s-kit',
  smithsTools: 'smith-s-tools',
  woodcarversTools: 'woodcarver-s-tools',
};

export interface Training {
  armor?: readonly ProficiencyLabel[];
  weapons?: readonly ProficiencyLabel[];
  tools?: readonly ProficiencyLabel[];
}

export interface TrainingChoice {
  count: number;
  skills?: readonly string[] | 'any' | 'class';
  tools?: readonly ToolChoice[];
  items?: readonly string[];
  weapons?: 'any' | 'oneHanded' | 'kensei' | 'kenseiMelee' | 'kenseiRanged';
  languages?: boolean;
  expertise?: boolean;
}

export type OptionType =
  'Maneuver' | 'Rune' | 'AS' | 'ED' | 'Metamagic' | 'Eldritch Invocation';

export interface SpellChoice {
  count: number;
  lists?: readonly string[];
  schools?: readonly string[];
  levels?: readonly number[];
  castable?: boolean;
  ritual?: boolean;
  attack?: boolean;
  ids?: readonly string[];
}

export interface GainStep extends Training {
  at?: number;
  toolFallback?: boolean;
  skills?: readonly string[];
  expertise?: readonly string[];
  skillFallback?: readonly string[];
  languages?: readonly string[];
  languageFallback?: boolean;
  saves?: readonly AbilityKey[];
  saveFallback?: readonly AbilityKey[];
  spells?: readonly string[];
  training?: readonly TrainingChoice[];
  options?: readonly { type: OptionType; count: number }[];
  styles?: readonly string[] | 'any';
  spellChoices?: readonly SpellChoice[];
  expertiseChoice?: number;
  originFeat?: boolean;
}

const HEAVY: GainStep = { armor: ['heavy'] };
const WARRIOR: GainStep = { armor: ['heavy'], weapons: ['martial'] };

const maneuvers = (count: number, at?: number): GainStep => ({
  ...(at ? { at } : {}),
  options: [{ type: 'Maneuver', count }],
});
const option = (type: OptionType, count: number, at?: number): GainStep => ({
  ...(at ? { at } : {}),
  options: [{ type, count }],
});
const skill = (...skills: string[]): GainStep => ({
  training: [{ count: 1, skills }],
});
const KNOWLEDGE: GainStep = {
  training: [
    { count: 2, languages: true },
    {
      count: 2,
      skills: ['arcana', 'history', 'nature', 'religion'],
      expertise: true,
    },
  ],
};
const IRON_MIND: GainStep = { at: 7, saves: ['wis'], saveFallback: ['int', 'cha'] };
const NATURE_CANTRIP: SpellChoice = { count: 1, lists: ['Druid'], levels: [0] };
const DRACONIC: GainStep = { languages: ['draconic'], languageFallback: true };

export const SUBCLASS_GAINS: Readonly<Record<string, readonly GainStep[]>> = {
  'Alchemist|EFA': [
    { tools: ['alchemistsSupplies', 'herbalismKit'], toolFallback: true },
  ],
  'Alchemist|TCE': [{ tools: ['alchemistsSupplies'], toolFallback: true }],
  'Arcana Domain|SCAG': [
    { skills: ['arcana'], spellChoices: [{ count: 2, lists: ['Wizard'], levels: [0] }] },
  ],
  'Arcane Archer|XGE': [
    {
      ...skill('arcana', 'nature'),
      options: [{ type: 'AS', count: 2 }],
      spellChoices: [{ count: 1, ids: ['prestidigitation', 'druidcraft'] }],
    },
    option('AS', 1, 7),
    option('AS', 1, 10),
    option('AS', 1, 15),
    option('AS', 1, 18),
  ],
  'Armorer|EFA': [{ ...HEAVY, tools: ['smithsTools'], toolFallback: true }],
  'Armorer|TCE': [{ ...HEAVY, tools: ['smithsTools'], toolFallback: true }],
  'Artillerist|EFA': [
    { weapons: ['rangedMartial'], tools: ['woodcarversTools'], toolFallback: true },
  ],
  'Artillerist|TCE': [{ tools: ['woodcarversTools'], toolFallback: true }],
  'Assassin|PHB': [{ tools: ['disguiseKit', 'poisonersKit'] }],
  'Assassin|XPHB': [{ tools: ['disguiseKit', 'poisonersKit'] }],
  'Banneret|FRHoF': [
    {
      training: [
        { count: 1, languages: true },
        { count: 1, skills: ['insight', 'intimidation', 'persuasion', 'performance'] },
      ],
    },
  ],
  'Battle Master|PHB': [
    { ...maneuvers(3), training: [{ count: 1, tools: ['toolArtisan'] }] },
    maneuvers(2, 7),
    maneuvers(2, 10),
    maneuvers(2, 15),
  ],
  'Battle Master|XPHB': [
    {
      ...maneuvers(3),
      training: [
        { count: 1, tools: ['toolArtisan'] },
        { count: 1, skills: 'class' },
      ],
    },
    maneuvers(2, 7),
    maneuvers(2, 10),
    maneuvers(2, 15),
  ],
  'Battle Smith|EFA': [
    { weapons: ['martial'], tools: ['smithsTools'], toolFallback: true },
  ],
  'Battle Smith|TCE': [
    { weapons: ['martial'], tools: ['smithsTools'], toolFallback: true },
  ],
  'Bladesinger|FRHoF': [
    {
      weapons: ['bladesinger'],
      ...skill('acrobatics', 'athletics', 'performance', 'persuasion'),
    },
  ],
  'Bladesinging|TCE': [
    {
      armor: ['light'],
      skills: ['performance'],
      training: [{ count: 1, weapons: 'oneHanded' }],
    },
  ],
  'Cartographer|EFA': [
    { tools: ['calligraphersSupplies', 'cartographersTools'], toolFallback: true },
  ],
  'Cavalier|XGE': [
    {
      training: [
        {
          count: 1,
          skills: ['animal-handling', 'history', 'insight', 'performance', 'persuasion'],
          languages: true,
        },
      ],
    },
  ],
  'Champion|PHB': [{ at: 10, styles: 'any' }],
  'Champion|XPHB': [{ at: 7, styles: 'any' }],
  'Circle of the Land|PHB': [{ spellChoices: [NATURE_CANTRIP] }],
  'Circle of the Shepherd|XGE': [{ languages: ['sylvan'] }],
  'College of Lore|PHB': [
    { training: [{ count: 3, skills: 'any' }] },
    { at: 6, spellChoices: [{ count: 2, castable: true }] },
  ],
  'College of Lore|XPHB': [
    { training: [{ count: 3, skills: 'any' }] },
    {
      at: 6,
      spellChoices: [{ count: 2, lists: ['Cleric', 'Druid', 'Wizard'], castable: true }],
    },
  ],
  'College of Spirits|RHW': [{ training: [{ count: 1, tools: ['setGaming'] }] }],
  'College of Swords|XGE': [
    {
      armor: ['medium'],
      weapons: ['scimitar'],
      styles: ['dueling', 'two-weapon-fighting'],
    },
  ],
  'College of the Moon|FRHoF': [
    {
      ...skill(
        'animal-handling',
        'insight',
        'medicine',
        'nature',
        'perception',
        'survival',
      ),
      languages: ['druidic'],
      spellChoices: [NATURE_CANTRIP],
    },
  ],
  'College of Valor|PHB': [{ armor: ['medium', 'shields'], weapons: ['martial'] }],
  'College of Valor|XPHB': [{ armor: ['medium', 'shields'], weapons: ['martial'] }],
  'Death Domain|DMG': [{ weapons: ['martial'] }],
  'Drakewarden|FTD': [DRACONIC],
  'Fey Wanderer|TCE': [skill('deception', 'performance', 'persuasion')],
  'Fey Wanderer|XPHB': [skill('deception', 'performance', 'persuasion')],
  'Forge Domain|XGE': [{ ...HEAVY, tools: ['smithsTools'] }],
  'Gloom Stalker|XGE': [IRON_MIND],
  'Gloom Stalker|XPHB': [IRON_MIND],
  'Knowledge Domain (PSA)|PSA': [KNOWLEDGE],
  'Knowledge Domain|FRHoF': [
    KNOWLEDGE,
    { at: 6, saves: ['int'], saveFallback: ['str', 'dex', 'con', 'wis', 'cha'] },
  ],
  'Knowledge Domain|PHB': [KNOWLEDGE],
  'Life Domain|PHB': [HEAVY],
  'Mastermind|XGE': [
    {
      tools: ['disguiseKit', 'forgeryKit'],
      training: [
        { count: 1, tools: ['setGaming'] },
        { count: 2, languages: true },
      ],
    },
  ],
  'Nature Domain|PHB': [
    {
      ...HEAVY,
      ...skill('animal-handling', 'nature', 'survival'),
      spellChoices: [NATURE_CANTRIP],
    },
  ],
  'Oath of the Noble Genies|FRHoF': [
    skill('acrobatics', 'intimidation', 'performance', 'persuasion'),
  ],
  'Order Domain|TCE': [{ ...HEAVY, ...skill('intimidation', 'persuasion') }],
  'Order of the Avatar|UATheMysticClass': [{ armor: ['medium', 'shields'] }],
  'Order of the Awakened|UATheMysticClass': [
    {
      training: [
        {
          count: 2,
          skills: [
            'animal-handling',
            'deception',
            'insight',
            'intimidation',
            'investigation',
            'perception',
            'persuasion',
          ],
        },
      ],
    },
  ],
  'Order of the Soul Knife|UATheMysticClass': [
    { armor: ['medium'], weapons: ['martial'] },
  ],
  'Order of the Wu Jen|UATheMysticClass': [
    {
      training: [
        {
          count: 2,
          skills: [
            'animal-handling',
            'arcana',
            'history',
            'insight',
            'medicine',
            'nature',
            'perception',
            'religion',
            'survival',
          ],
        },
      ],
    },
  ],
  'Path of the Giant|BGG': [
    {
      languages: ['giant'],
      languageFallback: true,
      spellChoices: [{ count: 1, ids: ['druidcraft', 'thaumaturgy'] }],
    },
  ],
  'Peace Domain|TCE': [skill('insight', 'performance', 'persuasion')],
  'Purple Dragon Knight (Banneret)|SCAG': [
    {
      at: 7,
      skills: ['persuasion'],
      expertise: ['persuasion'],
      skillFallback: ['animal-handling', 'insight', 'intimidation', 'performance'],
    },
  ],
  'Reanimator|RHW': [{ tools: ['alchemistsSupplies'], toolFallback: true }],
  'Rune Knight|TCE': [
    { ...option('Rune', 2), tools: ['smithsTools'], languages: ['giant'] },
    option('Rune', 1, 7),
    option('Rune', 1, 10),
    option('Rune', 1, 15),
  ],
  'Samurai|XGE': [
    {
      training: [
        {
          count: 1,
          skills: ['history', 'insight', 'performance', 'persuasion'],
          languages: true,
        },
      ],
    },
    IRON_MIND,
  ],
  'Scout|XGE': [{ skills: ['nature', 'survival'], expertise: ['nature', 'survival'] }],
  'Solidarity Domain (PSA)|PSA': [HEAVY],
  'Strength Domain (PSA)|PSA': [
    {
      ...HEAVY,
      ...skill('animal-handling', 'athletics', 'nature', 'survival'),
      spellChoices: [NATURE_CANTRIP],
    },
  ],
  'Tempest Domain|PHB': [WARRIOR],
  'The Hexblade|XGE': [{ armor: ['medium', 'shields'], weapons: ['martial'] }],
  'Twilight Domain|TCE': [WARRIOR],
  'War Domain|PHB': [WARRIOR],
  'Warrior of Mercy|XPHB': [{ skills: ['insight', 'medicine'], tools: ['herbalismKit'] }],
  'Way of Mercy|TCE': [{ skills: ['insight', 'medicine'], tools: ['herbalismKit'] }],
  'Way of the Ascendant Dragon|FTD': [DRACONIC],
  'Way of the Drunken Master|XGE': [
    { skills: ['performance'], tools: ['brewersSupplies'] },
  ],
  'Way of the Four Elements|PHB': [
    option('ED', 1),
    option('ED', 1, 6),
    option('ED', 1, 11),
    option('ED', 1, 17),
  ],
  'Way of the Kensei|XGE': [
    {
      training: [
        { count: 1, weapons: 'kenseiMelee' },
        { count: 1, weapons: 'kenseiRanged' },
        { count: 1, items: ['calligrapher-s-supplies', 'painter-s-supplies'] },
      ],
    },
    { at: 6, training: [{ count: 1, weapons: 'kensei' }] },
    { at: 11, training: [{ count: 1, weapons: 'kensei' }] },
    { at: 17, training: [{ count: 1, weapons: 'kensei' }] },
  ],
  'Zeal Domain (PSA)|PSA': [WARRIOR],
};

export function subclassGains(
  subclass: { name: string; englishName?: string; source: string } | undefined,
): readonly GainStep[] {
  return subclass
    ? (SUBCLASS_GAINS[`${subclass.englishName ?? subclass.name}|${subclass.source}`] ??
        [])
    : [];
}

export interface FeatEffect extends Training {
  speed?: NonNullable<FeatureGrants['speed']>;
}

export const FEAT_EFFECTS: Readonly<Record<string, FeatEffect>> = {
  athlete: { speed: { climb: true } },
  'boon-of-speed': { speed: { bonus: 30 } },
  chef: { tools: ['cooksUtensils'] },
  'chef-tce': { tools: ['cooksUtensils'] },
  'heavily-armored': { armor: ['heavy'] },
  'heavily-armored-phb': { armor: ['heavy'] },
  'lightly-armored': { armor: ['light', 'shields'] },
  'lightly-armored-phb': { armor: ['light'] },
  'martial-weapon-training': { weapons: ['martial'] },
  mobile: { speed: { bonus: 10 } },
  'moderately-armored': { armor: ['medium'] },
  'moderately-armored-phb': { armor: ['medium', 'shields'] },
  poisoner: { tools: ['poisonersKit'] },
  'poisoner-tce': { tools: ['poisonersKit'] },
  speedy: { speed: { bonus: 10 } },
  'squat-nimbleness': { speed: { bonus: 5 } },
};

const MARTIAL_ARTS_DICE = {
  '2014': [
    [17, 10],
    [11, 8],
    [5, 6],
    [1, 4],
  ],
  '2024': [
    [17, 12],
    [11, 10],
    [5, 8],
    [1, 6],
  ],
} as const;

const MONK_SPEED: ReadonlyArray<readonly [number, number]> = [
  [18, 30],
  [14, 25],
  [10, 20],
  [6, 15],
  [2, 10],
];

export function classFeatureGrants(
  name: string,
  edition: '2014' | '2024',
  level: number,
): FeatureGrants | undefined {
  switch (name) {
    case 'Martial Arts':
      return {
        unarmed: {
          die: MARTIAL_ARTS_DICE[edition].find(([from]) => level >= from)?.[1] ?? 4,
          dex: true,
          monk: edition,
        },
      };
    case 'Jack of All Trades':
      return { halfProficiency: edition === '2014' ? 'checks' : 'skills' };
    case 'Fast Movement':
      return { speed: { bonus: 10, when: 'noHeavy' } };
    case 'Unarmored Movement':
      return {
        speed: {
          bonus: MONK_SPEED.find(([from]) => level >= from)?.[1] ?? 0,
          when: 'unarmored',
        },
      };
    case 'Roving':
      return { speed: { bonus: 10, climb: true, swim: true, when: 'noHeavy' } };
    case 'Diamond Soul':
    case 'Disciplined Survivor':
      return { saves: ['str', 'dex', 'con', 'int', 'wis', 'cha'] };
    case 'Slippery Mind':
      return { saves: edition === '2014' ? ['wis'] : ['wis', 'cha'] };
    case 'Aura of Protection':
      return { saveAbility: 'cha' };
    default:
      return undefined;
  }
}

export const SUBCLASS_FEATURE_GRANTS: Readonly<Record<string, FeatureGrants>> = {
  'Aura of the Sentinel|TCE': { initiative: { proficiency: true } },
  'Chronurgy Magic|EGW': { initiative: { ability: 'int' } },
  'Gloom Stalker|XGE': { initiative: { ability: 'wis' } },
  'Gloom Stalker|XPHB': { initiative: { ability: 'wis' } },
  'Swashbuckler|XGE': { initiative: { ability: 'cha' } },
  'War Magic|XGE': { initiative: { ability: 'int' } },
  'Aquatic Affinity|XPHB': { speed: { swim: true } },
  'Aura of Alacrity|TCE': { speed: { bonus: 10 } },
  'Aura of Alacrity|XPHB': { speed: { bonus: 10 } },
  'Superior Mobility|XGE': { speed: { bonus: 10 } },
  'Thief|XPHB': { speed: { climb: true } },
};

type NaturalArmor = Omit<UnarmoredDefense, 'source'>;

const natural = (
  base: number,
  ability: AbilityKey | null,
  overArmor = false,
): NaturalArmor => ({
  base,
  abilities: ability ? [ability] : [],
  allowShield: true,
  ...(overArmor ? { overArmor } : {}),
});

export const NATURAL_ARMOR: Readonly<Record<string, NaturalArmor>> = {
  autognome: natural(13, 'dex'),
  'goblin-psz': natural(11, 'dex'),
  lizardfolk: natural(13, 'dex', true),
  'lizardfolk-vgm': natural(13, 'dex', true),
  'lizardfolk-dmg': natural(13, 'dex'),
  locathah: natural(12, 'dex', true),
  loxodon: natural(12, 'con', true),
  'thri-kreen': natural(13, 'dex'),
  tortle: natural(17, null, true),
  'tortle-ttp': natural(17, null, true),
};

export const FEAT_ARMOR_CLASS: Readonly<Record<string, NaturalArmor>> = {
  'dragon-hide': natural(13, 'dex'),
};

const NATURAL_WEAPONS: Readonly<Record<string, UnarmedGrant>> = {
  aarakocra: { die: 6, damageType: 'slashing' },
  'aarakocra-eepc': { die: 4, damageType: 'slashing' },
  centaur: { die: 6 },
  'centaur-mot': { die: 4 },
  'centaur-ggr': { die: 4 },
  gnoll: { die: 4, damageType: 'piercing' },
  leonin: { die: 4, damageType: 'slashing' },
  lizardfolk: { die: 6, damageType: 'slashing' },
  'lizardfolk-vgm': { die: 6, damageType: 'piercing' },
  lupin: { die: 0, damageType: 'slashing' },
  minotaur: { die: 6, damageType: 'piercing' },
  'minotaur-mot': { die: 6, damageType: 'piercing' },
  'minotaur-ggr': { die: 6, damageType: 'piercing' },
  'minotaur-amonkhet': { die: 6 },
  naga: { die: 4, damageType: 'piercing' },
  satyr: { die: 6 },
  'satyr-mot': { die: 4 },
  tabaxi: { die: 6, damageType: 'slashing' },
  'tabaxi-vgm': { die: 4, damageType: 'slashing' },
  tortle: { die: 6, damageType: 'slashing' },
  'tortle-ttp': { die: 4, damageType: 'slashing' },
};

const RESISTANT_SPECIES: ReadonlyArray<readonly [DamageType[], string]> = [
  [
    ['necrotic', 'radiant'],
    'aasimar aasimar-mpmm aasimar-vgm aasimar-dmg aasimar-fallen aasimar-protector aasimar-scourge',
  ],
  [
    ['necrotic'],
    'aetherborn dhampir elf-shadar-kai shadar-kai vampire vampire-ixalan vampire-zendikar',
  ],
  [
    ['poison'],
    'autognome duergar dwarf dwarf-phb dwarf-duergar dwarf-hill dwarf-kaladesh dwarf-mark-of-warding dwarf-mountain halfling-stout reborn-vrgr warforged warforged-erlw yuan-ti',
  ],
  [
    ['fire'],
    'flamekin genasi-fire genasi-fire-eepc tiefling-phb tiefling-baalzebul tiefling-dispater tiefling-fierna tiefling-glasya tiefling-levistus tiefling-mammon tiefling-mephistopheles tiefling-variant-devil-s-tongue tiefling-variant-hellfire tiefling-variant-infernal-legacy tiefling-variant-winged tiefling-zariel',
  ],
  [['lightning'], 'genasi-air half-elf-variant-mark-of-storm'],
  [['acid'], 'genasi-water genasi-water-eepc'],
  [['psychic'], 'githyanki githzerai kalashtar kalashtar-erlw'],
  [
    ['fire', 'psychic'],
    'goblin-psz goblin-zendikar-grotag-tribe goblin-zendikar-lavastep-tribe goblin-zendikar-tuktuk-tribe',
  ],
  [['cold'], 'goliath-mpmm goliath-vgm rimekin sea-elf triton triton-mot triton-vgm'],
  [['acid', 'poison'], 'plasmoid'],
];

const STURDY_SPECIES =
  'dwarf-phb dwarf-duergar dwarf-hill dwarf-kaladesh dwarf-mark-of-warding dwarf-mountain'.split(
    ' ',
  );

const POWERFUL_SPECIES =
  'bugbear bugbear-erlw bugbear-vgm centaur centaur-ggr centaur-mot firbolg firbolg-vgm giff goliath goliath-mpmm goliath-vgm loxodon orc-erlw orc-vgm orc-egw orc-mpmm'.split(
    ' ',
  );

const SPECIES_EXTRAS: Readonly<Record<string, FeatureGrants>> = {
  harengon: { initiative: { proficiency: true } },
  'harengon-wbtw': { initiative: { proficiency: true } },
  troglodyte: { acBonus: 1 },
  warforged: { acBonus: 1 },
  'warforged-erlw': { acBonus: 1 },
};

export function speciesGrants(id: string): FeatureGrants | undefined {
  const resist = RESISTANT_SPECIES.find(([, ids]) => ids.split(' ').includes(id))?.[0];
  const unarmed = NATURAL_WEAPONS[id];
  const grants: FeatureGrants = {
    ...SPECIES_EXTRAS[id],
    ...(resist ? { resist } : {}),
    ...(unarmed ? { unarmed } : {}),
    ...(STURDY_SPECIES.includes(id) ? { sturdy: true } : {}),
    ...(POWERFUL_SPECIES.includes(id) ? { powerful: true } : {}),
  };
  return Object.keys(grants).length ? grants : undefined;
}

const LEGACY_RESISTANCE: Readonly<Record<string, DamageType>> = {
  Abyssal: 'poison',
  Chthonic: 'necrotic',
  Infernal: 'fire',
};

export function lineageResistance(
  speciesId: string,
  lineage: string,
): DamageType | undefined {
  if (speciesId === 'tiefling') return LEGACY_RESISTANCE[lineage];
  if (speciesId !== 'dragonborn') return undefined;
  const type = lineage.split(' / ')[1]?.toLowerCase();
  return DAMAGE_TYPES.find((entry) => entry === type);
}

export const CASTER_ABILITIES: Readonly<Record<string, AbilityKey>> = {
  Artificer: 'int',
  Bard: 'cha',
  Cleric: 'wis',
  Druid: 'wis',
  Paladin: 'cha',
  Ranger: 'wis',
  Sorcerer: 'cha',
  Warlock: 'cha',
  Wizard: 'int',
  Witch: 'wis',
  Apothecary: 'int',
  Fighter: 'int',
  Rogue: 'int',
};

export const THIRD_CASTERS: Readonly<Record<string, string>> = {
  Fighter: 'Eldritch Knight',
  Rogue: 'Arcane Trickster',
};
