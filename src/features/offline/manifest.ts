export const OFFLINE_GROUPS = ['app', 'compendium', 'books', 'wiki'] as const;
export type OfflineGroup = (typeof OFFLINE_GROUPS)[number];

export interface OfflineFile {
  path: string;
  size: number;
  group: OfflineGroup;
  rev?: string;
}

export interface OfflineManifest {
  version: string;
  shell: string[];
  files: OfflineFile[];
}

export const MANIFEST_FILE = 'offline-manifest.json';
export const FILES_CACHE = 'fumble-offline-files';
export const PAGES_CACHE = 'fumble-offline-pages';
export const STATE_CACHE = 'fumble-offline-state';
export const ACTIVE_MANIFEST = '__offline/active-manifest';
export const PENDING_MANIFEST = '__offline/pending-manifest';

const HASHED = /^assets\/.+-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/;
const EXCLUDED = [
  /^assets\/(?:ort-|transformers)/,
  /\.html$/,
  /^(?:sitemap.*\.xml|robots\.txt|llms.*\.txt|security\.txt|CNAME|og\.(?:png|svg))$/,
  /^\.well-known\//,
  /^offline-manifest\.json$/,
  /^sw\.js$/,
];

const TOOL_DATA =
  /^assets\/(?:compendium-(?:backgrounds|classes|feats|items|rules|species|spells)-|(?:actions|bastion|builder|conditions|decks|facilities|item-properties|languages|life|lifegen|loot|masteries|names|optionalfeatures|senses|skills|sources)-).+\.json$/;

export function classifyFile(path: string): OfflineGroup | null {
  if (EXCLUDED.some((pattern) => pattern.test(path))) return null;
  if (path.startsWith('data/')) return 'books';
  if (path.startsWith('wiki-assets/') || path.startsWith('campaign-maps/')) return 'wiki';
  if (TOOL_DATA.test(path)) return 'app';
  if (/^assets\/.+\.json$/.test(path) || /^bestiary-references-[a-z]+\.json$/.test(path))
    return 'compendium';
  return 'app';
}

export function needsRevision(path: string): boolean {
  return !HASHED.test(path);
}

export function cacheKey(scope: string, file: Pick<OfflineFile, 'path' | 'rev'>): string {
  return file.rev ? `${scope}${file.path}?__rev=${file.rev}` : `${scope}${file.path}`;
}

export function readManifest(value: unknown): OfflineManifest | null {
  if (typeof value !== 'object' || value === null) return null;
  const { version, shell, files } = value as Record<string, unknown>;
  if (
    typeof version !== 'string' ||
    !Array.isArray(shell) ||
    !shell.every((path) => typeof path === 'string') ||
    !Array.isArray(files)
  )
    return null;
  const valid = files.every((file) => {
    if (typeof file !== 'object' || file === null) return false;
    const { path, size, group, rev } = file as Record<string, unknown>;
    return (
      typeof path === 'string' &&
      typeof size === 'number' &&
      OFFLINE_GROUPS.includes(group as OfflineGroup) &&
      (rev === undefined || typeof rev === 'string')
    );
  });
  return valid ? (value as OfflineManifest) : null;
}
