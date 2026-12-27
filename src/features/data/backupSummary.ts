import { NPCS_KEY } from '@/features/npcs/model';
import { FACTIONS_KEY } from '@/features/factions/model';
import { TREASURY_KEY } from '@/features/treasury/model';
import { SHOPS_KEY } from '@/features/shops/model';
import { CALENDAR_KEY } from '@/features/calendar/model';
import { SCHEDULE_KEY } from '@/features/schedule/model';
import { CAMPAIGNS_KEY } from '@/features/campaign/model';
import { SOUND_EFFECTS_KEY } from '@/features/soundboard/effects/volumeStore';
import { BACKUP_REMINDER_KEY } from './backupReminder';
import type { FumbleBackup } from './backupFile';
import { ENCOUNTER_KEY, isEncounterBackup } from '@/features/dm/encounterModel';
import { INITIATIVE_KEY } from '@/features/initiative/model';
import { BOOK_READING_KEY, parseBookReading } from '@/features/books/readingData';
import { isSpellbookBackup, SPELLBOOKS_KEY } from '@/features/spellbook/model';
import { BASTIONS_KEY, readBastionBackup } from '@/features/bastion/model';
import { readTablesBackup, TABLES_KEY } from '@/features/tables/model';
import { PLANS_KEY, readPlansBackup } from '@/features/planner/model';

const STORED_FIELDS: Record<string, [keyof BackupSummary, string]> = {
  [NPCS_KEY]: ['npcs', 'npcs'],
  [FACTIONS_KEY]: ['factions', 'factions'],
  [TREASURY_KEY]: ['treasury', 'items'],
  [SHOPS_KEY]: ['shops', 'shops'],
  [CALENDAR_KEY]: ['calendar', 'events'],
  [SCHEDULE_KEY]: ['schedule', 'meetings'],
  [CAMPAIGNS_KEY]: ['campaigns', 'profiles'],
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const SUMMARY_GROUPS = [
  'characters',
  'sessions',
  'homebrew',
  'contexts',
  'combatants',
  'tracks',
  'customRolls',
  'rolls',
  'loot',
  'spellbooks',
  'plans',
  'bastions',
  'tables',
  'encounters',
  'encounterDraft',
  'npcs',
  'factions',
  'treasury',
  'shops',
  'calendar',
  'schedule',
  'campaigns',
  'reading',
  'maps',
  'settings',
  'other',
] as const;
export type BackupSummary = Record<(typeof SUMMARY_GROUPS)[number], number>;

export function summarizeBackup(backup: FumbleBackup): BackupSummary {
  const summary: BackupSummary = {
    characters: 0,
    spellbooks: 0,
    bastions: 0,
    tables: 0,
    plans: 0,
    sessions: 0,
    contexts: 0,
    homebrew: 0,
    combatants: 0,
    tracks: 0,
    customRolls: 0,
    rolls: 0,
    loot: 0,
    encounters: 0,
    encounterDraft: 0,
    npcs: 0,
    factions: 0,
    treasury: 0,
    shops: 0,
    calendar: 0,
    schedule: 0,
    campaigns: 0,
    reading: 0,
    maps: 0,
    settings: 0,
    other: 0,
  };
  const collections: Record<string, keyof BackupSummary> = {
    'fumble-characters': 'characters',
    'fumble-sessions': 'sessions',
    'fumble-homebrew': 'homebrew',
    [INITIATIVE_KEY]: 'combatants',
    'fumble-soundboard': 'tracks',
    'fumble-custom-rolls': 'customRolls',
    'fumble-roll-history': 'rolls',
    'fumble-loot': 'loot',
  };
  for (const [key, raw] of Object.entries(backup.data)) {
    const group = collections[key];
    if (key === ENCOUNTER_KEY) {
      const value: unknown = JSON.parse(raw);
      if (!isEncounterBackup(value)) throw new Error('backup-invalid-data');
      summary.encounters = value.state.library.length;
      summary.encounterDraft = 1;
    } else if (key === SPELLBOOKS_KEY) {
      const value: unknown = JSON.parse(raw);
      if (!isSpellbookBackup(value)) throw new Error('backup-invalid-data');
      summary.spellbooks = value.state.books.length;
    } else if (key === BASTIONS_KEY) {
      const data = readBastionBackup(JSON.parse(raw));
      if (!data) throw new Error('backup-invalid-data');
      summary.bastions = data.bastions.length;
    } else if (key === PLANS_KEY) {
      const data = readPlansBackup(JSON.parse(raw));
      if (!data) throw new Error('backup-invalid-data');
      summary.plans = data.plans.length;
    } else if (key === TABLES_KEY) {
      const data = readTablesBackup(JSON.parse(raw));
      if (!data) throw new Error('backup-invalid-data');
      summary.tables = data.tables.length;
    } else if (key === BOOK_READING_KEY) {
      const reading = parseBookReading(raw);
      if (!reading) throw new Error('backup-invalid-data');
      summary.reading = Object.keys(reading.positions).length;
      summary.settings += 1;
    } else if (group) {
      const value: unknown = JSON.parse(raw);
      if (!isRecord(value) || !isRecord(value.state))
        throw new Error('backup-invalid-data');
      const field =
        group === 'homebrew'
          ? 'entries'
          : group === 'rolls'
            ? 'log'
            : group === 'loot'
              ? 'history'
              : group;
      const items = value.state[field] ?? {};
      summary[group] = Object.keys(items).length;
      if (group === 'sessions')
        summary.contexts = Object.keys(value.state.contexts ?? {}).length;
    } else if (STORED_FIELDS[key]) {
      const [name, field] = STORED_FIELDS[key];
      const value: unknown = JSON.parse(raw);
      if (!isRecord(value) || !isRecord(value.state))
        throw new Error('backup-invalid-data');
      summary[name] = Object.keys(value.state[field] ?? {}).length;
    } else if (key.startsWith('fumble-campaign-map-editor:')) {
      summary.maps += 1;
    } else if (
      [
        'fumble-locale',
        'fumble-sidebar',
        'fumble-content-mode',
        'fumble-theme',
        'fumble-dice-animation',
        'fumble-sheet-layout',
        'fumble-homebrew-visibility',
        SOUND_EFFECTS_KEY,
        BACKUP_REMINDER_KEY,
      ].includes(key)
    ) {
      summary.settings += 1;
    } else {
      summary.other += 1;
    }
  }
  return summary;
}
