import type { Character } from '@/features/character/model';
import { DEFAULT_LOCALE, type Locale } from '@/i18n/locales';

export const SHARE_VERSION = 1;
export const COMPACT_VERSION = 2;
export const SHARE_TEXT_LIMIT = 400_000;
export const LONG_LINK = 8000;

export const SHARE_KINDS = [
  'character',
  'spellbook',
  'plan',
  'encounter',
  'table',
  'shop',
  'dpr',
  'monster',
  'faction',
  'safety',
  'npc',
  'loot',
  'schedule',
  'campaign',
] as const;

export type ShareKind = (typeof SHARE_KINDS)[number];

export interface SharePayload {
  kind: ShareKind;
  data: unknown;
}

async function pipe(
  bytes: Uint8Array,
  transform: CompressionStream | DecompressionStream,
) {
  const stream = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(bytes as Uint8Array<ArrayBuffer>);
      controller.close();
    },
  }).pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function canCompress(): boolean {
  return (
    typeof CompressionStream === 'function' && typeof DecompressionStream === 'function'
  );
}

async function compactData(
  kind: ShareKind,
  data: unknown,
  locale: Locale,
): Promise<unknown> {
  try {
    if (kind === 'character') {
      const { packCharacter } = await import('./compactCharacter');
      return await packCharacter(data as Character);
    }
    const { packEntry } = await import('./compactEntry');
    return await packEntry(kind, data, locale);
  } catch {
    return null;
  }
}

export async function encodeShare(
  kind: ShareKind,
  data: unknown,
  locale: Locale = DEFAULT_LOCALE,
): Promise<string> {
  const compact = await compactData(kind, data, locale);
  const bytes = new TextEncoder().encode(JSON.stringify(compact ?? data));
  const packed = canCompress()
    ? `z${toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')))}`
    : `j${toBase64Url(bytes)}`;
  return `${compact ? COMPACT_VERSION : SHARE_VERSION}.${kind}.${packed}`;
}

export async function decodeShare(fragment: string): Promise<SharePayload | null> {
  const text = fragment.replace(/^#/, '');
  if (text.length > SHARE_TEXT_LIMIT) return null;
  const match = /^(\d+)\.([a-z]+)\.([zj])([A-Za-z0-9_-]+)$/.exec(text);
  if (!match) return null;
  const version = Number(match[1]);
  const kind = match[2] as ShareKind;
  const compact = version === COMPACT_VERSION;
  if (version !== SHARE_VERSION && !compact) return null;
  if (!SHARE_KINDS.includes(kind)) return null;
  let data: unknown;
  try {
    let bytes = fromBase64Url(match[4]!);
    if (match[3] === 'z') {
      if (!canCompress()) return null;
      bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    }
    if (bytes.length > SHARE_TEXT_LIMIT * 10) return null;
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (!compact) return { kind, data };
  const entry =
    kind === 'character'
      ? await (await import('./compactCharacter')).unpackCharacter(data)
      : await (await import('./compactEntry')).unpackEntry(kind, data);
  return entry ? { kind, data: entry } : null;
}
