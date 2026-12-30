import { describe, expect, it } from 'vitest';
import { keepCommittedText, plainTypography } from '../../../scripts/data/stable';

describe('stable data build', () => {
  it('writes plain punctuation', () => {
    expect(plainTypography('\u201cA\u201d \u2013 it\u2019s 3 \u00d7 4\u2026')).toBe(
      '"A" - it\'s 3 x 4...',
    );
  });

  it('keeps the committed spelling of unchanged texts', () => {
    const committed = [
      { id: 'a', name: 'A', entries: ['Area 3 \u00d7 4', { items: ["It's fine"] }] },
    ];
    const built = [
      {
        id: 'a',
        name: 'A',
        level: 3,
        entries: [
          'Area 3 \u00d7 4',
          { items: ['It\u2019s fine', 'New\u2014text \u2026', null] },
        ],
      },
      { id: 'b', name: 'B\u2019s' },
    ];
    expect(keepCommittedText('items', built, committed)).toEqual([
      {
        id: 'a',
        name: 'A',
        level: 3,
        entries: ['Area 3 \u00d7 4', { items: ["It's fine", 'New - text ...', null] }],
      },
      { id: 'b', name: "B's" },
    ]);
  });

  it('corrects known mistakes of the source', () => {
    expect(
      keepCommittedText(
        'recipes',
        [{ id: 'underdark-forage-board', text: 'Heat to 42\u00b0F.' }],
        [],
      ),
    ).toEqual([{ id: 'underdark-forage-board', text: 'Heat to 425\u00b0F.' }]);
  });
});
