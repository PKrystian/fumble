import { describe, expect, it } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { SPELLBOOKS_KEY } from '@/features/spellbook/model';
import { defaultStatgen, STATGEN_KEY } from '@/features/statgen/model';
import { BACKSTORY_KEY } from '@/features/generators/backstoryStore';
import { DECKS_KEY } from '@/features/generators/decks';
import { BASTIONS_KEY } from '@/features/bastion/model';
import { TABLES_KEY } from '@/features/tables/model';
import { PLANS_KEY } from '@/features/planner/model';
import { defaultDraft, MONSTER_DRAFT_KEY } from '@/features/monsters/model';
import { SHOPS_KEY } from '@/features/shops/model';
import { defaultDprData, DPR_KEY } from '@/features/dpr/model';
import { CALENDAR_KEY, defaultCalendar } from '@/features/calendar/model';
import { BATTLE_MAP_KEY, defaultBattleMap } from '@/features/battlemap/model';
import { emptyFactions, FACTIONS_KEY } from '@/features/factions/model';
import { defaultSafety, SAFETY_KEY } from '@/features/safety/model';
import { emptyNpcs, NPCS_KEY } from '@/features/npcs/model';
import { emptyTreasury, TREASURY_KEY } from '@/features/treasury/model';
import { emptySchedule, SCHEDULE_KEY } from '@/features/schedule/model';
import { CAMPAIGNS_KEY } from '@/features/campaign/model';
import { CREATOR_KEY, emptyDraft } from '@/features/creator/model';
import { defaultReading, READING_KEY } from '@/features/ui/readingStore';
import { defaultScreen, DM_SCREEN_KEY } from '@/features/dmscreen/model';
import { DEFAULT_LIFE_OPTIONS } from '@/features/generators/lifegen';
import { validateBackupEntry } from './backupValidation';

const hero = {
  ...createCharacter('Mira'),
  role: 'dm',
  proficiencyBonusOverride: 3,
  acOverride: 15,
  initiativeOverride: 2,
  spellcastingAbility: 'wis',
  unarmoredDefense: { base: 10, abilities: ['wis'], allowShield: true, source: 'Monk' },
  actions: [{ id: 'a', name: 'Attack', notes: '' }],
  inventory: [
    {
      id: 'i',
      name: 'Armor',
      notes: '',
      quantity: 1,
      itemId: 'armor',
      armorType: 'light',
      baseAc: 11,
      equipped: true,
    },
  ],
  features: [{ id: 'f', name: 'Feature', notes: '', source: 'Monk', auto: true }],
  spells: [
    { id: 's', name: 'Light', level: 0, prepared: true, auto: true, source: 'Monk' },
  ],
  spellSlots: [
    { level: 1, longRestMax: 2, usedLongRest: 0, shortRestMax: 0, usedShortRest: 0 },
  ],
  savingThrowProficiencies: ['dex'],
  skillProficiencies: ['acrobatics'],
  skillExpertise: ['stealth'],
};

const snapshots = {
  'fumble-characters': {
    version: 2,
    state: { characters: { [hero.id]: hero }, order: [hero.id] },
  },
  'fumble-sessions': {
    version: 3,
    state: {
      sessions: [
        {
          id: 's',
          title: 'Session',
          createdAt: 1,
          durationMs: 1,
          notes: '',
          entries: [{ time: 1, text: 'Hello' }],
        },
      ],
      transcriptionLang: 'polish',
    },
  },
  'fumble-homebrew': {
    version: 4,
    state: {
      entries: [
        {
          kind: 'manual',
          id: 'hb',
          category: 'spells',
          name: 'Spell',
          subtitle: '',
          body: '',
          createdAt: 1,
        },
      ],
    },
  },
  'fumble-initiative': {
    version: 1,
    state: {
      combatants: [
        {
          id: 'c',
          name: 'Goblin',
          initiative: 10,
          ac: 12,
          hpCurrent: 2,
          hpMax: 5,
          conditions: '',
          isPlayer: false,
        },
      ],
      round: 1,
      turnId: 'c',
    },
  },
  'fumble-soundboard': {
    version: 5,
    state: {
      tracks: [
        {
          id: 't',
          name: 'Track',
          videoId: 'jNQXAC9IVRw',
          playlistId: 'PL1234567890',
          category: 'custom',
        },
      ],
      categories: [{ id: 'custom', name: 'Custom' }],
    },
  },
  'fumble-custom-rolls': {
    version: 0,
    state: { customRolls: [{ id: 'r', name: 'Attack', expression: '1d20' }] },
  },
  'fumble-sheet-layout': {
    version: 1,
    state: { zones: { left: ['abilities'], center: [], right: [] } },
  },
  'fumble-backup-reminder': {
    version: 1,
    state: { lastBackupAt: 1_700_000_000_000, snoozedUntil: null },
  },
  'fumble-locale': { version: 1, state: { locale: 'pl' } },
  'fumble-sound-effects': { version: 1, state: { volume: 0.5, musicVolume: 0.7 } },
  'fumble-sidebar': { version: 1, state: { collapsed: true } },
  'fumble-content-mode': { version: 1, state: { mode: '2024' } },
  'fumble-theme': { version: 1, state: { theme: 'light' } },
  'fumble-homebrew-visibility': {
    version: 2,
    state: {
      showInCompendium: true,
      compendiumCampaigns: ['campaign'],
      compendiumCategories: ['spells'],
    },
  },
};

function mutations(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return [
      'invalid',
      ...value.flatMap((item, index) =>
        mutations(item).map((replacement) =>
          value.map((entry, i) => (i === index ? replacement : entry)),
        ),
      ),
    ];
  }
  if (value !== null && typeof value === 'object') {
    return [
      [],
      ...Object.entries(value).flatMap(([key, item]) =>
        mutations(item).map((replacement) => ({ ...value, [key]: replacement })),
      ),
    ];
  }
  return [['invalid']];
}

describe('backup data validation', () => {
  it('rejects invalid journal dates and preserves valid calendar dates', () => {
    const validate = (change: Record<string, unknown>) =>
      validateBackupEntry('fumble-sessions', {
        version: 4,
        state: {
          sessions: [{ ...snapshots['fumble-sessions'].state.sessions[0], ...change }],
          contexts: [],
          selectedSessionId: null,
          transcriptionLang: 'polish',
          transcriptionMode: 'local',
        },
      });
    for (const sessionDate of ['', '2024-02-29', '2026-11-08'])
      expect(() => validate({ sessionDate })).not.toThrow();
    for (const sessionDate of [0, '2026-02-30', '2026-13-01', '08/11/2026'])
      expect(() => validate({ sessionDate })).toThrow('backup-invalid-data');
    for (const createdAt of ['now', NaN, 1e20])
      expect(() => validate({ createdAt })).toThrow('backup-invalid-data');
    expect(() => validate({ entries: [{ time: 1e20, text: 'Invalid' }] })).toThrow(
      'backup-invalid-data',
    );
  });
  for (const [key, snapshot] of Object.entries(snapshots)) {
    it(`accepts current and migratable ${key} snapshots`, () => {
      expect(() => validateBackupEntry(key, snapshot)).not.toThrow();
      const empty = () =>
        validateBackupEntry(key, { version: snapshot.version, state: {} });
      if (key === 'fumble-soundboard') expect(empty).toThrow('backup-invalid-data');
      else expect(empty).not.toThrow();
      const migratable = [
        'fumble-characters',
        'fumble-sessions',
        'fumble-homebrew',
        'fumble-soundboard',
        'fumble-homebrew-visibility',
        'fumble-sheet-layout',
      ];
      if (migratable.includes(key))
        expect(() => validateBackupEntry(key, { version: 0, state: {} })).not.toThrow();
      else if (snapshot.version > 0)
        expect(() => validateBackupEntry(key, { version: 0, state: {} })).toThrow(
          'backup-version',
        );
    });
    it(`rejects malformed fields in ${key} before writing`, () => {
      for (const state of mutations(snapshot.state)) {
        expect(() => validateBackupEntry(key, { ...snapshot, state })).toThrow(
          'backup-invalid-data',
        );
      }
      for (const value of [
        null,
        [],
        {},
        { state: null },
        { state: {}, version: -1 },
        { state: {}, version: 0.5 },
        { state: {}, version: '1' },
        { state: { injected: 'x' }, version: snapshot.version },
      ]) {
        expect(() => validateBackupEntry(key, value)).toThrow('backup-invalid-data');
      }
      expect(() => validateBackupEntry(key, { state: {}, version: 100 })).toThrow(
        'backup-version',
      );
    });
  }

  it('accepts empty, nullable and optional collection fields', () => {
    expect(() =>
      validateBackupEntry('fumble-characters', {
        version: 2,
        state: { characters: { hero: createCharacter() }, order: [] },
      }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry('fumble-sessions', {
        version: 2,
        state: {
          sessions: [{ id: 's', title: '', createdAt: 0, durationMs: 0, entries: [] }],
        },
      }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry('fumble-soundboard', {
        version: 2,
        state: {
          tracks: [{ id: 't', name: 'Old track', videoId: 'jNQXAC9IVRw' }],
          categories: [{ id: 'custom', name: null }],
        },
      }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry('fumble-initiative', {
        version: 1,
        state: {
          turnId: null,
          combatants: [
            { ...snapshots['fumble-initiative'].state.combatants[0], ac: null },
          ],
        },
      }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry('fumble-homebrew-visibility', {
        version: 2,
        state: { compendiumCampaigns: null, compendiumCategories: null },
      }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry('fumble-characters', {
        version: 2,
        state: {
          characters: {
            hero: {
              ...hero,
              role: undefined,
              inventory: [{ id: 'i', name: 'Rope', notes: '', quantity: 1 }],
              features: [{ id: 'f', name: 'Feature', notes: '', source: '' }],
              spells: [{ id: 's', name: 'Light', level: 0, prepared: false }],
            },
          },
        },
      }),
    ).not.toThrow();
  });

  it('validates legacy homebrew entries without discarding them', () => {
    const imported = {
      kind: 'imported',
      id: 'hb',
      category: 'spells',
      name: 'Spell',
      data: { id: 's', name: 'Spell' },
      createdAt: 0,
    };
    expect(() =>
      validateBackupEntry('fumble-homebrew', {
        version: 3,
        state: { entries: [imported, { ...imported, baseLocale: 'pl' }] },
      }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry('fumble-homebrew', { version: 4, state: { entries: [null] } }),
    ).toThrow('backup-invalid-data');
    expect(() =>
      validateBackupEntry('fumble-homebrew', {
        ...snapshots['fumble-homebrew'],
        version: 3,
      }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry('fumble-homebrew', { version: 3, state: { entries: [null] } }),
    ).toThrow('backup-invalid-data');
    expect(() =>
      validateBackupEntry('fumble-homebrew', {
        version: 4,
        state: { entries: [imported] },
      }),
    ).toThrow('backup-invalid-data');
    expect(() =>
      validateBackupEntry('fumble-locale', { version: 1, state: { locale: 'unknown' } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates map cells and retains unrelated future data groups', () => {
    for (const value of [[], [0, 1, 200]])
      expect(() =>
        validateBackupEntry('fumble-campaign-map-editor:test', value),
      ).not.toThrow();
    for (const value of [{}, ['1'], [1.5], [-1], [Infinity]])
      expect(() => validateBackupEntry('fumble-campaign-map-editor:test', value)).toThrow(
        'backup-invalid-data',
      );
    expect(() =>
      validateBackupEntry('fumble-future-tool', { any: 'data' }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry('fumble-sidebar', { version: 1, state: { collapsed: null } }),
    ).toThrow('backup-invalid-data');
    expect(() =>
      validateBackupEntry('fumble-sidebar', {
        version: 1,
        state: { collapsed: false, listCollapsed: true, openSections: ['nav.sectionDm'] },
      }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry('fumble-sidebar', {
        version: 1,
        state: { collapsed: false, openSections: 'nav.sectionDm' },
      }),
    ).toThrow('backup-invalid-data');
  });

  it('validates spellbook collections', () => {
    expect(() =>
      validateBackupEntry(SPELLBOOKS_KEY, {
        version: 1,
        state: { books: [], activeId: null },
      }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(SPELLBOOKS_KEY, { version: 1, state: { books: {} } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates the ability score generator', () => {
    expect(() =>
      validateBackupEntry(STATGEN_KEY, { version: 1, state: defaultStatgen() }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(STATGEN_KEY, { version: 1, state: { method: 'x' } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates the DM screen', () => {
    expect(() =>
      validateBackupEntry(DM_SCREEN_KEY, {
        version: 1,
        state: { columns: 2, widgets: [] },
      }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(DM_SCREEN_KEY, {
        version: 1,
        state: { columns: 5, widgets: [] },
      }),
    ).toThrow('backup-invalid-data');
    expect(() =>
      validateBackupEntry(DM_SCREEN_KEY, { version: 2, state: defaultScreen() }),
    ).not.toThrow();
  });

  it('validates the character creator and reading settings', () => {
    expect(() =>
      validateBackupEntry(CREATOR_KEY, { version: 1, state: { draft: emptyDraft() } }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(CREATOR_KEY, { version: 1, state: { draft: {} } }),
    ).toThrow('backup-invalid-data');
    expect(() =>
      validateBackupEntry(READING_KEY, { version: 1, state: defaultReading() }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(READING_KEY, { version: 1, state: { font: 'x' } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates the party treasury', () => {
    expect(() =>
      validateBackupEntry(TREASURY_KEY, { version: 1, state: emptyTreasury() }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(TREASURY_KEY, { version: 1, state: { coins: 'x' } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates campaigns', () => {
    expect(() =>
      validateBackupEntry(CAMPAIGNS_KEY, {
        version: 1,
        state: { profiles: [{ id: 'a', name: 'A' }], activeId: 'a' },
      }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(CAMPAIGNS_KEY, { version: 1, state: { profiles: 'x' } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates the session schedule', () => {
    expect(() =>
      validateBackupEntry(SCHEDULE_KEY, { version: 1, state: emptySchedule() }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(SCHEDULE_KEY, { version: 1, state: { meetings: 'x' } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates NPCs', () => {
    expect(() =>
      validateBackupEntry(NPCS_KEY, { version: 1, state: emptyNpcs() }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(NPCS_KEY, { version: 1, state: { npcs: 'x' } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates session zero answers', () => {
    expect(() =>
      validateBackupEntry(SAFETY_KEY, { version: 1, state: defaultSafety() }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(SAFETY_KEY, { version: 1, state: { sheet: null } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates the faction tracker', () => {
    expect(() =>
      validateBackupEntry(FACTIONS_KEY, { version: 1, state: emptyFactions() }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(FACTIONS_KEY, { version: 1, state: { factions: 'x' } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates the campaign calendar', () => {
    expect(() =>
      validateBackupEntry(CALENDAR_KEY, { version: 1, state: defaultCalendar() }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(CALENDAR_KEY, { version: 1, state: { day: -1 } }),
    ).toThrow('backup-invalid-data');
    expect(() =>
      validateBackupEntry(BATTLE_MAP_KEY, { version: 1, state: defaultBattleMap() }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(BATTLE_MAP_KEY, { version: 1, state: { columns: 1 } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates damage calculator setups', () => {
    expect(() =>
      validateBackupEntry(DPR_KEY, { version: 1, state: defaultDprData() }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(DPR_KEY, { version: 1, state: { setups: [] } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates saved shops', () => {
    expect(() =>
      validateBackupEntry(SHOPS_KEY, { version: 1, state: { shops: [] } }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(SHOPS_KEY, { version: 1, state: { shops: 'x' } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates monster builder drafts', () => {
    expect(() =>
      validateBackupEntry(MONSTER_DRAFT_KEY, {
        version: 1,
        state: { draft: defaultDraft() },
      }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(MONSTER_DRAFT_KEY, { version: 1, state: { draft: {} } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates level plans', () => {
    expect(() =>
      validateBackupEntry(PLANS_KEY, { version: 1, state: { plans: [] } }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(PLANS_KEY, { version: 1, state: { plans: 'x' } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates random tables', () => {
    expect(() =>
      validateBackupEntry(TABLES_KEY, { version: 1, state: { tables: [] } }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(TABLES_KEY, { version: 1, state: { tables: 'x' } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates bastions', () => {
    expect(() =>
      validateBackupEntry(BASTIONS_KEY, { version: 1, state: { bastions: [] } }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(BASTIONS_KEY, { version: 1, state: { bastions: 'x' } }),
    ).toThrow('backup-invalid-data');
  });

  it('validates card decks and backstories', () => {
    expect(() =>
      validateBackupEntry(DECKS_KEY, { version: 1, state: { deckId: '', decks: {} } }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(DECKS_KEY, { version: 1, state: { deckId: 1 } }),
    ).toThrow('backup-invalid-data');
    expect(() =>
      validateBackupEntry(BACKSTORY_KEY, {
        version: 1,
        state: { options: DEFAULT_LIFE_OPTIONS, result: null },
      }),
    ).not.toThrow();
    expect(() =>
      validateBackupEntry(BACKSTORY_KEY, { version: 1, state: { options: {} } }),
    ).toThrow('backup-invalid-data');
  });
});
