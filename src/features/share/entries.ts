import { readCharacter } from '@/features/character/characterData';
import type { Character } from '@/features/character/model';
import { isSavedEncounter, type SavedEncounter } from '@/features/dm/encounterModel';
import { isDprSetup, type DprSetup } from '@/features/dpr/model';
import { type Faction, isFaction } from '@/features/factions/model';
import { isMonsterDraft, type MonsterDraft } from '@/features/monsters/model';
import { isNpc, type Npc } from '@/features/npcs/model';
import { isPlan, type Plan } from '@/features/planner/model';
import { isSafetySheet, type SafetySheet } from '@/features/safety/model';
import { isShop, type Shop } from '@/features/shops/model';
import { isSpellbook, type Spellbook } from '@/features/spellbook/model';
import {
  diceLabel,
  isTable,
  TABLE_LIMIT,
  tableDice,
  type RandomTable,
} from '@/features/tables/model';
import { isLootBundle, type LootBundle } from '@/features/treasury/model';
import { bundleText } from '@/features/treasury/format';
import {
  forPlayers,
  isSharedSchedule,
  localDate,
  splitMeetings,
  type SharedSchedule,
} from '@/features/schedule/model';
import { dateText } from '@/features/schedule/format';
import { readProfile, type CampaignProfile } from '@/features/campaign/model';
import type { SharePayload } from './codec';

export type SharedTable = RandomTable & { linked?: RandomTable[] };

export type ShareEntry =
  | { kind: 'character'; data: Character }
  | { kind: 'spellbook'; data: Spellbook }
  | { kind: 'plan'; data: Plan }
  | { kind: 'encounter'; data: SavedEncounter }
  | { kind: 'table'; data: SharedTable }
  | { kind: 'shop'; data: Shop }
  | { kind: 'dpr'; data: DprSetup }
  | { kind: 'monster'; data: MonsterDraft }
  | { kind: 'faction'; data: Faction }
  | { kind: 'safety'; data: SafetySheet }
  | { kind: 'npc'; data: Npc }
  | { kind: 'loot'; data: LootBundle }
  | { kind: 'schedule'; data: SharedSchedule }
  | { kind: 'campaign'; data: CampaignProfile };

function isSharedTable(value: unknown): value is SharedTable {
  if (!isTable(value)) return false;
  const { linked } = value as { linked?: unknown };
  return (
    linked === undefined ||
    (Array.isArray(linked) && linked.length <= TABLE_LIMIT && linked.every(isTable))
  );
}

const READERS: { [K in ShareEntry['kind']]: (value: unknown) => boolean } = {
  character: (value) => readCharacter(value) !== null,
  spellbook: isSpellbook,
  plan: isPlan,
  encounter: isSavedEncounter,
  table: isSharedTable,
  shop: isShop,
  dpr: isDprSetup,
  monster: isMonsterDraft,
  faction: isFaction,
  safety: isSafetySheet,
  npc: isNpc,
  loot: isLootBundle,
  schedule: isSharedSchedule,
  campaign: (value) => readProfile(value) !== null,
};

export function readShared(payload: SharePayload): ShareEntry | null {
  if (!READERS[payload.kind](payload.data)) return null;
  if (payload.kind === 'character')
    return { kind: 'character', data: readCharacter(payload.data)! };
  if (payload.kind === 'campaign')
    return { kind: 'campaign', data: readProfile(payload.data)! };
  return payload as ShareEntry;
}

export function shareName(entry: ShareEntry): string {
  return entry.data.name.trim();
}

export function hasPrivateNotes(entry: ShareEntry): boolean {
  return (
    entry.kind === 'character' &&
    Boolean(entry.data.notes.trim() || entry.data.downtime.length)
  );
}

export function prepareShare(entry: ShareEntry, withNotes = false): ShareEntry {
  if (entry.kind === 'character') {
    const { backdrop, ...data } = entry.data;
    return {
      kind: 'character',
      data: {
        ...data,
        portrait: data.portrait.startsWith('data:') ? '' : data.portrait,
        ...(backdrop && !backdrop.startsWith('data:') ? { backdrop } : {}),
        ...(withNotes ? {} : { notes: '', downtime: [] }),
      },
    };
  }
  if (entry.kind === 'table')
    return {
      kind: 'table',
      data: {
        ...entry.data,
        history: [],
        ...(entry.data.linked?.length
          ? { linked: entry.data.linked.map((table) => ({ ...table, history: [] })) }
          : {}),
      },
    };
  if (entry.kind === 'monster')
    return { kind: 'monster', data: { ...entry.data, homebrewId: '' } };
  if (entry.kind === 'npc')
    return { kind: 'npc', data: { ...entry.data, factionId: '', links: [], secret: '' } };
  if (entry.kind === 'schedule')
    return {
      kind: 'schedule',
      data: { ...entry.data, meetings: entry.data.meetings.map(forPlayers) },
    };
  return entry;
}

type Translate = (key: string, values?: Record<string, string | number>) => string;

export function shareSummary(entry: ShareEntry, t: Translate, locale = 'en'): string {
  switch (entry.kind) {
    case 'character':
      return t('share.summary.character', {
        level: entry.data.level,
        details: [entry.data.species, entry.data.className].filter(Boolean).join(', '),
      });
    case 'spellbook':
      return t('share.summary.spellbook', { count: entry.data.spells.length });
    case 'plan':
      return t('share.summary.plan', { count: entry.data.levels.length });
    case 'encounter':
      return t('share.summary.encounter', {
        count: entry.data.monsters.reduce((sum, monster) => sum + monster.count, 0),
      });
    case 'table':
      return [
        t('share.summary.table', {
          count: entry.data.rows.length,
          dice: diceLabel(tableDice(entry.data), locale),
        }),
        entry.data.linked?.length
          ? t('share.summary.tableLinked', { count: entry.data.linked.length })
          : '',
      ]
        .filter(Boolean)
        .join(', ');
    case 'shop':
      return t('share.summary.shop', { count: entry.data.lines.length });
    case 'dpr':
      return t('share.summary.dpr', { count: entry.data.attacks.length });
    case 'monster':
      return t('share.summary.monster', { cr: entry.data.cr });
    case 'faction':
      return t('share.summary.faction', {
        clocks: entry.data.clocks.length,
        members: entry.data.members.length,
      });
    case 'safety': {
      const values = Object.values(entry.data.ratings);
      return t('share.summary.safety', {
        lines: values.filter((value) => value === 'line').length,
        veils: values.filter((value) => value === 'veil').length,
      });
    }
    case 'npc':
      return [entry.data.species, entry.data.role, entry.data.location]
        .filter(Boolean)
        .join(', ');
    case 'loot':
      return bundleText(entry.data, t, locale);
    case 'schedule': {
      const next = splitMeetings(entry.data.meetings, localDate()).upcoming[0];
      return t(next ? 'share.summary.scheduleNext' : 'share.summary.schedule', {
        count: entry.data.meetings.length,
        date: next ? dateText(next.date, locale) : '',
      });
    }
    case 'campaign':
      return [
        entry.data.sources === null
          ? t('campaigns.summary.allSources')
          : t('campaigns.summary.sources', { count: entry.data.sources.length }),
        entry.data.blocked.length > 0
          ? t('campaigns.summary.blocked', { count: entry.data.blocked.length })
          : '',
        entry.data.multiclass ? '' : t('campaigns.summary.noMulticlass'),
      ]
        .filter(Boolean)
        .join(', ');
  }
}
