import { describe, expect, it } from 'vitest';
import type { Entry } from '@/data/compendium/entry';
import {
  chapterForAnchor,
  requestedReaderChapter,
  resolveReaderTarget,
} from './readerNavigation';

const chapters: Entry[] = [
  'Preface',
  { type: 'section', name: 'Welcome', page: 4, entries: [] },
  {
    type: 'section',
    name: 'Rules',
    page: 10,
    entries: [{ type: 'entries', name: 'Combat', id: 'abc', entries: ['Text'] }],
  },
];

function content(markup: string) {
  const element = document.createElement('div');
  element.innerHTML = markup;
  return element;
}

describe('reader navigation', () => {
  it('finds page ranges, legacy names and stable IDs without a chapter path', () => {
    expect(chapterForAnchor(chapters, { name: null, page: 11 })).toBe(2);
    expect(chapterForAnchor(chapters, { name: 'combat', page: null })).toBe(2);
    expect(chapterForAnchor(chapters, { name: null, page: null, section: 'abc' })).toBe(
      2,
    );
    expect(chapterForAnchor(chapters, { name: 'missing', page: null })).toBe(0);
  });

  it('resolves an original heading in translated text and a standalone reference', () => {
    const root = content(
      '<div data-entry-id="abc"><h3>Walka</h3></div><ul><li data-entry-reference="fireball">Kula Ognia</li></ul>',
    );
    const heading = root.querySelector('h3');
    for (const anchor of [
      { name: null, page: null, section: 'abc' },
      { name: 'Combat', page: null },
      { name: 'Walka', page: null },
    ]) {
      expect(resolveReaderTarget(root, chapters[2], anchor)).toEqual({
        target: heading,
        section: 'abc',
      });
    }
    for (const name of ['Fireball', 'Kula Ognia']) {
      expect(resolveReaderTarget(root, chapters[2], { name, page: 14 })).toEqual({
        target: root.querySelector('li'),
        notice: 'reference',
      });
    }
  });

  it('explains approximate page and missing-section jumps', () => {
    const root = content(
      '<div data-page="10"><h2>Rules</h2></div><p data-page="14">Details</p>',
    );
    const details = root.querySelector('p');
    expect(
      resolveReaderTarget(root, chapters[2], { name: null, page: 14 }),
    ).toMatchObject({ target: details });
    expect(
      resolveReaderTarget(root, chapters[2], { name: 'Unknown', page: 14 }),
    ).toMatchObject({ target: details, notice: 'page' });
    expect(
      resolveReaderTarget(root, chapters[2], { name: null, page: 15 }),
    ).toMatchObject({ target: details, notice: 'page' });
    expect(resolveReaderTarget(root, chapters[2], { name: null, page: 2 })).toMatchObject(
      { target: root.querySelector('h2'), notice: 'chapter' },
    );
    const noHeading = content('<p>Text</p>');
    expect(
      resolveReaderTarget(noHeading, undefined, {
        name: null,
        page: null,
        section: 'abc',
      }),
    ).toEqual({ target: noHeading, notice: 'chapter' });
  });

  it('opens the chapter that really holds the linked heading, table, or creature', () => {
    const book: Entry[] = [
      { type: 'section', name: 'Intro', entries: ['See {@creature Hill Giant|MM}.'] },
      {
        type: 'section',
        name: 'Places',
        entries: [
          { type: 'entries', name: "D5. Speaker's Hut", entries: [] },
          { type: 'table', caption: 'Random Rumors', rows: [] },
          {
            type: 'gallery',
            images: [{ type: 'image', title: 'Map 1.1: The Swamp' }],
          },
          { type: 'item', name: 'Riddle', entry: { type: 'entries', name: 'Answer' } },
        ],
      },
      'Loose text',
    ];
    const find = (
      name: string | null,
      requested = 0,
      translated: (index: number) => Entry | undefined = () => undefined,
    ) => requestedReaderChapter(book, requested, { name, page: null }, translated);
    expect(find('D5. Speaker\u2019s Hut')).toBe(1);
    expect(find('Random Rumors')).toBe(1);
    expect(find('Map 1.1: The Swamp')).toBe(1);
    expect(find('Answer')).toBe(1);
    expect(find('Hill Giant', 1)).toBe(0);
    expect(find('Intro')).toBe(0);
    expect(find('Nowhere')).toBe(0);
    expect(find(null)).toBe(0);
    expect(find('Answer', 9)).toBe(9);
    expect(
      requestedReaderChapter(
        book,
        0,
        { name: 'Answer', page: null, section: 'x' },
        () => undefined,
      ),
    ).toBe(0);
    expect(
      find('Miejsca', 0, (index) =>
        index === 1 ? { type: 'section', name: 'Miejsca', entries: [] } : undefined,
      ),
    ).toBe(1);
  });

  it('jumps to tables, maps, insets, and mentions in both languages', () => {
    const chapter: Entry = {
      type: 'section',
      name: 'Places',
      entries: [
        { type: 'table', caption: 'Rumors', rows: [] },
        { type: 'table', caption: 'Treasure', rows: [] },
        { type: 'image', title: 'Map 1: Swamp' },
      ],
    };
    const root = content(
      '<p data-table-caption>Plotki</p><p data-table-caption>Skarby</p><figure><figcaption>Mapa 1: Bagno</figcaption></figure><p data-inset-title>Rada</p><a>Hill Giant</a>',
    );
    const jump = (name: string) =>
      resolveReaderTarget(root, chapter, { name, page: null }).target?.textContent;
    expect(jump('Treasure')).toBe('Skarby');
    expect(jump('Plotki')).toBe('Plotki');
    expect(jump('Map 1: Swamp')).toBe('Mapa 1: Bagno');
    expect(jump('Rada')).toBe('Rada');
    expect(jump('Hill Giant')).toBe('Hill Giant');
    root.querySelector('[data-table-caption]')!.remove();
    expect(
      resolveReaderTarget(root, chapter, { name: 'Treasure', page: null }).notice,
    ).toBe('chapter');
  });
});
