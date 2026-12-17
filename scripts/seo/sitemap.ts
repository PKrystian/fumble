import '../../src/i18n/allDictionaries';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from '../../src/i18n/locales';
import {
  getCompendiumCategorySeo,
  getCompendiumEntrySeo,
} from '../../src/data/compendium/seo';
import {
  compendiumPrintingSeo,
  isCompendiumSubclassIndexable,
} from '../../src/data/compendium/indexability';
import type {
  ClassSubclass,
  CompendiumEntryBase,
  MonsterEntry,
} from '../../src/data/compendium/types';
import type { Entry } from '../../src/data/compendium/entry';
import type { MonsterSnapshot } from '../../src/data/compendium/monsterSnapshot';
import { referencePreview } from '../../src/data/compendium/referencePreview';
import { bookAnchorHash } from '../../src/features/books/readerAnchor';
import { localizeItems, localizeSubclasses } from '../../src/data/compendium/localize';
import { localizeCompendiumValue } from '../../src/data/compendium/localizeValue';
import {
  IMAGE_HOST,
  imageUrl,
  PRIMARY_IMAGE_HEIGHT,
  PRIMARY_IMAGE_WIDTH,
} from '../../src/data/compendium/images';
import { withEnglishName } from '../../src/data/compendium/searchText';
import { translate } from '../../src/i18n/translate';
import { removeScriptElements } from '../../src/seo/removeScriptElements';
import {
  CAMPAIGN_MAPS,
  expandRevealedRanges,
  getHexGridPath,
} from '../../src/features/campaign-map/maps';
import { renderWikiArticle } from '../wiki/render';
import { generateCompendiumChunks } from '../vite/compendiumChunks';
import {
  fumbleHomebrewItems,
  fumbleParentClassId,
} from '../../src/features/homebrew/fumbleHomebrew';
import { slugify } from '../../src/data/transform/util';
import { GUIDE_SLUGS } from '../../src/features/guides/articles';
import {
  comparePairs,
  compareRows,
  isCompareCategory,
  relatedPairs,
  textChanged,
  type ComparableItem,
  type CompareFormat,
} from '../../src/features/compare/compare';
import { PREMADE_CLASSES, PREMADE_NAMES } from '../../src/features/guides/ids';
import { normalizeBookChapterTitles } from '../../src/features/books/chapterTitle';
import {
  isWikiPageIndexable,
  WIKI_CONTENT_LOCALE,
} from '../../src/features/wiki/indexability';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SITE_URL = 'https://fumble.krystianpinczak.com';
const GENERATED_DIR = join(ROOT, 'src/data/generated');
const OUT_DIR = join(ROOT, 'dist');
const ASSETS_DIR = join(OUT_DIR, 'assets');
const ASSET_FILES = existsSync(ASSETS_DIR) ? readdirSync(ASSETS_DIR) : [];
const COMPENDIUM_CHUNKS = generateCompendiumChunks(ROOT);
const GOOGLE_VERIFICATION = process.env.GOOGLE_SITE_VERIFICATION;
const BING_VERIFICATION = process.env.BING_SITE_VERIFICATION;

interface PageInfo {
  path: string;
  title: string;
  description: string;
  content?: string;
  wikiHtml?: string;
  discoverable?: boolean;
  heading?: string;
  linkTitle?: string;
  breadcrumbTitle?: string;
  modified?: string;
  image?: string;
  kind: 'website' | 'article' | 'book';
  indexable?: boolean;
  redirectTo?: string;
  canonicalTo?: string;
  links?: Array<{ path: string; title: string }>;
  sections?: Array<{ title: string; text: string }>;
  html?: string;
  appendix?: { title: string; entry: Entry };
  staticOnly?: boolean;
  monster?: MonsterEntry;
  chapter?: Entry;
  source?: { label: string; bookId?: string; page?: number; name: string };
  parent?: { path: string; title: string };
}

interface StaticEntryRenderer {
  renderPublicPage: (path: string) => string | null;
  renderToolGuide: (path: string) => string;
  renderStaticShell: (content: string, path: string) => string;
  renderBookChapter: (entry: Entry, path: string) => string;
  renderMonster: (monster: MonsterEntry, path: string) => string;
}

interface CompendiumItem {
  id: string;
  name: string;
  englishName?: string;
  srd: boolean;
  hidden?: boolean;
  otherVersions?: Array<{ id: string; source: string }>;
  entries?: unknown;
  body?: unknown;
  subtitle?: unknown;
  source: string;
  [key: string]: unknown;
}

interface CompendiumFile {
  meta?: { generatedAt?: string };
  items?: CompendiumItem[];
}

interface Book {
  id: string;
  type: 'book' | 'adventure';
  name: string;
  author?: string;
  storyline?: string;
  cover?: string;
  contents: BookChapter[];
}

interface BookChapter {
  id?: string;
  name?: string;
  headers?: Array<string | { header?: string }>;
  entries?: unknown;
  [key: string]: unknown;
}

interface WikiPage {
  campaignId?: string;
  slug: string;
  title: string;
  category?: string;
  html?: string;
}

interface WikiCampaign {
  id: string;
  title: string;
  pages?: WikiPage[];
}

const STATIC_PAGES: PageInfo[] = [
  {
    path: '/site-map',
    title: 'Site map - Fumble',
    description: 'Browse Fumble pages and complete Compendium catalogs.',
    kind: 'website',
  },
  {
    path: '/changelog',
    title: 'Changelog - Fumble',
    description: 'Release history of the Fumble toolkit.',
    kind: 'website',
  },
  {
    path: '/',
    title: 'Free D&D 2024 Character Sheet, Compendium, DM Tools - Fumble',
    heading: 'Fumble',
    description:
      'Free D&D 2024 toolkit, no login: character sheet and creator, spells and monsters compendium, dice roller, initiative tracker, encounter builder, battle map.',
    kind: 'website',
  },
  {
    path: '/character',
    title: 'Character Sheets - Fumble',
    description: 'Create and manage private D&D 2024 character sheets in your browser.',
    kind: 'website',
  },
  {
    path: '/character/new',
    title: 'Free D&D 2024 Character Creator - Fumble',
    description:
      'Create a D&D 2024 character step by step for free: class, background, species, ability scores, skills, starting equipment, and spells.',
    kind: 'website',
  },
  {
    path: '/spellbooks',
    title: 'Spellbooks - Fumble',
    description:
      'Track known and prepared D&D 2024 and 2014 spells, limits, save DC, and spell slots.',
    kind: 'website',
  },
  {
    path: '/plans',
    title: 'D&D Character Level Planner - Fumble',
    description:
      'Plan a D&D character from level 1 to 20, including multiclassing, features, hit points, and spell slots at every level.',
    kind: 'website',
  },
  {
    path: '/spell-cards',
    title: 'Printable D&D Spell Cards - Fumble',
    description:
      'Print D&D 2024 and 2014 spell cards or save them as PDF, from a spellbook or any spells you pick.',
    kind: 'website',
  },
  {
    path: '/crafting',
    title: 'D&D 2024 Crafting and Downtime Calculator - Fumble',
    description:
      'Work out D&D 2024 crafting time and cost for gear, magic items, spell scrolls, and potions of healing, then track the days on a character sheet.',
    kind: 'website',
  },
  {
    path: '/bastions',
    title: 'D&D 2024 Bastion Tracker - Fumble',
    description:
      'Track D&D 2024 bastions: special and basic facilities, orders, bastion turns, defenders, and events.',
    kind: 'website',
  },
  {
    path: '/stat-generator',
    title: 'Ability Score Generator - Fumble',
    description:
      'Generate D&D ability scores by rolling 4d6, the standard array, point buy, or manual entry, with background bonuses.',
    kind: 'website',
  },
  {
    path: '/backstory',
    title: 'Character Backstory Generator - Fumble',
    description:
      'Roll a D&D character backstory with the This Is Your Life tables: parents, siblings, childhood, and life events.',
    kind: 'website',
  },
  {
    path: '/compendium',
    title: 'D&D 2024 Compendium - Fumble',
    description: 'Browse spells, items, creatures, classes, rules, and more.',
    kind: 'website',
  },
  {
    path: '/homebrew',
    title: 'Homebrew - Fumble',
    description: 'Create, import, translate, and manage local D&D homebrew content.',
    kind: 'website',
  },
  {
    path: '/dm/party',
    title: 'Party overview - Fumble',
    description: 'See the whole party at a glance and add it to initiative.',
    kind: 'website',
  },
  {
    path: '/favorites',
    title: 'Favorites and notes - Fumble',
    description: 'Your favorite compendium entries and your notes on them.',
    kind: 'website',
  },
  {
    path: '/settings',
    title: 'Settings - Fumble',
    description:
      'Choose the content edition and campaign in use, adjust reading, and install Fumble as an app.',
    kind: 'website',
  },
  {
    path: '/guides',
    title: 'D&D guides - Fumble',
    description:
      'Plain guides for new Dungeons & Dragons players and Dungeon Masters with the 2024 rules.',
    kind: 'website',
  },
  {
    path: '/guides/first-character',
    title: 'How to make your first D&D 2024 character - Fumble',
    description:
      'A step by step guide to your first Dungeons & Dragons character with the 2024 rules: class, background, species, ability scores, skills, equipment, and spells.',
    kind: 'article',
  },
  {
    path: '/premade-characters',
    title: 'Premade D&D 2024 characters for level 1 - Fumble',
    description:
      'Twelve ready level 1 characters for the D&D 2024 rules, one for every class, built from the free SRD 5.2.',
    kind: 'website',
  },
  {
    path: '/campaigns',
    title: 'D&D Campaign Settings: Sources, Bans, and House Rules - Fumble',
    description:
      'Set the D&D sources, banned options, multiclassing, and house rules for your campaign, share them with players, and see only what your table allows.',
    kind: 'website',
  },
  {
    path: '/fumble-homebrew',
    title: 'Fumble Homebrew Library - Fumble',
    description: 'Browse campaign homebrew maintained by the Fumble creators.',
    kind: 'website',
  },
  {
    path: '/books',
    title: 'D&D Books - Fumble',
    description: 'Browse and read indexed Dungeons & Dragons books and adventures.',
    kind: 'website',
  },
  {
    path: '/dice',
    title: 'Dice Roller - Fumble',
    description: 'Roll D&D dice, expressions, and reusable dice pools in your browser.',
    kind: 'website',
  },
  {
    path: '/damage-calculator',
    title: 'D&D Damage per Round Calculator - Fumble',
    description:
      'Calculate D&D damage per round with hit chance, critical hits, advantage, saving throw spells, and resistance, and compare builds.',
    kind: 'website',
  },
  {
    path: '/data',
    title: 'Data Backup - Fumble',
    description: 'Export or restore all local Fumble data in one backup file.',
    kind: 'website',
  },
  {
    path: '/session-log',
    title: 'Session Log - Fumble',
    description: 'Keep local D&D session transcripts, notes, and summaries.',
    kind: 'website',
  },
  {
    path: '/discord',
    title: 'D&D Discord Webhook for Rolls and Combat - Fumble',
    description:
      'Send D&D dice rolls, initiative turns, rounds, loot, level ups, and live session links to a Discord channel with a webhook, straight from your browser.',
    kind: 'website',
  },
  {
    path: '/live',
    title: 'Live D&D Session for Players and DM - Fumble',
    description:
      'Connect D&D players with the Dungeon Master in the browser. Player hit points, armor class, conditions, and dice rolls appear live on the DM screen and in initiative, without an account.',
    kind: 'website',
  },
  {
    path: '/schedule',
    title: 'D&D Session Scheduler and Recaps - Fumble',
    description:
      'Plan D&D game nights with real dates, repeat weekly sessions, export them to Google Calendar, link session log recaps, and share the schedule with players.',
    kind: 'website',
  },
  {
    path: '/npcs',
    title: 'D&D NPC Tracker - Fumble',
    description:
      'D&D NPC tracker: appearance, voice, personality, motivation, and secrets with random ideas, linked factions, stat blocks, relationships, and meetings.',
    kind: 'website',
  },
  {
    path: '/session-zero',
    title: 'D&D Session Zero Tools - Fumble',
    description:
      'Session zero tools for D&D: lines and veils checklist, campaign expectations, safety tools, combined player answers, and X-Card and Script Change cards.',
    kind: 'website',
  },
  {
    path: '/factions',
    title: 'D&D Faction Tracker - Fumble',
    description:
      'Track D&D factions: party standing and renown with ranks, progress clocks for faction goals, faction turns, members, relations, and history.',
    kind: 'website',
  },
  {
    path: '/calendar',
    title: 'D&D Campaign Calendar - Fumble',
    description:
      'Track the in-game date with the Calendar of Harptos, Galifar, or your own calendar, plan events, roll the weather, and calculate travel time.',
    kind: 'website',
  },
  {
    path: '/dm/battle-map',
    title: 'D&D Battle Map with Fog of War - Fumble',
    description:
      'Run D&D fights on a simple grid: tokens from the initiative tracker, fog of war, distance in feet, and a separate view for players on a second screen.',
    kind: 'website',
  },
  {
    path: '/dm/battle-map/players',
    title: 'Battle Map for players - Fumble',
    description: 'The battle map as the players see it.',
    kind: 'website',
  },
  {
    path: '/dm/initiative',
    title: 'Initiative Tracker - Fumble',
    description:
      'Track initiative, rounds, hit points, and combatants for D&D encounters.',
    kind: 'website',
  },
  {
    path: '/share',
    title: 'Shared with you - Fumble',
    description:
      'Someone sent you something from Fumble. Add it to the tools in this browser.',
    kind: 'website',
  },
  {
    path: '/dm/initiative/players',
    title: 'Player screen - Fumble',
    description:
      'Turn order for players on a second screen, without monster hit points or armor class.',
    kind: 'website',
  },
  {
    path: '/dm/loot',
    title: 'Loot Generator - Fumble',
    description: 'Generate D&D treasure and party rewards by tier and rarity.',
    kind: 'website',
  },
  {
    path: '/dm/treasury',
    title: 'D&D Party Treasury and Loot Split - Fumble',
    description:
      'Collect D&D loot in a party treasury, split coins evenly, hand out items, and send each player a loot link for their character sheet.',
    kind: 'website',
  },
  {
    path: '/dm/shops',
    title: 'D&D Shop and Tavern Generator - Fumble',
    description:
      'Generate D&D magic item shops, spell scroll shops, smiths, general stores, and taverns with prices, stock, and rumors.',
    kind: 'website',
  },
  {
    path: '/dm/names',
    title: 'D&D Name Generator - Fumble',
    description:
      'Generate names for D&D characters and NPCs from the official name tables.',
    kind: 'website',
  },
  {
    path: '/dm/decks',
    title: 'Deck of Many Things and Card Decks - Fumble',
    description:
      'Draw cards from the Deck of Many Things, Tarokka, and other D&D decks, with history and reshuffling.',
    kind: 'website',
  },
  {
    path: '/dm/screen',
    title: 'D&D DM Screen - Fumble',
    description:
      'A customizable D&D DM screen with initiative, party overview, dice, conditions, pinned rules, random tables, and notes.',
    kind: 'website',
  },
  {
    path: '/dm/tables',
    title: 'Custom Random Tables for D&D - Fumble',
    description:
      'Create your own random tables for D&D, roll them with one click, and nest dice and other tables in the results.',
    kind: 'website',
  },
  {
    path: '/dm/encounter',
    title: 'Encounter Calculator - Fumble',
    description: 'Build D&D encounters and compare monster XP with the party budget.',
    kind: 'website',
  },
  {
    path: '/dm/monster-builder',
    title: 'D&D Monster Builder and CR Calculator - Fumble',
    description:
      'Build a D&D monster stat block, calculate its challenge rating from HP, AC, damage, and attack bonus, and save it as homebrew.',
    kind: 'website',
  },
  {
    path: '/dm/monster-cards',
    title: 'Printable D&D Monster Cards - Fumble',
    description:
      'Print D&D 2024 and 2014 monster cards or save them as PDF, from a saved encounter or any creatures you pick.',
    kind: 'website',
  },
  {
    path: '/dm/soundboard',
    title: 'Soundboard - Fumble',
    description: 'Organize and play local campaign ambience and combat tracks.',
    kind: 'website',
  },
  {
    path: '/wiki',
    title: 'Campaign Wiki - Fumble',
    description: 'Browse the Fumble campaign wiki generated from an Obsidian vault.',
    kind: 'website',
  },
  {
    path: '/legal',
    title: 'Legal Information - Fumble',
    description:
      'Privacy, terms, licenses, and external connection information for Fumble.',
    kind: 'website',
  },
  {
    path: '/legal/privacy',
    title: 'Privacy - Fumble',
    description: 'How Fumble stores local data and protects user privacy.',
    kind: 'article',
  },
  {
    path: '/legal/connections',
    title: 'External Connections - Fumble',
    description:
      'The external services Fumble can contact and when those requests occur.',
    kind: 'article',
  },
  {
    path: '/legal/terms',
    title: 'Terms - Fumble',
    description: 'Terms governing use of the free and unofficial Fumble toolkit.',
    kind: 'article',
  },
  {
    path: '/legal/licenses',
    title: 'Licenses - Fumble',
    description: 'Open source and third-party license information for Fumble.',
    kind: 'article',
  },
  {
    path: '/legal/accessibility',
    title: 'Accessibility - Fumble',
    description:
      'Accessibility goals, known limitations, and barrier reporting for Fumble.',
    kind: 'article',
  },
  {
    path: '/legal/contact',
    title: 'Owner and Contact - Fumble',
    description:
      'Owner, contact, security reporting, and content removal channels for Fumble.',
    kind: 'article',
  },
];

const LEGACY_REDIRECTS: Record<string, string> = {
  '/compendium/items/danoth-s-visor': '/compendium/items/danoth-s-visor-dormant',
  '/compendium/bestiary/mwaxanar': '/compendium/bestiary/mwaxanare',
};

const LEGACY_NON_INDEXABLE_PATHS = [
  '/compendium/bestiary/mind-flayer-nothic',
  '/compendium/tables/random-magic-items-armaments',
  '/compendium/languages/telepatia-30-metr-w',
  '/compendium/languages/piekielny-i-pierwotny',
];

const COMPENDIUM_CATEGORIES = new Set([
  'actions',
  'backgrounds',
  'bestiary',
  'boons',
  'charoptions',
  'classes',
  'conditions',
  'cultsboons',
  'decks',
  'deities',
  'facilities',
  'feats',
  'firearms',
  'hazards',
  'items',
  'languages',
  'masteries',
  'objects',
  'optionalfeatures',
  'recipes',
  'rules',
  'senses',
  'skills',
  'species',
  'spells',
  'tables',
  'vehicles',
  'psionics',
  'encounters',
  'loot',
  'life',
  'names',
  'monsterfeatures',
  'homecrafts',
]);

const POLISH_CATEGORY_TITLES: Record<string, string> = {
  actions: 'akcje',
  backgrounds: 'pochodzenia',
  bestiary: 'bestiariusz',
  boons: 'dary',
  charoptions: 'opcje postaci',
  classes: 'klasy',
  conditions: 'stany',
  cultsboons: 'kulty i dary',
  decks: 'talie',
  deities: 'bóstwa',
  facilities: 'bastiony',
  feats: 'atuty',
  firearms: 'broń palna',
  hazards: 'zagrożenia',
  items: 'przedmioty',
  languages: 'języki',
  masteries: 'biegłości broni',
  objects: 'obiekty',
  optionalfeatures: 'cechy opcjonalne',
  recipes: 'receptury',
  rules: 'zasady',
  senses: 'zmysły',
  skills: 'umiejętności',
  species: 'gatunki',
  spells: 'czary',
  tables: 'tabele',
  vehicles: 'pojazdy',
  psionics: 'psionika',
  encounters: 'spotkania',
  loot: 'tabele łupów',
  life: 'tabele życia',
  names: 'imiona',
  monsterfeatures: 'cechy potworów',
  homecrafts: 'rzemiosło',
};

const SOURCE_NAMES = JSON.parse(
  readFileSync(join(GENERATED_DIR, 'sources.json'), 'utf8'),
) as Record<string, string>;
const POLISH_SOURCE_NAMES = existsSync(join(GENERATED_DIR, 'pl', 'sources.json'))
  ? (JSON.parse(
      readFileSync(join(GENERATED_DIR, 'pl', 'sources.json'), 'utf8'),
    ) as Record<string, string>)
  : {};
const BOOKS = JSON.parse(
  readFileSync(join(GENERATED_DIR, 'books.json'), 'utf8'),
) as Array<{ id: string; source: string }>;
const BOOK_IDS_BY_SOURCE = new Map(BOOKS.map((book) => [book.source, book.id]));
const POLISH_BOOKS = existsSync(join(GENERATED_DIR, 'pl', 'books.json'))
  ? (JSON.parse(readFileSync(join(GENERATED_DIR, 'pl', 'books.json'), 'utf8')) as Record<
      string,
      { name?: string }
    >)
  : {};
for (const book of BOOKS) {
  const translatedName = POLISH_BOOKS[book.id]?.name;
  if (translatedName) POLISH_SOURCE_NAMES[book.source] = translatedName;
}

function sourceLabel(code: string, locale: Locale): string {
  const names = locale === 'pl' ? POLISH_SOURCE_NAMES : SOURCE_NAMES;
  return names[code] ?? code;
}

function campaignName(id: string, fallback: string, locale: Locale): string {
  const key =
    id === 'grobowiec-zaglady' ? 'wiki.campaigns.tombOfAnnihilation' : undefined;
  if (!key) return fallback;
  const value = translate(locale, key);
  return value === key ? fallback : value;
}

const POLISH_STATIC_PAGES: Record<string, Pick<PageInfo, 'title' | 'description'>> = {
  '/': {
    title: 'Karta postaci D&D 2024, kompendium i narzędzia MG - Fumble',
    description:
      'Darmowe narzędzia D&D 2024 bez logowania: karta i kreator postaci, kompendium zaklęć i potworów, kości, inicjatywa, kreator spotkań i mapa bitwy.',
  },
  '/character': {
    title: 'Karty postaci - Fumble',
    description:
      'Twórz i przechowuj prywatne karty postaci D&D 2024 w swojej przeglądarce.',
  },
  '/character/new': {
    title: 'Darmowy kreator postaci D&D 2024 - Fumble',
    description:
      'Stwórz za darmo postać D&D 2024 krok po kroku: klasa, pochodzenie, gatunek, wartości cech, umiejętności, wyposażenie startowe i zaklęcia.',
  },
  '/spellbooks': {
    title: 'Księgi zaklęć - Fumble',
    description:
      'Śledź znane i przygotowane zaklęcia D&D 2024 i 2014, limity, ST i komórki zaklęć.',
  },
  '/plans': {
    title: 'Planer rozwoju postaci D&D - Fumble',
    description:
      'Zaplanuj postać D&D od 1. do 20. poziomu, z wieloklasowością, cechami, punktami wytrzymałości i komórkami zaklęć na każdym poziomie.',
  },
  '/spell-cards': {
    title: 'Karty zaklęć D&D do druku - Fumble',
    description:
      'Wydrukuj karty zaklęć D&D 2024 i 2014 albo zapisz je jako PDF, z księgi zaklęć lub z wybranych zaklęć.',
  },
  '/crafting': {
    title: 'Kalkulator rzemiosła i czasu wolnego D&D 2024 - Fumble',
    description:
      'Policz czas i koszt wytwarzania ekwipunku, magicznych przedmiotów, zwojów i mikstur leczenia w D&D 2024 i śledź dni na karcie postaci.',
  },
  '/bastions': {
    title: 'Bastiony D&D 2024 - Fumble',
    description:
      'Prowadź bastiony D&D 2024: pomieszczenia specjalne i podstawowe, rozkazy, tury bastionu, obrońców i wydarzenia.',
  },
  '/stat-generator': {
    title: 'Generator cech - Fumble',
    description:
      'Wygeneruj wartości cech postaci D&D rzutem 4k6, standardowym zestawem, kupowaniem punktów lub ręcznie, z premiami tła.',
  },
  '/backstory': {
    title: 'Generator historii postaci - Fumble',
    description:
      'Wylosuj historię postaci D&D z tabel Oto twoje życie: rodzice, rodzeństwo, dzieciństwo i wydarzenia.',
  },
  '/compendium': {
    title: 'Kompendium D&D 2024 - Fumble',
    description: 'Przeglądaj czary, przedmioty, stworzenia, klasy, zasady i inne treści.',
  },
  '/homebrew': {
    title: 'Zawartość własna - Fumble',
    description: 'Twórz, importuj, tłumacz i przechowuj lokalną zawartość do D&D.',
  },
  '/campaigns': {
    title: 'Ustawienia kampanii D&D: źródła, zakazy i zasady domowe - Fumble',
    description:
      'Ustal źródła D&D, zakazane opcje, multiklasowanie i zasady domowe kampanii, udostępnij je graczom i widz tylko to, na co pozwala stół.',
  },
  '/fumble-homebrew': {
    title: 'Biblioteka homebrew Fumble - Fumble',
    description: 'Przeglądaj homebrew kampanii utrzymywane przez twórców Fumble.',
  },
  '/books': {
    title: 'Księgi D&D - Fumble',
    description: 'Przeglądaj zindeksowane podręczniki i przygody Dungeons & Dragons.',
  },
  '/dice': {
    title: 'Rzuty kośćmi - Fumble',
    description: 'Wykonuj rzuty kośćmi, wyrażenia i zapisane pule w przeglądarce.',
  },
  '/damage-calculator': {
    title: 'Kalkulator obrażeń na rundę D&D - Fumble',
    description:
      'Oblicz obrażenia na rundę w D&D z szansą trafienia, trafieniami krytycznymi, przewagą, zaklęciami z rzutem obronnym i odpornością oraz porównaj buildy.',
  },
  '/data': {
    title: 'Kopia danych - Fumble',
    description: 'Eksportuj lub przywracaj wszystkie lokalne dane Fumble w jednym pliku.',
  },
  '/session-log': {
    title: 'Dziennik sesji - Fumble',
    description: 'Przechowuj lokalne transkrypcje, notatki i podsumowania sesji D&D.',
  },
  '/discord': {
    title: 'Webhook Discorda do rzutów i walki w D&D - Fumble',
    description:
      'Wysyłaj rzuty kośćmi D&D, tury inicjatywy, rundy, łupy, awanse i linki do sesji na żywo na kanał Discorda przez webhook, prosto z przeglądarki.',
  },
  '/live': {
    title: 'Sesja D&D na żywo dla graczy i MG - Fumble',
    description:
      'Połącz graczy D&D z Mistrzem Gry w przeglądarce. Punkty wytrzymałości, KP, stany i rzuty graczy pojawiają się na żywo na ekranie MG i w inicjatywie, bez zakładania konta.',
  },
  '/schedule': {
    title: 'Harmonogram sesji D&D z podsumowaniami - Fumble',
    description:
      'Planuj spotkania D&D z prawdziwymi datami, powtarzaj sesje co tydzień, eksportuj je do Kalendarza Google, łącz podsumowania z dziennika i udostępniaj harmonogram graczom.',
  },
  '/npcs': {
    title: 'Bohaterowie niezależni D&D - Fumble',
    description:
      'Notatnik BN do D&D: wygląd, głos, osobowość, motywacja i sekrety z losowymi pomysłami, powiązane frakcje, statystyki, relacje i spotkania.',
  },
  '/session-zero': {
    title: 'Narzędzia na sesję zero D&D - Fumble',
    description:
      'Narzędzia na sesję zero do D&D: lista linii i zasłon, oczekiwania wobec kampanii, narzędzia bezpieczeństwa, odpowiedzi graczy oraz karty X i zmiany scenariusza.',
  },
  '/factions': {
    title: 'Tracker frakcji D&D - Fumble',
    description:
      'Śledź frakcje w D&D: reputację i renomę drużyny z rangami, zegary celów, tury frakcji, członków, relacje i historię.',
  },
  '/calendar': {
    title: 'Kalendarz kampanii D&D - Fumble',
    description:
      'Śledź datę w świecie gry z Kalendarzem Harptosa, Galifaru albo własnym, planuj wydarzenia, losuj pogodę i obliczaj czas podróży.',
  },
  '/dm/battle-map': {
    title: 'Mapa bitwy D&D z mgłą wojny - Fumble',
    description:
      'Prowadź walki D&D na prostej siatce: żetony z Inicjatywy, mgła wojny, odległości w stopach i osobny widok dla graczy na drugim ekranie.',
  },
  '/dm/initiative': {
    title: 'Inicjatywa - Fumble',
    description: 'Śledź inicjatywę, rundy, punkty wytrzymałości i uczestników starcia.',
  },
  '/dm/loot': {
    title: 'Generator łupów - Fumble',
    description: 'Generuj skarby i nagrody dla drużyny według poziomu i rzadkości.',
  },
  '/dm/treasury': {
    title: 'Skarbnica drużyny i podział łupów D&D - Fumble',
    description:
      'Zbieraj łupy D&D w skarbnicy drużyny, dziel monety po równo, rozdawaj przedmioty i wysyłaj graczom linki z łupami do kart postaci.',
  },
  '/dm/shops': {
    title: 'Generator sklepów i karczm D&D - Fumble',
    description:
      'Generuj sklepy z magicznymi przedmiotami D&D, skryptoria ze zwojami zaklęć, kuźnie, sklepy ogólne i karczmy z cenami, towarem i plotkami.',
  },
  '/dm/names': {
    title: 'Generator imion D&D - Fumble',
    description: 'Generuj imiona postaci i BN-ów D&D z oficjalnych tabel imion.',
  },
  '/dm/decks': {
    title: 'Talia Wielu Rzeczy i inne talie - Fumble',
    description:
      'Dobieraj karty z Talii Wielu Rzeczy, Tarokki i innych talii D&D, z historią i tasowaniem.',
  },
  '/dm/screen': {
    title: 'Ekran MG do D&D - Fumble',
    description:
      'Własny ekran MG do D&D z inicjatywą, przeglądem drużyny, kośćmi, stanami, przypiętymi zasadami, tabelami losowymi i notatkami.',
  },
  '/dm/tables': {
    title: 'Własne tabele losowe D&D - Fumble',
    description:
      'Twórz własne tabele losowe do D&D, rzucaj na nie jednym kliknięciem i zagnieżdżaj w wynikach kości oraz inne tabele.',
  },
  '/dm/encounter': {
    title: 'Kalkulator starć - Fumble',
    description: 'Buduj starcia D&D i porównuj PD potworów z budżetem drużyny.',
  },
  '/dm/monster-builder': {
    title: 'Kreator potworów i kalkulator SW D&D - Fumble',
    description:
      'Stwórz statblock potwora D&D, policz jego skalę wyzwania z PW, KP, obrażeń i premii do ataku i zapisz go jako zawartość własną.',
  },
  '/dm/monster-cards': {
    title: 'Karty potworów D&D do druku - Fumble',
    description:
      'Wydrukuj karty potworów D&D 2024 i 2014 albo zapisz je jako PDF, z zapisanego starcia lub z wybranych stworzeń.',
  },
  '/dm/soundboard': {
    title: 'Panel dźwięków - Fumble',
    description: 'Organizuj muzykę kampanii i walki w jednym panelu.',
  },
  '/wiki': {
    title: 'Wiki kampanii - Fumble',
    description: 'Przeglądaj wiki kampanii Fumble wygenerowaną z repozytorium Obsidian.',
  },
  '/legal': {
    title: 'Informacje prawne - Fumble',
    description: 'Prywatność, warunki, licencje i informacje o połączeniach Fumble.',
  },
  '/legal/privacy': {
    title: 'Prywatność - Fumble',
    description: 'Jak Fumble przechowuje dane lokalne i chroni prywatność użytkownika.',
  },
  '/legal/connections': {
    title: 'Połączenia zewnętrzne - Fumble',
    description: 'Usługi zewnętrzne, z którymi Fumble może się łączyć.',
  },
  '/legal/terms': {
    title: 'Warunki - Fumble',
    description: 'Warunki korzystania z darmowego, nieoficjalnego narzędzia Fumble.',
  },
  '/legal/licenses': {
    title: 'Licencje - Fumble',
    description: 'Informacje o licencjach open source i materiałach zewnętrznych.',
  },
  '/legal/accessibility': {
    title: 'Dostępność - Fumble',
    description: 'Cele dostępności, znane ograniczenia i zgłaszanie barier.',
  },
  '/legal/contact': {
    title: 'Właściciel i kontakt - Fumble',
    description: 'Właściciel, kontakt i kanały zgłaszania problemów w Fumble.',
  },
};

const STATIC_SEO_KEYS: Record<
  string,
  { title: string; description: string; indexable?: boolean }
> = {
  '/site-map': { title: 'siteMap.title', description: 'siteMap.description' },
  '/changelog': { title: 'changelog.title', description: 'changelog.description' },
  '/': { title: 'seo.homeTitle', description: 'seo.homeDescription' },
  '/character': {
    title: 'seo.pageTitles.character',
    description: 'seo.pageDescriptions.character',
    indexable: false,
  },
  '/character/new': {
    title: 'seo.pageTitles.creator',
    description: 'seo.pageDescriptions.creator',
  },
  '/spellbooks': {
    title: 'seo.pageTitles.spellbooks',
    description: 'seo.pageDescriptions.spellbooks',
  },
  '/plans': {
    title: 'seo.pageTitles.planner',
    description: 'seo.pageDescriptions.planner',
  },
  '/spell-cards': {
    title: 'seo.pageTitles.spellCards',
    description: 'seo.pageDescriptions.spellCards',
  },
  '/crafting': {
    title: 'seo.pageTitles.crafting',
    description: 'seo.pageDescriptions.crafting',
  },
  '/bastions': {
    title: 'seo.pageTitles.bastions',
    description: 'seo.pageDescriptions.bastions',
  },
  '/stat-generator': {
    title: 'seo.pageTitles.statgen',
    description: 'seo.pageDescriptions.statgen',
  },
  '/backstory': {
    title: 'seo.pageTitles.backstory',
    description: 'seo.pageDescriptions.backstory',
  },
  '/compendium': {
    title: 'seo.pageTitles.compendium',
    description: 'seo.pageDescriptions.compendium',
  },
  '/homebrew': {
    title: 'seo.pageTitles.homebrew',
    description: 'seo.pageDescriptions.homebrew',
    indexable: false,
  },
  '/dm/party': {
    title: 'party.title',
    description: 'party.description',
    indexable: false,
  },
  '/favorites': {
    title: 'bookmarks.title',
    description: 'bookmarks.description',
    indexable: false,
  },
  '/settings': {
    title: 'settings.title',
    description: 'settings.description',
    indexable: false,
  },
  '/guides': {
    title: 'guides.index.title',
    description: 'guides.index.description',
  },
  '/guides/first-character': {
    title: 'guides.first.title',
    description: 'guides.first.description',
  },
  '/premade-characters': {
    title: 'guides.premades.title',
    description: 'guides.premades.description',
  },
  '/campaigns': {
    title: 'seo.pageTitles.campaigns',
    description: 'seo.pageDescriptions.campaigns',
  },
  '/fumble-homebrew': {
    title: 'seo.pageTitles.fumbleHomebrew',
    description: 'seo.pageDescriptions.fumbleHomebrew',
  },
  '/books': {
    title: 'seo.pageTitles.books',
    description: 'seo.pageDescriptions.books',
    indexable: false,
  },
  '/dice': {
    title: 'seo.pageTitles.dice',
    description: 'seo.pageDescriptions.dice',
  },
  '/damage-calculator': {
    title: 'seo.pageTitles.dpr',
    description: 'seo.pageDescriptions.dpr',
  },
  '/data': {
    title: 'seo.pageTitles.data',
    description: 'seo.pageDescriptions.data',
    indexable: false,
  },
  '/session-log': {
    title: 'seo.pageTitles.sessionLog',
    description: 'seo.pageDescriptions.sessionLog',
    indexable: false,
  },
  '/discord': {
    title: 'seo.pageTitles.discord',
    description: 'seo.pageDescriptions.discord',
  },
  '/live': {
    title: 'seo.pageTitles.live',
    description: 'seo.pageDescriptions.live',
  },
  '/schedule': {
    title: 'seo.pageTitles.schedule',
    description: 'seo.pageDescriptions.schedule',
  },
  '/npcs': {
    title: 'seo.pageTitles.npcs',
    description: 'seo.pageDescriptions.npcs',
  },
  '/session-zero': {
    title: 'seo.pageTitles.sessionZero',
    description: 'seo.pageDescriptions.sessionZero',
  },
  '/factions': {
    title: 'seo.pageTitles.factions',
    description: 'seo.pageDescriptions.factions',
  },
  '/calendar': {
    title: 'seo.pageTitles.calendar',
    description: 'seo.pageDescriptions.calendar',
  },
  '/dm/battle-map': {
    title: 'seo.pageTitles.battleMap',
    description: 'seo.pageDescriptions.battleMap',
  },
  '/dm/battle-map/players': {
    title: 'battleMap.players.title',
    description: 'battleMap.players.description',
    indexable: false,
  },
  '/dm/initiative': {
    title: 'seo.pageTitles.initiative',
    description: 'seo.pageDescriptions.initiative',
  },
  '/share': {
    title: 'share.title',
    description: 'share.description',
    indexable: false,
  },
  '/dm/initiative/players': {
    title: 'initiative.screen.title',
    description: 'initiative.screen.description',
    indexable: false,
  },
  '/dm/loot': {
    title: 'seo.pageTitles.loot',
    description: 'seo.pageDescriptions.loot',
  },
  '/dm/treasury': {
    title: 'seo.pageTitles.treasury',
    description: 'seo.pageDescriptions.treasury',
  },
  '/dm/shops': {
    title: 'seo.pageTitles.shops',
    description: 'seo.pageDescriptions.shops',
  },
  '/dm/names': {
    title: 'seo.pageTitles.names',
    description: 'seo.pageDescriptions.names',
  },
  '/dm/decks': {
    title: 'seo.pageTitles.decks',
    description: 'seo.pageDescriptions.decks',
  },
  '/dm/screen': {
    title: 'seo.pageTitles.dmScreen',
    description: 'seo.pageDescriptions.dmScreen',
  },
  '/dm/tables': {
    title: 'seo.pageTitles.tables',
    description: 'seo.pageDescriptions.tables',
  },
  '/dm/encounter': {
    title: 'seo.pageTitles.encounter',
    description: 'seo.pageDescriptions.encounter',
  },
  '/dm/monster-builder': {
    title: 'seo.pageTitles.monsterBuilder',
    description: 'seo.pageDescriptions.monsterBuilder',
  },
  '/dm/monster-cards': {
    title: 'seo.pageTitles.monsterCards',
    description: 'seo.pageDescriptions.monsterCards',
  },
  '/dm/soundboard': {
    title: 'seo.pageTitles.soundboard',
    description: 'seo.pageDescriptions.soundboard',
    indexable: false,
  },
  '/wiki': {
    title: 'seo.pageTitles.wiki',
    description: 'seo.pageDescriptions.wiki',
  },
  '/legal': {
    title: 'legal.overview.title',
    description: 'legal.overview.description',
  },
  '/legal/privacy': {
    title: 'legal.privacy.title',
    description: 'legal.privacy.description',
  },
  '/legal/connections': {
    title: 'legal.connections.title',
    description: 'legal.connections.description',
  },
  '/legal/terms': {
    title: 'legal.terms.title',
    description: 'legal.terms.description',
  },
  '/legal/licenses': {
    title: 'legal.licenses.title',
    description: 'legal.licenses.description',
  },
  '/legal/accessibility': {
    title: 'legal.accessibility.title',
    description: 'legal.accessibility.description',
  },
  '/legal/contact': {
    title: 'legal.contact.title',
    description: 'legal.contact.description',
  },
};

function localizePath(path: string, locale: string): string {
  const normalized = path === '/' ? path : `${path.replace(/\/+$/, '')}/`;
  if (locale === DEFAULT_LOCALE) return normalized;
  return normalized === '/' ? `/${locale}/` : `/${locale}${normalized}`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeHtml(value: string): string {
  return escapeXml(cleanText(value));
}

function cleanText(value: string): string {
  return value.replaceAll('\u2014', '-').replaceAll('\u2013', '-');
}

function localizePolishGenericLabels(value: string, locale: Locale): string {
  if (locale !== 'pl') return value;
  return value
    .replace(/\bsee\s+the\s+appendix\b/gi, 'zobacz dodatek')
    .replace(/\bsee\s+appendix\s+([A-Z])\b/gi, 'zobacz dodatek $1')
    .replace(/\bchapters\s+(\d+)\b/gi, 'Rozdziały $1')
    .replace(/\bchapter\s+(\d+)\b/gi, 'Rozdział $1')
    .replace(/\bappendix\s+([A-Z])\b/gi, 'Dodatek $1')
    .replace(/\brules glossary\b/gi, 'słownik zasad')
    .replace(/\bspellcasting focus\b/gi, 'Ognisko Magiczne')
    .replace(/\bspellcasting\b/gi, 'Rzucanie Czarów')
    .replace(/\bdisadvantage\b/gi, 'Utrudnienie')
    .replace(/\badvantage\b/gi, 'Przewaga')
    .replace(/\bconcentration\b/gi, 'Koncentracja')
    .replace(/\bsearch\b/gi, 'Przeszukanie')
    .replace(/\bstudy\b/gi, 'Nauka')
    .replace(/\bnothing here\b/gi, 'Brak treści')
    .replace(/\bchapter\b/gi, 'rozdział')
    .replace(/\bappendix\b/gi, 'dodatek')
    .replace(/\bhere\b/gi, 'tutaj')
    .replace(/\bsee\b/gi, 'zobacz');
}

const POLISH_REFERENCE_LABELS: Record<string, string> = {
  Attack: 'Atak',
  Advantage: 'Przewaga',
  Burrow: 'Kopanie',
  Climb: 'Wspinaczka',
  Concentration: 'Koncentracja',
  Dash: 'Bieg',
  Disadvantage: 'Utrudnienie',
  Disengage: 'Wycofanie',
  Dodge: 'Unik',
  Fly: 'Lot',
  Finesse: 'Finezja',
  Help: 'Pomoc',
  Hide: 'Ukrycie',
  Incapacitated: 'Bezradny',
  Influence: 'Wpływ',
  Magic: 'Magia',
  'Opportunity Attack': 'Atak Okazyjny',
  Ready: 'Gotowość',
  Reaction: 'Reakcja',
  Speed: 'Szybkość',
  Swim: 'Pływanie',
  Touch: 'Dotyk',
  'Two-Handed': 'Dwuręczna',
  'Unarmed Strike': 'Atak Bez Broni',
  Utilize: 'Wykorzystanie',
};

function localizePolishReference(tag: string, value: string, locale: Locale): string {
  const parts = value.split('|').map((part) => part.trim());
  const target = parts[0] ?? '';
  if (locale !== 'pl') return target;
  const display = tag === 'book' || tag === 'adventure' ? parts[3] : parts[2];
  return localizePolishGenericLabels(
    display || POLISH_REFERENCE_LABELS[target] || target,
    locale,
  );
}

function plainText(value: unknown, locale: Locale = DEFAULT_LOCALE): string {
  if (typeof value === 'string') {
    const text = cleanText(value)
      .replace(/\{@(\w+)\s+([^}]+)}/g, (_, tag, content) =>
        localizePolishReference(tag, content, locale),
      )
      .replace(/\{#(?:itemEntry|item|[^\s}]+)\s+([^}|]+)(?:\|[^}]*)?\}/gu, '$1')
      .replace(/\{(?:@|#)[^}]+}/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return localizePolishGenericLabels(text, locale);
  }
  if (Array.isArray(value)) {
    return value
      .map((entry) => plainText(entry, locale))
      .filter(Boolean)
      .join(' ');
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return [
      record.name,
      record.entry,
      record.entries,
      record.items,
      record.rows,
      record.caption,
      record.title,
    ]
      .map((entry) => plainText(entry, locale))
      .filter(Boolean)
      .join(' ');
  }
  return '';
}

function concise(value: string, fallback: string): string {
  const text = value.trim() || fallback;
  return text.length <= 160 ? text : `${text.slice(0, 157).trimEnd()}...`;
}

function excerpt(value: string, fallback: string): string {
  const text = value.trim() || fallback;
  return text.length <= 2000 ? text : `${text.slice(0, 1997).trimEnd()}...`;
}

function bookChapterContext(
  chapter: BookChapter,
  includeEntries = false,
  locale: Locale = DEFAULT_LOCALE,
): string {
  return [
    plainText(chapter.name, locale),
    ...(chapter.headers ?? []).map((header) =>
      plainText(typeof header === 'string' ? header : header.header, locale),
    ),
    ...(includeEntries ? [plainText(chapter.entries, locale)] : []),
  ]
    .filter((value): value is string => Boolean(value))
    .join('. ');
}

function bookDataPath(book: Book, locale: Locale): string {
  return locale === DEFAULT_LOCALE
    ? join(ROOT, 'public/data', book.type, `${book.id}.json`)
    : join(ROOT, 'public/data', locale, book.type, `${book.id}.json`);
}

function localizeBookEntry(
  entry: unknown,
  chapterIndex: number,
  overlay: Record<string, BookChapter>,
): unknown {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
  const record = entry as BookChapter;
  const key = typeof record.id === 'string' ? `${chapterIndex}:${record.id}` : undefined;
  const translation = key ? overlay[key] : undefined;
  const merged = translation ? { ...record, ...translation } : record;
  return Array.isArray(merged.entries)
    ? {
        ...merged,
        entries: merged.entries.map((child) =>
          localizeBookEntry(child, chapterIndex, overlay),
        ),
      }
    : merged;
}

const bookChapterCache = new Map<string, BookChapter[]>();

function loadBookChapters(book: Book, locale: Locale): BookChapter[] {
  const key = `${locale}/${book.type}/${book.id}`;
  const cached = bookChapterCache.get(key);
  if (cached) return cached;
  const dataPath = bookDataPath(book, locale);
  if (!existsSync(dataPath)) return [];
  const raw = JSON.parse(readFileSync(dataPath, 'utf8')) as { data?: unknown };
  const chapters = Array.isArray(raw.data)
    ? raw.data.filter(
        (chapter): chapter is BookChapter =>
          Boolean(chapter) && typeof chapter === 'object' && !Array.isArray(chapter),
      )
    : [];
  if (locale === DEFAULT_LOCALE) {
    const normalized = normalizeBookChapterTitles(book.id, chapters, locale);
    bookChapterCache.set(key, normalized);
    return normalized;
  }
  const localized = JSON.parse(readFileSync(dataPath, 'utf8')) as {
    data?: Record<string, BookChapter>;
  };
  const basePath = bookDataPath(book, DEFAULT_LOCALE);
  if (!existsSync(basePath)) return [];
  const base = JSON.parse(readFileSync(basePath, 'utf8')) as { data?: unknown };
  const baseChapters = Array.isArray(base.data)
    ? base.data.filter(
        (chapter): chapter is BookChapter =>
          Boolean(chapter) && typeof chapter === 'object' && !Array.isArray(chapter),
      )
    : [];
  const overlay = localized.data ?? {};
  const result = baseChapters.map((chapter, index) => {
    const localizedChapter = localizeBookEntry(chapter, index, overlay);
    return localizedChapter && typeof localizedChapter === 'object'
      ? (localizedChapter as BookChapter)
      : chapter;
  });
  const normalized = normalizeBookChapterTitles(book.id, result, locale);
  bookChapterCache.set(key, normalized);
  return normalized;
}

function firstImageSource(html: string): string | undefined {
  return /<img\b[^>]*\bsrc=(['"])(.*?)\1/i.exec(html)?.[2];
}

function compendiumContext(item: CompendiumItem, locale: Locale): string {
  const fields: Array<[string, unknown]> = [
    ['subtitle', item.subtitle],
    ['entries', item.entries],
    ['body', item.body],
    ['lore', item.lore],
    ['features', item.features],
    ['subclasses', item.subclasses],
    ['primaryAbility', item.primaryAbility],
    ['savingThrows', item.savingThrows],
    ['proficiencies', item.proficiencies],
    ['classes', item.classes],
    ['attunement', item.attunement],
    ['prerequisite', item.prerequisite],
    ['featureType', item.featureType],
    ['creatureType', item.creatureType],
    ['size', item.size],
    ['speed', item.speed],
    ['school', item.school],
    ['castingTime', item.castingTime],
    ['range', item.range],
    ['duration', item.duration],
    ['type', item.type],
    ['rarity', item.rarity],
    ['properties', item.properties],
    ['kind', item.kind],
    ['languageType', item.languageType],
    ['vehicleType', item.vehicleType],
    ['ruleType', item.ruleType],
    ['featCategory', item.featCategory],
  ];
  return fields
    .map(([field, entry]) => {
      const text = plainText(entry, locale);
      return localizeCompendiumValue(text, locale, field) ?? text;
    })
    .filter(Boolean)
    .join(' ');
}

function compendiumSections(category: string, item: CompendiumItem, locale: Locale) {
  const fields =
    category === 'bestiary'
      ? [
          ['traits', 'seo.traits'],
          ['actions', 'compendium.detail.actions'],
          ['bonusActions', 'compendium.detail.bonusActions'],
          ['reactions', 'compendium.detail.reactions'],
          ['legendaryActions', 'compendium.detail.legendaryActions'],
        ]
      : category === 'spells'
        ? [
            ['entries', ''],
            ['entriesHigherLevel', 'seo.higherLevels'],
          ]
        : [];
  return fields.flatMap(([field, key]) => {
    const text = plainText(item[field!], locale);
    return text ? [{ title: key ? translate(locale, key) : '', text }] : [];
  });
}

function subclassRouteKey(subclass: {
  id?: unknown;
  englishName?: unknown;
  name: string;
  source: string;
}): string {
  if (typeof subclass.id === 'string' && subclass.id) return subclass.id;
  const name =
    typeof subclass.englishName === 'string' ? subclass.englishName : subclass.name;
  return `${slugify(name)}-${slugify(subclass.source)}`;
}

function subclassRecords(value: unknown): unknown[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry) => Boolean(entry) && typeof entry === 'object');
}

function isClassSubclass(value: unknown): value is ClassSubclass {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<ClassSubclass>;
  return typeof record.name === 'string' && typeof record.source === 'string';
}

function collectPages(locale: Locale): PageInfo[] {
  const pages = [
    ...STATIC_PAGES.map((page) => {
      const keys = STATIC_SEO_KEYS[page.path];
      const fallback = locale === 'pl' ? POLISH_STATIC_PAGES[page.path] : undefined;
      if (!keys) return { ...page, ...(fallback ?? {}) };
      const title = translate(locale, keys.title);
      const description = translate(locale, keys.description);
      return {
        ...page,
        title:
          title === keys.title
            ? (fallback?.title ?? page.title)
            : title === 'Fumble'
              ? title
              : `${title} - Fumble`,
        description:
          description === keys.description
            ? (fallback?.description ?? page.description)
            : description,
        ...(keys.indexable === false ||
        (page.path === '/wiki' && locale !== WIKI_CONTENT_LOCALE)
          ? { indexable: false }
          : {}),
      };
    }),
    ...GUIDE_SLUGS.map((slug) => ({
      path: `/guides/${slug}`,
      title: `${translate(locale, `guides.articles.${slug}.title`)} - Fumble`,
      description: translate(locale, `guides.articles.${slug}.description`),
      kind: 'article' as const,
      parent: { path: '/guides', title: translate(locale, 'guides.index.title') },
    })),
    ...PREMADE_CLASSES.map((id) => ({
      path: `/premade-characters/${id}`,
      title: `${translate(locale, 'guides.premades.heading', {
        name: PREMADE_NAMES[id],
        title: translate(locale, `guides.premades.items.${id}.title`),
      })} - D&D 2024 - Fumble`,
      description: translate(locale, `guides.premades.items.${id}.seoDescription`),
      kind: 'article' as const,
      parent: {
        path: '/premade-characters',
        title: translate(locale, 'guides.premades.back'),
      },
    })),
    ...Object.entries(LEGACY_REDIRECTS).map(([path, redirectTo]) => ({
      path,
      title: translate(locale, 'notFound.title'),
      description: translate(locale, 'notFound.message'),
      kind: 'website' as const,
      indexable: false,
      redirectTo,
    })),
    ...LEGACY_NON_INDEXABLE_PATHS.map((path) => ({
      path,
      title: translate(locale, 'notFound.title'),
      description: translate(locale, 'notFound.message'),
      kind: 'website' as const,
      indexable: false,
    })),
  ];
  const categoryFiles = new Set([
    ...readdirSync(GENERATED_DIR).filter((file) => file.endsWith('.json')),
    'firearms.json',
  ]);
  const compareLinks: Array<{ path: string; title: string }> = [];
  for (const file of categoryFiles) {
    const categoryId = file.replace(/\.json$/, '');
    if (!file.endsWith('.json') || !COMPENDIUM_CATEGORIES.has(categoryId)) continue;
    const categoryKey = `compendium.categories.${categoryId}`;
    const translatedCategory = translate(locale, categoryKey);
    const categoryTitle =
      translatedCategory === categoryKey
        ? locale === 'pl'
          ? (POLISH_CATEGORY_TITLES[categoryId] ?? categoryId.replaceAll('-', ' '))
          : categoryId.replaceAll('-', ' ')
        : translatedCategory;
    const displayCategory =
      categoryTitle.charAt(0).toLocaleUpperCase(locale) + categoryTitle.slice(1);
    const categoryPath = `/compendium/${categoryId}`;
    const rawPath = join(GENERATED_DIR, file);
    const raw = existsSync(rawPath)
      ? (JSON.parse(readFileSync(rawPath, 'utf8')) as CompendiumFile)
      : { items: [] };
    const categorySeo = getCompendiumCategorySeo(categoryId, displayCategory, locale);
    pages.push({
      path: categoryPath,
      title: `${categorySeo.title} - Fumble`,
      description: categorySeo.description,
      heading: displayCategory,
      breadcrumbTitle: displayCategory,
      modified: raw.meta?.generatedAt,
      kind: 'website',
      parent: {
        path: '/compendium',
        title: locale === 'pl' ? 'Kompendium' : 'Compendium',
      },
    });
    const overlayPath = join(GENERATED_DIR, locale, file);
    const overlay =
      locale === DEFAULT_LOCALE || !existsSync(overlayPath)
        ? {}
        : (JSON.parse(readFileSync(overlayPath, 'utf8')) as Record<
            string,
            CompendiumItem
          >);
    const localizedItems = localizeItems(
      (raw.items ?? []) as unknown as CompendiumEntryBase[],
      overlay,
      locale,
    ) as unknown as CompendiumItem[];
    const items = (raw.items ?? []).map((baseItem, index) => ({
      baseItem,
      item: localizedItems[index]!,
    }));
    const rawIndexabilityItems = raw.items ?? [];
    const visibleSubclassKeys = new Set(
      items
        .filter(({ baseItem }) => !baseItem.hidden)
        .flatMap(({ baseItem }) =>
          subclassRecords(baseItem.subclasses)
            .filter(isClassSubclass)
            .map(subclassRouteKey),
        ),
    );
    const localizedIdentityCounts = new Map<string, number>();
    for (const { item } of items) {
      const key = `${item.name}|${plainText(item.source)}`;
      localizedIdentityCounts.set(key, (localizedIdentityCounts.get(key) ?? 0) + 1);
    }
    for (const [index, { baseItem, item }] of items.entries()) {
      const printing = compendiumPrintingSeo(
        rawIndexabilityItems[index]!,
        rawIndexabilityItems,
        categoryId,
      );
      const hasTranslation = locale === DEFAULT_LOCALE || Boolean(overlay[baseItem.id]);
      const canonicalId = printing.canonicalId;
      const sections = compendiumSections(categoryId, item, locale);
      const context = compendiumContext(item, locale);
      const source = plainText(item.source);
      const sourceBookId = BOOK_IDS_BY_SOURCE.get(source);
      const localizedIdentity = `${item.name}|${source}`;
      const translationQualifier =
        locale !== DEFAULT_LOCALE &&
        (localizedIdentityCounts.get(localizedIdentity) ?? 0) > 1
          ? ` (${baseItem.name})`
          : '';
      const displayName = `${item.name}${translationQualifier}`;
      const seo = getCompendiumEntrySeo({
        categoryId,
        categoryLabel: displayCategory,
        item: { ...item, source } as unknown as CompendiumEntryBase,
        locale,
        sourceLabel: sourceLabel(source, locale),
        displayName,
      });
      pages.push({
        path: `${categoryPath}/${item.id}`,
        ...(categoryId === 'bestiary'
          ? {
              monster: localizeItems(
                [baseItem as unknown as MonsterEntry],
                overlay,
                locale,
              )[0]!,
            }
          : {}),
        title: `${seo.title} - Fumble`,
        description: seo.description,
        content:
          sections.length > 0
            ? seo.description
            : excerpt(
                [seo.description, context].filter(Boolean).join(' '),
                seo.description,
              ),
        heading: displayName,
        source: {
          label: sourceLabel(source, locale),
          name: item.name,
          ...(sourceBookId ? { bookId: sourceBookId } : {}),
          ...(typeof item.page === 'number' ? { page: item.page } : {}),
        },
        ...(item.otherVersions?.length
          ? { linkTitle: `${displayName} (${sourceLabel(source, locale)})` }
          : {}),
        sections,
        breadcrumbTitle: displayName,
        ...(typeof item.image === 'string' ? { image: item.image } : {}),
        kind: 'article',
        ...(!printing.indexable || !hasTranslation ? { indexable: false } : {}),
        ...(canonicalId &&
        hasTranslation &&
        (locale === DEFAULT_LOCALE || overlay[canonicalId])
          ? { canonicalTo: `${categoryPath}/${canonicalId}` }
          : {}),
        parent: { path: categoryPath, title: displayCategory },
      });
      if (categoryId === 'classes') {
        const baseSubclasses = subclassRecords(baseItem.subclasses).filter(
          isClassSubclass,
        );
        const localizedSubclasses = localizeSubclasses(
          baseSubclasses,
          subclassRecords(item.subclasses).filter(isClassSubclass),
        );
        for (const subclass of localizedSubclasses) {
          const subclassName =
            typeof subclass.name === 'string' ? subclass.name : 'Subclass';
          const subclassSource =
            typeof subclass.source === 'string'
              ? subclass.source
              : typeof item.source === 'string'
                ? item.source
                : 'XPHB';
          const routedSubclass = {
            ...subclass,
            name: subclassName,
            source: subclassSource,
          };
          const subclassKey = subclassRouteKey(routedSubclass);
          const subclassItem = {
            ...item,
            name: `${item.name}: ${subclassName}`,
            source: subclassSource,
            lore: subclass.lore,
            features: subclass.features,
          };
          const subclassSeo = getCompendiumEntrySeo({
            categoryId,
            categoryLabel: displayCategory,
            item: subclassItem as unknown as CompendiumEntryBase,
            locale,
            sourceLabel: sourceLabel(subclassSource, locale),
            displayName: `${item.name}: ${subclassName}`,
          });
          const subclassIndexable = isCompendiumSubclassIndexable(
            baseItem,
            visibleSubclassKeys.has(subclassKey),
            subclassKey,
          );
          pages.push({
            path: `${categoryPath}/${item.id}/${subclassKey}`,
            title: `${subclassSeo.title} - Fumble`,
            description: subclassSeo.description,
            content: excerpt(
              [
                subclassSeo.description,
                plainText(subclass.lore, locale),
                plainText(subclass.features, locale),
              ]
                .filter(Boolean)
                .join(' '),
              subclassSeo.description,
            ),
            heading: `${item.name}: ${subclassName}`,
            breadcrumbTitle: `${item.name}: ${subclassName}`,
            ...(typeof subclass.image === 'string' ? { image: subclass.image } : {}),
            kind: 'article',
            ...(!printing.indexable || !subclassIndexable || !hasTranslation
              ? { indexable: false }
              : {}),
            parent: { path: `${categoryPath}/${item.id}`, title: item.name },
          });
        }
      }
    }
    if (isCompareCategory(categoryId)) {
      const localizedById = new Map(items.map(({ item }) => [item.id, item]));
      const compareFormat: CompareFormat = {
        yes: translate(locale, 'compare.yes'),
        no: translate(locale, 'compare.no'),
        none: translate(locale, 'compare.none'),
        spellLevel: (level) =>
          level === 0
            ? translate(locale, 'compare.cantrip')
            : translate(locale, 'compare.spellLevel', { level }),
        featureLevel: (level) => translate(locale, 'compare.level', { level }),
      };
      const allPairs = comparePairs((raw.items ?? []) as unknown as ComparableItem[]);
      for (const pair of allPairs) {
        const modern = localizedById.get(pair.modern.id) as unknown as ComparableItem;
        const legacy = localizedById.get(pair.legacy.id) as unknown as ComparableItem;
        const name = modern.name;
        const rows = compareRows(categoryId, { modern, legacy }, compareFormat);
        const fieldLabel = (row: (typeof rows)[number]) =>
          row.label ?? translate(locale, `compare.fields.${row.field}`);
        const changedCount = rows.filter((row) => row.changed).length;
        const sameRows = rows
          .filter((row) => !row.changed)
          .map((row) =>
            translate(locale, 'compare.sameRow', {
              field: fieldLabel(row),
              value: row.modern,
            }),
          );
        const table = `<h2>${escapeHtml(translate(locale, 'compare.details'))}</h2><table><thead><tr><th>${escapeHtml(translate(locale, 'compare.field'))}</th><th>${escapeHtml(translate(locale, 'compare.legacyShort'))}</th><th>${escapeHtml(translate(locale, 'compare.modernShort'))}</th></tr></thead><tbody>${rows
          .map(
            (row) =>
              `<tr><th scope="row">${escapeHtml(fieldLabel(row))}</th><td>${escapeHtml(row.legacy)}</td><td>${escapeHtml(row.modern)}</td></tr>`,
          )
          .join('')}</tbody></table>`;
        const modernEntries = [
          ...(Array.isArray(modern.entries) ? modern.entries : []),
          ...(Array.isArray(modern.entriesHigherLevel) ? modern.entriesHigherLevel : []),
        ] as Entry[];
        const appendix =
          categoryId !== 'classes' && modernEntries.length
            ? {
                appendix: {
                  title: translate(locale, 'compare.modernText'),
                  entry: { type: 'entries', entries: modernEntries } as unknown as Entry,
                },
              }
            : {};
        const related = relatedPairs(allPairs, pair).map((item) => ({
          path: `/compare/${categoryId}/${item.modern.id}`,
          title: translate(locale, 'compare.title', {
            name: (localizedById.get(item.modern.id) ?? item.modern).name,
          }),
        }));
        const changes = rows
          .filter((row) => row.changed)
          .map((row) =>
            translate(locale, 'compare.changedRow', {
              field: row.label ?? translate(locale, `compare.fields.${row.field}`),
              legacy: row.legacy,
              modern: row.modern,
            }),
          );
        const translated =
          locale === DEFAULT_LOCALE ||
          (Boolean(overlay[pair.modern.id]) && Boolean(overlay[pair.legacy.id]));
        const path = `/compare/${categoryId}/${pair.modern.id}`;
        const title = translate(locale, 'compare.title', { name });
        compareLinks.push({ path, title });
        pages.push({
          path,
          title: `${title} - Fumble`,
          description: translate(locale, 'compare.description', { name }),
          content: `${translate(locale, 'compare.description', { name })} ${translate(locale, `compare.about.${categoryId}`)}`,
          heading: title,
          breadcrumbTitle: title,
          kind: 'article',
          sections: [
            {
              title: translate(locale, 'compare.summary'),
              text:
                [
                  changedCount
                    ? translate(locale, 'compare.verdict', {
                        changed: changedCount,
                        total: rows.length,
                      })
                    : translate(locale, 'compare.verdictNone', { total: rows.length }),
                  ...changes,
                  ...(textChanged(pair)
                    ? [translate(locale, 'compare.textChanged')]
                    : []),
                ].join(' ') || translate(locale, 'compare.noChanges'),
            },
            {
              title: translate(locale, 'compare.same'),
              text: sameRows.join(' ') || translate(locale, 'compare.sameNone'),
            },
          ],
          html: table,
          ...appendix,
          links: [
            {
              path: `${categoryPath}/${pair.modern.id}`,
              title: translate(locale, 'compare.openModern'),
            },
            {
              path: `${categoryPath}/${pair.legacy.id}`,
              title: translate(locale, 'compare.openLegacy'),
            },
            ...related,
          ],
          ...(translated ? {} : { indexable: false }),
          parent: { path: '/compare', title: translate(locale, 'compare.index.title') },
        });
      }
    }
    for (const item of fumbleHomebrewItems(locale).filter(
      (entry) => entry.category === categoryId,
    )) {
      const context = compendiumContext(item, locale);
      const source = plainText(item.source);
      const parentClassId =
        categoryId === 'classes' ? fumbleParentClassId(item) : undefined;
      const parentClass = parentClassId
        ? items.find(({ baseItem }) => baseItem.id === parentClassId)?.item
        : undefined;
      const seo = getCompendiumEntrySeo({
        categoryId,
        categoryLabel: displayCategory,
        item: item as unknown as CompendiumEntryBase,
        locale,
        sourceLabel: sourceLabel(source, locale),
        ...(item.isSubclass && item.subclassName
          ? { displayName: item.subclassName }
          : {}),
      });
      pages.push({
        path: parentClassId
          ? `${categoryPath}/${parentClassId}/${item.id}`
          : `${categoryPath}/${item.id}`,
        ...(categoryId === 'bestiary'
          ? { monster: item as unknown as MonsterEntry }
          : {}),
        title: `${seo.title} - Fumble`,
        description: seo.description,
        content: excerpt(
          [seo.description, context].filter(Boolean).join(' '),
          seo.description,
        ),
        heading: item.subclassName ?? item.name,
        breadcrumbTitle: item.subclassName ?? item.name,
        kind: 'article',
        parent: parentClassId
          ? {
              path: `${categoryPath}/${parentClassId}`,
              title: parentClass?.name ?? displayCategory,
            }
          : { path: categoryPath, title: displayCategory },
      });
    }
  }
  pages.push({
    path: '/compare',
    title: `${translate(locale, 'compare.index.title')} - Fumble`,
    description: translate(locale, 'compare.index.description'),
    content: translate(locale, 'compare.index.intro'),
    heading: translate(locale, 'compare.index.title'),
    breadcrumbTitle: translate(locale, 'compare.index.title'),
    kind: 'website',
    links: compareLinks,
  });

  const books = JSON.parse(
    readFileSync(join(GENERATED_DIR, 'books.json'), 'utf8'),
  ) as Book[];
  const bookOverlayPath = join(GENERATED_DIR, locale, 'books.json');
  const bookOverlay =
    locale === DEFAULT_LOCALE || !existsSync(bookOverlayPath)
      ? {}
      : (JSON.parse(readFileSync(bookOverlayPath, 'utf8')) as Record<
          string,
          Partial<Book>
        >);
  for (const baseBook of books) {
    const book = { ...baseBook, ...(bookOverlay[baseBook.id] ?? {}) };
    const bookPath = `/books/${book.id}`;
    const localizedChapters = loadBookChapters(book, locale);
    const bookContextSource =
      locale === DEFAULT_LOCALE ? book.contents : localizedChapters;
    const bookContext = bookContextSource
      .map((chapter) => bookChapterContext(chapter, locale !== DEFAULT_LOCALE, locale))
      .filter(Boolean)
      .join('. ');
    pages.push({
      path: bookPath,
      title: `${book.name} - Fumble`,
      description: concise(
        [book.name, book.storyline, book.author].filter(Boolean).join('. '),
        translate(locale, 'seo.bookDescription', { name: book.name }),
      ),
      content: excerpt(
        [book.name, bookContext, book.storyline, book.author].filter(Boolean).join('. '),
        translate(locale, 'seo.bookDescription', { name: book.name }),
      ),
      ...(typeof book.cover === 'string' ? { image: book.cover } : {}),
      kind: 'book',
      indexable: false,
      parent: { path: '/books', title: translate(locale, 'seo.pageTitles.books') },
    });
    book.contents.forEach((baseChapter, index) => {
      const chapter = localizedChapters[index] ?? baseChapter;
      const chapterName =
        chapter.name || translate(locale, 'books.chapterFallback', { n: index + 1 });
      const chapterContext = bookChapterContext(chapter, true, locale);
      pages.push({
        path: `${bookPath}/${index}`,
        ...(localizedChapters[index]
          ? { chapter: localizedChapters[index] as unknown as Entry }
          : {}),
        title: `${chapterName} - ${book.name} - Fumble`,
        description: translate(locale, 'seo.bookChapterDescription', {
          chapter: chapterName,
          book: book.name,
        }),
        content: excerpt(
          [chapterContext, book.name, book.author].filter(Boolean).join('. '),
          translate(locale, 'seo.bookChapterDescription', {
            chapter: chapterName,
            book: book.name,
          }),
        ),
        kind: 'book',
        indexable: false,
        parent: { path: bookPath, title: book.name },
      });
    });
  }

  const wiki = JSON.parse(readFileSync(join(GENERATED_DIR, 'wiki.json'), 'utf8')) as {
    campaigns?: WikiCampaign[];
    pages?: WikiPage[];
  };
  for (const campaign of wiki.campaigns ?? []) {
    const localizedCampaignName =
      campaign.title || campaignName(campaign.id, campaign.id, locale);
    const campaignPages = campaign.pages ?? [];
    const hasIndexablePage =
      locale === WIKI_CONTENT_LOCALE &&
      (campaignPages.some(isWikiPageIndexable) ||
        CAMPAIGN_MAPS.some((map) => map.campaignId === campaign.id));
    const home =
      campaignPages.find((page) => page.slug === 'home' && isWikiPageIndexable(page)) ??
      campaignPages.find(isWikiPageIndexable);
    pages.push({
      path: `/wiki/${campaign.id}`,
      heading: home?.title ?? localizedCampaignName,
      title: `${localizedCampaignName} - ${translate(locale, 'seo.pageTitles.wiki')} - Fumble`,
      description: `${translate(locale, 'seo.pageDescriptions.wiki')} ${localizedCampaignName}.`,
      kind: 'website',
      discoverable: true,
      ...(home
        ? {
            wikiHtml: renderWikiArticle(
              home.html ?? '',
              locale,
              process.env.BASE_PATH ?? '/',
            ),
          }
        : {}),
      ...(hasIndexablePage ? {} : { indexable: false }),
      parent: { path: '/wiki', title: translate(locale, 'seo.pageTitles.wiki') },
    });
    for (const page of campaignPages) {
      const image = firstImageSource(page.html ?? '');
      pages.push({
        path: `/wiki/${campaign.id}/${page.slug}`,
        heading: isWikiPageIndexable(page) ? page.title : localizedCampaignName,
        title: `${isWikiPageIndexable(page) ? page.title : localizedCampaignName} - ${localizedCampaignName} - Fumble`,
        description: concise(
          plainText(page.html, locale),
          `${page.title}${page.category ? ` in ${page.category}` : ''} - Fumble campaign wiki.`,
        ),
        content: excerpt(
          plainText(page.html, locale),
          `${page.title}${page.category ? ` in ${page.category}` : ''}.`,
        ),
        ...(image ? { image } : {}),
        kind: 'article',
        discoverable: isWikiPageIndexable(page),
        wikiHtml: isWikiPageIndexable(page)
          ? renderWikiArticle(page.html ?? '', locale, process.env.BASE_PATH ?? '/')
          : `<p class="empty-state">${escapeHtml(translate(locale, 'wiki.campaignNoPages'))}</p>`,
        ...(!isWikiPageIndexable(page) || locale !== WIKI_CONTENT_LOCALE
          ? { indexable: false }
          : {}),
        parent: { path: `/wiki/${campaign.id}`, title: localizedCampaignName },
      });
    }
  }
  for (const map of CAMPAIGN_MAPS) {
    const wikiCampaign = (wiki.campaigns ?? []).find(
      (campaign) => campaign.id === map.campaignId,
    );
    const localizedCampaignName =
      wikiCampaign?.title || campaignName(map.campaignId, map.campaignTitle, locale);
    const hasIndexableWikiPage = locale === WIKI_CONTENT_LOCALE;
    const mapTitle = translate(
      locale,
      map.id === 'chult' ? 'seo.pageTitles.map' : 'seo.pageTitles.campaignMap',
    );
    const mapDescription = translate(
      locale,
      map.id === 'chult'
        ? 'seo.pageDescriptions.map'
        : 'seo.pageDescriptions.campaignMap',
    );
    const home =
      wikiCampaign?.pages?.find(
        (page) => page.slug === 'home' && isWikiPageIndexable(page),
      ) ?? wikiCampaign?.pages?.find(isWikiPageIndexable);
    pages.push({
      path: `/wiki/${map.campaignId}`,
      heading: home?.title ?? localizedCampaignName,
      title: `${localizedCampaignName} - ${translate(locale, 'seo.pageTitles.wiki')} - Fumble`,
      description: `${translate(locale, 'seo.pageDescriptions.wiki')} ${localizedCampaignName}.`,
      kind: 'website',
      discoverable: true,
      ...(home
        ? {
            wikiHtml: renderWikiArticle(
              home.html ?? '',
              locale,
              process.env.BASE_PATH ?? '/',
            ),
          }
        : { content: translate(locale, 'wiki.campaignNoPages') }),
      ...(hasIndexableWikiPage ? {} : { indexable: false }),
      parent: { path: '/wiki', title: translate(locale, 'seo.pageTitles.wiki') },
    });
    const revealed = expandRevealedRanges(map.revealedRanges, map.columns * map.rows);
    const hidden = new Set(
      Array.from({ length: map.columns * map.rows }, (_, index) => index).filter(
        (index) => !revealed.has(index),
      ),
    );
    pages.push({
      path: `/wiki/${map.campaignId}/map`,
      title: `${mapTitle} - ${localizedCampaignName} - Fumble`,
      description: mapDescription,
      content: mapDescription,
      image: `/${map.imagePath}`,
      discoverable: true,
      wikiHtml: `<p>${escapeHtml(mapDescription)}</p><div class="wiki-chult-map__viewport"><div class="wiki-chult-map__canvas"><img class="wiki-chult-map__image" src="${escapeHtml((process.env.BASE_PATH ?? '/') + map.imagePath)}" alt="${escapeHtml(translate(locale, 'wiki.chultMapAlt'))}" /><svg class="wiki-chult-map__hidden-grid" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="wiki-chult-map__hidden-hexes" d="${getHexGridPath(map.columns, map.rows, hidden)}" /></svg></div></div>`,
      kind: 'article',
      parent: { path: `/wiki/${map.campaignId}`, title: localizedCampaignName },
    });
  }

  return addDiscoveryLinks(
    [...new Map(pages.map((page) => [page.path, page])).values()],
    locale,
  );
}

const BROWSE_PAGE_SIZE = 200;

function addDiscoveryLinks(pages: PageInfo[], locale: Locale): PageInfo[] {
  const children = new Map<string, PageInfo[]>();
  for (const page of pages) {
    if ((page.indexable === false && !page.discoverable) || !page.parent) continue;
    const siblings = children.get(page.parent.path) ?? [];
    siblings.push(page);
    children.set(page.parent.path, siblings);
  }
  const link = (page: PageInfo) => ({
    path: page.path,
    title: page.linkTitle ?? pageHeading(page),
  });
  const catalogs: PageInfo[] = [];
  for (const page of pages) {
    if (page.path === '/') {
      page.links = pages
        .filter(
          (candidate) =>
            candidate.indexable !== false &&
            /^\/(?:compendium|books|wiki|dice|fumble-homebrew|character\/new|spellbooks|stat-generator|premade-characters|guides|compare|dm\/(?:initiative|encounter|loot|battle-map|screen|monster-builder))$/.test(
              candidate.path,
            ),
        )
        .map(link);
      continue;
    }
    const entries = children.get(page.path) ?? [];
    if (!/^\/compendium\/[^/]+$/.test(page.path)) {
      page.links = entries.map(link);
      continue;
    }
    const path = `${page.path}/browse`;
    const browseTitle = translate(locale, 'compendium.browseAll');
    page.links = [{ path: `${path}/1`, title: browseTitle }];
    const sorted = entries
      .map(link)
      .sort((a, b) => a.title.localeCompare(b.title, locale));
    const count = Math.max(1, Math.ceil(sorted.length / BROWSE_PAGE_SIZE));
    const category = pageHeading(page);
    for (let number = 1; number <= count; number++) {
      const heading = translate(locale, 'compendium.browsePage', { category, number });
      const links = sorted.slice(
        (number - 1) * BROWSE_PAGE_SIZE,
        number * BROWSE_PAGE_SIZE,
      );
      if (number > 1)
        links.unshift({
          path: `${path}/${number - 1}`,
          title: translate(locale, 'compendium.browsePrevious'),
        });
      if (number < count)
        links.push({
          path: `${path}/${number + 1}`,
          title: translate(locale, 'compendium.browseNext'),
        });
      catalogs.push({
        path: `${path}/${number}`,
        heading,
        title: `${heading} - Fumble`,
        description: page.description,
        parent: { path: page.path, title: category },
        kind: 'website',
        staticOnly: true,
        links,
      });
    }
  }
  return [...pages, ...catalogs];
}

function absolute(path: string, locale: string): string {
  return `${SITE_URL}${localizePath(path, locale)}`;
}

function imagePreloadUrl(path: string): string {
  const normalized = path.replace(/^%BASE%\/?/, '/');
  if (normalized.startsWith('/')) return `${SITE_URL}${normalized}`;
  return imageUrl(normalized);
}

function usesImageHost(path: string): boolean {
  const normalized = path.replace(/^%BASE%\/?/, '/');
  if (normalized.startsWith('/')) return false;
  return imageUrl(normalized).startsWith(IMAGE_HOST);
}

function findBuiltAsset(prefix: string, extension: string): string | undefined {
  return ASSET_FILES.find(
    (file) => file.startsWith(`${prefix}-`) && file.endsWith(`.${extension}`),
  );
}

function findGeneratedAsset(category: string): string | undefined {
  const source = join(GENERATED_DIR, `${category}.json`);
  if (!existsSync(source)) return undefined;
  const size = statSync(source).size;
  return ASSET_FILES.find(
    (file) =>
      file.startsWith(`${category}-`) &&
      file.endsWith('.json') &&
      statSync(join(ASSETS_DIR, file)).size === size,
  );
}

function categoryDataAssets(category: string, id: string | undefined, locale: Locale) {
  const chunked = COMPENDIUM_CHUNKS.names[category];
  if (!chunked) {
    const asset = findGeneratedAsset(category);
    return asset ? [asset] : [];
  }
  const chunk = id ? COMPENDIUM_CHUNKS.chunkOf[category]?.get(id) : undefined;
  return [...new Set(['en', locale])].flatMap((code) => {
    const files = chunked[code];
    if (!files) return [];
    const detail = chunk === undefined ? undefined : files.chunks[chunk];
    return detail ? [files.index, detail] : [files.index];
  });
}

function compendiumPreloadHints(page: PageInfo, locale: Locale): string[] {
  const match = /^\/compendium\/([^/]+)(?:\/([^/]+))?/.exec(page.path);
  const category = match?.[1];
  if (!category) return [];
  const routeAsset = findBuiltAsset('CompendiumPage', 'js');
  const dataAssets = page.monster ? [] : categoryDataAssets(category, match?.[2], locale);
  return [
    routeAsset
      ? `<link rel="modulepreload" crossorigin href="/assets/${routeAsset}" />`
      : '',
    ...dataAssets.map(
      (asset) =>
        `<link rel="preload" as="fetch" crossorigin fetchpriority="low" href="/assets/${asset}" />`,
    ),
  ].filter(Boolean);
}

function indexablePathMap(
  pagesByLocale: Map<string, PageInfo[]>,
): Map<string, Set<string>> {
  return new Map(
    [...pagesByLocale.entries()].map(([locale, pages]) => [
      locale,
      new Set(pages.filter((page) => page.indexable !== false).map((page) => page.path)),
    ]),
  );
}

function buildSitemap(pages: PageInfo[], pagesByLocale: Map<string, PageInfo[]>): string {
  const entries = pages.flatMap((page) => {
    const localizedPages = SUPPORTED_LOCALES.map(({ code }) => ({
      code,
      page: pagesByLocale.get(code)?.find((candidate) => candidate.path === page.path),
    })).filter(
      (entry): entry is { code: Locale; page: PageInfo } =>
        entry.page !== undefined && entry.page.indexable !== false,
    );
    const defaultAlternate =
      !page.staticOnly &&
      localizedPages.length > 1 &&
      localizedPages.some(({ code }) => code === DEFAULT_LOCALE)
        ? `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(absolute(page.path, DEFAULT_LOCALE))}"/>`
        : '';
    const alternates = page.staticOnly
      ? ''
      : [
          ...localizedPages.map(
            ({ code }) =>
              `    <xhtml:link rel="alternate" hreflang="${escapeXml(code)}" href="${escapeXml(absolute(page.path, code))}"/>`,
          ),
          defaultAlternate,
        ]
          .filter(Boolean)
          .join('\n');
    return localizedPages.map(({ code, page: localizedPage }) => {
      const lastmod = localizedPage.modified
        ? `    <lastmod>${escapeXml(localizedPage.modified)}</lastmod>\n`
        : '';
      return `  <url>\n    <loc>${escapeXml(absolute(page.path, code))}</loc>\n${lastmod}${alternates}\n  </url>`;
    });
  });
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ' +
    'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    `${entries.join('\n')}\n` +
    '</urlset>\n'
  );
}

function buildSitemapIndex(files: string[]): string {
  const entries = files
    .map((file) => `  <sitemap>\n    <loc>${SITE_URL}/${file}</loc>\n  </sitemap>`)
    .join('\n');
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    `${entries}\n` +
    '</sitemapindex>\n'
  );
}

function replaceMeta(html: string, pattern: RegExp, replacement: string): string {
  return pattern.test(html)
    ? html.replace(pattern, replacement)
    : html.replace('</head>', `    ${replacement}\n  </head>`);
}

function pageHeading(page: PageInfo): string {
  return page.heading ?? page.breadcrumbTitle ?? page.title.replace(/ - Fumble$/, '');
}

function breadcrumbJson(page: PageInfo, locale: string) {
  const items = [
    { name: 'Fumble', path: '/' },
    ...(page.parent ? [{ name: page.parent.title, path: page.parent.path }] : []),
    { name: pageHeading(page), path: page.path },
  ];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absolute(item.path, locale),
    })),
  };
}

function structuredData(page: PageInfo, locale: string) {
  if (page.path === '/') {
    const website = {
      '@type': 'WebSite',
      name: 'Fumble',
      url: absolute('/', locale),
      inLanguage: locale,
    };
    const application = {
      '@type': 'SoftwareApplication',
      name: 'Fumble',
      url: absolute('/', locale),
      applicationCategory: 'GameApplication',
      operatingSystem: 'Web',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      description: page.description,
      author: {
        '@type': 'Person',
        name: 'Krystian Pińczak',
        url: 'https://github.com/PKrystian',
      },
    };
    return {
      '@context': 'https://schema.org',
      '@graph': [website, application],
    };
  }
  if (page.kind === 'book') {
    const book = {
      '@type': 'Book',
      name: pageHeading(page),
      url: absolute(page.path, locale),
      description: page.description,
      inLanguage: locale,
      ...(page.modified ? { dateModified: page.modified } : {}),
    };
    return {
      '@context': 'https://schema.org',
      '@graph': [breadcrumbJson(page, locale), book],
    };
  }
  if (page.kind === 'article' && page.path.startsWith('/compendium/')) {
    const url = absolute(page.path, locale);
    const article = {
      '@type': 'TechArticle',
      headline: pageHeading(page),
      name: pageHeading(page),
      url,
      description: page.description,
      inLanguage: locale,
      articleSection: page.parent?.title,
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      publisher: {
        '@type': 'Organization',
        name: 'Fumble',
        url: SITE_URL,
      },
      ...(page.parent
        ? {
            isPartOf: {
              '@type': 'CollectionPage',
              name: page.parent.title,
              url: absolute(page.parent.path, locale),
            },
          }
        : {}),
      ...(page.modified ? { dateModified: page.modified } : {}),
    };
    return {
      '@context': 'https://schema.org',
      '@graph': [breadcrumbJson(page, locale), article],
    };
  }
  if (page.path.startsWith('/compendium/')) {
    const url = absolute(page.path, locale);
    const collection = {
      '@type': 'CollectionPage',
      name: pageHeading(page),
      url,
      description: page.description,
      inLanguage: locale,
      ...(page.parent
        ? {
            isPartOf: {
              '@type': 'CollectionPage',
              name: page.parent.title,
              url: absolute(page.parent.path, locale),
            },
          }
        : {}),
      ...(page.modified ? { dateModified: page.modified } : {}),
    };
    return {
      '@context': 'https://schema.org',
      '@graph': [breadcrumbJson(page, locale), collection],
    };
  }
  const url = absolute(page.path, locale);
  const webPage = {
    '@type': page.kind === 'article' ? 'Article' : 'WebPage',
    name: pageHeading(page),
    url,
    description: page.description,
    inLanguage: locale,
    ...(page.kind === 'article' ? { headline: pageHeading(page) } : {}),
    ...(page.parent
      ? {
          isPartOf: {
            '@type': 'WebPage',
            name: page.parent.title,
            url: absolute(page.parent.path, locale),
          },
        }
      : {}),
    ...(page.modified ? { dateModified: page.modified } : {}),
  };
  return {
    '@context': 'https://schema.org',
    '@graph': [breadcrumbJson(page, locale), webPage],
  };
}

function buildRedirectHtml(template: string, page: PageInfo, locale: string): string {
  const title = escapeHtml(page.title);
  const description = escapeHtml(concise(page.description, page.title));
  const target = absolute(page.redirectTo!, locale);
  let html = removeScriptElements(template).replace(
    /<html lang="[^"]+"/,
    `<html lang="${locale}"`,
  );
  html = html.replace(/<title>.*?<\/title>/, `<title>${title}</title>`);
  html = replaceMeta(
    html,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>(?:\s*)?/s,
    `<meta name="description" content="${description}" />`,
  );
  html = replaceMeta(
    html,
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>(?:\s*)?/s,
    '<meta name="robots" content="noindex, nofollow" />',
  );
  html = html
    .replace(/\s*<link\s+rel="canonical"\s+href="[^"]+"\s*\/?>(?:\s*)?/g, '')
    .replace(/\s*<link\s+rel="alternate"[^>]*\/?>(?:\s*)?/g, '')
    .replace(/\s*<meta\s+property="og:url"[^>]*\/?>(?:\s*)?/g, '');
  const refresh = `<meta http-equiv="refresh" content="0; url=${escapeHtml(target)}" />`;
  const body = `<main id="prerendered-content" data-prerendered="true"><h1>${title}</h1><p><a href="${escapeHtml(target)}">${escapeHtml(target)}</a></p></main>`;
  html = html.replace('</head>', `    ${refresh}\n  </head>`);
  return html.replace(
    '<div id="root"><div id="app-root" data-app-ready="false"></div></div>',
    `<div id="root"><div id="app-root" data-app-ready="false"></div>${body}</div>`,
  );
}

function buildHtml(
  template: string,
  page: PageInfo,
  locale: Locale,
  indexablePaths: Map<string, Set<string>>,
  render: StaticEntryRenderer,
): string {
  if (page.redirectTo) return buildRedirectHtml(template, page, locale);
  const url = absolute(page.path, locale);
  const canonical = page.canonicalTo ? absolute(page.canonicalTo, locale) : url;
  const title = escapeHtml(page.title);
  const description = escapeHtml(concise(page.description, page.title));
  const robots =
    page.indexable === false && !page.canonicalTo ? 'noindex, nofollow' : 'index, follow';
  const content = escapeHtml(page.content ?? page.description);
  const heading = escapeHtml(pageHeading(page));
  const socialImage = page.image ? imagePreloadUrl(page.image) : `${SITE_URL}/og.png`;
  const breadcrumbs = [
    `<a href="${absolute('/', locale)}">Fumble</a>`,
    ...(page.parent
      ? [
          `<a href="${absolute(page.parent.path, locale)}">${escapeHtml(page.parent.title)}</a>`,
        ]
      : []),
  ].join(' / ');
  const fallbackImage = page.image
    ? `<div class="relative mb-4 inline-block min-h-80 max-w-full"><img src="${escapeHtml(imagePreloadUrl(page.image))}" alt="${heading}" width="${PRIMARY_IMAGE_WIDTH}" height="${PRIMARY_IMAGE_HEIGHT}" loading="eager" fetchpriority="high" decoding="async" class="h-auto max-h-80 max-w-full rounded-lg border border-ink-700 object-contain" /></div>`
    : '';
  const sections = (page.sections ?? [])
    .map(
      ({ title, text }) =>
        `${title ? `<h2>${escapeHtml(title)}</h2>` : ''}<p>${escapeHtml(text)}</p>`,
    )
    .join('');
  const links = page.links?.length
    ? `<ul>${page.links
        .map(
          ({ path, title }) =>
            `<li><a href="${escapeHtml(absolute(path, locale))}">${escapeHtml(title)}</a></li>`,
        )
        .join('')}</ul>`
    : '';
  const retry =
    (/^\/compendium\//.test(page.path) || /^\/books\//.test(page.path)) &&
    !page.staticOnly
      ? `<p data-prerendered-retry hidden>${escapeHtml(translate(locale, 'compendium.failedToLoad'))} <a href="${escapeHtml(url)}">${escapeHtml(translate(locale, 'common.retry'))}</a></p>`
      : '';
  const pathname = localizePath(page.path, locale);
  const body =
    page.wikiHtml ??
    (page.chapter
      ? render.renderBookChapter(page.chapter, pathname)
      : page.monster
        ? render.renderMonster(page.monster, pathname)
        : `<p>${content}</p>${sections}${page.html ?? ''}${
            page.appendix
              ? `<h2>${escapeHtml(page.appendix.title)}</h2>${render.renderBookChapter(page.appendix.entry, pathname)}`
              : ''
          }`);
  const source = page.source;
  const sourceTitle = source
    ? escapeHtml(
        source.label +
          (source.page
            ? `, ${translate(locale, 'seo.sourcePage', { page: source.page })}`
            : ''),
      )
    : '';
  const attribution = source
    ? `<p>${escapeHtml(translate(locale, 'compendium.source'))} ${
        source.bookId
          ? `<a href="${escapeHtml(absolute(`/books/${source.bookId}`, locale) + bookAnchorHash(source.page, source.name))}">${sourceTitle}</a>`
          : sourceTitle
      } - <a href="${absolute('/legal/licenses', locale)}">${escapeHtml(translate(locale, 'legal.licenses.title'))}</a></p>`
    : '';
  const encounter = page.monster
    ? `<p><a href="${escapeHtml(absolute('/dm/encounter', locale) + '?' + new URLSearchParams({ monster: page.monster.id }))}">${escapeHtml(translate(locale, 'encounter.openForMonster'))}</a></p>`
    : '';
  const contentHtml = page.monster
    ? `${body}${encounter}${fallbackImage}`
    : `<h1 class="page-title">${heading}</h1>${page.wikiHtml !== undefined ? '' : fallbackImage}${body}`;
  const toolGuide = page.indexable === false ? '' : render.renderToolGuide(pathname);
  const staticContent = `<nav class="mb-4 text-sm" aria-label="${escapeHtml(translate(locale, 'seo.breadcrumb'))}">${breadcrumbs}</nav>${retry}${contentHtml}${attribution}${links}${toolGuide}`;
  const publicContent =
    page.path === '/wiki' || page.path.startsWith('/wiki/')
      ? render.renderStaticShell(staticContent, pathname)
      : render.renderPublicPage(pathname);
  const fallback = publicContent
    ? `<div id="prerendered-content" data-prerendered="true" data-path="${escapeHtml(pathname)}">${publicContent}</div>`
    : page.staticOnly
      ? render.renderStaticShell(staticContent, pathname)
      : `<main id="prerendered-content" data-prerendered="true" data-path="${escapeHtml(pathname)}"><article class="page-shell reading-content">${staticContent}</article></main>`;
  const imagePreload = page.image
    ? `<link rel="preload" as="image" href="${escapeHtml(imagePreloadUrl(page.image))}" fetchpriority="high" />`
    : '';
  const imagePreconnect =
    page.image && usesImageHost(page.image)
      ? '<link rel="preconnect" href="https://5e.tools" crossorigin />'
      : '';
  let html = (
    page.staticOnly
      ? removeScriptElements(template).replace(/<link rel="modulepreload"[^>]*>/g, '')
      : template
  ).replace(/<html lang="[^"]+"/, `<html lang="${locale}"`);
  const headHints = [
    imagePreconnect,
    imagePreload,
    ...(page.staticOnly ? [] : compendiumPreloadHints(page, locale)),
  ]
    .filter(Boolean)
    .join('\n    ');
  if (headHints) html = html.replace('<head>', `<head>\n    ${headHints}`);
  html = html.replace(/<title>.*?<\/title>/, `<title>${title}</title>`);
  html = replaceMeta(
    html,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/s,
    `<meta name="description" content="${description}" />`,
  );
  html = replaceMeta(
    html,
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/,
    `<meta name="robots" content="${robots}" />`,
  );
  html = replaceMeta(
    html,
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/,
    `<link rel="canonical" href="${canonical}" />`,
  );
  html = replaceMeta(
    html,
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:title" content="${title}" />`,
  );
  html = replaceMeta(
    html,
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/s,
    `<meta property="og:description" content="${description}" />`,
  );
  html = replaceMeta(
    html,
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:url" content="${canonical}" />`,
  );
  html = replaceMeta(
    html,
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:type" content="${page.kind === 'website' ? 'website' : 'article'}" />`,
  );
  html = replaceMeta(
    html,
    /<meta\s+property="og:locale"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:locale" content="${locale === 'pl' ? 'pl_PL' : 'en_US'}" />`,
  );
  html = replaceMeta(
    html,
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>(?:\s*)?/s,
    `<meta property="og:image" content="${escapeHtml(socialImage)}" />`,
  );
  html = replaceMeta(
    html,
    /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>(?:\s*)?/s,
    `<meta property="og:image:alt" content="${heading}" />`,
  );
  html = replaceMeta(
    html,
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/,
    `<meta name="twitter:title" content="${title}" />`,
  );
  html = replaceMeta(
    html,
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/s,
    `<meta name="twitter:description" content="${description}" />`,
  );
  html = replaceMeta(
    html,
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>(?:\s*)?/s,
    `<meta name="twitter:image" content="${escapeHtml(socialImage)}" />`,
  );
  html = replaceMeta(
    html,
    /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>(?:\s*)?/s,
    `<meta name="twitter:image:alt" content="${heading}" />`,
  );
  html = html.replace(
    /\s*<link\s+rel="alternate"\s+hreflang="[^"]+"\s+href="[^"]+"\s*\/?>/g,
    '',
  );
  const alternates =
    page.indexable === false || page.staticOnly
      ? ''
      : [
          ...SUPPORTED_LOCALES.filter(({ code }) =>
            indexablePaths.get(code)?.has(page.path),
          ).map(
            ({ code }) =>
              `<link rel="alternate" hreflang="${code}" href="${absolute(page.path, code)}" />`,
          ),
          ...(SUPPORTED_LOCALES.every(({ code }) =>
            indexablePaths.get(code)?.has(page.path),
          )
            ? [
                `<link rel="alternate" hreflang="x-default" href="${absolute(page.path, DEFAULT_LOCALE)}" />`,
              ]
            : []),
        ].join('\n    ');
  if (page.indexable === false && !page.canonicalTo) {
    html = html.replace(/\s*<link\s+rel="canonical"\s+href="[^"]+"\s*\/?>(?:\s*)?/g, '');
  }
  const additions = [
    alternates,
    ...(page.monster
      ? [
          `<script type="application/json" id="fumble-monster-snapshot">${JSON.stringify({
            path: pathname,
            item: page.monster,
            indexable: page.indexable !== false,
            locales: SUPPORTED_LOCALES.map(({ code }) => code).filter((code) =>
              indexablePaths.get(code)?.has(page.path),
            ),
            ...(page.canonicalTo ? { canonicalPath: page.canonicalTo } : {}),
          } satisfies MonsterSnapshot).replaceAll('<', '\\u003c')}</script>`,
        ]
      : []),
    ...(page.indexable === false
      ? []
      : [
          `<script type="application/ld+json" id="fumble-seo-structured-data" data-prerendered-url="${escapeHtml(url)}">${JSON.stringify(structuredData(page, locale)).replaceAll('<', '\\u003c')}</script>`,
        ]),
    ...(GOOGLE_VERIFICATION
      ? [
          `<meta name="google-site-verification" content="${escapeHtml(GOOGLE_VERIFICATION)}" />`,
        ]
      : []),
    ...(BING_VERIFICATION
      ? [`<meta name="msvalidate.01" content="${escapeHtml(BING_VERIFICATION)}" />`]
      : []),
  ].join('\n    ');
  html = html.replace('</head>', `    ${additions}\n  </head>`);
  return html.replace(
    '<div id="root"><div id="app-root" data-app-ready="false"></div></div>',
    page.staticOnly
      ? `<div id="root">${fallback}</div>`
      : `<div id="root"><div id="app-root" data-app-ready="false"></div>${fallback}</div>`,
  );
}

function writeRoute(path: string, html: string): void {
  const relative = path.replace(/^\//, '');
  if (!relative) {
    writeFileSync(join(OUT_DIR, 'index.html'), html);
    return;
  }
  const directoryFile = join(OUT_DIR, relative, 'index.html');
  mkdirSync(dirname(directoryFile), { recursive: true });
  writeFileSync(directoryFile, html);
}

function buildLlmsFull(pages: PageInfo[]): string {
  const groups = new Map<string, PageInfo[]>();
  for (const page of pages) {
    const section = page.path.split('/')[1] || 'home';
    const list = groups.get(section) ?? [];
    list.push(page);
    groups.set(section, list);
  }
  return [
    '# Fumble',
    '',
    '> Free, client-side D&D 2024 toolkit and campaign wiki. No login or backend.',
    '',
    ...[...groups.entries()].flatMap(([section, items]) => [
      `## ${section}`,
      '',
      ...items.map(
        (page) =>
          `- [${page.title}](${absolute(page.path, DEFAULT_LOCALE)}): ${page.description}`,
      ),
      '',
    ]),
  ].join('\n');
}

const SEARCH_ITEM_FIELDS = [
  'id',
  'name',
  'englishName',
  'source',
  'srd',
  'hidden',
  'ua',
  'otherVersions',
  'size',
  'hitDie',
  'feat',
  'category',
  'featureType',
  'level',
  'school',
  'type',
  'rarity',
  'cr',
  'creatureType',
  'time',
  'kind',
  'ruleType',
  'pantheon',
  'hazardType',
  'boonType',
  'ability',
  'languageType',
  'collection',
  'facilityType',
  'objectType',
  'vehicleType',
  'optionType',
  'cardCount',
  '_fumble',
  'isSubclass',
  'parentClassId',
  'className',
  'subtitle',
] as const;

function searchItem(item: CompendiumItem): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of SEARCH_ITEM_FIELDS) {
    const value = item[field];
    if (
      value == null ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      if (value != null) result[field] = value;
      continue;
    }
    if (field === 'otherVersions' && Array.isArray(value)) {
      result.otherVersions = value.filter(
        (entry) =>
          entry &&
          typeof entry === 'object' &&
          typeof (entry as { id?: unknown }).id === 'string' &&
          typeof (entry as { source?: unknown }).source === 'string',
      );
    }
  }
  return result;
}

function buildSearchIndex(locale: Locale): string {
  const categories: Array<{ id: string; items: Record<string, unknown>[] }> = [];
  for (const categoryId of COMPENDIUM_CATEGORIES) {
    const rawPath = join(GENERATED_DIR, `${categoryId}.json`);
    const raw = existsSync(rawPath)
      ? (JSON.parse(readFileSync(rawPath, 'utf8')) as CompendiumFile)
      : { items: [] };
    const overlayPath = join(GENERATED_DIR, locale, `${categoryId}.json`);
    const overlay =
      locale === DEFAULT_LOCALE || !existsSync(overlayPath)
        ? {}
        : (JSON.parse(readFileSync(overlayPath, 'utf8')) as Record<
            string,
            CompendiumItem
          >);
    categories.push({
      id: categoryId,
      items: [
        ...(raw.items ?? []).map((item) =>
          searchItem(
            withEnglishName({ ...item, ...(overlay[item.id] ?? {}) }, item.name),
          ),
        ),
        ...fumbleHomebrewItems(locale)
          .filter((item) => item.category === categoryId)
          .map((item) => searchItem(item)),
      ],
    });
  }
  const wiki = JSON.parse(readFileSync(join(GENERATED_DIR, 'wiki.json'), 'utf8')) as {
    campaigns?: WikiCampaign[];
    pages?: WikiPage[];
  };
  const wikiPages = wiki.campaigns
    ? wiki.campaigns.flatMap((campaign) =>
        (campaign.pages ?? []).map((page) => ({ ...page, campaignId: campaign.id })),
      )
    : (wiki.pages ?? []);
  return JSON.stringify({
    categories,
    wiki: wikiPages.map(({ campaignId, slug, title, category }) => ({
      campaignId,
      slug,
      title,
      category,
    })),
  });
}

const pagesByLocale = new Map(
  SUPPORTED_LOCALES.map(({ code }) => [code, collectPages(code)]),
);
const indexablePaths = indexablePathMap(pagesByLocale);
const pages = pagesByLocale.get(DEFAULT_LOCALE)!;
const template = readFileSync(join(OUT_DIR, 'index.html'), 'utf8');
const renderer = await createServer({
  root: ROOT,
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
});
try {
  const render = (await renderer.ssrLoadModule(
    '/src/seo/staticEntryRenderer.tsx',
  )) as StaticEntryRenderer;
  for (const { code } of SUPPORTED_LOCALES) {
    for (const page of pagesByLocale.get(code) ?? []) {
      writeRoute(
        localizePath(page.path, code),
        buildHtml(template, page, code, indexablePaths, render),
      );
    }
  }
} finally {
  await renderer.close();
}
const sitemapGroups = new Map<string, PageInfo[]>([
  ['sitemap-pages.xml', []],
  ['sitemap-compendium.xml', []],
  ['sitemap-books.xml', []],
  ['sitemap-wiki.xml', []],
]);
const sitemapPages = [
  ...new Map(
    [...pagesByLocale.values()].flat().map((page) => [page.path, page] as const),
  ).values(),
].filter((page) =>
  SUPPORTED_LOCALES.some(
    ({ code }) =>
      pagesByLocale
        .get(code)
        ?.some(
          (candidate) => candidate.path === page.path && candidate.indexable !== false,
        ) ?? false,
  ),
);
for (const page of sitemapPages) {
  const file = page.path.startsWith('/compendium')
    ? 'sitemap-compendium.xml'
    : page.path.startsWith('/books')
      ? 'sitemap-books.xml'
      : page.path.startsWith('/wiki')
        ? 'sitemap-wiki.xml'
        : 'sitemap-pages.xml';
  sitemapGroups.get(file)!.push(page);
}
const sitemapFiles: string[] = [];
for (const [file, group] of sitemapGroups) {
  if (group.length === 0) {
    rmSync(join(OUT_DIR, file), { force: true });
    continue;
  }
  writeFileSync(join(OUT_DIR, file), buildSitemap(group, pagesByLocale));
  sitemapFiles.push(file);
}
writeFileSync(join(OUT_DIR, 'sitemap.xml'), buildSitemapIndex(sitemapFiles));
writeFileSync(
  join(OUT_DIR, 'llms-full.txt'),
  buildLlmsFull(pages.filter((page) => page.indexable !== false)),
);
for (const { code } of SUPPORTED_LOCALES) {
  writeFileSync(join(OUT_DIR, `search-index-${code}.json`), buildSearchIndex(code));
  const bestiaryReferences = (pagesByLocale.get(code) ?? []).flatMap(({ monster }) => {
    if (!monster) return [];
    const { id, name, englishName, source, srd, size, creatureType, cr } = monster;
    return [
      {
        id,
        name,
        englishName,
        source,
        srd,
        size,
        creatureType,
        cr,
        entries: [referencePreview(monster)],
      },
    ];
  });
  writeFileSync(
    join(OUT_DIR, `bestiary-references-${code}.json`),
    JSON.stringify(bestiaryReferences),
  );
}
console.log(
  `Wrote ${pages.length * SUPPORTED_LOCALES.length} static pages and ${sitemapPages.reduce(
    (total, page) =>
      total +
      SUPPORTED_LOCALES.filter(
        ({ code }) =>
          pagesByLocale
            .get(code)
            ?.some(
              (candidate) =>
                candidate.path === page.path && candidate.indexable !== false,
            ) ?? false,
      ).length,
    0,
  )} indexable URLs.`,
);
