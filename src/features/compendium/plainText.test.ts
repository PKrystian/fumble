import { describe, expect, it } from 'vitest';
import type { Entry } from '@/data/compendium/entry';
import { entriesToPlainText, markupToPlainText } from './plainText';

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
});
