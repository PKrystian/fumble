import { openImageDatabase, type ImageBackend } from './imageDatabase';

export const IMAGE_REF_PREFIX = 'fumble-image:';
export const KEPT_PREFIX = 'fumble.unreadable.';
export const IMAGE_MIN_LENGTH = 4096;
export const UNUSED_IMAGE_AGE = 24 * 60 * 60 * 1000;
const PREPARE_TIMEOUT = 3000;
const CHANNEL = 'fumble-images';
const DATA_URL = /"(data:image\/[\w.+-]+;base64,[A-Za-z0-9+/=]+)"/g;
const REF = /"fumble-image:([a-f0-9]{24})"/g;

const byId = new Map<string, { data: string; savedAt: number }>();
const byData = new Map<string, string>();
let backend: ImageBackend | null = null;
let channel: BroadcastChannel | null = null;

function remember(id: string, data: string, savedAt: number): void {
  byId.set(id, { data, savedAt });
  byData.set(data, id);
}

export function isImageRef(value: unknown): value is string {
  return typeof value === 'string' && /^fumble-image:[a-f0-9]{24}$/.test(value);
}

export function compactImages(text: string): string {
  if (!text.includes('"data:image/')) return text;
  return text.replace(DATA_URL, (match, data: string) => {
    const id = byData.get(data);
    return id ? `"${IMAGE_REF_PREFIX}${id}"` : match;
  });
}

export function expandImages(text: string): string {
  if (!text.includes(`"${IMAGE_REF_PREFIX}`)) return text;
  return text.replace(REF, (match, id: string) => {
    const image = byId.get(id);
    return image ? `"${image.data}"` : match;
  });
}

export function expandStored(raw: string | null): string | null {
  return raw === null ? null : expandImages(raw);
}

function inlineImages(text: string): string[] {
  if (!text.includes('"data:image/')) return [];
  return [
    ...new Set(
      [...text.matchAll(DATA_URL)]
        .map((match) => match[1]!)
        .filter((data) => data.length >= IMAGE_MIN_LENGTH && !byData.has(data)),
    ),
  ];
}

export function hasInlineImages(text: string): boolean {
  return inlineImages(text).length > 0;
}

async function imageId(data: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  return [...new Uint8Array(digest)]
    .slice(0, 12)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function storeImage(data: string): Promise<boolean> {
  if (data.length < IMAGE_MIN_LENGTH || !data.startsWith('data:image/')) return false;
  if (byData.has(data)) return true;
  if (!backend) return false;
  try {
    const id = await imageId(data);
    const savedAt = Date.now();
    await backend.put({ id, data, savedAt });
    remember(id, data, savedAt);
    channel?.postMessage({ id, data, savedAt });
    return true;
  } catch {
    return false;
  }
}

export async function storeImagesIn(text: string): Promise<void> {
  for (const data of inlineImages(text)) await storeImage(data);
}

export function saveWithImages(storage: Storage, key: string, text: string): void {
  const compact = compactImages(text);
  const pending = backend !== null && hasInlineImages(compact);
  try {
    storage.setItem(key, compact);
  } catch (error) {
    if (pending) void storeImagesIn(compact);
    throw error;
  }
  if (!pending) return;
  void storeImagesIn(compact).then(() => {
    try {
      if (storage.getItem(key) === compact) storage.setItem(key, compactImages(compact));
    } catch {
      // the next save stores the shorter text
    }
  });
}

function keysWith(storage: Storage, prefixes: string[]): string[] {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (key && prefixes.some((prefix) => key.startsWith(prefix))) keys.push(key);
  }
  return keys;
}

async function moveInlineImages(storage: Storage): Promise<void> {
  for (const key of keysWith(storage, ['fumble-'])) {
    const raw = storage.getItem(key)!;
    if (!raw.includes('"data:image/')) continue;
    await storeImagesIn(raw);
    const compact = compactImages(raw);
    if (compact === raw) continue;
    try {
      if (storage.getItem(key) === raw) storage.setItem(key, compact);
    } catch {
      // the next save stores the shorter text
    }
  }
}

export async function removeUnusedImages(
  storage: Storage,
  now = Date.now(),
): Promise<void> {
  if (!backend) return;
  const used = new Set<string>();
  for (const key of keysWith(storage, ['fumble-', KEPT_PREFIX])) {
    const raw = storage.getItem(key)!;
    for (const match of raw.matchAll(REF)) used.add(match[1]!);
    for (const match of raw.matchAll(DATA_URL)) {
      const id = byData.get(match[1]!);
      if (id) used.add(id);
    }
  }
  const unused = [...byId.entries()]
    .filter(([id, image]) => !used.has(id) && now - image.savedAt > UNUSED_IMAGE_AGE)
    .map(([id]) => id);
  if (unused.length === 0) return;
  try {
    await backend.remove(unused);
  } catch {
    return;
  }
  for (const id of unused) {
    byData.delete(byId.get(id)!.data);
    byId.delete(id);
  }
}

export async function prepareImages(
  storage: Storage,
  open: () => Promise<ImageBackend | null> = openImageDatabase,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), PREPARE_TIMEOUT);
  });
  try {
    const opened = await Promise.race([open(), late]);
    clearTimeout(timer);
    if (!opened) return;
    const images = await opened.readAll();
    for (const image of images) remember(image.id, image.data, image.savedAt);
    backend = opened;
  } catch {
    return;
  }
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (
      event: MessageEvent<{ id: string; data: string; savedAt: number }>,
    ) => remember(event.data.id, event.data.data, event.data.savedAt);
  }
  await moveInlineImages(storage);
  await removeUnusedImages(storage);
}

export function imageUsage(): { count: number; bytes: number } {
  let bytes = 0;
  for (const image of byId.values()) bytes += image.data.length;
  return { count: byId.size, bytes };
}

export function resetImages(): void {
  byId.clear();
  byData.clear();
  backend = null;
  channel?.close();
  channel = null;
}
