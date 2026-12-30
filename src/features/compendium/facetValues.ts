import {
  localizeCompendiumValue,
  POLISH_SKILL_NAMES,
} from '@/data/compendium/localizeValue';
import { normalizeSearchText } from '@/data/compendium/searchText';
import type { Locale } from '@/i18n/locales';

const TOOLS: Record<string, string> = {
  "Alchemist's Supplies": 'Przybory Alchemika',
  "Any Artisan's Tools": 'Dowolne narzędzia rzemieślnicze',
  "Brewer's Supplies": 'Przybory Piwowarskie',
  "Calligrapher's Supplies": 'Przybory Kaligraficzne',
  "Carpenter's Tools": 'Narzędzia Cieśli',
  "Cartographer's Tools": 'Narzędzia Kartografa',
  "Cobbler's Tools": 'Narzędzia Szewca',
  "Cook's Utensils": 'Przybory Kuchenne',
  'Disguise Kit': 'Zestaw do Charakteryzacji',
  'Forgery Kit': 'Zestaw Fałszerza',
  'Gaming Set': 'Zestaw do Gier',
  "Glassblower's Tools": 'Narzędzia Szklarza',
  'Herbalism Kit': 'Zestaw Zielarski',
  "Jeweler's Tools": 'Narzędzia Jubilerskie',
  "Leatherworker's Tools": 'Narzędzia Skórnika',
  "Mason's Tools": 'Narzędzia Murarza',
  'Musical Instrument': 'Instrument Muzyczny',
  "Navigator's Tools": 'Narzędzia Nawigatora',
  "Painter's Supplies": 'Przybory Malarskie',
  "Poisoner's Kit": 'Zestaw Truciciela',
  "Potter's Tools": 'Narzędzia Garncarza',
  "Smith's Tools": 'Narzędzia Kowala',
  "Thieves' Tools": 'Złodziejskie Narzędzia',
  "Tinker's Tools": 'Narzędzia Majsterkowicza',
  'Vehicles (air)': 'Pojazdy (powietrzne)',
  'Vehicles (land)': 'Pojazdy (lądowe)',
  'Vehicles (space)': 'Pojazdy (kosmiczne)',
  'Vehicles (water)': 'Pojazdy (wodne)',
  "Weaver's Tools": 'Narzędzia Tkacza',
  "Woodcarver's Tools": 'Narzędzia Snycerza',
};

const FEATS: Record<string, string> = {
  'Aberrant Dragonmark': 'Aberracyjne Smocze Znamię',
  Alert: 'Czujność',
  'Any Dark Gift': 'Dowolny Mroczny Dar',
  'Child of the Sun': 'Dziecko Słońca',
  Crafter: 'Wytwórca',
  'Cult of the Dragon Initiate': 'Adept Kultu Smoka',
  'Emerald Enclave Fledgling': 'Adept Szmaragdowej Enklawy',
  'Harper Agent': 'Agent Harfiarzy',
  Healer: 'Uzdrowiciel',
  'Initiate of High Sorcery': 'Wtajemniczony Wysokiej Magii',
  "Lords' Alliance Agent": 'Agent Sojuszu Panów',
  Lucky: 'Szczęściarz',
  'Magic Initiate': 'Adept Magii',
  'Mark of Detection': 'Znak Wykrywania',
  'Mark of Finding': 'Znak Odnajdywania',
  'Mark of Handling': 'Znak Obchodzenia się',
  'Mark of Healing': 'Znak Uzdrawiania',
  'Mark of Hospitality': 'Znak Gościnności',
  'Mark of Making': 'Znak Tworzenia',
  'Mark of Passage': 'Znak Przejścia',
  'Mark of Scribing': 'Znak Pisania',
  'Mark of Sentinel': 'Znak Wartownika',
  'Mark of Shadow': 'Znak Cienia',
  'Mark of Storm': 'Znak Burzy',
  'Mark of Warding': 'Znak Osłony',
  Musician: 'Muzyk',
  'Purple Dragon Rook': 'Rekrut Purpurowych Smoków',
  'Rune Shaper': 'Kształtujący Runy',
  'Savage Attacker': 'Dziki Napastnik',
  'Scion of the Outer Planes': 'Latorośl Planów Zewnętrznych',
  'Shadowmoor Hexer': 'Zaklinacz Shadowmoor',
  'Sharp Eye': 'Bystre Oko',
  Skilled: 'Wykwalifikowany',
  'Spellfire Spark': 'Iskra Ognia Zaklęć',
  'Squire of Solamnia': 'Giermek Solamnii',
  'Strike of the Giants': 'Uderzenie Olbrzymów',
  'Strixhaven Initiate': 'Adept Strixhaven',
  Survivor: 'Ocalały',
  'Tavern Brawler': 'Karczemny Bijatyk',
  'Tireless Reveler': 'Niestrudzony Hulaka',
  Tough: 'Twardziel',
  'Tyro of the Gauntlet': 'Nowicjusz Rękawicy',
  'Vampire Hunter': 'Łowca Wampirów',
  "Vampire's Plaything": 'Zabawka Wampira',
  'Zhentarim Ruffian': 'Zbir Zhentarimów',
};

const MASTERIES: Record<string, string> = {
  Cleave: 'Rozłupanie',
  Graze: 'Muśnięcie',
  Nick: 'Zadraśnięcie',
  Push: 'Odepchnięcie',
  Sap: 'Osłabienie',
  Slow: 'Spowolnienie',
  Topple: 'Powalenie',
  Vex: 'Zmylenie',
};

export const FACET_NAMES = { feats: FEATS, masteries: MASTERIES, tools: TOOLS };

export interface NamedFacet {
  valuesFor: (value: string) => string[];
  labelFor: (value: string, locale: Locale) => string;
}

function namedFacet(names: Record<string, string>): NamedFacet {
  const known = new Map(
    Object.entries(names).flatMap(([name, polish]) => [
      [normalizeSearchText(polish), name] as const,
      [normalizeSearchText(name), name] as const,
    ]),
  );
  return {
    valuesFor: (value) => [
      ...new Set(
        value
          .replace(/\b(?:choose \d+ from|choose any \d+|\d+ z:)\s*/gi, '')
          .split(/[,;]\s*/)
          .map((part) => part.trim())
          .filter(Boolean)
          .map(
            (part) =>
              known.get(normalizeSearchText(part)) ??
              known.get(normalizeSearchText(part.replace(/\s*\(.*\)$/, ''))) ??
              part,
          ),
      ),
    ],
    labelFor: (value, locale) => (locale === 'pl' ? (names[value] ?? value) : value),
  };
}

export const skillFacet = namedFacet(POLISH_SKILL_NAMES);
export const toolFacet = namedFacet(TOOLS);
export const featFacet = namedFacet(FEATS);
export const masteryFacet = namedFacet(MASTERIES);

const ALIGNMENTS = [
  'Lawful Good',
  'Neutral Good',
  'Chaotic Good',
  'Lawful Neutral',
  'Neutral',
  'Chaotic Neutral',
  'Lawful Evil',
  'Neutral Evil',
  'Chaotic Evil',
];
export const ALIGNMENT_VALUES = [...ALIGNMENTS, 'Any Alignment', 'Unaligned'];

const ALIGNMENT_GROUPS: Record<string, (alignment: string) => boolean> = {
  'Any Evil Alignment': (alignment) => alignment.endsWith('Evil'),
  'Any Non-Good Alignment': (alignment) => !alignment.endsWith('Good'),
  'Any Non-Lawful Alignment': (alignment) => !alignment.startsWith('Lawful'),
  'Any Chaotic Alignment': (alignment) => alignment.startsWith('Chaotic'),
  'Any Neutral Alignment': (alignment) => alignment.includes('Neutral'),
};

export function alignmentValues(value: string): string[] {
  return [
    ...new Set(
      value.split(' or ').flatMap((part) => {
        const group = ALIGNMENT_GROUPS[part];
        if (group) return ALIGNMENTS.filter(group);
        return ALIGNMENT_VALUES.includes(part) ? [part] : [];
      }),
    ),
  ];
}

const TIME_ORDER = ['1 action', '1 bonus action', '1 reaction', 'Free', 'Varies'];

export function actionTimeValues(value: string): string[] {
  return value.split(' or ').filter(Boolean);
}

export function actionTimeRank(value: string): number {
  const rank = TIME_ORDER.indexOf(value);
  return rank < 0 ? TIME_ORDER.length : rank;
}

export function capitalizedLabel(value: string, locale: Locale, field: string): string {
  const label = localizeCompendiumValue(value, locale, field) ?? '';
  return label.charAt(0).toLocaleUpperCase(locale) + label.slice(1);
}
