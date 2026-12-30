import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { protectedStorage, readable } from '@/features/storage/keptData';
import {
  followStoredChanges,
  readLocalStorage,
  removeLocalStorage,
} from '@/features/storage/safeStorage';
import type { ContentFilter } from '@/features/compendium/contentFilter';
import { useContentModeStore, type ContentMode } from '@/features/ui/contentModeStore';
import {
  BLOCKED_LIMIT,
  CAMPAIGNS_KEY,
  CAMPAIGNS_VERSION,
  LEGACY_VISIBILITY_KEY,
  PROFILE_LIMIT,
  emptyCampaigns,
  findProfile,
  isExample,
  legacyProfile,
  readCampaigns,
  readProfile,
  type BlockedEntry,
  type CampaignProfile,
  type CampaignsData,
  type ProfileFields,
} from './model';

interface CampaignState extends CampaignsData {
  create: (fields: ProfileFields) => string | null;
  save: (id: string, fields: ProfileFields) => void;
  remove: (id: string) => { profile: CampaignProfile; index: number } | null;
  restore: (profile: CampaignProfile, index: number) => void;
  activate: (id: string | null) => void;
  toggleBlocked: (entry: BlockedEntry) => boolean;
  adopt: (profile: CampaignProfile) => boolean;
}

function switchEdition(
  before: CampaignProfile | null,
  after: CampaignProfile | null,
  priorMode: ContentMode | undefined,
): ContentMode | undefined {
  const { mode, setMode } = useContentModeStore.getState();
  const held = before && before.edition !== 'all' && mode === before.edition;
  const own = held && priorMode ? priorMode : mode;
  const next = after && after.edition !== 'all' ? after.edition : null;
  setMode(next ?? own);
  return next ? own : undefined;
}

export const useCampaignStore = create<CampaignState>()(
  persist(
    (set, get) => ({
      ...emptyCampaigns(),
      create: (fields) => {
        if (get().profiles.length >= PROFILE_LIMIT) return null;
        const id = crypto.randomUUID();
        const profile = readProfile({ ...fields, updatedAt: Date.now() }, id)!;
        set({ profiles: [...get().profiles, profile] });
        return id;
      },
      save: (id, fields) => {
        if (!get().profiles.some((item) => item.id === id)) return;
        const profile = readProfile({ ...fields, updatedAt: Date.now() }, id)!;
        const before = get().profiles.find((item) => item.id === id)!;
        set({
          profiles: get().profiles.map((item) => (item.id === id ? profile : item)),
          ...(get().activeId === id
            ? { priorMode: switchEdition(before, profile, get().priorMode) }
            : {}),
        });
      },
      remove: (id) => {
        const index = get().profiles.findIndex((profile) => profile.id === id);
        if (index < 0) return null;
        const profile = get().profiles[index]!;
        set({
          profiles: get().profiles.filter((item) => item.id !== id),
          ...(get().activeId === id
            ? { activeId: null, priorMode: switchEdition(profile, null, get().priorMode) }
            : {}),
        });
        return { profile, index };
      },
      restore: (profile, index) => {
        if (get().profiles.some((item) => item.id === profile.id)) return;
        const profiles = [...get().profiles];
        profiles.splice(Math.min(index, profiles.length), 0, profile);
        set({ profiles });
      },
      activate: (id) => {
        const { profiles, activeId, priorMode } = get();
        const profile = findProfile(profiles, id);
        set({
          activeId: profile ? profile.id : null,
          priorMode: switchEdition(findProfile(profiles, activeId), profile, priorMode),
        });
      },
      toggleBlocked: (entry) => {
        const { activeId, profiles } = get();
        const profile = profiles.find((item) => item.id === activeId);
        if (!profile) return false;
        const blocked = profile.blocked.some((item) => item.id === entry.id)
          ? profile.blocked.filter((item) => item.id !== entry.id)
          : [...profile.blocked, entry].slice(0, BLOCKED_LIMIT);
        set({
          profiles: profiles.map((item) =>
            item.id === profile.id ? { ...item, blocked, updatedAt: Date.now() } : item,
          ),
        });
        return true;
      },
      adopt: (profile) => {
        if (isExample(profile.id)) {
          get().activate(profile.id);
          return get().activeId === profile.id;
        }
        const copy = readProfile(profile, profile.id);
        if (!copy) return false;
        const exists = get().profiles.some((item) => item.id === copy.id);
        if (!exists && get().profiles.length >= PROFILE_LIMIT) return false;
        set({
          profiles: exists
            ? get().profiles.map((item) => (item.id === copy.id ? copy : item))
            : [...get().profiles, copy],
        });
        get().activate(copy.id);
        return true;
      },
    }),
    {
      name: CAMPAIGNS_KEY,
      version: CAMPAIGNS_VERSION,
      storage: protectedStorage(CAMPAIGNS_VERSION),
      partialize: ({ profiles, activeId, priorMode }) => ({
        profiles,
        activeId,
        ...(priorMode ? { priorMode } : {}),
      }),
      merge: (persisted, current) => ({
        ...current,
        ...(readable(CAMPAIGNS_KEY, persisted, readCampaigns) ?? emptyCampaigns()),
      }),
      onRehydrateStorage: () => () => queueMicrotask(migrateLegacy),
    },
  ),
);

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function migrateLegacy(): void {
  const raw = readLocalStorage(LEGACY_VISIBILITY_KEY);
  if (raw === null) return;
  const { profile, activeId } = legacyProfile(parseJson(raw));
  const state = useCampaignStore.getState();
  if (profile) {
    const id = state.create(profile);
    if (id) state.activate(id);
  } else if (activeId) state.activate(activeId);
  removeLocalStorage(LEGACY_VISIBILITY_KEY);
}

followStoredChanges(CAMPAIGNS_KEY, () => void useCampaignStore.persist.rehydrate());

export function activeProfile(
  state: Pick<CampaignsData, 'profiles' | 'activeId'> = useCampaignStore.getState(),
): CampaignProfile | null {
  return findProfile(state.profiles, state.activeId);
}

export function useActiveProfile(): CampaignProfile | null {
  const profiles = useCampaignStore((state) => state.profiles);
  const activeId = useCampaignStore((state) => state.activeId);
  return useMemo(() => findProfile(profiles, activeId), [profiles, activeId]);
}

export function useContentFilter(): ContentFilter {
  const mode = useContentModeStore((state) => state.mode);
  const profile = useActiveProfile();
  return useMemo(() => ({ mode, profile }), [mode, profile]);
}

export function canBlock(profile: CampaignProfile | null): profile is CampaignProfile {
  return profile !== null && !isExample(profile.id);
}
