import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useContentModeStore } from '@/features/ui/contentModeStore';
import {
  CAMPAIGNS_KEY,
  LEGACY_VISIBILITY_KEY,
  PROFILE_LIMIT,
  blankProfile,
  exampleId,
} from './model';
import {
  activeProfile,
  canBlock,
  migrateLegacy,
  useActiveProfile,
  useCampaignStore,
  useContentFilter,
} from './store';
import { setExtras, testProfile } from './testCampaign';

const store = () => useCampaignStore.getState();
const spell = { id: 'fireball', name: 'Fireball', category: 'spells' as const };

describe('campaign store', () => {
  beforeEach(() => {
    localStorage.clear();
    setExtras(false);
    useContentModeStore.setState({ mode: 'all' });
  });

  it('creates, saves, activates, and removes campaigns', () => {
    const id = store().create({ ...blankProfile('Strahd'), edition: '2014' })!;
    expect(store().profiles[0]).toMatchObject({ id, name: 'Strahd', edition: '2014' });
    store().activate(id);
    expect(store().activeId).toBe(id);
    expect(useContentModeStore.getState().mode).toBe('2014');
    expect(activeProfile()?.name).toBe('Strahd');

    const kept = store().create(blankProfile('Kept'))!;
    store().save(id, { ...blankProfile('Barovia'), edition: '2024' });
    expect(store().profiles[0]!.name).toBe('Barovia');
    expect(store().profiles[1]!.name).toBe('Kept');
    store().remove(kept);
    expect(useContentModeStore.getState().mode).toBe('2024');
    store().activate(null);
    expect(useContentModeStore.getState().mode).toBe('all');
    store().save(id, { ...blankProfile('Barovia'), edition: '2014' });
    expect(useContentModeStore.getState().mode).toBe('all');
    store().save('missing', blankProfile('Nope'));
    expect(store().profiles).toHaveLength(1);

    store().activate('missing');
    expect(store().activeId).toBeNull();
    store().activate(exampleId('glod-smoka'));
    expect(activeProfile()?.extras).toEqual(['glod-smoka']);

    store().activate(id);
    const removed = store().remove(id)!;
    expect(removed.index).toBe(0);
    expect(store().activeId).toBeNull();
    expect(store().remove(id)).toBeNull();
    store().restore(removed.profile, 5);
    store().restore(removed.profile, 0);
    expect(store().profiles).toHaveLength(1);

    const other = store().create(blankProfile('Other'))!;
    store().activate(other);
    store().remove(id);
    expect(store().activeId).toBe(other);
    expect(JSON.parse(localStorage.getItem(CAMPAIGNS_KEY)!).state.activeId).toBe(other);
  });

  it('stops at the campaign limit', () => {
    useCampaignStore.setState({
      profiles: Array.from({ length: PROFILE_LIMIT }, (_, index) =>
        testProfile({ id: `p${index}` }),
      ),
    });
    expect(store().create(blankProfile('One more'))).toBeNull();
    expect(store().adopt(testProfile({ id: 'new' }))).toBe(false);
    expect(store().adopt(testProfile({ id: 'p3', name: 'Updated' }))).toBe(true);
    expect(store().profiles[3]!.name).toBe('Updated');
  });

  it('blocks entries only in your own campaign in use', () => {
    expect(store().toggleBlocked(spell)).toBe(false);
    store().activate(exampleId('glod-smoka'));
    expect(store().toggleBlocked(spell)).toBe(false);
    setExtras(true);
    const untouched = testProfile({ id: 'other' });
    useCampaignStore.setState((state) => ({ profiles: [...state.profiles, untouched] }));
    expect(store().toggleBlocked(spell)).toBe(true);
    expect(activeProfile()!.blocked).toEqual([spell]);
    expect(store().profiles[1]).toBe(untouched);
    store().toggleBlocked(spell);
    expect(activeProfile()!.blocked).toEqual([]);
    expect(canBlock(activeProfile())).toBe(true);
    expect(canBlock(null)).toBe(false);
    expect(canBlock(testProfile({ id: exampleId('glod-smoka') }))).toBe(false);
  });

  it('adopts campaigns sent by a DM', () => {
    expect(store().adopt(testProfile({ id: exampleId('glod-smoka') }))).toBe(true);
    expect(store().activeId).toBe(exampleId('glod-smoka'));
    expect(store().adopt(testProfile({ id: exampleId('nope' as never) }))).toBe(false);
    expect(store().adopt(testProfile({ id: '' }))).toBe(false);
    expect(store().adopt(testProfile({ id: 'dm', name: 'Shared' }))).toBe(true);
    expect(store().profiles).toHaveLength(1);
    expect(store().activeId).toBe('dm');
    expect(store().adopt(testProfile({ id: 'dm', name: 'Changed' }))).toBe(true);
    expect(store().profiles).toEqual([expect.objectContaining({ name: 'Changed' })]);
  });

  it('moves the old extras setting into campaigns once', () => {
    migrateLegacy();
    expect(store().profiles).toEqual([]);

    localStorage.setItem(LEGACY_VISIBILITY_KEY, 'not json');
    migrateLegacy();
    expect(localStorage.getItem(LEGACY_VISIBILITY_KEY)).toBeNull();
    expect(store().activeId).toBeNull();

    localStorage.setItem(
      LEGACY_VISIBILITY_KEY,
      JSON.stringify({
        state: { showInCompendium: true, compendiumCampaigns: ['glod-smoka'] },
      }),
    );
    migrateLegacy();
    expect(store().activeId).toBe(exampleId('glod-smoka'));

    localStorage.setItem(
      LEGACY_VISIBILITY_KEY,
      JSON.stringify({ state: { showInCompendium: true } }),
    );
    migrateLegacy();
    expect(activeProfile()).toMatchObject({ name: 'Fumble', extraCategories: null });
    expect(store().profiles).toHaveLength(1);

    useCampaignStore.setState({
      profiles: Array.from({ length: PROFILE_LIMIT }, (_, index) =>
        testProfile({ id: `p${index}` }),
      ),
      activeId: null,
    });
    localStorage.setItem(
      LEGACY_VISIBILITY_KEY,
      JSON.stringify({ state: { showInCompendium: true } }),
    );
    migrateLegacy();
    expect(store().activeId).toBeNull();
  });

  it('reads stored campaigns and migrates on load', async () => {
    localStorage.setItem(
      CAMPAIGNS_KEY,
      JSON.stringify({
        state: { profiles: [{ id: 'saved', name: 'Saved' }], activeId: 'saved' },
        version: 1,
      }),
    );
    localStorage.setItem(
      LEGACY_VISIBILITY_KEY,
      JSON.stringify({ state: { showInCompendium: false } }),
    );
    await useCampaignStore.persist.rehydrate();
    expect(activeProfile()?.name).toBe('Saved');
    expect(localStorage.getItem(LEGACY_VISIBILITY_KEY)).toBeNull();
    localStorage.setItem(
      CAMPAIGNS_KEY,
      JSON.stringify({
        state: { profiles: [{ id: 'tab', name: 'Other tab' }] },
        version: 1,
      }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: CAMPAIGNS_KEY }));
    await Promise.resolve();
    expect(store().profiles[0]!.name).toBe('Other tab');
    localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify({ state: 'broken', version: 1 }));
    await useCampaignStore.persist.rehydrate();
    expect(store().profiles).toEqual([]);
  });

  it('exposes the campaign in use to components', () => {
    const profile = renderHook(() => useActiveProfile());
    const filter = renderHook(() => useContentFilter());
    expect(profile.result.current).toBeNull();
    const before = filter.result.current;
    act(() => setExtras(true));
    expect(profile.result.current?.id).toBe('test-campaign');
    expect(filter.result.current).not.toBe(before);
    expect(filter.result.current).toMatchObject({
      mode: 'all',
      profile: { name: 'Test' },
    });
  });
});
