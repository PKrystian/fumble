import { downloadTextFile } from '@/features/storage/downloadFile';
import { encounterBackupText, parseEncounterFile } from '@/features/dm/encounterFiles';
import { useEncounterStore } from '@/features/dm/encounterStore';
import { downloadLootBackup, parseLootFile } from '@/features/dm/lootFiles';
import { useLootStore } from '@/features/dm/lootStore';
import {
  homebrewBackupText,
  readHomebrewBackup,
} from '@/features/homebrew/homebrewFiles';
import { useHomebrewStore, withHomebrewWrite } from '@/features/homebrew/store';
import { initiativeBackupText, parseInitiativeFile } from '@/features/initiative/files';
import { useInitiativeStore } from '@/features/initiative/store';
import { getSessionSaveStatus } from '@/features/session-log/persistence';
import {
  parseSessionsFile,
  sessionsBackupText,
} from '@/features/session-log/sessionFiles';
import { restoreStoredSessions, useSessionStore } from '@/features/session-log/store';
import { downloadSoundboard, parseSoundboardFile } from '@/features/soundboard/files';
import {
  allowSoundboardReplacement,
  getSoundboardSaveStatus,
} from '@/features/soundboard/persistence';
import { useSoundboardStore } from '@/features/soundboard/store';
import {
  parseSpellbookFile,
  SPELLBOOK_BACKUP_FILE,
  spellbookBackupText,
} from '@/features/spellbook/files';
import { useSpellbookStore } from '@/features/spellbook/store';
import {
  BASTION_BACKUP_FILE,
  bastionBackupText,
  parseBastionFile,
} from '@/features/bastion/files';
import { useBastionStore } from '@/features/bastion/store';
import {
  parseTableFile,
  TABLE_BACKUP_FILE,
  tableBackupText,
} from '@/features/tables/files';
import { useTablesStore } from '@/features/tables/store';
import {
  parsePlanFile,
  PLAN_BACKUP_FILE,
  planBackupText,
} from '@/features/planner/files';
import { usePlansStore } from '@/features/planner/store';
import { NPCS_KEY } from '@/features/npcs/model';
import { useNpcsStore } from '@/features/npcs/store';
import { FACTIONS_KEY } from '@/features/factions/model';
import { useFactionsStore } from '@/features/factions/store';
import { TREASURY_KEY } from '@/features/treasury/model';
import { useTreasuryStore } from '@/features/treasury/store';
import { SHOPS_KEY } from '@/features/shops/model';
import { useShopsStore } from '@/features/shops/store';
import { CALENDAR_KEY } from '@/features/calendar/model';
import { useCalendarStore } from '@/features/calendar/store';
import { SCHEDULE_KEY } from '@/features/schedule/model';
import { useScheduleStore } from '@/features/schedule/store';
import { CAMPAIGNS_KEY } from '@/features/campaign/model';
import { useCampaignStore } from '@/features/campaign/store';
import { storedTool } from './storedTool';

type Translate = (key: string, vars?: Record<string, string | number>) => string;

export interface ToolRestore {
  exportedAt: string | null;
  version: number | null;
  details: Array<{ label: string; value: string | number }>;
  empty: boolean;
  apply: () => boolean | Promise<boolean>;
}

export interface ToolBackup {
  id: string;
  labelKey: string;
  to: string;
  countKey: string;
  scopeKey: string;
  emptyKey: string;
  count: () => number;
  available: () => boolean;
  nothingToSave?: () => boolean;
  download: () => void;
  parse: (text: string, t: Translate) => ToolRestore;
}

const soundboardSnapshot = () => {
  const { tracks, categories, effects } = useSoundboardStore.getState();
  return { tracks, categories, effects };
};

export const TOOL_BACKUPS: ToolBackup[] = [
  {
    id: 'sessions',
    labelKey: 'nav.sessionLog',
    to: '/session-log',
    countKey: 'data.counts.sessions',
    scopeKey: 'sessionLog.importScope',
    emptyKey: 'sessionLog.emptyImport',
    count: () => useSessionStore.getState().sessions.length,
    available: () => getSessionSaveStatus().state === 'saved',
    nothingToSave: () => {
      const { sessions, contexts } = useSessionStore.getState();
      return sessions.length === 0 && contexts.length === 0;
    },
    download: () => downloadTextFile(sessionsBackupText(), 'fumble-sessions-backup.json'),
    parse: (text, t) => {
      const file = parseSessionsFile(text);
      return {
        exportedAt: file.exportedAt,
        version: file.version,
        details: [
          { label: t('data.counts.sessions'), value: file.sessions },
          { label: t('data.counts.contexts'), value: file.contexts },
        ],
        empty: file.sessions === 0 && file.contexts === 0,
        apply: () => restoreStoredSessions(file.raw),
      };
    },
  },
  {
    id: 'soundboard',
    labelKey: 'nav.soundboard',
    to: '/dm/soundboard',
    countKey: 'data.counts.tracks',
    scopeKey: 'soundboard.importScope',
    emptyKey: 'soundboard.importEmpty',
    count: () => useSoundboardStore.getState().tracks.length,
    available: () => !getSoundboardSaveStatus().blocked,
    download: () => downloadSoundboard(soundboardSnapshot()),
    parse: (text, t) => {
      const file = parseSoundboardFile(text);
      return {
        exportedAt: file.exportedAt,
        version: file.version,
        details: [
          { label: t('data.counts.tracks'), value: file.data.tracks.length },
          { label: t('soundboard.categories'), value: file.data.categories.length },
          {
            label: t('soundboard.favorites'),
            value: file.data.tracks.filter((track) => track.favorite).length,
          },
          { label: t('soundboard.effects.title'), value: file.data.effects.length },
        ],
        empty: file.data.tracks.length === 0 && file.data.effects.length === 0,
        apply: () => {
          allowSoundboardReplacement();
          useSoundboardStore.getState().replaceData(file.data);
          return getSoundboardSaveStatus().saved;
        },
      };
    },
  },
  {
    id: 'initiative',
    labelKey: 'nav.initiative',
    to: '/dm/initiative',
    countKey: 'data.counts.combatants',
    scopeKey: 'initiative.importScope',
    emptyKey: 'initiative.emptyImport',
    count: () => useInitiativeStore.getState().combatants.length,
    available: () => {
      const { status } = useInitiativeStore.getState();
      return status !== 'unreadable' && status !== 'conflict';
    },
    download: () =>
      downloadTextFile(
        initiativeBackupText(useInitiativeStore.getState()),
        'fumble-initiative-backup.json',
      ),
    parse: (text, t) => {
      const file = parseInitiativeFile(text);
      const active = file.data.combatants.find((row) => row.id === file.data.turnId);
      return {
        exportedAt: file.exportedAt,
        version: file.version,
        details: [
          { label: t('data.counts.combatants'), value: file.data.combatants.length },
          {
            label: t('initiative.round'),
            value: file.data.round || t('initiative.notStarted'),
          },
          {
            label: t('initiative.active'),
            value: active
              ? active.name.trim() || t('initiative.unnamed')
              : t('initiative.noActive'),
          },
        ],
        empty: file.data.combatants.length === 0,
        apply: () => useInitiativeStore.getState().restore(file.data),
      };
    },
  },
  {
    id: 'encounter',
    labelKey: 'nav.encounterCr',
    to: '/dm/encounter',
    countKey: 'data.counts.encounters',
    scopeKey: 'encounter.importScope',
    emptyKey: 'encounter.emptyImport',
    count: () => useEncounterStore.getState().data.library.length,
    available: () => !useEncounterStore.getState().blocked,
    nothingToSave: () => {
      const { library, draft } = useEncounterStore.getState().data;
      return library.length === 0 && draft.monsters.length === 0;
    },
    download: () =>
      downloadTextFile(
        encounterBackupText(useEncounterStore.getState().data),
        'fumble-encounter-backup.json',
      ),
    parse: (text, t) => {
      const file = parseEncounterFile(text);
      const creatures = file.data.draft.monsters.reduce((sum, row) => sum + row.count, 0);
      return {
        exportedAt: file.exportedAt,
        version: file.version,
        details: [
          { label: t('data.counts.encounters'), value: file.data.library.length },
          { label: t('encounter.draftCreatures'), value: creatures },
        ],
        empty: file.data.library.length === 0 && file.data.draft.monsters.length === 0,
        apply: () => {
          useEncounterStore.getState().restore(file.data);
          return useEncounterStore.getState().saved;
        },
      };
    },
  },
  {
    id: 'loot',
    labelKey: 'nav.lootGenerator',
    to: '/dm/loot',
    countKey: 'data.counts.loot',
    scopeKey: 'dm.loot.importScope',
    emptyKey: 'dm.loot.emptyImport',
    count: () => useLootStore.getState().data.history.length,
    available: () => !useLootStore.getState().blocked,
    download: () => downloadLootBackup(useLootStore.getState().data),
    parse: (text, t) => {
      const file = parseLootFile(text);
      return {
        exportedAt: file.exportedAt,
        version: file.version,
        details: [{ label: t('data.counts.loot'), value: file.data.history.length }],
        empty: file.data.history.length === 0,
        apply: () => {
          useLootStore.getState().replaceData(file.data);
          return useLootStore.getState().saved;
        },
      };
    },
  },
  {
    id: 'homebrew',
    labelKey: 'nav.homebrew',
    to: '/homebrew',
    countKey: 'data.counts.homebrew',
    scopeKey: 'homebrew.restoreScope',
    emptyKey: 'homebrew.acceptEmpty',
    count: () => useHomebrewStore.getState().entries.length,
    available: () => {
      const { status } = useHomebrewStore.getState();
      return status !== 'unreadable' && status !== 'conflict';
    },
    download: () =>
      downloadTextFile(
        homebrewBackupText(useHomebrewStore.getState().entries),
        'fumble-homebrew-backup.json',
      ),
    parse: (text, t) => {
      const file = readHomebrewBackup(text);
      useHomebrewStore.getState().checkStorage();
      const baseline = useHomebrewStore.getState().baseline();
      return {
        exportedAt: file.exportedAt,
        version: file.version,
        details: [{ label: t('data.counts.homebrew'), value: file.entries.length }],
        empty: file.entries.length === 0,
        apply: () =>
          withHomebrewWrite(() =>
            useHomebrewStore.getState().restore(file.entries, baseline),
          ),
      };
    },
  },
  {
    id: 'spellbooks',
    labelKey: 'nav.spellbooks',
    to: '/spellbooks',
    countKey: 'data.counts.spellbooks',
    scopeKey: 'spellbook.importScope',
    emptyKey: 'spellbook.emptyImport',
    count: () => useSpellbookStore.getState().data.books.length,
    available: () => !useSpellbookStore.getState().blocked,
    download: () =>
      downloadTextFile(
        spellbookBackupText(useSpellbookStore.getState().data),
        SPELLBOOK_BACKUP_FILE,
      ),
    parse: (text, t) => {
      const file = parseSpellbookFile(text);
      return {
        exportedAt: file.exportedAt,
        version: file.version,
        details: [
          { label: t('data.counts.spellbooks'), value: file.data.books.length },
          {
            label: t('spellbook.spellCount'),
            value: file.data.books.reduce((sum, book) => sum + book.spells.length, 0),
          },
        ],
        empty: file.data.books.length === 0,
        apply: () => {
          useSpellbookStore.getState().replaceData(file.data);
          return useSpellbookStore.getState().saved;
        },
      };
    },
  },
  {
    id: 'bastions',
    labelKey: 'nav.bastions',
    to: '/bastions',
    countKey: 'data.counts.bastions',
    scopeKey: 'bastion.importScope',
    emptyKey: 'bastion.emptyImport',
    count: () => useBastionStore.getState().data.bastions.length,
    available: () => !useBastionStore.getState().blocked,
    download: () =>
      downloadTextFile(
        bastionBackupText(useBastionStore.getState().data),
        BASTION_BACKUP_FILE,
      ),
    parse: (text, t) => {
      const file = parseBastionFile(text);
      return {
        exportedAt: file.exportedAt,
        version: file.version,
        details: [{ label: t('data.counts.bastions'), value: file.data.bastions.length }],
        empty: file.data.bastions.length === 0,
        apply: () => {
          useBastionStore.getState().replaceData(file.data);
          return useBastionStore.getState().saved;
        },
      };
    },
  },
  {
    id: 'tables',
    labelKey: 'nav.tables',
    to: '/dm/tables',
    countKey: 'data.counts.tables',
    scopeKey: 'tables.importScope',
    emptyKey: 'tables.emptyImport',
    count: () => useTablesStore.getState().data.tables.length,
    available: () => !useTablesStore.getState().blocked,
    download: () =>
      downloadTextFile(
        tableBackupText(useTablesStore.getState().data),
        TABLE_BACKUP_FILE,
      ),
    parse: (text, t) => {
      const file = parseTableFile(text);
      return {
        exportedAt: file.exportedAt,
        version: file.version,
        details: [{ label: t('data.counts.tables'), value: file.data.tables.length }],
        empty: file.data.tables.length === 0,
        apply: () => {
          useTablesStore.getState().replaceData(file.data);
          return useTablesStore.getState().saved;
        },
      };
    },
  },
  {
    id: 'plans',
    labelKey: 'nav.planner',
    to: '/plans',
    countKey: 'data.counts.plans',
    scopeKey: 'planner.importScope',
    emptyKey: 'planner.emptyImport',
    count: () => usePlansStore.getState().data.plans.length,
    available: () => !usePlansStore.getState().blocked,
    download: () =>
      downloadTextFile(planBackupText(usePlansStore.getState().data), PLAN_BACKUP_FILE),
    parse: (text, t) => {
      const file = parsePlanFile(text);
      return {
        exportedAt: file.exportedAt,
        version: file.version,
        details: [{ label: t('data.counts.plans'), value: file.data.plans.length }],
        empty: file.data.plans.length === 0,
        apply: () => {
          usePlansStore.getState().replaceData(file.data);
          return usePlansStore.getState().saved;
        },
      };
    },
  },
  storedTool({
    id: 'npcs',
    labelKey: 'nav.npcs',
    to: '/npcs',
    storageKey: NPCS_KEY,
    field: 'npcs',
    reload: () => useNpcsStore.persist.rehydrate(),
  }),
  storedTool({
    id: 'factions',
    labelKey: 'nav.factions',
    to: '/factions',
    storageKey: FACTIONS_KEY,
    field: 'factions',
    reload: () => useFactionsStore.persist.rehydrate(),
  }),
  storedTool({
    id: 'treasury',
    labelKey: 'nav.treasury',
    to: '/dm/treasury',
    storageKey: TREASURY_KEY,
    field: 'items',
    reload: () => useTreasuryStore.persist.rehydrate(),
  }),
  storedTool({
    id: 'shops',
    labelKey: 'nav.shops',
    to: '/dm/shops',
    storageKey: SHOPS_KEY,
    field: 'shops',
    reload: () => useShopsStore.persist.rehydrate(),
  }),
  storedTool({
    id: 'calendar',
    labelKey: 'nav.calendar',
    to: '/calendar',
    storageKey: CALENDAR_KEY,
    field: 'events',
    reload: () => useCalendarStore.persist.rehydrate(),
  }),
  storedTool({
    id: 'schedule',
    labelKey: 'nav.schedule',
    to: '/schedule',
    storageKey: SCHEDULE_KEY,
    field: 'meetings',
    reload: () => useScheduleStore.persist.rehydrate(),
  }),
  storedTool({
    id: 'campaigns',
    labelKey: 'nav.campaigns',
    to: '/campaigns',
    storageKey: CAMPAIGNS_KEY,
    field: 'profiles',
    reload: () => useCampaignStore.persist.rehydrate(),
  }),
];
