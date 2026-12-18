import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CHUNKED_CATEGORIES,
  completeRecord,
  splitCategory,
  splitOverlay,
  type ChunkFile,
  type ChunkRecord,
} from './chunking';

function readGenerated<T>(path: string): T {
  return JSON.parse(
    readFileSync(join(process.cwd(), 'src/data/generated', path), 'utf8'),
  ) as T;
}

describe('compendium chunking', () => {
  it('moves detail fields into size-limited chunks and keeps list fields', () => {
    const split = splitCategory(
      [
        { id: 'a', name: 'A', entries: ['x'.repeat(40)] },
        { id: 'b', name: 'B', entries: ['y'.repeat(40)] },
        { id: 'c', name: 'C', level: 1 },
      ],
      ['entries'],
      60,
    );
    expect(split.items).toEqual([
      { id: 'a', name: 'A', _chunk: 0 },
      { id: 'b', name: 'B', _chunk: 1 },
      { id: 'c', name: 'C', level: 1 },
    ]);
    expect(split.chunks).toEqual([
      { a: { entries: ['x'.repeat(40)] } },
      { b: { entries: ['y'.repeat(40)] } },
    ]);
    expect(split.chunkOf.get('b')).toBe(1);
  });

  it('records which statblock sections exist and keeps light subclasses', () => {
    const split = splitCategory(
      [
        {
          id: 'dragon',
          name: 'Dragon',
          legendaryActions: [{ name: 'Tail' }],
          lairActions: [],
          spellcasting: [{ name: 'Innate' }],
        },
        {
          id: 'wizard',
          name: 'Wizard',
          subclasses: [
            { name: 'Evoker', source: 'XPHB', features: [{ name: 'Sculpt' }] },
            'odd',
          ],
        },
      ],
      [...CHUNKED_CATEGORIES.bestiary!, 'subclasses'],
    );
    expect(split.items[0]).toEqual({
      id: 'dragon',
      name: 'Dragon',
      _chunk: 0,
      _present: ['legendaryActions', 'spellcasting'],
    });
    expect(split.items[1]).toEqual({
      id: 'wizard',
      name: 'Wizard',
      subclasses: [{ name: 'Evoker', source: 'XPHB' }, 'odd'],
      _chunk: 0,
    });
  });

  it('splits overlays along the chunks of their base category', () => {
    const base = splitCategory(
      [
        { id: 'a', name: 'A', entries: ['a'] },
        { id: 'b', name: 'B', level: 1 },
      ],
      ['entries'],
    );
    const overlay = splitOverlay(
      {
        a: { name: 'Ała', entries: ['ą'] },
        b: { name: 'Be', entries: ['bę'] },
        c: { name: 'Ce' },
        d: { entries: ['dę'] },
      },
      ['entries'],
      base,
    );
    expect(overlay.entries).toEqual({
      a: { name: 'Ała' },
      b: { name: 'Be', entries: ['bę'] },
      c: { name: 'Ce' },
      d: { entries: ['dę'] },
    });
    expect(overlay.chunks).toEqual([{ a: { entries: ['ą'] } }]);
  });

  it('makes no chunks for a category without details', () => {
    expect(splitCategory([{ id: 'a', name: 'A' }], ['entries'])).toMatchObject({
      items: [{ id: 'a', name: 'A' }],
      chunks: [],
    });
  });

  it('completes a record without chunk markers', () => {
    expect(
      completeRecord({ id: 'a', _chunk: 0, _present: ['x'] }, { entries: [] }),
    ).toEqual({ id: 'a', entries: [] });
    expect(completeRecord({ id: 'b', _chunk: 2 })).toEqual({ id: 'b' });
  });

  it('rebuilds every chunked category and overlay exactly', () => {
    for (const [categoryId, fields] of Object.entries(CHUNKED_CATEGORIES)) {
      const items = readGenerated<{ items: ChunkRecord[] }>(`${categoryId}.json`).items;
      const split = splitCategory(items, fields);
      const details: ChunkFile = Object.assign({}, ...split.chunks);
      expect(
        split.items.map((item) => completeRecord(item, details[String(item.id)])),
      ).toEqual(items);
      const overlayPath = join('pl', `${categoryId}.json`);
      if (!existsSync(join(process.cwd(), 'src/data/generated', overlayPath))) continue;
      const overlay = readGenerated<ChunkFile>(overlayPath);
      const parts = splitOverlay(overlay, fields, split);
      const overlayDetails: ChunkFile = Object.assign({}, ...parts.chunks);
      expect(
        Object.fromEntries(
          Object.entries(parts.entries).map(([id, entry]) => [
            id,
            completeRecord(entry, overlayDetails[id]),
          ]),
        ),
      ).toEqual(overlay);
    }
  });
});
