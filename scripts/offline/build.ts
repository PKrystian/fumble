import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import {
  MANIFEST_FILE,
  classifyFile,
  needsRevision,
  type OfflineFile,
  type OfflineManifest,
} from '../../src/features/offline/manifest';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const DIST = join(ROOT, 'dist');
const SHELLS = ['index.html', 'pl/index.html'];

function walk(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? walk(path) : entry.isFile() ? [path] : [];
  });
}

function revision(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 12);
}

function entry(path: string, group: OfflineFile['group']): OfflineFile {
  const file = join(DIST, path);
  return {
    path,
    size: statSync(file).size,
    group,
    ...(needsRevision(path) ? { rev: revision(file) } : {}),
  };
}

if (!existsSync(join(DIST, 'index.html'))) throw new Error(`Missing build in ${DIST}`);

const files: OfflineFile[] = [];
for (const absolute of walk(DIST)) {
  const path = relative(DIST, absolute).split(sep).join('/');
  const group = classifyFile(path);
  if (group) files.push(entry(path, group));
}
const shells = SHELLS.filter((path) => existsSync(join(DIST, path)));
files.push(...shells.map((path) => entry(path, 'app')));
files.sort((a, b) => a.path.localeCompare(b.path));

const listed = new Set(files.map((file) => file.path));
const entryAssets = [
  ...readFileSync(join(DIST, 'index.html'), 'utf8').matchAll(
    /(?:src|href)="[^"]*?(assets\/[^"]+)"/g,
  ),
]
  .map((match) => match[1]!)
  .filter((path) => listed.has(path));
const manifest: OfflineManifest = {
  version: createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 16),
  shell: [...new Set([...shells, ...entryAssets])],
  files,
};
writeFileSync(join(DIST, MANIFEST_FILE), JSON.stringify(manifest));

await build({
  configFile: false,
  logLevel: 'warn',
  resolve: { alias: { '@': join(ROOT, 'src') } },
  build: {
    outDir: DIST,
    emptyOutDir: false,
    copyPublicDir: false,
    minify: true,
    lib: {
      entry: join(ROOT, 'src/features/offline/swEntry.ts'),
      formats: ['iife'],
      name: 'FumbleOfflineWorker',
      fileName: () => 'sw.js',
    },
  },
});

const worker = join(DIST, 'sw.js');
writeFileSync(
  worker,
  `// Fumble offline ${manifest.version}\n${readFileSync(worker, 'utf8')}`,
);

const total = files.reduce((sum, file) => sum + file.size, 0);
console.log(
  `Wrote ${MANIFEST_FILE} (${files.length} files, ${(total / 1e6).toFixed(1)} MB) and sw.js.`,
);
