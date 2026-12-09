import {
  HOMEBREW_KEY,
  HOMEBREW_VERSION,
  readHomebrewSnapshot,
} from '@/features/homebrew/store';
import { isCustomRoll, isRollLogEntry } from '@/features/dice/validation';
import { isSoundboardBackup, SOUNDBOARD_VERSION } from '@/features/soundboard/validation';
import { isLootBackup, LOOT_KEY } from '@/features/dm/lootData';
import { isSpellbookBackup, SPELLBOOKS_KEY } from '@/features/spellbook/model';
import { isStatgenBackup, STATGEN_KEY } from '@/features/statgen/model';
import { BASTIONS_KEY, isBastionBackup } from '@/features/bastion/model';
import { isTablesBackup, TABLES_KEY } from '@/features/tables/model';
import { DM_SCREEN_KEY, isScreenBackup } from '@/features/dmscreen/model';
import { isMonsterDraftBackup, MONSTER_DRAFT_KEY } from '@/features/monsters/model';
import { isShopsBackup, SHOPS_KEY } from '@/features/shops/model';
import { DPR_KEY, isDprBackup } from '@/features/dpr/model';
import { CALENDAR_KEY, isCalendarBackup } from '@/features/calendar/model';
import { BATTLE_MAP_KEY, isBattleMapBackup } from '@/features/battlemap/model';
import { FACTIONS_KEY, isFactionsBackup } from '@/features/factions/model';
import { isSafetyBackup, SAFETY_KEY } from '@/features/safety/model';
import { isNpcsBackup, NPCS_KEY } from '@/features/npcs/model';
import { isTreasuryBackup, TREASURY_KEY } from '@/features/treasury/model';
import { isScheduleBackup, SCHEDULE_KEY } from '@/features/schedule/model';
import { BOOKMARKS_KEY, isBookmarksBackup } from '@/features/bookmarks/model';
import { CAMPAIGNS_KEY, isCampaignsBackup } from '@/features/campaign/model';
import { isPlansBackup, PLANS_KEY } from '@/features/planner/model';
import { BACKSTORY_KEY, isBackstoryBackup } from '@/features/generators/backstoryStore';
import { DECKS_KEY, isDecksBackup } from '@/features/generators/decks';
import { ENCOUNTER_KEY, isEncounterBackup } from '@/features/dm/encounterModel';
import {
  INITIATIVE_KEY,
  INITIATIVE_VERSION,
  readInitiative,
} from '@/features/initiative/model';
import { isVolume, SOUND_EFFECTS_KEY } from '@/features/soundboard/effects/volumeStore';
import { BACKUP_REMINDER_KEY, BACKUP_REMINDER_VERSION } from './backupReminder';

type Validator = (value: unknown) => boolean;
type Fields = Record<string, Validator>;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const text: Validator = (value) => typeof value === 'string';
const number: Validator = (value) => typeof value === 'number' && Number.isFinite(value);
const timestamp: Validator = (value) =>
  number(value) && Number.isFinite(new Date(value as number).getTime());
const calendarDate: Validator = (value) =>
  typeof value === 'string' &&
  (value === '' ||
    (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) &&
      new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value));
const boolean: Validator = (value) => typeof value === 'boolean';
const optional =
  (validate: Validator): Validator =>
  (value) =>
    value === undefined || validate(value);
const nullable =
  (validate: Validator): Validator =>
  (value) =>
    value === null || validate(value);
const list =
  (validate: Validator): Validator =>
  (value) =>
    Array.isArray(value) && value.every(validate);
const choice =
  (...values: string[]): Validator =>
  (value) =>
    typeof value === 'string' && values.includes(value);
const record =
  (validate: Validator): Validator =>
  (value) =>
    isRecord(value) && Object.values(value).every(validate);
const shape =
  (fields: Fields): Validator =>
  (value) =>
    isRecord(value) &&
    Object.entries(fields).every(([key, validate]) => validate(value[key]));

const strings = list(text);
const session = (notes: Validator) =>
  list(
    shape({
      id: text,
      title: text,
      createdAt: timestamp,
      durationMs: number,
      updatedAt: optional(timestamp),
      campaign: optional(text),
      sessionDate: optional(calendarDate),
      number: optional(text),
      summary: optional(text),
      contextIds: optional(strings),
      notes,
      entries: list(
        shape({ id: optional(text), time: timestamp, text, offsetMs: optional(number) }),
      ),
    }),
  );

const schemas: Record<
  string,
  { version: number; migrate?: boolean; fields: Fields; legacyFields?: Fields }
> = {
  [CHARACTERS_KEY]: {
    version: CHARACTER_VERSION,
    migrate: true,
    fields: { characters: record(isStoredCharacter), order: strings },
  },
  'fumble-sessions': {
    version: 4,
    migrate: true,
    legacyFields: { sessions: session(optional(text)) },
    fields: {
      sessions: session(text),
      transcriptionLang: text,
      transcriptionMode: choice('auto', 'browser', 'local'),
      selectedSessionId: nullable(text),
      contexts: list(
        shape({ id: text, name: text, text, createdAt: number, updatedAt: number }),
      ),
    },
  },
  'fumble-soundboard': { version: SOUNDBOARD_VERSION, migrate: true, fields: {} },
  'fumble-custom-rolls': {
    version: 1,
    migrate: true,
    fields: { customRolls: list(isCustomRoll) },
  },
  'fumble-roll-history': {
    version: 1,
    fields: {
      log: (value) =>
        Array.isArray(value) && value.length <= 50 && value.every(isRollLogEntry),
    },
  },
  'fumble-sheet-layout': {
    version: 2,
    migrate: true,
    fields: {
      zones: shape({ left: strings, center: strings, right: strings }),
      mobileOrder: optional(strings),
      collapsed: optional(strings),
    },
  },
  [BACKUP_REMINDER_KEY]: {
    version: BACKUP_REMINDER_VERSION,
    fields: { lastBackupAt: nullable(timestamp), snoozedUntil: nullable(timestamp) },
  },
  [SOUND_EFFECTS_KEY]: {
    version: 1,
    fields: { volume: isVolume, musicVolume: optional(isVolume) },
  },
  'fumble-locale': { version: 1, fields: { locale: choice('en', 'pl') } },
  'fumble-sidebar': { version: 1, fields: { collapsed: boolean } },
  'fumble-content-mode': { version: 1, fields: { mode: choice('all', '2014', '2024') } },
  'fumble-theme': { version: 1, fields: { theme: choice('system', 'dark', 'light') } },
  'fumble-dice-animation': { version: 1, fields: { enabled: boolean } },
  'fumble-homebrew-visibility': {
    version: 2,
    migrate: true,
    fields: {
      showInCompendium: boolean,
      compendiumCampaigns: nullable(strings),
      compendiumCategories: nullable(strings),
    },
  },
};

export function validateBackupEntry(key: string, value: unknown): void {
  if (key === HOMEBREW_KEY) {
    if (
      isRecord(value) &&
      typeof value.version === 'number' &&
      value.version > HOMEBREW_VERSION
    )
      throw new Error('backup-version');
    if (!readHomebrewSnapshot(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === BOOK_READING_KEY) {
    if (!readBookReading(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === INITIATIVE_KEY) {
    if (
      isRecord(value) &&
      typeof value.version === 'number' &&
      Number.isInteger(value.version) &&
      value.version >= 0 &&
      value.version !== 1 &&
      value.version !== INITIATIVE_VERSION
    )
      throw new Error('backup-version');
    if (!readInitiative(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === ENCOUNTER_KEY) {
    if (!isEncounterBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === LOOT_KEY) {
    if (!isLootBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === SPELLBOOKS_KEY) {
    if (!isSpellbookBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === STATGEN_KEY) {
    if (!isStatgenBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === PLANS_KEY) {
    if (!isPlansBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === DM_SCREEN_KEY) {
    if (!isScreenBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === NPCS_KEY) {
    if (!isNpcsBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === TREASURY_KEY) {
    if (!isTreasuryBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === SCHEDULE_KEY) {
    if (!isScheduleBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === BOOKMARKS_KEY) {
    if (!isBookmarksBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === CAMPAIGNS_KEY) {
    if (!isCampaignsBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === SAFETY_KEY) {
    if (!isSafetyBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === FACTIONS_KEY) {
    if (!isFactionsBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === CALENDAR_KEY) {
    if (!isCalendarBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === BATTLE_MAP_KEY) {
    if (!isBattleMapBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === DPR_KEY) {
    if (!isDprBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === SHOPS_KEY) {
    if (!isShopsBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === MONSTER_DRAFT_KEY) {
    if (!isMonsterDraftBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === TABLES_KEY) {
    if (!isTablesBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === BASTIONS_KEY) {
    if (!isBastionBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === DECKS_KEY) {
    if (!isDecksBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === READING_KEY) {
    if (!isReadingBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === CREATOR_KEY) {
    if (!isCreatorBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key === BACKSTORY_KEY) {
    if (!isBackstoryBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  if (key.startsWith('fumble-campaign-map-editor:')) {
    if (
      !list((cell) => number(cell) && Number.isInteger(cell) && (cell as number) >= 0)(
        value,
      )
    ) {
      throw new Error('backup-invalid-data');
    }
    return;
  }
  const schema = schemas[key];
  if (!schema) return;
  if (
    !isRecord(value) ||
    !isRecord(value.state) ||
    !Number.isInteger(value.version) ||
    (value.version as number) < 0
  ) {
    throw new Error('backup-invalid-data');
  }
  if (
    (value.version as number) > schema.version ||
    (value.version !== schema.version && !schema.migrate)
  )
    throw new Error('backup-version');
  const state = value.state;
  if (key === 'fumble-soundboard') {
    if (!isSoundboardBackup(value)) throw new Error('backup-invalid-data');
    return;
  }
  const fields =
    value.version === schema.version
      ? schema.fields
      : { ...schema.fields, ...schema.legacyFields };
  if (
    !Object.keys(state).every(
      (field) => Object.hasOwn(fields, field) && fields[field]!(state[field]),
    )
  ) {
    throw new Error('backup-invalid-data');
  }
}
import { BOOK_READING_KEY, readBookReading } from '@/features/books/readingData';
import { CREATOR_KEY, isCreatorBackup } from '@/features/creator/model';
import { isReadingBackup, READING_KEY } from '@/features/ui/readingStore';
import {
  CHARACTER_VERSION,
  CHARACTERS_KEY,
  isStoredCharacter,
} from '@/features/character/characterData';
