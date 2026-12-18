import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import {
  CHUNKED_CATEGORIES,
  splitCategory,
  splitOverlay,
  type ChunkRecord,
} from '../../src/data/compendium/chunking.ts';

const VIRTUAL_ID = 'virtual:compendium-chunks';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;
const DEV_PREFIX = '__compendium/';
const LOCALES = ['pl'];

interface ChunkFiles {
  index: string;
  chunks: string[];
}

export interface GeneratedChunks {
  files: Map<string, string>;
  sources: Set<string>;
  names: Record<string, Record<string, ChunkFiles>>;
  chunkOf: Record<string, Map<string, number>>;
}

function fileName(categoryId: string, locale: string, part: string, source: string) {
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 12);
  return `compendium-${categoryId}-${locale}-${part}-${hash}.json`;
}

export function generateCompendiumChunks(root: string): GeneratedChunks {
  const dataDir = resolve(root, 'src/data/generated');
  const files = new Map<string, string>();
  const sources = new Set<string>();
  const names: GeneratedChunks['names'] = {};
  const chunkOf: GeneratedChunks['chunkOf'] = {};
  const write = (categoryId: string, locale: string, part: string, value: unknown) => {
    const source = JSON.stringify(value);
    const name = fileName(categoryId, locale, part, source);
    files.set(name, source);
    return name;
  };
  for (const [categoryId, fields] of Object.entries(CHUNKED_CATEGORIES)) {
    const basePath = join(dataDir, `${categoryId}.json`);
    const baseSource = readFileSync(basePath, 'utf8');
    sources.add(baseSource);
    const split = splitCategory(
      (JSON.parse(baseSource) as { items: ChunkRecord[] }).items,
      fields,
    );
    chunkOf[categoryId] = split.chunkOf;
    names[categoryId] = {
      en: {
        index: write(categoryId, 'en', 'index', { items: split.items }),
        chunks: split.chunks.map((chunk, index) =>
          write(categoryId, 'en', String(index), chunk),
        ),
      },
    };
    for (const locale of LOCALES) {
      const overlayPath = join(dataDir, locale, `${categoryId}.json`);
      if (!existsSync(overlayPath)) continue;
      const overlaySource = readFileSync(overlayPath, 'utf8');
      sources.add(overlaySource);
      const overlay = splitOverlay(
        JSON.parse(overlaySource) as Record<string, ChunkRecord>,
        fields,
        split,
      );
      names[categoryId]![locale] = {
        index: write(categoryId, locale, 'index', { entries: overlay.entries }),
        chunks: overlay.chunks.map((chunk, index) =>
          write(categoryId, locale, String(index), chunk),
        ),
      };
    }
  }
  return { files, sources, names, chunkOf };
}

function manifestFor(generated: GeneratedChunks, prefix: string) {
  const url = (name: string) => `${prefix}${name}`;
  return Object.fromEntries(
    Object.entries(generated.names).map(([categoryId, locales]) => [
      categoryId,
      Object.fromEntries(
        Object.entries(locales).map(([locale, files]) => [
          locale,
          { index: url(files.index), chunks: files.chunks.map(url) },
        ]),
      ),
    ]),
  );
}

export function compendiumChunks({ enabled = true }: { enabled?: boolean } = {}): Plugin {
  let config: ResolvedConfig;
  let generated: GeneratedChunks | undefined;
  const current = () => (generated ??= generateCompendiumChunks(config.root));
  return {
    name: 'fumble-compendium-chunks',
    configResolved(resolved) {
      config = resolved;
    },
    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null;
    },
    load(id) {
      if (id !== RESOLVED_ID) return null;
      if (!enabled) return 'export default {};';
      const prefix =
        config.command === 'serve'
          ? `${config.base}${DEV_PREFIX}`
          : `${config.base}${config.build.assetsDir}/`;
      return `export default ${JSON.stringify(manifestFor(current(), prefix))};`;
    },
    configureServer(server) {
      if (!enabled) return;
      const dataDir = resolve(config.root, 'src/data/generated');
      server.watcher.on('change', (path) => {
        if (!resolve(path).startsWith(dataDir)) return;
        generated = undefined;
        const module = server.moduleGraph.getModuleById(RESOLVED_ID);
        if (module) server.moduleGraph.invalidateModule(module);
      });
      server.middlewares.use((request, response, next) => {
        const marker = `${config.base}${DEV_PREFIX}`;
        const path = request.url?.split('?')[0] ?? '';
        if (!path.startsWith(marker)) return next();
        const source = current().files.get(path.slice(marker.length));
        if (source === undefined) return next();
        response.setHeader('Content-Type', 'application/json');
        response.end(source);
      });
    },
    generateBundle(_, bundle) {
      if (!enabled) return;
      const { files, sources } = current();
      for (const [name, source] of files)
        this.emitFile({
          type: 'asset',
          fileName: `${config.build.assetsDir}/${name}`,
          source,
        });
      for (const [key, output] of Object.entries(bundle)) {
        if (output.type !== 'asset') continue;
        const source =
          typeof output.source === 'string'
            ? output.source
            : Buffer.from(output.source).toString('utf8');
        if (sources.has(source)) delete bundle[key];
      }
    },
  };
}
