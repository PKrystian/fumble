import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand';
import type { PersistOptions } from 'zustand/middleware';
import { validateBackupEntry } from './backupValidation';
import { createBackup } from './backupFile';
import { CHARACTERS_KEY, serializeCharacters } from '@/features/character/characterData';
import { modifier } from '@/features/character/effects';
import { createCharacter } from '@/features/character/model';
import {
  HOMEBREW_KEY,
  serializeHomebrew,
  useHomebrewStore,
} from '@/features/homebrew/store';
import { SPELLBOOKS_KEY, serializeSpellbooks } from '@/features/spellbook/model';
import { useSpellbookStore } from '@/features/spellbook/store';
import { TABLES_KEY, serializeTables } from '@/features/tables/model';
import { useTablesStore } from '@/features/tables/store';
import { PLANS_KEY, serializePlans } from '@/features/planner/model';
import { usePlansStore } from '@/features/planner/store';
import { BASTIONS_KEY, createBastion, serializeBastions } from '@/features/bastion/model';
import { useBastionStore } from '@/features/bastion/store';
import { INITIATIVE_KEY, serializeInitiative } from '@/features/initiative/model';
import { useInitiativeStore } from '@/features/initiative/store';
import { ENCOUNTER_KEY } from '@/features/dm/encounterModel';
import { serializeEncounter, useEncounterStore } from '@/features/dm/encounterStore';
import { LOOT_KEY } from '@/features/dm/lootData';
import { serializeLoot, useLootStore } from '@/features/dm/lootStore';
import { BOOK_READING_KEY, serializeBookReading } from '@/features/books/readingData';
import { useBookReading } from '@/features/books/readingStore';
import { SOUNDBOARD_KEY, serializeSoundboard } from '@/features/soundboard/persistence';
import { SESSIONS_KEY } from '@/features/session-log/persistence';
import { serializeSessions } from '@/features/session-log/store';
import { blankProfile } from '@/features/campaign/model';
import { useCampaignStore } from '@/features/campaign/store';
import { useContentModeStore } from '@/features/ui/contentModeStore';
import { useReadingStore } from '@/features/ui/readingStore';
import { useThemeStore } from '@/features/ui/themeStore';
import { useSidebarStore } from '@/features/ui/sidebarStore';
import { useSoundboardStore } from '@/features/soundboard/store';
import { useEffectVolume } from '@/features/soundboard/effects/volumeStore';
import { useDeckStore } from '@/features/generators/deckStore';
import { useSessionStore } from '@/features/session-log/store';
import { useBackstoryStore } from '@/features/generators/backstoryStore';
import { useMonsterBuilderStore } from '@/features/monsters/store';
import { useDprStore } from '@/features/dpr/store';
import { useStatgenStore } from '@/features/statgen/store';
import { useScreenStore } from '@/features/dmscreen/store';
import { useBattleMapStore } from '@/features/battlemap/store';
import { useBookmarkStore } from '@/features/bookmarks/store';
import { useSafetyStore } from '@/features/safety/store';
import { useShopsStore } from '@/features/shops/store';
import { useScheduleStore } from '@/features/schedule/store';
import { useCreatorStore } from '@/features/creator/store';
import { useNpcsStore } from '@/features/npcs/store';
import { useTreasuryStore } from '@/features/treasury/store';
import { useDiceAnimationStore } from '@/features/dice/animationStore';
import { useCustomRollStore } from '@/features/dice/customRollStore';
import { useRollStore } from '@/features/dice/rollStore';
import { useFactionsStore } from '@/features/factions/store';
import { useLayoutStore } from '@/features/character/layoutStore';
import { useCalendarStore } from '@/features/calendar/store';
import { DISCORD_KEY } from '@/features/discord/settings';
import { useLocaleStore } from '@/i18n/store';

interface PersistedStore {
  getState: StoreApi<unknown>['getState'];
  persist: { getOptions: () => Partial<PersistOptions<unknown, unknown>> };
}

const stores = {
  useCampaignStore,
  useContentModeStore,
  useReadingStore,
  useThemeStore,
  useSidebarStore,
  useSoundboardStore,
  useEffectVolume,
  useDeckStore,
  useSessionStore,
  useBackstoryStore,
  useMonsterBuilderStore,
  useDprStore,
  useStatgenStore,
  useScreenStore,
  useBattleMapStore,
  useBookmarkStore,
  useSafetyStore,
  useShopsStore,
  useScheduleStore,
  useCreatorStore,
  useNpcsStore,
  useTreasuryStore,
  useDiceAnimationStore,
  useCustomRollStore,
  useRollStore,
  useFactionsStore,
  useLayoutStore,
  useCalendarStore,
  useLocaleStore,
} as unknown as Record<string, PersistedStore>;

const CHECKED_STORE_FILES = [
  'src/features/battlemap/store.ts',
  'src/features/bookmarks/store.ts',
  'src/features/calendar/store.ts',
  'src/features/campaign/store.ts',
  'src/features/character/layoutStore.ts',
  'src/features/creator/store.ts',
  'src/features/dice/animationStore.ts',
  'src/features/dice/customRollStore.ts',
  'src/features/dice/rollStore.ts',
  'src/features/discord/settings.ts',
  'src/features/dmscreen/store.ts',
  'src/features/dpr/store.ts',
  'src/features/factions/store.ts',
  'src/features/generators/backstoryStore.ts',
  'src/features/generators/deckStore.ts',
  'src/features/monsters/store.ts',
  'src/features/npcs/store.ts',
  'src/features/safety/store.ts',
  'src/features/schedule/store.ts',
  'src/features/session-log/store.ts',
  'src/features/shops/store.ts',
  'src/features/soundboard/effects/volumeStore.ts',
  'src/features/soundboard/store.ts',
  'src/features/statgen/store.ts',
  'src/features/treasury/store.ts',
  'src/features/ui/contentModeStore.ts',
  'src/features/ui/readingStore.ts',
  'src/features/ui/sidebarStore.ts',
  'src/features/ui/themeStore.ts',
  'src/i18n/store.ts',
];

function persistedStoreFiles(directory = 'src'): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return persistedStoreFiles(path);
    if (!/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) return [];
    return /import \{[^}]*\bpersist\b[^}]*\} from 'zustand\/middleware'/.test(
      readFileSync(path, 'utf8'),
    )
      ? [path.split('\\').join('/')]
      : [];
  });
}

function savedValue(store: PersistedStore): { key: string; value: unknown } {
  const options = store.persist.getOptions();
  const state = options.partialize
    ? options.partialize(store.getState())
    : store.getState();
  return {
    key: options.name!,
    value: JSON.parse(JSON.stringify({ state, version: options.version ?? 0 })),
  };
}

describe('stored tool data and full backups', () => {
  it('checks every store that saves data in the browser', () => {
    expect(persistedStoreFiles().sort()).toEqual([...CHECKED_STORE_FILES].sort());
  });

  it.each(Object.keys(stores))('%s saves data that a full backup accepts', (name) => {
    const { key, value } = savedValue(stores[name]!);
    expect(key.startsWith('fumble-')).toBe(true);
    expect(() => validateBackupEntry(key, value)).not.toThrow();
  });

  it.each([
    [
      CHARACTERS_KEY,
      () => {
        const hero = createCharacter('Mira');
        return serializeCharacters({ characters: { [hero.id]: hero }, order: [hero.id] });
      },
    ],
    [HOMEBREW_KEY, () => serializeHomebrew(useHomebrewStore.getState().entries)],
    [SPELLBOOKS_KEY, () => serializeSpellbooks(useSpellbookStore.getState().data)],
    [TABLES_KEY, () => serializeTables(useTablesStore.getState().data)],
    [PLANS_KEY, () => serializePlans(usePlansStore.getState().data)],
    [BASTIONS_KEY, () => serializeBastions(useBastionStore.getState().data)],
    [INITIATIVE_KEY, () => serializeInitiative(useInitiativeStore.getState())],
    [ENCOUNTER_KEY, () => serializeEncounter(useEncounterStore.getState().data)],
    [LOOT_KEY, () => serializeLoot(useLootStore.getState().data)],
    [BOOK_READING_KEY, () => serializeBookReading(useBookReading.getState().data)],
    [SOUNDBOARD_KEY, () => serializeSoundboard(useSoundboardStore.getState())],
    [SESSIONS_KEY, () => serializeSessions()],
  ])('%s saves data that a full backup accepts', (key, serialize) => {
    expect(() => validateBackupEntry(key, JSON.parse(serialize()))).not.toThrow();
  });

  it('accepts the creator choices, extra cantrips and granted features in backups', () => {
    const hero = createCharacter('Mira');
    hero.features = [
      {
        id: 'f',
        name: 'Primal Order: Magician',
        source: 'Druid',
        notes: '',
        grants: {
          cantrips: 1,
          skillAbility: { ability: 'wis', skills: ['arcana', 'nature'] },
          armor: ['medium'],
          weapons: ['martial'],
          weaponNames: ['Longsword'],
          tools: ['Dice Set'],
          toolChoice: 'class',
          masteries: ['longsword'],
          walkSpeed: 35,
          halfProficiency: 'skills',
          initiative: { ability: 'wis', proficiency: true },
          saves: ['dex'],
          saveAbility: 'cha',
          speed: { bonus: 10, climb: true, swim: true, when: 'noHeavy' },
          acBonus: 1,
          unarmed: { die: 8, dex: true, monk: '2024', damageType: 'slashing' },
          resist: ['poison'],
          sturdy: true,
          powerful: true,
        },
        optionalFeatureId: 'eldritch-mind',
      },
    ];
    hero.unarmoredDefense = {
      base: 13,
      abilities: ['dex'],
      allowShield: true,
      source: 'Lizardfolk',
      overArmor: true,
    };
    hero.contentLocale = 'pl';
    hero.edition = '2014';
    hero.casting = [{ name: 'Druid', ability: 'wis', classId: 'druid' }];
    hero.inventory = [
      {
        id: 'i',
        name: 'Staff',
        quantity: 1,
        notes: '',
        bonuses: { spellAttack: 1, spellDc: 1, check: 1, proficiency: 1, unarmed: 1 },
        bonusWhen: 'unarmored',
        saveAbility: 'wis',
        spellClasses: ['druid'],
        abilityBonuses: [{ ability: 'str', value: 21, set: true }],
        strength: 13,
        stealth: true,
        rules: 1,
        weapon: {
          damage: '1d6',
          damageType: 'bludgeoning',
          ability: 'wis',
          ranged: false,
          finesse: false,
          proficient: true,
          range: '',
          properties: '',
          mastery: '',
          versatile: '1d8',
          codes: ['V'],
          category: 'simple',
        },
      },
    ];
    hero.resources = [
      { id: 'r', key: 'rage', name: 'Rage', max: 2, used: 1, reset: 'long' },
    ];
    hero.spells = [
      {
        id: 's',
        name: 'Light',
        level: 0,
        prepared: true,
        source: 'Aasimar',
        extra: true,
        ability: 'cha',
      },
    ];
    expect(() =>
      validateBackupEntry(
        CHARACTERS_KEY,
        JSON.parse(
          serializeCharacters({ characters: { [hero.id]: hero }, order: [hero.id] }),
        ),
      ),
    ).not.toThrow();
    const data = useSpellbookStore.getState().data;
    const book = {
      id: 'book',
      name: 'Book',
      edition: '2024' as const,
      classId: 'druid',
      subclass: '',
      level: 1,
      modifier: 3,
      bonusCantrips: 1,
      multiclass: [],
      spells: [
        {
          id: 'light',
          name: 'Light',
          level: 0,
          prepared: true,
          classId: '',
          source: 'Aasimar',
        },
      ],
      hiddenGranted: [],
      slotsUsed: Array(9).fill(0),
      pactUsed: 0,
      slotBonus: Array(9).fill(0),
      pactBonus: 0,
      createdAt: 1,
      updatedAt: 1,
    };
    expect(() =>
      validateBackupEntry(
        SPELLBOOKS_KEY,
        JSON.parse(serializeSpellbooks({ ...data, books: [book] })),
      ),
    ).not.toThrow();
    useCreatorStore.getState().edit({
      order: 'magician',
      speciesSpells: ['light'],
      spellAbilities: { species: 'wis' },
      toolPicks: { background: 'dice-set' },
      equipmentPicks: { 'class:3': 'sprig-of-mistletoe' },
      featPicks: { origin: ['history'] },
      extraFeat: 'gift',
      bookSpells: [],
      improvements: [{ level: 4, feat: 'sentinel', abilities: ['str'], max: 20 }],
      masteries: ['dagger'],
      fightingStyle: 'defense',
      expertise: ['history'],
      invocations: ['eldritch-mind'],
      metamagic: ['quickened-spell'],
      featSpells: { origin: { list: 'Druid', cantrips: ['guidance'], spells: [] } },
    });
    const { key, value } = savedValue(stores.useCreatorStore!);
    expect(() => validateBackupEntry(key, value)).not.toThrow();
    useCreatorStore.getState().reset();
  });

  it('accepts values written by newer sheets and tools', () => {
    const check = (key: string, text: string) =>
      expect(() => validateBackupEntry(key, JSON.parse(text))).not.toThrow();
    const form = {
      id: 'wolf',
      name: 'Wolf',
      kind: 'form' as const,
      monsterId: 'wolf',
      ac: 12,
      hpCurrent: 5,
      hpMax: 11,
      speed: '40 ft.',
      notes: '',
      initiativeBonus: 2,
      abilities: { str: 14, dex: 15, con: 12 },
    };
    const hero = {
      ...createCharacter('Kira'),
      className: 'hb-1',
      ownNames: { 'hb-1': 'Rune Smith' },
      companions: [form],
      activeForm: 'wolf',
      features: [
        { id: 'b', name: 'Boon', source: '', notes: '', grants: { saveBonus: 1 } },
      ],
      effects: [
        {
          id: 'e',
          name: 'Mage Armor',
          active: true,
          concentration: false,
          modifiers: [modifier('ac', { bonus: 3, unarmored: true })],
        },
      ],
    };
    check(
      CHARACTERS_KEY,
      serializeCharacters({ characters: { [hero.id]: hero }, order: [hero.id] }),
    );
    const bastion = createBastion({ name: 'Keep', characterId: '', level: 5 }, 'b', 1);
    check(
      BASTIONS_KEY,
      serializeBastions({
        bastions: [
          {
            ...bastion,
            draft: {
              maintain: false,
              orders: [{ facility: 'f', order: 'recruit' as const, defenders: 4 }],
            },
          },
        ],
      }),
    );
    useCampaignStore.getState().activate(null);
    useContentModeStore.setState({ mode: '2014' });
    const id = useCampaignStore
      .getState()
      .create({ ...blankProfile('Barovia'), edition: '2024' })!;
    useCampaignStore.getState().activate(id);
    expect(useCampaignStore.getState().priorMode).toBe('2014');
    const campaigns = savedValue(stores.useCampaignStore!);
    expect(() => validateBackupEntry(campaigns.key, campaigns.value)).not.toThrow();
    useCampaignStore.getState().activate(null);
    expect(useContentModeStore.getState().mode).toBe('2014');
    useMonsterBuilderStore.getState().update({ initiative: 4, proficiency: 3 });
    const monster = savedValue(stores.useMonsterBuilderStore!);
    expect(() => validateBackupEntry(monster.key, monster.value)).not.toThrow();
  });

  it('keeps the Discord webhook out of full backups', () => {
    localStorage.setItem(DISCORD_KEY, JSON.stringify({ state: { url: 'secret' } }));
    expect(createBackup(localStorage).data).not.toHaveProperty(DISCORD_KEY);
    localStorage.removeItem(DISCORD_KEY);
  });
});
