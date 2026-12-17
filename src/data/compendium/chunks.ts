import manifest from 'virtual:compendium-chunks';
import { completeRecord, type ChunkFile, type ChunkRecord } from './chunking';
import type { CategoryOverlay } from './localize';
import { loadJson, loadJsonList } from './json';

export interface ChunkFiles {
  index: string;
  chunks: string[];
}

export type ChunkManifest = Record<string, Record<string, ChunkFiles>>;

interface IndexFile<T> {
  items: T[];
}

interface OverlayIndexFile {
  entries: CategoryOverlay;
}

const files = manifest as ChunkManifest;
const cache = new Map<string, Promise<unknown>>();

function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const existing = cache.get(key);
  if (existing) return existing as Promise<T>;
  const promise = load();
  cache.set(key, promise);
  void promise.catch(() => {
    if (cache.get(key) === promise) cache.delete(key);
  });
  return promise;
}

function filesFor(categoryId: string, locale: string): ChunkFiles | undefined {
  return files[categoryId]?.[locale];
}

export function isChunked(categoryId: string): boolean {
  return Boolean(filesFor(categoryId, 'en'));
}

export function hasChunkedOverlay(categoryId: string, locale: string): boolean {
  return locale !== 'en' && Boolean(filesFor(categoryId, locale));
}

export function chunkOf(item: object): number | undefined {
  const chunk = (item as { _chunk?: unknown })._chunk;
  return typeof chunk === 'number' ? chunk : undefined;
}

export function isPartial(item: object): boolean {
  return chunkOf(item) !== undefined;
}

export function loadIndex<T extends object>(categoryId: string): Promise<T[]> {
  const url = filesFor(categoryId, 'en')!.index;
  return cached(
    `index/en/${categoryId}`,
    async () => (await loadJson<IndexFile<T>>(url)).items,
  );
}

export function loadOverlayIndex(
  categoryId: string,
  locale: string,
): Promise<CategoryOverlay | undefined> {
  const url = filesFor(categoryId, locale)?.index;
  if (locale === 'en' || !url) return Promise.resolve(undefined);
  return cached(
    `index/${locale}/${categoryId}`,
    async () => (await loadJson<OverlayIndexFile>(url)).entries,
  );
}

export function loadChunk(
  categoryId: string,
  locale: string,
  chunk: number,
): Promise<ChunkFile> {
  const url = filesFor(categoryId, locale)?.chunks[chunk];
  if (!url) return Promise.resolve({});
  return cached(`chunk/${locale}/${categoryId}/${chunk}`, () => loadJson<ChunkFile>(url));
}

function mergeChunks(chunks: ChunkFile[]): ChunkFile {
  return Object.assign({}, ...chunks) as ChunkFile;
}

export async function loadFullCategory<T extends object>(
  categoryId: string,
  offload = false,
): Promise<T[]> {
  const chunkUrls = filesFor(categoryId, 'en')!.chunks;
  const [items, chunks] = await Promise.all([
    loadIndex<T>(categoryId),
    cached(`all/en/${categoryId}`, () => loadJsonList<ChunkFile>(chunkUrls, offload)),
  ]);
  const details = mergeChunks(chunks);
  return items.map((item) => completeRecord(item, details[(item as { id: string }).id]));
}

export async function loadFullOverlay(
  categoryId: string,
  locale: string,
): Promise<CategoryOverlay | undefined> {
  if (!hasChunkedOverlay(categoryId, locale)) return undefined;
  const chunkUrls = filesFor(categoryId, locale)!.chunks;
  const [entries, chunks] = await Promise.all([
    loadOverlayIndex(categoryId, locale),
    cached(`all/${locale}/${categoryId}`, () => loadJsonList<ChunkFile>(chunkUrls)),
  ]);
  const details = mergeChunks(chunks);
  return Object.fromEntries(
    Object.entries(entries!).map(([id, entry]) => [
      id,
      completeRecord(entry, details[id]),
    ]),
  );
}

export async function loadDetails(
  categoryId: string,
  locale: string,
  chunk: number,
): Promise<{ base: ChunkFile; overlay: ChunkFile | undefined }> {
  const [base, overlay] = await Promise.all([
    loadChunk(categoryId, 'en', chunk),
    hasChunkedOverlay(categoryId, locale)
      ? loadChunk(categoryId, locale, chunk)
      : Promise.resolve(undefined),
  ]);
  return { base, overlay };
}

export function completeOverlay(
  entry: ChunkRecord | undefined,
  detail: ChunkRecord | undefined,
): ChunkRecord | undefined {
  if (!entry && !detail) return undefined;
  return completeRecord(entry ?? {}, detail);
}

export function clearChunkCache(): void {
  cache.clear();
}
