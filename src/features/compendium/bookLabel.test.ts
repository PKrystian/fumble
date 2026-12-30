import { describe, expect, it } from 'vitest';
import { bookLabel } from './bookLabel';
import { markupToPlainText } from './plainText';

describe('book reference labels', () => {
  it('shows the translated part of a reference', () => {
    expect(bookLabel('rozdział 1|XDMG|1|Chapter 1', 'pl')).toBe('rozdział 1');
    expect(bookLabel('Chapter 1|XDMG|1|Rozdział 1', 'pl')).toBe('Rozdział 1');
    expect(bookLabel('Feywild|DMG|2|Feywilda', 'pl')).toBe('Feywild');
    expect(bookLabel('Death House|CoS|0', 'pl')).toBe('Death House');
  });

  it('keeps the English display text', () => {
    expect(bookLabel('Curse of Strahd|CoS|0|Death House', 'en')).toBe('Curse of Strahd');
    expect(bookLabel('Curse of Strahd|CoS', 'en')).toBe('Curse of Strahd');
  });

  it('uses the same label in plain text', () => {
    expect(markupToPlainText('Zobacz {@book rozdział 3|XPHB|3|Chapter 3}.', 'pl')).toBe(
      'Zobacz rozdział 3.',
    );
    expect(markupToPlainText('See {@book chapter 3|XPHB|3|Equipment}.', 'en')).toBe(
      'See chapter 3.',
    );
  });
});
