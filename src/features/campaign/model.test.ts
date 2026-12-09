import { describe, expect, it } from 'vitest';
import {
  ALL_SOURCES,
  BLOCKED_LIMIT,
  CAMPAIGNS_VERSION,
  EXAMPLE_PROFILES,
  NAME_LIMIT,
  NOTES_LIMIT,
  PROFILE_LIMIT,
  allowsEntry,
  blankProfile,
  exampleId,
  exampleLabelKey,
  extraCount,
  extraIncluded,
  findProfile,
  groupedSources,
  isCampaignsBackup,
  isExample,
  legacyProfile,
  readCampaigns,
  readProfile,
  readSentProfile,
  sourceGroup,
} from './model';
import { testProfile } from './testCampaign';

describe('campaign model', () => {
  it('groups sources by edition and kind', () => {
    expect(sourceGroup('XPHB')).toBe('2024');
    expect(sourceGroup('PHB')).toBe('2014');
    expect(sourceGroup('CoS')).toBe('adventures');
    expect(sourceGroup('UATheMysticClass')).toBe('ua');
    const groups = groupedSources('en');
    expect(Object.values(groups).flat()).toHaveLength(ALL_SOURCES.length);
    expect(groups['2024']).toContain('XPHB');
    expect(groupedSources('pl')['2024']).toContain('XPHB');
  });

  it('describes the example campaigns', () => {
    expect(EXAMPLE_PROFILES).toHaveLength(5);
    const tomb = exampleId('grobowiec-zaglady');
    expect(isExample(tomb)).toBe(true);
    expect(isExample('mine')).toBe(false);
    expect(exampleLabelKey(tomb)).toBe('homebrew.fumbleCampaigns.tombOfAnnihilation');
    expect(exampleLabelKey('mine')).toBeNull();
    expect(findProfile([], tomb)?.extras).toEqual(['grobowiec-zaglady']);
    expect(findProfile([testProfile()], 'test-campaign')?.name).toBe('Test');
    expect(findProfile([], 'missing')).toBeNull();
    expect(findProfile([], null)).toBeNull();
  });

  it('counts and matches Fumble extras', () => {
    const all = EXAMPLE_PROFILES.map((profile) => profile.extras[0]!);
    expect(extraCount({ extras: [], extraCategories: null })).toBe(0);
    expect(extraCount({ extras: all, extraCategories: null })).toBe(364);
    expect(extraCount({ extras: all, extraCategories: ['classes'] })).toBeLessThan(364);
    const item = { campaigns: ['glod-smoka'], category: 'classes' as const };
    expect(extraIncluded(item, null)).toBe(false);
    expect(extraIncluded({ ...item, alwaysVisible: true }, null)).toBe(true);
    expect(extraIncluded(item, { extras: ['glod-smoka'], extraCategories: null })).toBe(
      true,
    );
    expect(
      extraIncluded(item, { extras: ['glod-smoka'], extraCategories: ['items'] }),
    ).toBe(false);
    expect(
      extraIncluded(item, { extras: ['siedmiu-zbiegow'], extraCategories: null }),
    ).toBe(false);
  });

  it('allows entries by source and blocks single entries', () => {
    const profile = testProfile({
      sources: ['XPHB'],
      blocked: [{ id: 'banned', name: 'Banned', category: 'spells' }],
    });
    expect(allowsEntry({ id: 'any', source: 'PHB' }, null)).toBe(true);
    expect(allowsEntry({ id: 'fireball', source: 'XPHB' }, profile)).toBe(true);
    expect(allowsEntry({ id: 'fireball', source: 'PHB' }, profile)).toBe(false);
    expect(allowsEntry({ id: 'banned', source: 'XPHB' }, profile)).toBe(false);
    expect(allowsEntry({ id: 'mine', source: 'Homebrew' }, profile)).toBe(true);
    expect(
      allowsEntry({ id: 'imported', source: 'PHB', _homebrew: true } as never, profile),
    ).toBe(true);
    expect(allowsEntry({ id: 'witch', source: 'Fumble' }, profile)).toBe(true);
    expect(allowsEntry({ id: 'any', source: 'PHB' }, testProfile())).toBe(true);
  });

  it('reads stored profiles safely', () => {
    expect(readProfile(null)).toBeNull();
    expect(readProfile({ name: 'No id' })).toBeNull();
    expect(readProfile({ id: exampleId('glod-smoka') })).toBeNull();
    expect(readProfile({ id: 'a' })).toEqual({
      ...blankProfile(),
      id: 'a',
      updatedAt: 0,
    });
    expect(
      readProfile({
        id: 'b',
        name: 'x'.repeat(NAME_LIMIT + 5),
        notes: 'n'.repeat(NOTES_LIMIT + 5),
        edition: '2014',
        sources: ['XPHB', 'XPHB', 'Nope', 3],
        extras: ['glod-smoka', 'glod-smoka', 'nope', 1],
        extraCategories: ['classes', 'nope', 2],
        blocked: [
          { id: 'one', name: 'One', category: 'spells' },
          { id: 'one', name: 'Again', category: 'spells' },
          { id: '', name: 'Empty', category: 'spells' },
          { id: 'two', name: 2, category: 'spells' },
          'bad',
        ],
        multiclass: false,
        updatedAt: 5,
      }),
    ).toEqual({
      id: 'b',
      name: 'x'.repeat(NAME_LIMIT),
      notes: 'n'.repeat(NOTES_LIMIT),
      edition: '2014',
      sources: ['XPHB'],
      extras: ['glod-smoka'],
      extraCategories: ['classes'],
      blocked: [{ id: 'one', name: 'One', category: 'spells' }],
      multiclass: false,
      updatedAt: 5,
    });
    expect(readProfile({ edition: '2024', updatedAt: Infinity }, 'c')).toMatchObject({
      id: 'c',
      edition: '2024',
      updatedAt: 0,
    });
    const many = Array.from({ length: BLOCKED_LIMIT + 3 }, (_, index) => ({
      id: `id-${index}`,
      name: 'n',
      category: 'spells',
    }));
    expect(readProfile({ id: 'd', blocked: many })!.blocked).toHaveLength(BLOCKED_LIMIT);
  });

  it('reads the whole campaign list and backups', () => {
    expect(readCampaigns(null)).toBeNull();
    expect(readCampaigns({ profiles: 'no' })).toBeNull();
    const profiles = Array.from({ length: PROFILE_LIMIT + 2 }, (_, index) => ({
      id: `p${index}`,
    }));
    const read = readCampaigns({
      profiles: [...profiles, { id: 'p0' }, 'bad'],
      activeId: 'p1',
    })!;
    expect(read.profiles).toHaveLength(PROFILE_LIMIT);
    expect(read.activeId).toBe('p1');
    expect(readCampaigns({ profiles: [], activeId: 'gone' })!.activeId).toBeNull();
    expect(
      readCampaigns({ profiles: [], activeId: exampleId('glod-smoka') })!.activeId,
    ).toBe(exampleId('glod-smoka'));
    expect(
      isCampaignsBackup({
        version: CAMPAIGNS_VERSION,
        state: { profiles: [], activeId: null },
      }),
    ).toBe(true);
    expect(isCampaignsBackup({ version: 2, state: { profiles: [] } })).toBe(false);
    expect(isCampaignsBackup({ version: CAMPAIGNS_VERSION, state: {} })).toBe(false);
    expect(isCampaignsBackup({ version: CAMPAIGNS_VERSION })).toBe(false);
    expect(isCampaignsBackup(null)).toBe(false);
  });

  it('turns the old extras visibility into a campaign', () => {
    expect(legacyProfile(null)).toEqual({ profile: null, activeId: null });
    expect(legacyProfile({ state: { showInCompendium: false } })).toEqual({
      profile: null,
      activeId: null,
    });
    expect(
      legacyProfile({
        state: { showInCompendium: true, compendiumCampaigns: ['glod-smoka', 'nope'] },
      }),
    ).toEqual({ profile: null, activeId: exampleId('glod-smoka') });
    expect(legacyProfile({ state: { showInCompendium: true } }).profile).toMatchObject({
      name: 'Fumble',
      extras: EXAMPLE_PROFILES.map((profile) => profile.extras[0]),
      extraCategories: null,
    });
    expect(
      legacyProfile({
        state: {
          showInCompendium: true,
          compendiumCampaigns: ['glod-smoka'],
          compendiumCategories: ['spells', 'nope'],
        },
      }).profile,
    ).toMatchObject({ extras: ['glod-smoka'], extraCategories: ['spells'] });
  });

  it('reads profiles sent by a DM', () => {
    expect(readSentProfile({ id: exampleId('glod-smoka') })?.extras).toEqual([
      'glod-smoka',
    ]);
    expect(readSentProfile({ id: exampleId('nope' as never) })).toBeNull();
    expect(readSentProfile({ id: 'mine', name: 'Mine' })?.name).toBe('Mine');
    expect(readSentProfile('bad')).toBeNull();
  });
});
