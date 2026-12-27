import type { ShareKind } from './codec';
import { uid } from '@/features/character/model';
import { rarityRank } from '@/features/shops/generate';
import { loadShopCatalog } from '@/features/shops/catalog';
import type { Locale } from '@/i18n/locales';
import {
  contentLocale,
  linkContainers,
  loadShareCatalog,
  packKeys,
  packRow,
  REFERENCES,
  restoreContainers,
  same,
  type Row,
  unpackKeys,
  unpackRow,
  without,
} from './packing';

type EntryKind = Exclude<ShareKind, 'character'>;
type Lookup = (id: string) => Row | undefined;

interface Shape {
  defaults?: () => Row;
  local?: readonly string[];
  lists?: Readonly<Record<string, Shape>>;
  objects?: Readonly<Record<string, Shape>>;
  reference?: { id: (row: Row) => string | undefined; unknown: (id: string) => Row };
}

const SPELL_MARK = '+';
const NO_SLOTS = [0, 0, 0, 0, 0, 0, 0, 0, 0];

const dated = () => ({ createdAt: Date.now(), updatedAt: Date.now() });
const owned = (defaults: Row = {}): Shape => ({
  local: ['id'],
  defaults: () => ({ id: uid(), ...defaults }),
});

const TABLE: Shape = {
  local: ['id', 'createdAt', 'updatedAt', 'history'],
  defaults: () => ({ id: uid(), ...dated(), history: [], description: '', dice: '' }),
  lists: { rows: owned({ weight: 1 }) },
};
const SECTION = owned({ name: '', text: '' });

export const SHAPES: Readonly<Record<EntryKind, Shape>> = {
  spellbook: {
    local: ['id', 'createdAt', 'updatedAt'],
    defaults: () => ({
      id: uid(),
      ...dated(),
      edition: '2024',
      subclass: '',
      multiclass: [],
      spells: [],
      hiddenGranted: [],
      slotsUsed: NO_SLOTS,
      pactUsed: 0,
      slotBonus: NO_SLOTS,
      pactBonus: 0,
    }),
    lists: {
      spells: {
        reference: {
          id: (row) => row.id as string,
          unknown: (id) => ({ id, name: id, level: 0, prepared: true }),
        },
      },
    },
  },
  plan: {
    local: ['id', 'createdAt', 'updatedAt', 'characterId'],
    defaults: () => ({
      id: uid(),
      ...dated(),
      characterId: '',
      edition: '2024',
      con: 0,
      subclasses: {},
      levels: [],
    }),
    lists: { levels: { defaults: () => ({ notes: '' }) } },
  },
  encounter: {
    local: ['id'],
    defaults: () => ({ id: uid(), target: 'high', monsters: [] }),
    lists: {
      party: owned(),
      monsters: { defaults: () => ({ count: 1, inLair: false }) },
    },
  },
  table: { ...TABLE, lists: { ...TABLE.lists, linked: TABLE } },
  shop: {
    local: ['id', 'createdAt'],
    defaults: () => ({
      id: uid(),
      createdAt: Date.now(),
      keeper: '',
      trait: '',
      description: '',
    }),
    lists: {
      lines: {
        reference: {
          id: (row) =>
            row.kind === 'service'
              ? undefined
              : `${row.kind === 'spell' ? SPELL_MARK : ''}${String(row.id)}`,
          unknown: (ref) => {
            const spell = ref.startsWith(SPELL_MARK);
            const id = spell ? ref.slice(1) : ref;
            return { kind: spell ? 'spell' : 'item', id, name: id, quantity: 1 };
          },
        },
      },
    },
  },
  dpr: {
    local: ['id'],
    defaults: () => ({ id: uid(), name: '', lucky: false, attacks: [], riders: [] }),
    lists: {
      attacks: owned({
        name: '',
        kind: 'attack',
        count: 1,
        bonus: 5,
        mode: 'normal',
        critMin: 20,
        damage: '1d8 + 3',
        critExtra: '',
        miss: 0,
        dc: 13,
        half: false,
        targets: 1,
        rule: 'none',
      }),
      riders: owned({ name: '', damage: '' }),
    },
  },
  monster: {
    local: ['homebrewId'],
    defaults: () => ({
      name: '',
      size: 'Medium',
      creatureType: '',
      alignment: '',
      acNote: '',
      speed: '30 ft.',
      skills: '',
      vulnerabilities: '',
      resistances: '',
      immunities: '',
      conditionImmunities: '',
      senses: '',
      languages: '',
      hpExtra: 0,
      saves: [],
      legendaryUses: 3,
      homebrewId: '',
    }),
    objects: {
      abilities: {
        defaults: () => ({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }),
      },
      sections: {
        defaults: () => ({
          traits: [],
          actions: [],
          bonusActions: [],
          reactions: [],
          legendaryActions: [],
        }),
        lists: {
          traits: SECTION,
          actions: SECTION,
          bonusActions: SECTION,
          reactions: SECTION,
          legendaryActions: SECTION,
        },
      },
      calc: {
        defaults: () => ({
          dpr: 5,
          attack: 3,
          saveDc: 13,
          useSave: false,
          defense: 'none',
          flying: false,
          magicResistance: false,
          legendaryResistance: 0,
        }),
      },
    },
  },
  faction: {
    local: ['id', 'createdAt', 'updatedAt'],
    defaults: () => ({
      id: uid(),
      ...dated(),
      leader: '',
      base: '',
      goal: '',
      description: '',
      standing: 0,
      renown: 0,
      ranks: [],
      members: [],
      clocks: [],
      log: [],
    }),
    lists: {
      ranks: owned(),
      members: owned({ role: '', note: '' }),
      clocks: owned({ filled: 0 }),
      log: owned(),
    },
  },
  safety: {
    defaults: () => ({ name: '', ratings: {}, custom: [], notes: '' }),
  },
  npc: {
    local: ['id', 'createdAt', 'updatedAt'],
    defaults: () => ({
      id: uid(),
      ...dated(),
      species: '',
      role: '',
      location: '',
      factionId: '',
      status: 'alive',
      attitude: 'neutral',
      appearance: '',
      voice: '',
      personality: '',
      motivation: '',
      secret: '',
      statblock: '',
      statblockName: '',
      notes: '',
      links: [],
      meetings: [],
    }),
    lists: { meetings: owned() },
  },
  loot: {
    defaults: () => ({ name: '', items: [] }),
    objects: { coins: { defaults: () => ({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }) } },
    lists: { items: { local: ['id'], reference: REFERENCES.inventory } },
  },
  schedule: {
    defaults: () => ({ name: '' }),
    lists: {
      meetings: {
        local: ['createdAt', 'updatedAt'],
        defaults: () => ({
          ...dated(),
          time: '',
          hours: null,
          title: '',
          campaign: '',
          place: '',
          plan: '',
          recap: '',
          sessionId: null,
        }),
      },
    },
  },
  campaign: {
    local: ['id', 'updatedAt'],
    defaults: () => ({
      id: uid(),
      updatedAt: Date.now(),
      name: '',
      notes: '',
      edition: 'all',
      sources: null,
      extras: [],
      extraCategories: null,
      blocked: [],
      multiclass: true,
    }),
  },
};

interface Linked {
  list: string;
  load: (locale: Locale) => Promise<Lookup>;
}

const LINKED: Partial<Record<EntryKind, Linked>> = {
  spellbook: {
    list: 'spells',
    load: async (locale) => {
      const { spells } = await loadShareCatalog(locale, ['spells']);
      return (id) => {
        const entry = spells.get(id);
        return entry && { id, name: entry.name, level: entry.level, prepared: true };
      };
    },
  },
  shop: {
    list: 'lines',
    load: async (locale) => {
      const catalog = await loadShopCatalog(locale);
      const items = new Map(catalog.items.map((item) => [item.id, item]));
      const spells = new Map(catalog.spells.map((spell) => [spell.id, spell]));
      return (ref) => {
        if (ref.startsWith(SPELL_MARK)) {
          const spell = spells.get(ref.slice(1));
          if (!spell) return undefined;
          const { id, name, level, school, classes } = spell;
          return { kind: 'spell', id, name, quantity: 1, level, school, classes };
        }
        const item = items.get(ref);
        if (!item) return undefined;
        const { id, name, rarity } = item;
        return {
          kind: 'item',
          id,
          name,
          quantity: 1,
          ...(rarityRank(rarity) >= 0 ? { rarity } : {}),
        };
      };
    },
  },
  loot: {
    list: 'items',
    load: async (locale) => {
      const catalog = await loadShareCatalog(locale, ['items']);
      return (id) => {
        const base = REFERENCES.inventory.base(catalog, id, '');
        return base && without(base, new Set(['id']));
      };
    },
  },
};

const shapes = (value: Shape['lists']) => Object.entries(value ?? {});

function packShape(value: Row, shape: Shape, lookup: Lookup | null): Row {
  const row = without(value, new Set(shape.local));
  for (const [key, inner] of shapes(shape.lists))
    if (row[key] !== undefined)
      row[key] = (row[key] as Row[]).map((item) => packShape(item, inner, lookup));
  for (const [key, inner] of shapes(shape.objects))
    row[key] = packShape(row[key] as Row, inner, lookup);
  const ref = shape.reference?.id(row);
  const base = ref === undefined ? undefined : lookup?.(ref);
  if (base) return packRow(row, ref!, base);
  const defaults: Row = {
    ...shape.defaults?.(),
    ...Object.fromEntries(shapes(shape.objects).map(([key]) => [key, {}])),
  };
  return Object.fromEntries(
    Object.entries(row).filter(
      ([key, item]) => item !== undefined && !same(item, defaults[key]),
    ),
  );
}

function unpackShape(packed: Row, shape: Shape, lookup: Lookup | null): Row {
  if (packed.ref !== undefined) {
    const id = packed.ref as string;
    return unpackRow(packed, lookup?.(id) ?? shape.reference!.unknown(id));
  }
  const row: Row = { ...shape.defaults?.(), ...packed };
  for (const [key, inner] of shapes(shape.lists))
    if (row[key] !== undefined)
      row[key] = (row[key] as Row[]).map((item) => unpackShape(item, inner, lookup));
  for (const [key, inner] of shapes(shape.objects))
    row[key] = unpackShape((packed[key] ?? {}) as Row, inner, lookup);
  return row;
}

function shortTopicIds(sheet: Row): Row {
  const custom = sheet.custom as Row[];
  const ids = new Map(custom.map((topic, index) => [topic.id, `c${index}`]));
  return {
    ...sheet,
    custom: custom.map((topic) => ({ ...topic, id: ids.get(topic.id) })),
    ratings: Object.fromEntries(
      Object.entries(sheet.ratings as Row).map(([key, value]) => [
        ids.get(key) ?? key,
        value,
      ]),
    ),
  };
}

function prepare(kind: EntryKind, data: Row): Row {
  if (kind === 'safety') return shortTopicIds(data);
  if (kind === 'loot') return { ...data, items: linkContainers(data.items as Row[]) };
  return data;
}

export async function packEntry(
  kind: EntryKind,
  data: unknown,
  locale: Locale,
): Promise<unknown> {
  if (typeof data !== 'object' || data === null) throw new Error('share-data');
  const entry = prepare(kind, data as Row);
  const shape = SHAPES[kind];
  const linked = LINKED[kind];
  const reference = linked && shape.lists![linked.list]!.reference!;
  const lookup =
    linked && (entry[linked.list] as Row[]).some((row) => reference!.id(row))
      ? await linked.load(locale).catch(() => null)
      : null;
  const packed = packShape(entry, shape, lookup);
  return packKeys(lookup ? { ...packed, locale } : packed);
}

export async function unpackEntry(kind: EntryKind, value: unknown): Promise<unknown> {
  let packed: Row;
  try {
    packed = unpackKeys(value);
  } catch {
    return null;
  }
  const { locale, ...entry } = packed;
  const lookup =
    locale === undefined
      ? null
      : ((await LINKED[kind]?.load(contentLocale(locale))) ?? null);
  try {
    const data = unpackShape(entry, SHAPES[kind], lookup);
    return kind === 'loot'
      ? { ...data, items: restoreContainers(data.items as Row[]) }
      : data;
  } catch {
    return null;
  }
}
