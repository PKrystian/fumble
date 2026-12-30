import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type {
  ClassEntry,
  CompendiumEntryBase,
  FeatEntry,
  ItemEntry,
} from '@/data/compendium/types';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { entriesToPlainText } from '@/features/compendium/plainText';
import { strikeOptions } from '@/features/creator/choices';
import { itemRow } from './compendiumRows';
import { createCharacter, LEGACY_SYNC, type Character, type FeatureItem } from './model';
import {
  loadLocaleCatalog,
  hasForeignContent,
  relocalizeCharacter,
  useRelocalizedContent,
  useRelocalizedParty,
  type LocaleCatalog,
} from './relocalize';

const state = vi.hoisted(() => ({ fail: false }));
vi.mock('@/features/compendium/categories', () => ({
  getCategory: (id: string) => ({
    id,
    load: async () => {
      if (state.fail) throw new Error('offline');
      return generatedItems(id);
    },
  }),
}));

let en: LocaleCatalog;
let pl: LocaleCatalog;

beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    const body = await readFile(join(process.cwd(), url), 'utf8');
    return new Response(body);
  });
  en = await loadLocaleCatalog('en');
  pl = await loadLocaleCatalog('pl');
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const named = (
  catalog: LocaleCatalog,
  category: 'items' | 'spells' | 'feats',
  id: string,
) => (catalog.entries[category].get(id) as CompendiumEntryBase).name;

function hero(patch: Partial<Character> = {}): Character {
  const sword = en.entries.items.get('longsword') as unknown as ItemEntry;
  return {
    ...createCharacter('Vex'),
    contentLocale: 'en',
    languages: 'Common, Elvish',
    inventory: [
      { ...itemRow(sword, 1, 'martial weapons'), id: 'sword' },
      { id: 'own', name: 'Torn map', quantity: 1, notes: 'Longsword' },
    ],
    features: [
      { id: 'feat', name: 'Alert', source: 'Fighter 4', notes: '', featId: 'alert' },
      { id: 'auto', name: 'Rage', source: 'Barbarian', notes: '', auto: true },
      {
        id: 'tools',
        name: 'My tools',
        source: 'Bard',
        notes: 'Lute',
        grants: { tools: ['Lute'] },
      },
    ],
    spells: [
      {
        id: 's',
        name: 'Fire Bolt',
        level: 0,
        prepared: true,
        spellId: 'fire-bolt',
        source: 'Wizard',
      },
      { id: 'renamed', name: 'Zap', level: 0, prepared: true, spellId: 'fire-bolt' },
      { id: 'typed', name: 'Own spell', level: 1, prepared: false },
    ] as Character['spells'],
    resources: [
      { id: 'r', key: 'rage', name: 'Rage', max: 2, used: 0, reset: 'long' },
      { id: 'o', name: 'Rage', max: 2, used: 0, reset: 'long' },
    ],
    ...patch,
  };
}

function withoutLocale(character: Character): Character {
  const copy = { ...character };
  delete copy.contentLocale;
  return copy;
}

describe('content language of a character', () => {
  it('translates linked content and keeps what the player typed', () => {
    const patch = relocalizeCharacter(hero(), en, pl);
    expect(patch.contentLocale).toBe('pl');
    expect(patch.inventory![0]).toMatchObject({ name: named(pl, 'items', 'longsword') });
    expect(patch.inventory![1]).toMatchObject({ name: 'Torn map', notes: 'Longsword' });
    expect(patch.features![0]).toMatchObject({
      name: named(pl, 'feats', 'alert'),
      source: 'Wojownik 4',
    });
    expect(patch.features![1]).toMatchObject({ name: 'Rage' });
    expect(patch.features![2]).toMatchObject({ name: 'My tools', notes: 'Lutnia' });
    expect(patch.spells!.map((spell) => spell.name)).toEqual([
      named(pl, 'spells', 'fire-bolt'),
      'Zap',
      'Own spell',
    ]);
    expect(patch.resources!.map((resource) => resource.name)).toEqual([
      expect.not.stringMatching(/^Rage$/),
      'Rage',
    ]);
    expect(patch.languages).not.toContain('Common');
    expect(relocalizeCharacter(hero({ languages: '' }), en, pl).languages).toBe('');
  });

  it('translates limited features of a species and a subclass', () => {
    const orc = en.entries.species.get('orc') as unknown as {
      entries: { name: string }[];
    };
    const other = pl.entries.species.get('orc') as unknown as typeof orc;
    const trait = orc.entries.findIndex(({ name }) => name === 'Adrenaline Rush');
    const cleric = (catalog: LocaleCatalog) =>
      catalog.entries.classes.get('cleric') as unknown as ClassEntry;
    const light = cleric(en).subclasses!.findIndex(
      ({ name, source }) => name === 'Light Domain' && source === 'XPHB',
    );
    const flare = (catalog: LocaleCatalog) => {
      const [first] = cleric(catalog).subclasses![light]!.features;
      return (first!.entries as { name?: string }[]).map((entry) => entry.name);
    };
    const position = flare(en).indexOf('Warding Flare');
    const patch = relocalizeCharacter(
      hero({
        resources: [
          {
            id: 'a',
            key: 'rush',
            name: 'Adrenaline Rush',
            max: 2,
            used: 0,
            reset: 'short',
          },
          {
            id: 'b',
            key: 'flare',
            name: 'Warding Flare',
            max: 2,
            used: 0,
            reset: 'long',
          },
        ],
      }),
      en,
      pl,
    );
    expect(patch.resources!.map(({ name }) => name)).toEqual([
      other.entries[trait]!.name,
      flare(pl)[position],
    ]);
  });

  it('knows when the content of a sheet waits for another language', () => {
    expect(hasForeignContent(hero(), 'pl')).toBe(true);
    expect(hasForeignContent(hero(), 'en')).toBe(false);
    expect(hasForeignContent(withoutLocale(createCharacter('Vex')), 'pl')).toBe(false);
  });

  it('translates magic items built on a base item', () => {
    const base = en.entries.items.get('longsword') as ItemEntry;
    const generic = en.entries.items.get('1-weapon') as ItemEntry;
    const row = {
      ...itemRow(base),
      id: 'magic',
      itemId: generic.id,
      name: `${generic.name} (${base.name})`,
      notes: itemRow(generic).notes,
    };
    const translated = (item: typeof row & { baseItemId?: string }) =>
      relocalizeCharacter(hero({ inventory: [item] }), en, pl).inventory![0]!;
    const expected = {
      name: `${named(pl, 'items', '1-weapon')} (${named(pl, 'items', 'longsword')})`,
      baseItemId: 'longsword',
    };
    expect(translated(row)).toMatchObject(expected);
    expect(translated({ ...row, baseItemId: 'longsword' })).toMatchObject(expected);
    expect(translated(row).weapon!.damageType).not.toBe(row.weapon!.damageType);
    expect(
      translated({ ...row, name: 'Dawnbreaker', baseItemId: 'longsword' }).name,
    ).toBe('Dawnbreaker');
  });

  it('translates granted proficiencies and refreshes the synced ones', () => {
    const patch = relocalizeCharacter(
      hero({
        syncSignature: 'old',
        features: [
          {
            id: 'p',
            name: 'Proficiencies',
            source: '',
            notes: 'Lute, Longsword',
            grants: { tools: ['Lute'], weaponNames: ['Longsword'] },
          },
          {
            id: 'w',
            name: 'Proficiencies',
            source: '',
            notes: 'Longsword',
            grants: { weaponNames: ['Longsword'] },
          },
        ],
      }),
      en,
      pl,
    );
    const lute = named(pl, 'items', 'lute');
    const sword = named(pl, 'items', 'longsword');
    expect(patch.syncSignature).toBe('');
    expect(patch.features!.map(({ notes, grants }) => ({ notes, grants }))).toEqual([
      { notes: `${lute}, ${sword}`, grants: { tools: [lute], weaponNames: [sword] } },
      { notes: sword, grants: { weaponNames: [sword] } },
    ]);
    expect(
      relocalizeCharacter(hero({ syncSignature: LEGACY_SYNC }), en, pl),
    ).not.toHaveProperty('syncSignature');
  });

  it('translates labelled lists, options, and notes with additions', () => {
    const feature = (patch: Partial<FeatureItem>): FeatureItem => ({
      id: 'x',
      name: 'x',
      source: '',
      notes: '',
      ...patch,
    });
    const text = (catalog: LocaleCatalog) =>
      entriesToPlainText(
        (catalog.entries.feats.get('alert') as FeatEntry).entries,
        catalog.locale,
      );
    const strike = (catalog: LocaleCatalog) =>
      strikeOptions(
        en.entries.classes.get('cleric') as ClassEntry,
        catalog.entries.classes.get('cleric') as ClassEntry,
        'Blessed Strikes',
      )[0]!;
    const patch = relocalizeCharacter(
      hero({
        inventory: [
          { id: 'gone', name: 'Gone', quantity: 1, notes: '', itemId: 'not-there' },
          { id: 'rope', name: 'My rope', quantity: 1, notes: 'Old', itemId: 'rope' },
        ],
        features: [
          feature({ name: 'Weapon Mastery: Longsword, Own' }),
          feature({ name: 'Alert', featId: 'alert', notes: `${text(en)}\n+1 DEX` }),
          feature({ name: 'Alert', featId: 'alert', notes: 'My notes' }),
          feature({ name: 'Eldritch Mind', optionalFeatureId: 'eldritch-mind' }),
          feature({ name: strike(en).name, notes: 'Line one\nLine two' }),
          feature({ name: 'Unknown: thing' }),
        ],
      }),
      en,
      pl,
    );
    expect(patch.inventory).toEqual([
      expect.objectContaining({ name: 'Gone' }),
      expect.objectContaining({ name: 'My rope', notes: 'Old' }),
    ]);
    const [mastery, alert, own, mind, blessed, unknown] = patch.features!;
    expect(mastery!.name).toContain(`${named(pl, 'items', 'longsword')}, Own`);
    expect(alert!.notes).toBe(`${text(pl)}\n+1 DEX`);
    expect(own!.notes).toBe('My notes');
    expect(mind!.name).not.toBe('Eldritch Mind');
    expect(blessed).toMatchObject({
      name: strike(pl).name,
      notes: 'Line one\nLine two',
    });
    expect(unknown!.name).toBe('Unknown: thing');
  });

  it('returns to the first language without losing anything', () => {
    const first = hero();
    const polish = { ...first, ...relocalizeCharacter(first, en, pl) };
    const back = { ...polish, ...relocalizeCharacter(polish, pl, en) };
    expect(back.inventory).toEqual(first.inventory);
    expect(back.spells).toEqual(first.spells);
    expect(back.resources).toEqual(first.resources);
    expect(back.languages).toBe(first.languages);
    expect(back.features.map((feature) => feature.name)).toEqual(
      first.features.map((feature) => feature.name),
    );
  });

  it('updates a sheet opened in another language once', async () => {
    const update = vi.fn();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={['/pl/character/vex']}>{children}</MemoryRouter>
    );
    const { rerender, unmount } = renderHook(
      ({ character }: { character: Character | undefined }) =>
        useRelocalizedContent(character, update),
      { wrapper, initialProps: { character: hero() as Character | undefined } },
    );
    await waitFor(() => expect(update).toHaveBeenCalledOnce());
    expect(update.mock.calls[0]![0]).toMatchObject({ contentLocale: 'pl' });
    rerender({ character: hero({ contentLocale: 'pl' }) });
    rerender({ character: undefined });
    unmount();
    expect(update).toHaveBeenCalledOnce();
  });

  it('checks older sheets with linked spells or feats', async () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={['/pl/character/vex']}>{children}</MemoryRouter>
    );
    const old = withoutLocale(hero({ inventory: [], spells: [] }));
    const update = vi.fn();
    renderHook(() => useRelocalizedContent(old, update), { wrapper });
    await waitFor(() => expect(update).toHaveBeenCalledOnce());
    const blank = vi.fn();
    renderHook(() => useRelocalizedContent({ ...old, features: [] }, blank), { wrapper });
    expect(blank).not.toHaveBeenCalled();
  });

  it('leaves the sheet alone when the lists do not load', async () => {
    state.fail = true;
    const update = vi.fn();
    const old = withoutLocale(hero());
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={['/pl/character/vex']}>{children}</MemoryRouter>
    );
    renderHook(() => useRelocalizedContent(old, update), { wrapper });
    await act(async () => {
      await Promise.resolve();
    });
    expect(update).not.toHaveBeenCalled();
    state.fail = false;
  });

  it('translates boons, character options, and companions', async () => {
    const wanted = ['boons', 'charoptions', 'bestiary'] as const;
    const [from, to] = await Promise.all([
      loadLocaleCatalog('en', wanted),
      loadLocaleCatalog('pl', wanted),
    ]);
    const entry = (
      catalog: LocaleCatalog,
      category: (typeof wanted)[number],
      id: string,
    ) =>
      catalog.entries[category].get(id) as CompendiumEntryBase & {
        entries: FeatEntry['entries'];
        speed: string;
      };
    const boon = [...from.entries.boons.keys()].find(
      (id) => entry(from, 'boons', id).name !== entry(to, 'boons', id)?.name,
    )!;
    const option = [...from.entries.charoptions.keys()].find(
      (id) => entry(from, 'charoptions', id).name !== entry(to, 'charoptions', id)?.name,
    )!;
    const companion = {
      id: 'c',
      name: entry(from, 'bestiary', 'wolf').name,
      kind: 'companion' as const,
      monsterId: 'wolf',
      ac: 12,
      hpCurrent: 11,
      hpMax: 11,
      speed: entry(from, 'bestiary', 'wolf').speed,
      initiativeBonus: 2,
      notes: '',
    };
    const patch = relocalizeCharacter(
      hero({
        features: [
          {
            id: 'b',
            name: entry(from, 'boons', boon).name,
            source: '',
            notes: entriesToPlainText(entry(from, 'boons', boon).entries, 'en'),
            boonId: boon,
          },
          {
            id: 'o',
            name: entry(from, 'charoptions', option).name,
            source: '',
            notes: '',
            optionId: option,
          },
        ],
        companions: [
          companion,
          { ...companion, id: 'fast', speed: '60 ft.' },
          { ...companion, id: 'own', name: 'Grey' },
        ],
        concentration: 'Bless',
      }),
      from,
      to,
    );
    expect(patch.features!.map(({ name }) => name)).toEqual([
      entry(to, 'boons', boon).name,
      entry(to, 'charoptions', option).name,
    ]);
    expect(patch.features![0]!.notes).toBe(
      entriesToPlainText(entry(to, 'boons', boon).entries, 'pl'),
    );
    const wolf = entry(to, 'bestiary', 'wolf');
    expect(patch.companions!.map(({ name, speed }) => [name, speed])).toEqual([
      [wolf.name, wolf.speed],
      [wolf.name, '60 ft.'],
      ['Grey', companion.speed],
    ]);
  });

  it('translates every sheet of the party that was saved in the other language', async () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={['/pl/dm/party']}>{children}</MemoryRouter>
    );
    const wolf = {
      id: 'c',
      name: 'Wolf',
      kind: 'companion' as const,
      monsterId: 'wolf',
      ac: 12,
      hpCurrent: 11,
      hpMax: 11,
      speed: '',
      initiativeBonus: 2,
      notes: '',
    };
    const party = [
      hero({ id: 'a', companions: [wolf] }),
      hero({ id: 'b', contentLocale: 'pl' }),
    ];
    const update = vi.fn();
    renderHook(() => useRelocalizedParty(party, update), { wrapper });
    await waitFor(() => expect(update).toHaveBeenCalledOnce());
    expect(update).toHaveBeenCalledWith(
      'a',
      expect.objectContaining({ contentLocale: 'pl' }),
    );

    const quiet = vi.fn();
    renderHook(() => useRelocalizedParty([party[1]!], quiet), { wrapper });
    const { unmount } = renderHook(() => useRelocalizedParty(party, quiet), { wrapper });
    unmount();
    state.fail = true;
    renderHook(() => useRelocalizedParty(party, quiet), { wrapper });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    state.fail = false;
    expect(quiet).not.toHaveBeenCalled();
  });

  it('translates notes saved with and without their tables', () => {
    const id = 'cohort-of-chaos';
    const feat = (catalog: LocaleCatalog) =>
      catalog.entries.feats.get(id) as unknown as FeatEntry;
    const old = feat(en);
    const next = feat(pl);
    for (const tables of [false, true]) {
      const notes = entriesToPlainText(old.entries, 'en', tables);
      const patch = relocalizeCharacter(
        hero({
          features: [
            {
              id: 'f',
              name: old.name,
              source: '',
              notes: `${notes}\n\nMine`,
              featId: id,
            },
          ],
        }),
        en,
        pl,
      );
      expect(patch.features![0]!.notes).toBe(
        `${entriesToPlainText(next.entries, 'pl', tables)}\n\nMine`,
      );
    }
  });
});
