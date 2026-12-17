import {
  CHARACTER_VERSION,
  CHARACTERS_KEY,
  isStoredCharacter,
} from '@/features/character/characterData';
import { isCustomRoll, isRollLogEntry } from '@/features/dice/validation';
import { isSoundboardBackup, SOUNDBOARD_VERSION } from '@/features/soundboard/validation';
import { isVolume, SOUND_EFFECTS_KEY } from '@/features/soundboard/effects/volumeStore';
import { BACKUP_REMINDER_KEY, BACKUP_REMINDER_VERSION } from './backupReminder';

export type Validator = (value: unknown) => boolean;
export type Fields = Record<string, Validator>;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export const text: Validator = (value) => typeof value === 'string';
export const number: Validator = (value) =>
  typeof value === 'number' && Number.isFinite(value);
export const timestamp: Validator = (value) =>
  number(value) && Number.isFinite(new Date(value as number).getTime());
export const calendarDate: Validator = (value) =>
  typeof value === 'string' &&
  (value === '' ||
    (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) &&
      new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value));
export const boolean: Validator = (value) => typeof value === 'boolean';
export const optional =
  (validate: Validator): Validator =>
  (value) =>
    value === undefined || validate(value);
export const nullable =
  (validate: Validator): Validator =>
  (value) =>
    value === null || validate(value);
export const list =
  (validate: Validator): Validator =>
  (value) =>
    Array.isArray(value) && value.every(validate);
export const choice =
  (...values: string[]): Validator =>
  (value) =>
    typeof value === 'string' && values.includes(value);
export const record =
  (validate: Validator): Validator =>
  (value) =>
    isRecord(value) && Object.values(value).every(validate);
export const shape =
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
  'fumble-sidebar': {
    version: 1,
    fields: {
      collapsed: boolean,
      listCollapsed: optional(boolean),
      openSections: optional(strings),
    },
  },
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

export function validateStoredState(key: string, value: unknown): void {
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
