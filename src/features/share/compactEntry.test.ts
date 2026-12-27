import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { testProfile } from '@/features/campaign/testCampaign';
import { itemRow, variantRow } from '@/features/character/compendiumRows';
import type { InventoryItem } from '@/features/character/model';
import { encounterCreature } from '@/features/dm/encounterModel';
import { newAttack, newSetup } from '@/features/dpr/model';
import { createFaction } from '@/features/factions/model';
import { defaultDraft } from '@/features/monsters/model';
import { createNpc } from '@/features/npcs/model';
import { createPlan } from '@/features/planner/model';
import { emptySheet } from '@/features/safety/model';
import { loadFlavor, loadShopCatalog } from '@/features/shops/catalog';
import { generateShop } from '@/features/shops/generate';
import { createSpellbook } from '@/features/spellbook/model';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { createTable } from '@/features/tables/model';
import { SUPPORTED_LOCALES, type Locale } from '@/i18n/locales';
import { decodeShare, encodeShare, SHARE_KINDS, type ShareKind } from './codec';
import { packEntry, SHAPES, unpackEntry } from './compactEntry';
import { readShared, type ShareEntry } from './entries';
import { loadShareCatalog, packKeys } from './packing';

const data = vi.hoisted(() => ({ failing: false, empty: false }));
vi.mock('@/features/compendium/categories', async (original) => {
  const actual = await original<typeof import('@/features/compendium/categories')>();
  return {
    ...actual,
    getCategory: (id: string) => {
      const category = actual.getCategory(id);
      return (
        category && {
          ...category,
          load: async () => {
            if (data.failing) throw new Error('offline');
            return data.empty ? [] : generatedItems(id);
          },
        }
      );
    },
  };
});

beforeEach(() => {
  data.failing = false;
  data.empty = false;
  loadShopCatalog.clear();
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () =>
      JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')) as unknown,
  }));
});

const id = () => crypto.randomUUID();
const LOCAL = new Set(['id', 'containerId', 'createdAt', 'updatedAt']);
const comparable = (value: unknown): unknown =>
  JSON.parse(
    JSON.stringify(value, (key, item: unknown) =>
      LOCAL.has(key) && (typeof item === 'number' || /^[\da-f-]{36}$/.test(String(item)))
        ? undefined
        : item,
    ),
  );
const legacyLink = (kind: ShareKind, value: unknown) =>
  `1.${kind}.z${deflateRawSync(JSON.stringify(value)).toString('base64url')}`;
const send = async (entry: ShareEntry, locale: Locale = 'en') =>
  (await decodeShare(await encodeShare(entry.kind, entry.data, locale)))!;

async function spellbook(locale: Locale) {
  const { spells } = await loadShareCatalog(locale, ['spells']);
  return createSpellbook(
    {
      name: 'Book',
      edition: '2024',
      classId: 'wizard',
      subclass: 'Evoker|XPHB',
      level: 12,
      modifier: 5,
      multiclass: [],
    },
    [
      ...[...spells.values()].slice(0, 40).map((spell) => ({
        id: spell.id,
        name: spell.name,
        level: spell.level,
        prepared: true,
        classId: 'wizard',
      })),
      { id: 'own', name: 'Own spell', level: 2, prepared: false, classId: '' },
    ],
  );
}

const labels = {
  lodging: (tier: string) => `Room ${tier}`,
  meal: (tier: string) => `Meal ${tier}`,
  drink: (key: string) => `Drink ${key}`,
};
async function shop(kind: 'general' | 'magic' | 'scrolls' | 'tavern', locale: Locale) {
  return generateShop(
    { kind, settlement: 'city', level: 10, theme: 'none', prices: 'fair' },
    await loadShopCatalog(locale),
    await loadFlavor(locale),
    labels,
    { id: id(), now: 1 },
  );
}

async function loot(locale: Locale) {
  const { items } = await loadShareCatalog(locale, ['items']);
  const row = (name: string) => itemRow(items.get(name)!);
  const bag = row('backpack');
  const rows: InventoryItem[] = [
    { ...row('rope'), containerId: bag.id },
    bag,
    variantRow(row('flame-tongue'), row('longsword')),
    { ...variantRow(row('flame-tongue'), row('longsword')), baseItemId: 'gone' },
    { id: id(), name: 'Torn map', quantity: 1, notes: '' },
  ];
  return { name: 'Hoard', coins: { cp: 0, sp: 0, ep: 0, gp: 250, pp: 0 }, items: rows };
}

const topic = id();
const plain: ShareEntry[] = [
  {
    kind: 'plan',
    data: {
      ...createPlan(
        id(),
        { name: 'Plan', edition: '2014', characterId: '', con: 2 },
        'fighter',
        1,
      ),
      subclasses: { fighter: 'Champion|XPHB' },
      levels: [
        { classId: 'fighter', notes: '' },
        { classId: 'wizard', notes: 'Shield' },
      ],
    },
  },
  {
    kind: 'encounter',
    data: {
      id: id(),
      name: 'Ambush',
      target: 'low',
      party: [{ id: id(), count: '4', level: '3' }],
      monsters: (generatedItems('bestiary') as Parameters<typeof encounterCreature>[0][])
        .slice(0, 4)
        .map((monster, index) => ({
          ...encounterCreature(monster),
          count: index + 1,
          inLair: false,
        })),
    },
  },
  {
    kind: 'table',
    data: {
      ...createTable(
        id(),
        'Weather',
        [
          { id: id(), text: 'Rain', weight: 1 },
          { id: id(), text: 'Sun', weight: 5 },
        ],
        1,
        'd6',
      ),
      linked: [createTable(id(), 'Wind', [{ id: id(), text: 'East', weight: 2 }], 1)],
    },
  },
  { kind: 'table', data: createTable(id(), 'Empty', [], 1) },
  {
    kind: 'dpr',
    data: {
      ...newSetup(),
      name: 'Archer',
      lucky: true,
      attacks: [newAttack(), { ...newAttack(), name: 'Longbow', bonus: 9, count: 2 }],
      riders: [{ id: id(), name: 'Sneak Attack', damage: '3d6' }],
    },
  },
  { kind: 'monster', data: { ...defaultDraft(), name: 'Blob' } },
  {
    kind: 'monster',
    data: {
      ...defaultDraft(),
      name: 'Ogre',
      cr: '2',
      abilities: { str: 19, dex: 8, con: 16, int: 5, wis: 7, cha: 7 },
      sections: {
        ...defaultDraft().sections,
        actions: [{ id: id(), name: 'Greatclub', text: 'Hit: 13 damage.' }],
      },
      calc: { ...defaultDraft().calc, dpr: 13 },
    },
  },
  {
    kind: 'faction',
    data: {
      ...createFaction('Harpers', 'arcane', 1),
      standing: 2,
      ranks: [{ id: id(), name: 'Watcher', renown: 1 }],
      members: [{ id: id(), name: 'Ada', role: 'Spy', note: '' }],
      clocks: [{ id: id(), name: 'Plot', segments: 6, filled: 0 }],
      log: [{ id: id(), date: '1 Hammer', text: 'Met', kind: 'note', at: 5 }],
    },
  },
  {
    kind: 'npc',
    data: createNpc({
      name: 'Volo',
      voice: 'Loud',
      meetings: [{ id: id(), date: '', text: 'At the inn', at: 7 }],
    }),
  },
  {
    kind: 'schedule',
    data: {
      name: 'Thymera',
      meetings: [
        {
          id: 'kept',
          date: '2999-01-05',
          time: '18:00',
          hours: 4,
          title: 'Temple',
          campaign: 'Thymera',
          place: '',
          plan: '',
          recap: '',
          sessionId: null,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    },
  },
  {
    kind: 'campaign',
    data: testProfile({ id: id(), name: 'Strahd', sources: ['XPHB'], multiclass: false }),
  },
  { kind: 'campaign', data: testProfile({ id: id(), name: 'Open' }) },
];
const safety: ShareEntry = {
  kind: 'safety',
  data: {
    ...emptySheet(),
    name: 'Ana',
    ratings: { torture: 'line', [topic]: 'veil' },
    custom: [{ id: topic, label: 'Clowns' }],
  },
};

async function linked(locale: Locale): Promise<ShareEntry[]> {
  return [
    { kind: 'spellbook', data: await spellbook(locale) },
    { kind: 'shop', data: await shop('general', locale) },
    { kind: 'shop', data: await shop('magic', locale) },
    { kind: 'shop', data: await shop('scrolls', locale) },
    { kind: 'shop', data: await shop('tavern', locale) },
    { kind: 'loot', data: await loot(locale) },
  ];
}

describe('short links of every kind', () => {
  it('bring back the same content in fewer characters', async () => {
    for (const entry of plain) {
      const fragment = await encodeShare(entry.kind, entry.data);
      expect(fragment.startsWith(`2.${entry.kind}.z`)).toBe(true);
      expect(fragment.length).toBeLessThan(legacyLink(entry.kind, entry.data).length);
      const received = readShared((await decodeShare(fragment))!);
      expect(comparable(received!.data), entry.kind).toEqual(comparable(entry.data));
    }
  });

  it('take names and stats from the Compendium in both languages', async () => {
    for (const { code } of SUPPORTED_LOCALES)
      for (const entry of await linked(code)) {
        const fragment = await encodeShare(entry.kind, entry.data, code);
        expect(fragment.length).toBeLessThan(legacyLink(entry.kind, entry.data).length);
        const received = readShared((await decodeShare(fragment))!);
        expect(comparable(received!.data), `${entry.kind} ${code}`).toEqual(
          comparable(entry.data),
        );
      }
  });

  it('keep opening in the format used before', async () => {
    const entries = [...plain, safety, ...(await linked('pl'))];
    expect(new Set(entries.map((entry) => entry.kind)).size).toBe(SHARE_KINDS.length - 1);
    data.failing = true;
    for (const entry of entries) {
      const old = await decodeShare(legacyLink(entry.kind, entry.data));
      expect(old!.data).toEqual(JSON.parse(JSON.stringify(entry.data)));
      expect(readShared(old!)).not.toBeNull();
    }
  });

  it('keep ids that other data points to', async () => {
    const schedule = await send(plain.find((entry) => entry.kind === 'schedule')!);
    expect(schedule.data).toMatchObject({ meetings: [{ id: 'kept' }] });
    const bundle = (await send({ kind: 'loot', data: await loot('en') })).data as {
      items: InventoryItem[];
    };
    expect(bundle.items[0]!.containerId).toBe(bundle.items[1]!.id);
    expect(new Set(bundle.items.map((item) => item.id)).size).toBe(5);
    const sheet = await send(safety);
    expect(readShared(sheet)!.data).toEqual({
      ...safety.data,
      ratings: { torture: 'line', c0: 'veil' },
      custom: [{ id: 'c0', label: 'Clowns' }],
    });
  });

  it('carry everything when the Compendium does not load', async () => {
    const entries = await linked('en');
    const short = await encodeShare('spellbook', entries[0]!.data);
    data.failing = true;
    loadShopCatalog.clear();
    for (const entry of entries) {
      const received = await send(entry);
      expect(comparable(received.data), entry.kind).toEqual(comparable(entry.data));
    }
    await expect(decodeShare(short)).rejects.toThrow('offline');
  });

  it('name entries that the receiver does not have', async () => {
    const fragments = await Promise.all(
      (await linked('en')).map((entry) => encodeShare(entry.kind, entry.data)),
    );
    data.empty = true;
    loadShopCatalog.clear();
    const received = await Promise.all(fragments.map((text) => decodeShare(text)));
    for (const payload of received) expect(readShared(payload!)).not.toBeNull();
    const lines = (index: number) =>
      (received[index]!.data as { lines: { kind: string; id: string; name: string }[] })
        .lines[0]!;
    expect(lines(1)).toMatchObject({ kind: 'item', name: lines(1).id });
    expect(lines(3)).toMatchObject({ kind: 'spell', name: lines(3).id });
    expect(received[5]!.data).toMatchObject({
      items: [
        { name: 'rope' },
        { name: 'backpack' },
        { name: 'flame-tongue', baseItemId: 'longsword' },
        { baseItemId: 'gone' },
        { name: 'Torn map' },
      ],
    });
  });

  it('refuse data that makes no sense', async () => {
    await expect(packEntry('shop', 'text', 'en')).rejects.toThrow('share-data');
    expect(await unpackEntry('shop', { zzz: 1 })).toBeNull();
    expect(await unpackEntry('plan', packKeys({ levels: 5 }))).toBeNull();
    expect(
      await unpackEntry('plan', packKeys({ locale: 'en', levels: [{ ref: 'x' }] })),
    ).toBeNull();
    expect(readShared({ kind: 'shop', data: await unpackEntry('shop', {}) })).toBeNull();
  });

  it('never change the values that links leave out', async () => {
    const missing = await Promise.all(
      Object.keys(SHAPES).map(async (kind) => [
        kind,
        comparable(await unpackEntry(kind as keyof typeof SHAPES, {})),
      ]),
    );
    expect(Object.fromEntries(missing)).toMatchInlineSnapshot(`
      {
        "campaign": {
          "blocked": [],
          "edition": "all",
          "extraCategories": null,
          "extras": [],
          "multiclass": true,
          "name": "",
          "notes": "",
          "sources": null,
        },
        "dpr": {
          "attacks": [],
          "lucky": false,
          "name": "",
          "riders": [],
        },
        "encounter": {
          "monsters": [],
          "target": "high",
        },
        "faction": {
          "base": "",
          "clocks": [],
          "description": "",
          "goal": "",
          "leader": "",
          "log": [],
          "members": [],
          "ranks": [],
          "renown": 0,
          "standing": 0,
        },
        "loot": {
          "coins": {
            "cp": 0,
            "ep": 0,
            "gp": 0,
            "pp": 0,
            "sp": 0,
          },
          "items": [],
          "name": "",
        },
        "monster": {
          "abilities": {
            "cha": 10,
            "con": 10,
            "dex": 10,
            "int": 10,
            "str": 10,
            "wis": 10,
          },
          "acNote": "",
          "alignment": "",
          "calc": {
            "attack": 3,
            "defense": "none",
            "dpr": 5,
            "flying": false,
            "legendaryResistance": 0,
            "magicResistance": false,
            "saveDc": 13,
            "useSave": false,
          },
          "conditionImmunities": "",
          "creatureType": "",
          "homebrewId": "",
          "hpExtra": 0,
          "immunities": "",
          "languages": "",
          "legendaryUses": 3,
          "name": "",
          "resistances": "",
          "saves": [],
          "sections": {
            "actions": [],
            "bonusActions": [],
            "legendaryActions": [],
            "reactions": [],
            "traits": [],
          },
          "senses": "",
          "size": "Medium",
          "skills": "",
          "speed": "30 ft.",
          "vulnerabilities": "",
        },
        "npc": {
          "appearance": "",
          "attitude": "neutral",
          "factionId": "",
          "links": [],
          "location": "",
          "meetings": [],
          "motivation": "",
          "notes": "",
          "personality": "",
          "role": "",
          "secret": "",
          "species": "",
          "statblock": "",
          "statblockName": "",
          "status": "alive",
          "voice": "",
        },
        "plan": {
          "characterId": "",
          "con": 0,
          "edition": "2024",
          "levels": [],
          "subclasses": {},
        },
        "safety": {
          "custom": [],
          "name": "",
          "notes": "",
          "ratings": {},
        },
        "schedule": {
          "name": "",
        },
        "shop": {
          "description": "",
          "keeper": "",
          "trait": "",
        },
        "spellbook": {
          "edition": "2024",
          "hiddenGranted": [],
          "multiclass": [],
          "pactBonus": 0,
          "pactUsed": 0,
          "slotBonus": [
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
          ],
          "slotsUsed": [
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
          ],
          "spells": [],
          "subclass": "",
        },
        "table": {
          "description": "",
          "dice": "",
          "history": [],
        },
      }
    `);
  });

  it('never change the values that rows leave out', async () => {
    const rows = {
      plan: { levels: [{}] },
      encounter: { party: [{}], monsters: [{}] },
      table: { rows: [{}], linked: [{}] },
      dpr: { attacks: [{}], riders: [{}] },
      monster: { sections: { traits: [{}] } },
      faction: { ranks: [{}], members: [{}], clocks: [{}], log: [{}] },
      schedule: { meetings: [{}] },
    } satisfies Partial<Record<keyof typeof SHAPES, object>>;
    const filled = await Promise.all(
      Object.entries(rows).map(async ([kind, value]) => {
        const entry = (await unpackEntry(
          kind as keyof typeof SHAPES,
          packKeys(value),
        )) as Record<string, unknown>;
        return [kind, Object.keys(value).map((key) => comparable(entry[key]))];
      }),
    );
    expect(Object.fromEntries(filled)).toMatchInlineSnapshot(`
      {
        "dpr": [
          [
            {
              "bonus": 5,
              "count": 1,
              "critExtra": "",
              "critMin": 20,
              "damage": "1d8 + 3",
              "dc": 13,
              "half": false,
              "kind": "attack",
              "miss": 0,
              "mode": "normal",
              "name": "",
              "rule": "none",
              "targets": 1,
            },
          ],
          [
            {
              "damage": "",
              "name": "",
            },
          ],
        ],
        "encounter": [
          [
            {},
          ],
          [
            {
              "count": 1,
              "inLair": false,
            },
          ],
        ],
        "faction": [
          [
            {},
          ],
          [
            {
              "note": "",
              "role": "",
            },
          ],
          [
            {
              "filled": 0,
            },
          ],
          [
            {},
          ],
        ],
        "monster": [
          {
            "actions": [],
            "bonusActions": [],
            "legendaryActions": [],
            "reactions": [],
            "traits": [
              {
                "name": "",
                "text": "",
              },
            ],
          },
        ],
        "plan": [
          [
            {
              "notes": "",
            },
          ],
        ],
        "schedule": [
          [
            {
              "campaign": "",
              "hours": null,
              "place": "",
              "plan": "",
              "recap": "",
              "sessionId": null,
              "time": "",
              "title": "",
            },
          ],
        ],
        "table": [
          [
            {
              "weight": 1,
            },
          ],
          [
            {
              "description": "",
              "dice": "",
              "history": [],
            },
          ],
        ],
      }
    `);
  });
});
