import { describe, expect, it } from 'vitest';
import type { Entry } from '@/data/compendium/entry';
import { entriesToPlainText, markupToPlainText, noteText } from './plainText';

describe('plain text from entries', () => {
  it('keeps labels in English and translates known terms in Polish', () => {
    const text = 'Gain {@variantrule Advantage|XPHB} within {@b 30 feet}.';
    expect(markupToPlainText(text)).toBe('Gain Advantage within 30 feet.');
    expect(markupToPlainText(text, 'pl')).toContain('Przewaga');
    expect(markupToPlainText('{@condition Prone|XPHB|powalony}', 'pl')).toBe('powalony');
    expect(markupToPlainText('{@skill Stealth|XPHB|Sneaking}')).toBe('Sneaking');
  });

  it('names difficulty classes and skips missing entries', () => {
    expect(markupToPlainText('Make a {@dc 15} save.')).toBe('Make a DC 15 save.');
    expect(markupToPlainText('Rzut obronny {@dc 15}.', 'pl')).toBe('Rzut obronny ST 15.');
    expect(entriesToPlainText([null, 'Text'] as unknown as Entry[])).toBe('Text');
  });

  it('keeps quote authors and hit or miss labels', () => {
    expect(
      entriesToPlainText([
        { type: 'quote', entries: ['Beware.'], by: '{@b Elminster}' },
      ] as unknown as Entry[]),
    ).toBe('Beware.\n\n- Elminster');
    expect(markupToPlainText('{@hom}The dagger returns.')).toBe(
      'Hit or Miss: The dagger returns.',
    );
    expect(markupToPlainText('{@hom}Sztylet wraca.', 'pl')).toBe(
      'Trafienie lub chybienie: Sztylet wraca.',
    );
  });

  it('walks nested entries, items, and single entries', () => {
    const entries = [
      'First',
      { type: 'entries', name: 'Second', entries: ['Inside'] },
      { type: 'list', items: ['One', { type: 'item', name: 'Two', entry: 'Three' }] },
      '',
    ] as Entry[];
    expect(entriesToPlainText(entries)).toBe(
      ['First', 'Second', 'Inside', 'One', 'Two', 'Three'].join('\n\n'),
    );
  });

  it('writes tables only for sheet notes', () => {
    const table = {
      type: 'table',
      caption: 'Creating Spell Slots',
      colLabels: ['Level', 'Cost'],
      rows: [
        [1, '2'],
        [
          { type: 'cell', roll: { min: 3, max: 4 } },
          { type: 'entries', entries: ['5', '6'] },
        ],
      ],
    };
    const wide = {
      type: 'table',
      colLabelRows: [
        ['', { type: 'cellHeader', width: 2, entry: 'Roll' }],
        ['', 'Low', 'High'],
      ],
      rows: [{ type: 'row', row: ['a', 'b', 'c'] }, { type: 'row' }],
    };
    const bare = { type: 'table', rows: [['x', 'y']] };
    const spells = {
      type: 'table',
      caption: 'Oath Spells',
      rows: [['3rd', '{@spell bless}, {@spell aid}']],
    };
    const single = { type: 'table', rows: [['only']] };
    const empty = { type: 'table' };
    const entries = [
      table,
      wide,
      bare,
      spells,
      single,
      empty,
      'End',
    ] as unknown as Entry[];
    expect(entriesToPlainText(entries)).toBe('End');
    expect(noteText(entries)).toBe(
      [
        'Creating Spell Slots\nLevel | Cost\n1: 2\n3-4: 5 6',
        ' | Low | High\na | b | c\n',
        'x: y',
        'only',
        'End',
      ].join('\n\n'),
    );
  });

  it('writes shared spells, durations and check bonuses', () => {
    expect(
      entriesToPlainText(
        [
          { type: 'spellcasting', name: 'Sabat', will: ['light'] },
          { type: 'special', condition: 'Do rana' },
          { type: 'quote', entries: ['Strzeż się.'], from: 'Westchnienia' },
        ] as unknown as Entry[],
        'pl',
      ),
    ).toBe('Sabat\n\nDo woli: light\n\nDo rana\n\nStrzeż się.\n\n- Westchnienia');
    expect(
      markupToPlainText(
        '{@skillCheck performance 7} {@savingThrow con 3} {@savingThrow con -1} {@ability int 12} {@ability con 12|+1} {@d20 +8} {@dice d12;d20} {@hitYourSpellAttack} {@hitYourSpellAttack Bonus}',
      ),
    ).toBe('+7 +3 -1 12 (+1) +1 +8 d12/d20 your spell attack modifier Bonus');
    expect(markupToPlainText('{@hitYourSpellAttack} do trafienia', 'pl')).toBe(
      'twój modyfikator ataku zaklęciem do trafienia',
    );
  });
});
