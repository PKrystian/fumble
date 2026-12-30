import languageData from '@/data/generated/languages.json';
import { localizeCompendiumValue } from '@/data/compendium/localizeValue';
import { normalizeSearchText } from '@/data/compendium/searchText';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import type { Locale } from '@/i18n/locales';
import { translate } from '@/i18n/translate';
import { DAMAGE_TYPES } from '@/features/dice/damage';
import { diceText } from '@/features/dice/diceText';
import type { CategoryFilter, CompendiumCategory } from './categories';
import {
  actionTimeRank,
  actionTimeValues,
  ALIGNMENT_VALUES,
  alignmentValues,
  capitalizedLabel,
  featFacet,
  masteryFacet,
  skillFacet,
  toolFacet,
  type NamedFacet,
} from './facetValues';
import { canonicalItemRarity } from './filterValues';

const SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan', 'Varies'];
const CREATURE_TYPES = [
  'Aberration',
  'Beast',
  'Celestial',
  'Construct',
  'Dragon',
  'Elemental',
  'Fey',
  'Fiend',
  'Giant',
  'Humanoid',
  'Monstrosity',
  'Ooze',
  'Plant',
  'Undead',
];
const CONDITIONS = [
  'blinded',
  'charmed',
  'deafened',
  'exhaustion',
  'frightened',
  'grappled',
  'incapacitated',
  'invisible',
  'paralyzed',
  'petrified',
  'poisoned',
  'prone',
  'restrained',
  'stunned',
  'unconscious',
];
const COMPONENTS = ['V', 'S', 'M'];
const SPACES = ['Cramped', 'Roomy', 'Vast'];
const RARITIES = [
  'Common',
  'Uncommon',
  'Rare',
  'Very Rare',
  'Legendary',
  'Artifact',
  'Varies',
  'Unknown (magic)',
];
const ABILITIES = [
  'Strength',
  'Dexterity',
  'Constitution',
  'Intelligence',
  'Wisdom',
  'Charisma',
];

function abilityFilter(id: string): CategoryFilter {
  return {
    id,
    label: `compendium.filters.labels.${id}`,
    valuesFor: (item) =>
      ABILITIES.filter((ability) =>
        new RegExp(`\\b${ability}\\b`, 'i').test(stringValue(item, id)),
      ),
    labelFor: (value, locale = 'en') =>
      localizeCompendiumValue(value, locale, 'ability') ?? value,
  };
}
const CODES: Record<string, string> = {
  D: 'dragonmark',
  DG: 'darkGift',
  AS: 'arcaneShot',
  ED: 'elementalDiscipline',
  RP: 'houseReputation',
  'FS:B': 'bardStyle',
  'FS:P': 'paladinStyle',
  'FS:R': 'rangerStyle',
};

function translatedLabel(locale: Locale, prefix: string, value: string): string {
  const key = `${prefix}.${value}`;
  const result = translate(locale, key);
  return result === key ? value : result;
}
const languageNames = [...new Set(languageData.items.map((item) => item.name))].sort(
  (a, b) => b.length - a.length,
);

export function sourceRecord(item: CompendiumEntryBase): Record<string, unknown> {
  return { ...item, ...item._filterData };
}

function stringValue(item: CompendiumEntryBase, key: string): string {
  const value = sourceRecord(item)[key];
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function rarityValues(value: string): string[] {
  if (!value) return [];
  value = canonicalItemRarity(value);
  let text = value.toLowerCase();
  const found: string[] = [];
  for (const rarity of [...RARITIES].sort((a, b) => b.length - a.length)) {
    if (text.includes(rarity.toLowerCase())) {
      found.push(rarity);
      text = text.replaceAll(rarity.toLowerCase(), ' ');
    }
  }
  return found.length ? found : [value];
}

const canonicalNames = new Map<string, Map<string, string>>();

function canonical(value: string, values: readonly string[], field: string): string {
  let known = canonicalNames.get(field);
  if (!known) {
    known = new Map(
      [...values]
        .reverse()
        .flatMap((option) =>
          [localizeCompendiumValue(option, 'pl', field) ?? option, option].map(
            (name) => [normalizeSearchText(name), option] as const,
          ),
        ),
    );
    canonicalNames.set(field, known);
  }
  return known.get(normalizeSearchText(value)) ?? value.trim();
}

export function canonicalSize(value: string): string {
  return canonical(value === 'V' ? 'Varies' : value, SIZES, 'objectSize');
}
export function canonicalCreatureType(value: string): string {
  return canonical(value, CREATURE_TYPES, 'creatureType');
}

function knownCreatureType(value: string): string {
  const type = canonicalCreatureType(value);
  return !type || CREATURE_TYPES.includes(type) ? type : 'Other';
}

export function sizeValues(value: string): string[] {
  return [
    ...new Set(
      value
        .split(/\s+(?:or|lub)\s+/i)
        .filter(Boolean)
        .map(canonicalSize),
    ),
  ];
}

function remembered(read: (value: string) => string[]): (value: string) => string[] {
  const known = new Map<string, string[]>();
  return (value) => {
    const values = known.get(value) ?? read(value);
    known.set(value, values);
    return values;
  };
}

function wordPattern(names: readonly string[], flags = ''): RegExp {
  const aliases = names.map((name) =>
    normalizeSearchText(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  );
  return new RegExp(`\\b(?:${aliases.join('|')})\\b`, flags);
}

function namedValues<T extends string>(
  values: readonly T[],
  polish: (value: T) => string,
): (value: string) => string[] {
  let dictionary = '';
  let find: (value: string) => string[];
  return (value) => {
    const current = polish(values[0]!);
    if (dictionary !== current) {
      dictionary = current;
      const patterns = values.map(
        (name) => [name, wordPattern([name, polish(name)])] as const,
      );
      find = remembered((text) => {
        const plain = normalizeSearchText(text);
        return patterns
          .filter(([, pattern]) => pattern.test(plain))
          .map(([name]) => name);
      });
    }
    return find(value);
  };
}

export const damageValues = namedValues(DAMAGE_TYPES, (type) =>
  translate('pl', `dice.damageTypes.${type}`),
);

export const conditionValues = namedValues(
  CONDITIONS,
  (condition) =>
    localizeCompendiumValue(condition, 'pl', 'conditionImmunities') ?? condition,
);

const languagePatterns = languageNames.map(
  (name) =>
    [
      name,
      wordPattern([name, localizeCompendiumValue(name, 'pl', 'languages') ?? name], 'g'),
    ] as const,
);
const ANY_LANGUAGE =
  /\b(?:all|any)\b.*\blanguages?\b|\b(?:dowoln\w*|wszystkie)\b.*\bjezyk\w*/;

export const languageValues = remembered((value) => {
  let text = normalizeSearchText(value);
  const found: string[] = [];
  if (ANY_LANGUAGE.test(text)) found.push('Any');
  for (const [name, pattern] of languagePatterns) {
    const rest = text.replace(pattern, ' ');
    if (rest === text) continue;
    found.push(name);
    text = rest;
  }
  return found;
});

const COIN_VALUES: Readonly<Record<string, number>> = {
  cp: 0.01,
  sm: 0.01,
  sp: 0.1,
  ss: 0.1,
  ep: 0.5,
  se: 0.5,
  gp: 1,
  sz: 1,
  pp: 10,
};

export function numericValue(
  value: string,
  quantity: 'number' | 'money' | 'weight' | 'distance' | 'time' = 'number',
): number | undefined {
  const text = value.trim().toLowerCase();
  if (quantity === 'time' && /^(?:instantaneous|natychmiastow)/.test(text)) return 0;
  if (quantity === 'time' && /^(?:until dispelled|do rozproszenia)/.test(text))
    return 1e12;
  if (quantity === 'distance') {
    if (/^self|^siebie|^własny/.test(text)) return 0;
    if (/^touch|^dotyk/.test(text)) return 1;
    if (/unlimited|nieogranicz/.test(text)) return 1e12;
  }
  const match = text.match(/(?:^|\s)(\d[\d,]*(?:\.\d+)?)/);
  if (!match) return undefined;
  const amount = Number(match[1]!.replaceAll(',', ''));
  if (quantity === 'money') {
    const unit = /(cp|sp|ep|gp|pp|sm|ss|se|sz)\b/.exec(text)?.[1];
    return unit ? amount * COIN_VALUES[unit]! : undefined;
  }
  if (quantity === 'weight')
    return /oz\b|uncj/.test(text)
      ? amount / 16
      : /lb\b|funt/.test(text)
        ? amount
        : undefined;
  if (quantity === 'distance')
    return /\bmil/.test(text)
      ? amount * 5280
      : /feet|foot|ft\b|stóp|stop/.test(text)
        ? amount
        : undefined;
  if (quantity === 'time') {
    if (/bonus\b|dodatkow/.test(text)) return 0.5;
    if (/reac|reakc/.test(text)) return 0.25;
    if (/round|rund/.test(text)) return amount * 6;
    if (/minut/.test(text)) return amount * 60;
    if (/hour|godzin/.test(text)) return amount * 3600;
    if (/day|dzie|dni/.test(text)) return amount * 86400;
    return /action|akcj/.test(text) ? amount * 6 : undefined;
  }
  return amount;
}

export function codeLabel(value: string = '', locale: Locale = 'en'): string {
  return value
    .split(', ')
    .map((part) =>
      CODES[part]
        ? translate(locale, `compendium.catalog.codes.${CODES[part]}`)
        : ((localizeCompendiumValue(part, locale, 'featureType') !== part
            ? localizeCompendiumValue(part, locale, 'featureType')
            : localizeCompendiumValue(part, locale, 'featCategory')) ?? part),
    )
    .join(', ');
}

function simpleFilter(id: string, key = id, split = false, field = key): CategoryFilter {
  return {
    id,
    label: `compendium.filters.labels.${id}`,
    valuesFor: (item) => {
      const value = sourceRecord(item)[key];
      return Array.isArray(value)
        ? value.filter((v): v is string => typeof v === 'string')
        : (typeof value === 'string' || typeof value === 'number') && value !== ''
          ? split
            ? String(value).split(/,\s*/).filter(Boolean)
            : [String(value)]
          : [];
    },
    labelFor: (value, locale = 'en') =>
      localizeCompendiumValue(value, locale, field) ?? value,
  };
}

function namedFilter(id: string, facet: NamedFacet): CategoryFilter {
  return {
    id,
    label: `compendium.filters.labels.${id}`,
    valuesFor: (item) => {
      const value = sourceRecord(item)[id];
      const parts = Array.isArray(value) ? value : [value];
      return [
        ...new Set(
          parts.flatMap((part) =>
            typeof part === 'string' ? facet.valuesFor(part) : [],
          ),
        ),
      ];
    },
    labelFor: (value, locale = 'en') => facet.labelFor(value, locale),
  };
}

function presence(
  id: string,
  get: (item: CompendiumEntryBase) => boolean,
): CategoryFilter {
  return {
    id,
    label: `compendium.filters.labels.${id}`,
    valuesFor: (item) => [get(item) ? 'Yes' : 'No'],
  };
}

function numberSort(
  id: string,
  field: string,
  quantity: Parameters<typeof numericValue>[1] = 'number',
): CategoryFilter {
  return {
    id,
    label: `compendium.filters.labels.${id}`,
    valuesFor: (item) => {
      const value = numericValue(stringValue(item, field), quantity);
      return value === undefined ? [] : [String(value)];
    },
    sortKey: Number,
  };
}

const MOVEMENT: Readonly<Record<string, RegExp>> = {
  fly: /\bfly\b|\blot\b/i,
  swim: /\bswim\b|pływani/i,
  climb: /\bclimb\b|wspinaczk/i,
  burrow: /\bburrow\b|kopani/i,
};

function movement(item: CompendiumEntryBase): string[] {
  const speed = stringValue(item, 'speed');
  return Object.keys(MOVEMENT).filter(
    (type) =>
      MOVEMENT[type]!.test(speed) || Number(sourceRecord(item)[`${type}Speed`]) > 0,
  );
}

function sourceData(item: CompendiumEntryBase): Record<string, unknown> {
  const value = (item as CompendiumEntryBase & { data?: Record<string, unknown> }).data;
  return (item._filterData?.data as Record<string, unknown> | undefined) ?? value ?? {};
}

function hasValues(item: CompendiumEntryBase, key: string): boolean {
  const value = sourceRecord(item)[key];
  if (Array.isArray(value)) return value.length > 0;
  return Boolean(item._present?.includes(key));
}

export function dataValueLabel(value: string, field: string, locale: Locale): string {
  const order = field === 'order' ? /^(\d+)(?:st|nd|rd|th)-Order$/.exec(value) : null;
  return order
    ? translate(locale, 'compendium.catalog.psionicOrderN', { number: order[1]! })
    : translatedLabel(locale, 'compendium.catalog.dataValues', value);
}

function dataFilter(id: string, key: string): CategoryFilter {
  return {
    id,
    label: `compendium.filters.labels.${id}`,
    valuesFor: (item) => {
      const value = sourceData(item)[key];
      return typeof value === 'string' || typeof value === 'number'
        ? [String(value)]
        : [];
    },
    labelFor: (value, locale = 'en') => dataValueLabel(value, key, locale),
  };
}

export function configureCatalog(category: CompendiumCategory): void {
  const filters = (category.filters ?? []).map((filter) => {
    if (filter.id === 'size')
      return {
        ...filter,
        valuesFor: (item: CompendiumEntryBase) => sizeValues(stringValue(item, 'size')),
        normalizeValue: canonicalSize,
        sortKey: (value: string) => SIZES.indexOf(value),
      };
    if (
      filter.id === 'creatureType' ||
      (category.id === 'bestiary' && filter.id === 'type')
    )
      return {
        ...filter,
        normalizeValue: knownCreatureType,
        labelFor: (value: string, locale: Locale = 'en') =>
          value === 'Other'
            ? translate(locale, 'compendium.catalog.otherType')
            : (localizeCompendiumValue(value, locale, 'creatureType') ?? value),
      };
    if (category.id === 'bestiary' && filter.id === 'cr')
      return {
        ...filter,
        normalizeValue: (value: string) => (value === 'Unknown' ? '-' : value),
        labelFor: (value: string, locale: Locale = 'en') =>
          value === '-' ? translate(locale, 'compendium.catalog.noCr') : value,
      };
    if (category.id === 'bestiary' && filter.id === 'alignment')
      return {
        ...filter,
        valuesFor: (item: CompendiumEntryBase) =>
          alignmentValues(stringValue(item, 'alignment')),
        sortKey: (value: string) => ALIGNMENT_VALUES.indexOf(value),
      };
    if (filter.id === 'rarity')
      return {
        ...filter,
        valuesFor: (item: CompendiumEntryBase) =>
          rarityValues(stringValue(item, 'rarity')),
        sortKey: (value: string) =>
          RARITIES.indexOf(value) < 0 ? RARITIES.length : RARITIES.indexOf(value),
      };
    if (['resistances', 'immunities', 'vulnerabilities'].includes(filter.id))
      return {
        ...filter,
        valuesFor: (item: CompendiumEntryBase) =>
          damageValues(stringValue(item, filter.id)),
        normalizeValue: (value: string) => damageValues(value)[0] ?? value,
        labelFor: (value: string, locale: Locale = 'en') =>
          translatedLabel(locale, 'dice.damageTypes', value),
        description: 'compendium.catalog.conditionalDamage',
      };
    if (filter.id === 'conditionImmunities')
      return {
        ...filter,
        valuesFor: (item: CompendiumEntryBase) =>
          conditionValues(stringValue(item, filter.id)),
        labelFor: (value: string, locale: Locale = 'en') =>
          capitalizedLabel(value, locale, 'conditionImmunities'),
      };
    if (category.id === 'bestiary' && filter.id === 'languages')
      return {
        ...filter,
        valuesFor: (item: CompendiumEntryBase) =>
          languageValues(stringValue(item, 'languages')),
        labelFor: (value: string, locale: Locale = 'en') =>
          value === 'Any'
            ? translate(locale, 'compendium.catalog.anyLanguage')
            : (localizeCompendiumValue(value, locale, 'languages') ?? value),
      };
    if (filter.id === 'featureType')
      return {
        ...filter,
        labelFor: codeLabel,
        description: 'compendium.catalog.featureTypeHint',
      };
    if (category.id === 'feats' && filter.id === 'category')
      return {
        ...filter,
        labelFor: (value: string, locale: Locale = 'en') =>
          CODES[value]
            ? codeLabel(value, locale)
            : (localizeCompendiumValue(value, locale, 'featCategory') ?? value),
      };
    return filter;
  });
  const extras: CategoryFilter[] = [];
  const extraSorts: CategoryFilter[] = [];
  if (['species', 'bestiary'].includes(category.id))
    extras.push({
      id: 'movement',
      label: 'compendium.filters.labels.movement',
      valuesFor: movement,
      labelFor: (value, locale = 'en') =>
        translatedLabel(locale, 'compendium.catalog.movement', value),
    });
  if (category.id === 'species') extraSorts.push(numberSort('speed', 'walkSpeed'));
  if (category.id === 'classes')
    extras.push(
      {
        ...simpleFilter('hitDie'),
        valuesFor: (item) => {
          const die = stringValue(item, 'hitDie');
          return /^d\d+$/.test(die) ? [die] : [];
        },
        labelFor: (value, locale = 'en') => diceText(value, locale),
        sortKey: (value) => Number(value.slice(1)),
      },
      abilityFilter('primaryAbility'),
    );
  if (category.id === 'backgrounds')
    extras.push(
      namedFilter('skills', skillFacet),
      namedFilter('tools', toolFacet),
      namedFilter('feat', featFacet),
      abilityFilter('abilityScores'),
    );
  if (['feats', 'optionalfeatures', 'facilities'].includes(category.id))
    extras.push(
      presence('prerequisite', (item) => Boolean(stringValue(item, 'prerequisite'))),
    );
  if (category.id === 'spells') {
    extras.push(
      {
        id: 'castingTime',
        label: 'compendium.filters.labels.castingTime',
        valuesFor: (item) => {
          const value = stringValue(item, 'castingTime').toLowerCase();
          if (!value) return [];
          return [
            value.includes('bonus')
              ? 'bonus'
              : value.includes('reaction')
                ? 'reaction'
                : value.includes('action')
                  ? 'action'
                  : 'long',
          ];
        },
        labelFor: (value, locale = 'en') =>
          translatedLabel(locale, 'compendium.catalog.casting', value),
      },
      {
        id: 'range',
        label: 'compendium.filters.labels.range',
        valuesFor: (item) => {
          const value = stringValue(item, 'range');
          if (!value) return [];
          return [
            /^Self/.test(value)
              ? 'self'
              : /^Touch/.test(value)
                ? 'touch'
                : /feet|mile/.test(value)
                  ? 'distance'
                  : 'special',
          ];
        },
        labelFor: (value, locale = 'en') =>
          translatedLabel(locale, 'compendium.catalog.ranges', value),
      },
      {
        id: 'components',
        label: 'compendium.filters.labels.components',
        valuesFor: (item) =>
          stringValue(item, 'components')
            .split(/,\s*/)
            .map((value) => value[0]!)
            .filter((value) => COMPONENTS.includes(value)),
        labelFor: (value, locale = 'en') =>
          translatedLabel(locale, 'compendium.catalog.components', value),
        sortKey: (value) => COMPONENTS.indexOf(value),
      },
    );
    extraSorts.push(
      numberSort('distance', 'range', 'distance'),
      numberSort('duration', 'duration', 'time'),
      numberSort('castingTime', 'castingTime', 'time'),
    );
  }
  if (['items', 'firearms'].includes(category.id)) {
    extras.push(namedFilter('mastery', masteryFacet), {
      ...simpleFilter('weaponCategory'),
      labelFor: (value, locale = 'en') =>
        capitalizedLabel(value, locale, 'weaponCategory'),
    });
    extraSorts.push(
      numberSort('value', 'value', 'money'),
      numberSort('weight', 'weight', 'weight'),
    );
  }
  if (category.id === 'bestiary') {
    extras.push(
      {
        id: 'vulnerabilities',
        label: 'compendium.filters.labels.vulnerabilities',
        valuesFor: (item) => damageValues(stringValue(item, 'vulnerabilities')),
        labelFor: (value, locale = 'en') =>
          translatedLabel(locale, 'dice.damageTypes', value),
      },
      presence('legendaryActions', (item) => hasValues(item, 'legendaryActions')),
      presence('lairActions', (item) => hasValues(item, 'lairActions')),
      presence('spellcasting', (item) => hasValues(item, 'spellcasting')),
    );
    extraSorts.push(numberSort('hp', 'hp'), numberSort('ac', 'ac'));
  }
  if (category.id === 'actions')
    extras.push({
      ...simpleFilter('time', 'time', false, 'actionTime'),
      valuesFor: (item) => actionTimeValues(stringValue(item, 'time')),
      sortKey: actionTimeRank,
    });
  if (category.id === 'deities')
    extras.push(simpleFilter('domains', 'domains', true), simpleFilter('alignment'));
  if (category.id === 'languages')
    extras.push(simpleFilter('script', 'script', false, 'languageScript'));
  if (category.id === 'facilities') {
    extras.push(
      { ...simpleFilter('level'), sortKey: Number },
      {
        ...simpleFilter('space', 'space', true),
        sortKey: (value) => SPACES.indexOf(value),
      },
      simpleFilter('orders', 'orders', true),
    );
    extraSorts.push(numberSort('level', 'level'));
  }
  if (category.id === 'recipes') {
    extras.push(simpleFilter('diet'));
    extraSorts.push(numberSort('serves', 'serves'));
  }
  if (category.id === 'objects') {
    extras.push({
      ...simpleFilter('size'),
      valuesFor: (item) => sizeValues(stringValue(item, 'size')),
      normalizeValue: canonicalSize,
      labelFor: (value, locale = 'en') =>
        localizeCompendiumValue(value, locale, 'objectSize') ?? value,
      sortKey: (value) => SIZES.indexOf(value),
    });
    extraSorts.push(numberSort('ac', 'ac'), numberSort('hp', 'hp'));
  }
  if (category.id === 'vehicles') {
    extras.push(simpleFilter('terrain', 'terrain', true));
    extraSorts.push(numberSort('cost', 'cost', 'money'), numberSort('pace', 'pace'));
  }
  if (category.id === 'decks') extraSorts.push(numberSort('cardCount', 'cardCount'));
  if (
    [
      'psionics',
      'encounters',
      'loot',
      'life',
      'names',
      'monsterfeatures',
      'homecrafts',
    ].includes(category.id)
  )
    extras.push(simpleFilter('collection'));
  if (category.id === 'psionics')
    extras.push(dataFilter('psionicType', 'type'), dataFilter('psionicOrder', 'order'));
  if (category.id === 'homecrafts')
    extras.push(
      dataFilter('difficulty', 'level'),
      dataFilter('patternType', 'patternType'),
    );
  category.filters = [
    ...filters.filter((filter) => filter.id !== 'source'),
    ...extras,
    ...filters.filter((filter) => filter.id === 'source'),
  ];
  const excluded = new Set([
    'subclass',
    'class',
    'resistances',
    'immunities',
    'conditionImmunities',
    'languages',
    'movement',
    'vulnerabilities',
    'properties',
    'prerequisite',
    'spellcasting',
    'lairActions',
    'legendaryActions',
    'components',
    'abilityScores',
    'skills',
    'tools',
    'orders',
  ]);
  category.sorts = [
    ...category.filters.filter(
      (filter) =>
        !excluded.has(filter.id) && !extraSorts.some((sort) => sort.id === filter.id),
    ),
    ...extraSorts,
  ];
  const collection = category.filters.find((filter) => filter.id === 'collection');
  if (collection)
    collection.labelFor = (value, locale = 'en') =>
      translatedLabel(locale, 'compendium.sourceData.collections', value);
}

export function featCategoryLabel(
  category: string,
  t: (key: string, vars?: Record<string, string | number>) => string,
  locale: Locale,
): string {
  return category === 'Feat' || category === 'Atut'
    ? t('compendium.detail.feat')
    : t('compendium.detail.featCategory', { category: codeLabel(category, locale) });
}
