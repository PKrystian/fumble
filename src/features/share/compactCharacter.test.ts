import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readCharacter } from '@/features/character/characterData';
import { syncClassFeatures } from '@/features/character/compendiumSync';
import {
  createCharacter,
  type Character,
  type InventoryItem,
} from '@/features/character/model';
import type { ClassEntry } from '@/data/compendium/types';
import { itemRow, spellRow } from '@/features/character/compendiumRows';
import { useHomebrewStore, type HomebrewEntry } from '@/features/homebrew/store';
import { decodeShare, encodeShare } from './codec';
import {
  compactCharacter,
  expandCharacter,
  packCharacter,
  unpackCharacter,
} from './compactCharacter';
import { PACKED_KEYS } from './packing';
import { prepareShare } from './entries';

const catalog = vi.hoisted(() => ({
  lists: {} as Record<string, unknown[]>,
  locales: [] as string[],
  failing: false,
}));
vi.mock('@/data/compendium/overlay', async (original) => ({
  ...(await original<object>()),
  loadLocalizedItems: async (id: string, _load: unknown, locale: string) => {
    if (catalog.failing) throw new Error('offline');
    catalog.locales.push(locale);
    return catalog.lists[id];
  },
}));

const mace = {
  id: 'mace',
  name: 'Mace',
  source: 'XPHB',
  type: 'Melee Weapon',
  weaponCategory: 'Simple',
  damage: '1d6 bludgeoning',
  weight: '4 lb.',
  ac: '',
  entries: [],
};
const bless = {
  id: 'bless',
  name: 'Bless',
  source: 'XPHB',
  level: 1,
  concentration: true,
};
const light = { ...bless, id: 'light', name: 'Light', level: 0, concentration: false };
const tough = { id: 'tough', name: 'Tough', source: 'XPHB', entries: ['More HP.'] };
const blast = { id: 'blast', name: 'Blast', source: 'XPHB', entries: ['Add CHA.'] };

beforeEach(() => {
  catalog.lists = {
    items: [mace],
    spells: [bless, light],
    feats: [tough],
    optionalfeatures: [blast],
  };
  catalog.locales = [];
  catalog.failing = false;
});

const packed = (key: (typeof PACKED_KEYS)[number]) =>
  PACKED_KEYS.indexOf(key).toString(36);

const item = (id: string, changes: Partial<InventoryItem> = {}): InventoryItem => ({
  id,
  name: id,
  notes: '',
  quantity: 1,
  ...changes,
});

const druid = (changes: Partial<Character> = {}): Character => ({
  ...createCharacter('Ada'),
  className: 'druid',
  level: 3,
  species: 'dwarf',
  xp: 0,
  spellbookId: 'book',
  syncSignature: '["druid","",3,"dwarf",""]',
  features: [
    {
      id: 'order',
      name: 'Primal Order: Magician',
      source: 'Druid',
      notes: '',
      grants: { cantrips: 1 },
    },
    {
      id: 'auto-feature-0',
      name: 'Druidic',
      source: 'Druid 1',
      notes: 'You know Druidic.',
      auto: true,
    },
  ],
  spells: [
    {
      id: 'book-spell-guidance',
      name: 'Guidance',
      level: 0,
      prepared: true,
      spellId: 'guidance',
      bookSpell: true,
    },
    {
      id: 'auto-spell-speak-with-animals',
      name: 'Speak with Animals',
      level: 1,
      prepared: true,
      auto: true,
    },
  ],
  inventory: [
    item('rope', { containerId: 'bag' }),
    item('bag', { container: true }),
    item('lost', { containerId: 'gone' }),
  ],
  companions: [
    {
      id: 'wolf',
      name: 'Wolf',
      kind: 'form',
      monsterId: 'wolf',
      ac: 13,
      hpCurrent: 11,
      hpMax: 11,
      speed: '40 ft',
      initiativeBonus: 2,
      notes: '',
    },
  ],
  activeForm: 'wolf',
  ...changes,
});

const cls = {
  id: 'druid',
  name: 'Druid',
  hitDie: 'd8',
  savingThrows: 'Intelligence, Wisdom',
  features: [{ name: 'Druidic', level: 1, entries: ['You know Druidic.'] }],
  subclasses: [],
} as unknown as ClassEntry;

const send = (character: Character) =>
  readCharacter(
    expandCharacter(JSON.parse(JSON.stringify(compactCharacter(character)))),
  )!;

describe('compact characters', () => {
  it('leaves out what the sheet works out again', () => {
    const sent = druid();
    const received = send(sent);
    expect(received.features).toEqual([{ ...sent.features[0], id: expect.any(String) }]);
    expect(received.spells).toEqual([
      {
        id: expect.any(String),
        name: 'Guidance',
        level: 0,
        prepared: true,
        spellId: 'guidance',
      },
    ]);
    expect(received).toMatchObject({
      name: 'Ada',
      className: 'druid',
      level: 3,
      xp: 0,
      syncSignature: sent.syncSignature,
    });
    expect(received.spellbookId).toBeUndefined();
    expect(received.id).not.toBe(sent.id);

    const features = (character: Character) =>
      syncClassFeatures(character, cls, undefined, undefined, undefined).features!.map(
        ({ name, source, notes, auto, grants }) => ({
          name,
          source,
          notes,
          auto,
          grants,
        }),
      );
    expect(features(received)).toEqual(features(sent));
    expect(features(received)).toHaveLength(2);
  });

  it('keeps everything when the sheet does not update itself', () => {
    const sent = druid({ autoSyncFeatures: false });
    const received = send(sent);
    expect(received.autoSyncFeatures).toBe(false);
    expect(received.features.map((feature) => feature.notes)).toEqual([
      '',
      'You know Druidic.',
    ]);
    expect(received.spells).toHaveLength(2);
  });

  it('sends features and the name of an own class', async () => {
    const rune = druid({ className: 'hb-rune-1', ownNames: { 'hb-rune-1': 'Rune' } });
    const opened = expandCharacter(compactCharacter(rune)) as Character;
    expect(opened.features.map((feature) => feature.name)).toContain('Druidic');
    useHomebrewStore.setState({
      entries: [{ kind: 'manual', id: 'hb-rune-1', name: 'Rune Smith' } as HomebrewEntry],
    });
    const packedRune = (await unpackCharacter(
      await packCharacter({ ...rune, ownNames: undefined }),
    )) as Character;
    expect(packedRune.ownNames).toEqual({ 'hb-rune-1': 'Rune Smith' });
    useHomebrewStore.setState({ entries: [] });
  });

  it('gives rows new ids and keeps the links between them', () => {
    const received = send(druid());
    const [rope, bag, lost] = received.inventory;
    expect(rope!.containerId).toBe(bag!.id);
    expect(bag!.id).not.toBe('bag');
    expect(lost!.containerId).toBeUndefined();
    expect(received.activeForm).toBe(received.companions[0]!.id);
    expect(send(druid({ activeForm: null })).activeForm).toBeNull();
    expect(send(druid({ activeForm: 'gone' })).activeForm).toBeNull();
  });

  it('keeps fields without a short code', () => {
    const { future } = expandCharacter(
      JSON.parse(
        JSON.stringify(
          compactCharacter({ ...druid(), future: { deep: 1 } } as Character),
        ),
      ),
    ) as { future: unknown };
    expect(future).toEqual({ deep: 1 });
    expect(() => expandCharacter({ zzz: 1 })).toThrow('share-key');
  });

  it('opens links made by earlier versions', async () => {
    const plain = '1.character.jeyJpZCI6ImEiLCJuYW1lIjoiTWlyYSIsImxldmVsIjo0fQ';
    const old = await decodeShare(plain);
    expect(readCharacter(old!.data)).toMatchObject({ id: 'a', name: 'Mira', level: 4 });
    const packed = '2.character.jeyIwIjoiTWlyYSIsIjMiOjQsIjFpIjoid2l6YXJkIn0';
    const current = await decodeShare(packed);
    expect(readCharacter(current!.data)).toMatchObject({
      name: 'Mira',
      level: 4,
      className: 'wizard',
    });
    expect(await decodeShare('2.character.jeyJ6enoiOjF9')).toBeNull();
  });

  describe('with Compendium entries', () => {
    const row = itemRow(mace as never, 2, 'Simple');
    const linked = (changes: Partial<Character> = {}) =>
      druid({
        weaponProficiencies: 'Simple',
        contentLocale: 'pl',
        companions: [],
        activeForm: null,
        inventory: [
          { ...row, id: 'a' },
          { ...row, id: 'b', name: 'Old Faithful', equipped: false },
          { ...itemRow({ ...mace, id: 'gone' } as never), id: 'c' },
          item('rope'),
        ],
        spells: [
          { ...spellRow(bless as never), id: 'd', prepared: true, source: 'Druid' },
          { id: 'e', name: 'Light', level: 0, prepared: false, spellId: 'light' },
          { id: 'i', name: 'Bless', level: 1, prepared: true, spellId: 'bless' },
        ],
        features: [
          {
            id: 'f',
            name: 'Tough',
            source: 'Druid 4',
            notes: 'More HP.',
            featId: 'tough',
          },
          {
            id: 'g',
            name: 'Tough',
            source: 'Druid 8',
            notes: 'More HP. Mine.',
            featId: 'tough',
          },
          {
            id: 'h',
            name: 'Blast',
            source: 'Druid',
            notes: '',
            optionalFeatureId: 'blast',
          },
        ],
        ...changes,
      });
    const rows = (character: Character) =>
      [...character.inventory, ...character.spells, ...character.features].map(
        ({ id: _id, ...rest }) => rest,
      );
    const open = async (character: Character) => {
      const fragment = await encodeShare('character', character);
      return (await decodeShare(fragment))!.data;
    };

    it('sends only their ids and what the player changed', async () => {
      const sent = linked();
      expect(rows(readCharacter(await open(sent))!)).toEqual(rows(sent));
      expect(new Set(catalog.locales)).toEqual(new Set(['pl']));
      const text = JSON.stringify(await packCharacter(sent));
      expect(text.match(/"Mace"/g)).toHaveLength(1);
      catalog.locales = [];
      const older = { ...sent };
      delete older.contentLocale;
      await open(older);
      expect(new Set(catalog.locales)).toEqual(new Set(['en']));
    });

    it('names entries that the receiver does not have', async () => {
      const fragment = await encodeShare('character', linked());
      catalog.lists = { items: [], spells: [], feats: [], optionalfeatures: [] };
      const received = readCharacter((await decodeShare(fragment))!.data)!;
      expect(received.inventory[0]).toMatchObject({ name: 'mace', quantity: 2 });
      expect(received.spells[0]).toMatchObject({ name: 'bless', spellId: 'bless' });
      expect(received.features).toMatchObject([
        { name: 'tough', featId: 'tough' },
        { name: 'tough', notes: ' Mine.' },
        { name: 'blast', optionalFeatureId: 'blast' },
      ]);
    });

    it('sends full rows when the data does not load and says so when opening', async () => {
      const sent = linked();
      const short = await encodeShare('character', sent);
      catalog.failing = true;
      const long = await encodeShare('character', sent);
      expect(long.length).toBeGreaterThan(short.length);
      expect(rows(readCharacter((await decodeShare(long))!.data)!)).toEqual(rows(sent));
      await expect(decodeShare(short)).rejects.toThrow('offline');
    });

    it('refuses rows that make no sense', async () => {
      expect(
        await unpackCharacter({ [packed('spells')]: [{ [packed('ref')]: 5 }] }),
      ).toEqual(
        expect.objectContaining({ spells: [expect.objectContaining({ name: 5 })] }),
      );
      expect(
        await unpackCharacter({ [packed('features')]: [{ [packed('ref')]: 5 }] }),
      ).toBeNull();
      expect(await unpackCharacter({ [packed('spells')]: 5 })).toBeNull();
    });
  });

  it('uses the full format for data it cannot shorten', async () => {
    const fragment = await encodeShare('character', { name: 1 });
    expect(fragment.startsWith('1.character.')).toBe(true);
    expect((await decodeShare(fragment))!.data).toEqual({ name: 1 });
  });

  it('never reuses a short code', () => {
    expect(new Set(PACKED_KEYS).size).toBe(PACKED_KEYS.length);
    expect(PACKED_KEYS.filter((_, index) => index % 20 === 0)).toEqual([
      'name',
      'ranged',
      'charges',
      'accent',
      'allowShield',
      'xp',
      'actions',
      'key',
      'toolChoice',
      'locale',
      'lairXp',
      'slotsUsed',
      'resistances',
      'color',
      'appearance',
      'blocked',
    ]);
    expect(PACKED_KEYS[176]).toBe('acBonus');
    expect(PACKED_KEYS.slice(177, 180)).toEqual(['ref', 'drop', 'more']);
  });

  it('makes links several times shorter', async () => {
    const notes = Array.from({ length: 400 }, (_, index) => `rule ${index * 7919}`);
    const long = druid({
      backdrop: 'data:image/png;base64,AAAA',
      features: notes.map((text, index) => ({
        id: `auto-feature-${index}`,
        name: text,
        source: 'Druid 1',
        notes: text,
        auto: true,
      })),
    });
    const { data } = prepareShare({ kind: 'character', data: long });
    expect(data).not.toHaveProperty('backdrop');
    expect((await encodeShare('character', data)).length).toBeLessThan(500);
    const linked = druid({ backdrop: 'https://example.com/a.png' });
    expect(prepareShare({ kind: 'character', data: linked }).data).toHaveProperty(
      'backdrop',
      'https://example.com/a.png',
    );
  });
});
