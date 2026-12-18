import { useSoundboardStore } from '@/features/soundboard/store';
import { useLootStore, serializeLoot } from '@/features/dm/lootStore';
import { LOOT_KEY } from '@/features/dm/lootData';
import { ENCOUNTER_KEY, parseStoredEncounter } from '@/features/dm/encounterModel';
import { serializeEncounter, useEncounterStore } from '@/features/dm/encounterStore';
import {
  INITIATIVE_KEY,
  parseStoredInitiative,
  serializeInitiative,
} from '@/features/initiative/model';
import { useInitiativeStore } from '@/features/initiative/store';
import { useCharacterStore } from '@/features/character/store';
import {
  CHARACTERS_KEY,
  parseStoredCharacters,
  serializeCharacters,
} from '@/features/character/characterData';
import {
  HOMEBREW_KEY,
  parseStoredHomebrew,
  serializeHomebrew,
  useHomebrewStore,
} from '@/features/homebrew/store';
import {
  BOOK_READING_KEY,
  emptyBookReading,
  parseBookReading,
  serializeBookReading,
} from '@/features/books/readingData';
import { useBookReading } from '@/features/books/readingStore';
import {
  getSoundboardSaveStatus,
  serializeSoundboard,
  SOUNDBOARD_KEY,
} from '@/features/soundboard/persistence';
import { SESSIONS_KEY, getSessionSaveStatus } from '@/features/session-log/persistence';
import { serializeSessions } from '@/features/session-log/store';
import { createBackup, type FumbleBackup } from './backupFile';

export function currentBackup(): FumbleBackup {
  const stored = createBackup(localStorage);
  let backup = { ...stored, data: { ...stored.data } };
  const homebrew = useHomebrewStore.getState();
  if (homebrew.dirty) backup.data[HOMEBREW_KEY] = serializeHomebrew(homebrew.entries);
  else if (!parseStoredHomebrew(backup.data[HOMEBREW_KEY] ?? null))
    delete backup.data[HOMEBREW_KEY];
  const reading = useBookReading.getState();
  const readingRaw = backup.data[BOOK_READING_KEY];
  if (reading.status !== 'ready' && reading.data !== emptyBookReading) {
    backup.data[BOOK_READING_KEY] = serializeBookReading(reading.data);
  } else if (readingRaw !== undefined && !parseBookReading(readingRaw)) {
    delete backup.data[BOOK_READING_KEY];
  }
  const characters = useCharacterStore.getState();
  const charactersRaw = backup.data[CHARACTERS_KEY];
  if (characters.dirty) backup.data[CHARACTERS_KEY] = serializeCharacters(characters);
  else if (charactersRaw !== undefined && !parseStoredCharacters(charactersRaw))
    delete backup.data[CHARACTERS_KEY];
  const initiative = useInitiativeStore.getState();
  const initiativeRaw = backup.data[INITIATIVE_KEY];
  if (initiative.dirty) backup.data[INITIATIVE_KEY] = serializeInitiative(initiative);
  else if (initiativeRaw !== undefined && !parseStoredInitiative(initiativeRaw))
    delete backup.data[INITIATIVE_KEY];
  const encounter = useEncounterStore.getState();
  const encounterRaw = backup.data[ENCOUNTER_KEY];
  if (
    encounter.blocked &&
    encounterRaw !== undefined &&
    !parseStoredEncounter(encounterRaw)
  )
    delete backup.data[ENCOUNTER_KEY];
  if (!encounter.blocked && !encounter.saved)
    backup.data[ENCOUNTER_KEY] = serializeEncounter(encounter.data);
  const sessions = getSessionSaveStatus().state;
  if (sessions === 'unreadable') delete backup.data[SESSIONS_KEY];
  else if (sessions !== 'saved') backup.data[SESSIONS_KEY] = serializeSessions();
  const loot = useLootStore.getState();
  if (!loot.saved && !loot.blocked)
    backup = {
      ...backup,
      data: { ...backup.data, [LOOT_KEY]: serializeLoot(loot.data) },
    };
  const status = getSoundboardSaveStatus();
  if (!status.saved && !status.blocked)
    return {
      ...backup,
      data: {
        ...backup.data,
        [SOUNDBOARD_KEY]: serializeSoundboard(useSoundboardStore.getState()),
      },
    };
  return backup;
}
