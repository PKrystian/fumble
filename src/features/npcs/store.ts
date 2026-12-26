import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import { cachedLoader } from '@/features/generators/useLocalizedData';
import {
  createNpc,
  emptyNpcs,
  isNpcsData,
  MEETING_LIMIT,
  type Npc,
  NPC_LIMIT,
  type NpcMeeting,
  NPCS_KEY,
  NPCS_VERSION,
  type NpcsData,
  type NpcTraits,
} from './model';

interface NpcsState extends NpcsData {
  add: (patch?: Partial<Npc>) => string | null;
  importNpc: (npc: Npc) => string | null;
  select: (id: string) => void;
  update: (id: string, patch: Partial<Omit<Npc, 'id' | 'createdAt'>>) => void;
  remove: (id: string) => void;
  addMeeting: (id: string, meeting: Omit<NpcMeeting, 'id' | 'at'>) => void;
  removeMeeting: (id: string, meetingId: string) => void;
}

export const useNpcsStore = create<NpcsState>()(
  persist(
    (set, get) => {
      const map = (id: string, change: (npc: Npc) => Npc) =>
        set({
          npcs: get().npcs.map((npc) =>
            npc.id === id ? { ...change(npc), updatedAt: Date.now() } : npc,
          ),
        });
      return {
        ...emptyNpcs(),
        add: (patch) => {
          if (get().npcs.length >= NPC_LIMIT) return null;
          const npc = createNpc(patch);
          set({ npcs: [...get().npcs, npc], activeId: npc.id });
          return npc.id;
        },
        importNpc: (source) => {
          return get().add({
            ...source,
            id: crypto.randomUUID(),
            factionId: '',
            links: [],
            meetings: source.meetings.map((meeting) => ({
              ...meeting,
              id: crypto.randomUUID(),
            })),
          });
        },
        select: (id) => {
          if (get().npcs.some((npc) => npc.id === id)) set({ activeId: id });
        },
        update: (id, patch) => map(id, (npc) => ({ ...npc, ...patch })),
        remove: (id) => {
          const { npcs, activeId } = get();
          const index = npcs.findIndex((npc) => npc.id === id);
          const next = npcs
            .filter((npc) => npc.id !== id)
            .map((npc) =>
              npc.links.some((link) => link.npcId === id)
                ? { ...npc, links: npc.links.filter((link) => link.npcId !== id) }
                : npc,
            );
          set({
            npcs: next,
            activeId:
              activeId === id ? (next[Math.max(0, index - 1)]?.id ?? null) : activeId,
          });
        },
        addMeeting: (id, meeting) =>
          map(id, (npc) => ({
            ...npc,
            meetings: [
              { ...meeting, id: crypto.randomUUID(), at: Date.now() },
              ...npc.meetings,
            ].slice(0, MEETING_LIMIT),
          })),
        removeMeeting: (id, meetingId) =>
          map(id, (npc) => ({
            ...npc,
            meetings: npc.meetings.filter((meeting) => meeting.id !== meetingId),
          })),
      };
    },
    {
      name: NPCS_KEY,
      version: NPCS_VERSION,
      storage: protectedStorage(NPCS_VERSION),
      partialize: ({ npcs, activeId }) => ({ npcs, activeId }),
      merge: mergeStored(NPCS_KEY, isNpcsData),
    },
  ),
);

followStoredChanges(NPCS_KEY, () => void useNpcsStore.persist.rehydrate());

export const loadNpcTraits = cachedLoader(async (locale) =>
  locale === 'pl'
    ? ((await import('@/data/npcs/pl/traits.json')).default as NpcTraits)
    : ((await import('@/data/npcs/traits.json')).default as NpcTraits),
);
