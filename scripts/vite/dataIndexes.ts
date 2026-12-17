import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

const FUMBLE_INDEX_ID = 'virtual:fumble-homebrew-index';

interface FumbleRecord {
  id: string;
  category: string;
  campaigns: string[];
  alwaysVisible?: boolean;
}

export function fumbleHomebrewIndex(root: string): FumbleRecord[] {
  const directory = resolve(root, 'src/data/fumble-homebrew');
  return readdirSync(directory)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .flatMap((file) => {
      const data = JSON.parse(readFileSync(join(directory, file), 'utf8')) as {
        items: FumbleRecord[];
      };
      return data.items.map(({ id, category, campaigns, alwaysVisible }) => ({
        id,
        category,
        campaigns,
        ...(alwaysVisible === undefined ? {} : { alwaysVisible }),
      }));
    });
}

export function dataIndexes(): Plugin {
  let root = process.cwd();
  return {
    name: 'fumble-data-indexes',
    configResolved(config) {
      root = config.root;
    },
    resolveId(id) {
      return id === FUMBLE_INDEX_ID ? `\0${id}` : null;
    },
    load(id) {
      if (id === `\0${FUMBLE_INDEX_ID}`) {
        const directory = resolve(root, 'src/data/fumble-homebrew');
        for (const file of readdirSync(directory))
          if (file.endsWith('.json')) this.addWatchFile(join(directory, file));
        return `export default ${JSON.stringify(fumbleHomebrewIndex(root))};`;
      }
      return null;
    },
  };
}
