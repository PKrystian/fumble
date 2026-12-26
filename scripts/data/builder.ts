import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildBuilderData, type Lookup } from '../../src/data/transform/builder';
import { resolveCopies } from './copy';
import { readDataFile, readSourceCommit, resolveInputDir, SOURCE_REPO } from './shared';

const GENERATED = 'src/data/generated';

function generated(category: string): Lookup[] {
  const file = JSON.parse(readFileSync(join(GENERATED, `${category}.json`), 'utf8')) as {
    items: Lookup[];
  };
  return file.items.map(({ id, name, source }) => ({ id, name, source }));
}

export function writeBuilder(inputDir: string, sourceCommit: string): void {
  const classDir = join(inputDir, 'data', 'class');
  const classes = readdirSync(classDir)
    .filter((file) => file.startsWith('class-') && file.endsWith('.json'))
    .flatMap(
      (file) =>
        readDataFile<{ class?: Record<string, unknown>[] }>(inputDir, join('class', file))
          .class ?? [],
    );
  const data = buildBuilderData({
    classes,
    backgrounds: readDataFile<{ background: Record<string, unknown>[] }>(
      inputDir,
      'backgrounds.json',
    ).background,
    races: resolveCopies(
      readDataFile<{ race: Record<string, unknown>[] }>(inputDir, 'races.json').race,
    ),
    subraces:
      readDataFile<{ subrace?: Record<string, unknown>[] }>(inputDir, 'races.json')
        .subrace ?? [],
    featData: readDataFile<{ feat: Record<string, unknown>[] }>(inputDir, 'feats.json')
      .feat,
    optionData: readDataFile<{ optionalfeature: Record<string, unknown>[] }>(
      inputDir,
      'optionalfeatures.json',
    ).optionalfeature,
    options: generated('optionalfeatures'),
    items: generated('items'),
    feats: generated('feats'),
    spells: generated('spells'),
    generated: {
      classes: generated('classes'),
      backgrounds: generated('backgrounds'),
      species: generated('species'),
    },
  });
  writeFileSync(
    join(GENERATED, 'builder.json'),
    `${JSON.stringify({ meta: { category: 'builder', sourceRepo: SOURCE_REPO, sourceCommit, generatedAt: new Date().toISOString() }, ...data }, null, 2)}\n`,
  );
}

if (process.argv[1]?.endsWith('builder.ts')) {
  const inputDir = resolveInputDir(process.argv);
  const commitIndex = process.argv.indexOf('--source-commit');
  writeBuilder(
    inputDir,
    commitIndex === -1
      ? readSourceCommit(inputDir)
      : (process.argv[commitIndex + 1] ?? 'unknown'),
  );
}
