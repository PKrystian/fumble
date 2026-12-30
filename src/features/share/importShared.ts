import { copyCharacter } from '@/features/character/characterData';
import { useCharacterStore } from '@/features/character/store';
import { ENCOUNTER_LIMIT } from '@/features/dm/encounterModel';
import { useEncounterStore } from '@/features/dm/encounterStore';
import { useDprStore } from '@/features/dpr/store';
import { useFactionsStore } from '@/features/factions/store';
import { useMonsterBuilderStore } from '@/features/monsters/store';
import { PLAN_LIMIT } from '@/features/planner/model';
import { useNpcsStore } from '@/features/npcs/store';
import { usePlansStore } from '@/features/planner/store';
import { useSafetyStore } from '@/features/safety/store';
import { useShopsStore } from '@/features/shops/store';
import { SPELLBOOK_LIMIT } from '@/features/spellbook/model';
import { useSpellbookStore } from '@/features/spellbook/store';
import { TABLE_LIMIT } from '@/features/tables/model';
import { findTable } from '@/features/tables/roll';
import { useTablesStore } from '@/features/tables/store';
import { receiveBundle } from '@/features/treasury/model';
import { useScheduleStore } from '@/features/schedule/store';
import { useCampaignStore } from '@/features/campaign/store';
import type { ShareEntry } from './entries';

export type ImportResult =
  { ok: true; path: string } | { ok: false; reason: 'limit' | 'storage' | 'character' };

const limit: ImportResult = { ok: false, reason: 'limit' };
const storage: ImportResult = { ok: false, reason: 'storage' };

export function importShared(
  entry: ShareEntry,
  characterId?: string,
  replaces?: string,
): ImportResult {
  const id = crypto.randomUUID();
  const now = Date.now();
  switch (entry.kind) {
    case 'character': {
      const character = copyCharacter(entry.data, entry.data.name);
      useCharacterStore.getState().saveCharacter(character);
      return { ok: true, path: `/character/${character.id}` };
    }
    case 'spellbook': {
      const { data, replaceData } = useSpellbookStore.getState();
      if (data.books.length >= SPELLBOOK_LIMIT) return limit;
      replaceData({
        books: [...data.books, { ...entry.data, id, createdAt: now, updatedAt: now }],
        activeId: id,
      });
      return useSpellbookStore.getState().data.books.some((book) => book.id === id)
        ? { ok: true, path: `/spellbooks/${id}` }
        : storage;
    }
    case 'plan': {
      const { data, replaceData } = usePlansStore.getState();
      if (data.plans.length >= PLAN_LIMIT) return limit;
      replaceData({
        plans: [
          ...data.plans,
          { ...entry.data, id, characterId: '', createdAt: now, updatedAt: now },
        ],
      });
      return usePlansStore.getState().data.plans.some((plan) => plan.id === id)
        ? { ok: true, path: `/plans/${id}` }
        : storage;
    }
    case 'encounter': {
      const { data, restore } = useEncounterStore.getState();
      if (data.library.length >= ENCOUNTER_LIMIT) return limit;
      const { name, party, monsters, target } = entry.data;
      restore({
        draft: { name, party, monsters, target },
        library: [{ ...entry.data, id }, ...data.library],
        selectedId: id,
      });
      return { ok: true, path: '/dm/encounter' };
    }
    case 'table': {
      const { data, replaceData } = useTablesStore.getState();
      const { linked = [], ...table } = entry.data;
      const missing = linked.filter((item) => !findTable(data.tables, item.name));
      if (data.tables.length + missing.length >= TABLE_LIMIT) return limit;
      const fresh = { history: [], createdAt: now, updatedAt: now };
      replaceData({
        tables: [
          ...data.tables,
          { ...table, ...fresh, id },
          ...missing.map((item) => ({ ...item, ...fresh, id: crypto.randomUUID() })),
        ],
      });
      return useTablesStore.getState().data.tables.some((table) => table.id === id)
        ? { ok: true, path: `/dm/tables/${id}` }
        : storage;
    }
    case 'shop':
      return useShopsStore.getState().save({ ...entry.data, id, createdAt: now })
        ? { ok: true, path: `/dm/shops?shop=${id}` }
        : limit;
    case 'dpr':
      return useDprStore.getState().importSetup(entry.data)
        ? { ok: true, path: '/damage-calculator' }
        : limit;
    case 'monster':
      useMonsterBuilderStore.getState().load({ ...entry.data, homebrewId: '' });
      return { ok: true, path: '/dm/monster-builder' };
    case 'faction':
      return useFactionsStore.getState().importFaction(entry.data)
        ? { ok: true, path: '/factions' }
        : limit;
    case 'safety':
      return useSafetyStore.getState().addResponse(entry.data, replaces)
        ? { ok: true, path: '/session-zero' }
        : limit;
    case 'npc':
      return useNpcsStore.getState().importNpc(entry.data)
        ? { ok: true, path: '/npcs' }
        : limit;
    case 'loot': {
      const store = useCharacterStore.getState();
      const character = characterId ? store.characters[characterId] : undefined;
      if (!character) return { ok: false, reason: 'character' };
      store.updateCharacter(character.id, receiveBundle(character, entry.data));
      return { ok: true, path: `/character/${character.id}?tab=inventory` };
    }
    case 'schedule':
      return useScheduleStore.getState().importShared(entry.data.meetings)
        ? { ok: true, path: '/schedule' }
        : limit;
    case 'campaign': {
      const store = useCampaignStore.getState();
      const created = store.create(entry.data);
      if (!created) return limit;
      store.activate(created);
      return { ok: true, path: '/campaigns' };
    }
  }
}
