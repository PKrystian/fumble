import { isRecord, list, number, validateStoredState } from './schemaValidation';

export { isRecord } from './schemaValidation';
import {
  HOMEBREW_KEY,
  HOMEBREW_VERSION,
  readHomebrewSnapshot,
} from '@/features/homebrew/store';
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
  validateStoredState(key, value);
}
import { BOOK_READING_KEY, readBookReading } from '@/features/books/readingData';
import { CREATOR_KEY, isCreatorBackup } from '@/features/creator/model';
import { isReadingBackup, READING_KEY } from '@/features/ui/readingStore';
