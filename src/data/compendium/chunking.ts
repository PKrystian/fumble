export const CHUNK_TARGET_BYTES = 96_000;

export const CHUNKED_CATEGORIES: Readonly<Record<string, readonly string[]>> = {
  backgrounds: ['entries', 'lore', 'gallery'],
  bestiary: [
    'lore',
    'traits',
    'actions',
    'bonusActions',
    'reactions',
    'legendaryActions',
    'lairActions',
    'regionalEffects',
    'mythicActions',
    'spellcasting',
    'gallery',
    'legendaryIntro',
    'mythicIntro',
    'reactionIntro',
    'actionIntro',
    'variants',
    'gear',
    'senses',
    'skills',
    'saves',
    'initiative',
    'treasure',
    'str',
    'dex',
    'con',
    'int',
    'wis',
    'cha',
  ],
  classes: ['features', 'lore', 'table', 'gallery', 'subclasses'],
  deities: ['entries', 'category', 'province', 'worshipers', 'plane'],
  feats: ['entries', 'gallery'],
  items: ['entries', 'gallery', 'lore', 'variant'],
  recipes: ['entries'],
  rules: ['entries'],
  species: ['entries', 'lore', 'gallery'],
  spells: ['entries', 'entriesHigherLevel'],
};

export const PRESENCE_FIELDS = ['legendaryActions', 'lairActions', 'spellcasting'];

const SUBCLASS_DETAIL_FIELDS = new Set([
  'features',
  'lore',
  'table',
  'gallery',
  'entries',
]);

export type ChunkRecord = Record<string, unknown>;
export type ChunkFile = Record<string, ChunkRecord>;

export interface SplitCategory {
  items: ChunkRecord[];
  chunks: ChunkFile[];
  chunkOf: Map<string, number>;
}

export interface SplitOverlay {
  entries: ChunkFile;
  chunks: ChunkFile[];
}

function lightSubclass(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !SUBCLASS_DETAIL_FIELDS.has(key)),
  );
}

function splitRecord(
  record: ChunkRecord,
  fields: readonly string[],
): { light: ChunkRecord; detail: ChunkRecord | undefined } {
  const light: ChunkRecord = {};
  const detail: ChunkRecord = {};
  for (const [key, value] of Object.entries(record)) {
    if (!fields.includes(key)) {
      light[key] = value;
      continue;
    }
    detail[key] = value;
    if (key === 'subclasses' && Array.isArray(value))
      light[key] = value.map(lightSubclass);
  }
  return { light, detail: Object.keys(detail).length > 0 ? detail : undefined };
}

export function splitCategory(
  items: ChunkRecord[],
  fields: readonly string[],
  target = CHUNK_TARGET_BYTES,
): SplitCategory {
  const index: ChunkRecord[] = [];
  const chunks: ChunkFile[] = [];
  const chunkOf = new Map<string, number>();
  let current: ChunkFile = {};
  let size = 0;
  for (const item of items) {
    const { light, detail } = splitRecord(item, fields);
    const present = PRESENCE_FIELDS.filter((field) => {
      const value = item[field];
      return fields.includes(field) && Array.isArray(value) && value.length > 0;
    });
    if (detail) {
      const bytes = JSON.stringify(detail).length;
      if (size > 0 && size + bytes > target) {
        chunks.push(current);
        current = {};
        size = 0;
      }
      const id = String(item.id);
      current[id] = detail;
      size += bytes;
      chunkOf.set(id, chunks.length);
      light._chunk = chunks.length;
    }
    if (present.length > 0) light._present = present;
    index.push(light);
  }
  if (size > 0) chunks.push(current);
  return { items: index, chunks, chunkOf };
}

export function splitOverlay(
  overlay: ChunkFile,
  fields: readonly string[],
  base: Pick<SplitCategory, 'chunks' | 'chunkOf'>,
): SplitOverlay {
  const entries: ChunkFile = {};
  const chunks: ChunkFile[] = base.chunks.map(() => ({}));
  for (const [id, record] of Object.entries(overlay)) {
    const chunk = base.chunkOf.get(id);
    const { light, detail } = splitRecord(record, fields);
    if (chunk === undefined || !detail) {
      entries[id] = record;
      continue;
    }
    entries[id] = light;
    chunks[chunk]![id] = detail;
  }
  return { entries, chunks };
}

export function completeRecord<T extends object>(light: T, detail?: ChunkRecord): T {
  const rest: ChunkRecord = { ...(light as ChunkRecord) };
  delete rest._chunk;
  delete rest._present;
  return (detail ? { ...rest, ...detail } : rest) as T;
}
