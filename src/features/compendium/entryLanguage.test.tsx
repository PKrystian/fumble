import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { EntryLanguage, ownTextLanguage, useEntryLocale } from './entryLanguage';

const item = (entries: unknown, _homebrew = true) => ({
  id: 'own',
  name: 'Own',
  source: 'HB',
  srd: false,
  _homebrew,
  entries,
});

function Shown() {
  return <output>{useEntryLocale()}</output>;
}

describe('language of an entry', () => {
  it('finds English text in own content', () => {
    expect(ownTextLanguage(item(['The target takes {@damage 2d6} fire damage.']))).toBe(
      'en',
    );
    expect(
      ownTextLanguage(
        item([
          { type: 'list', items: [{ type: 'item', entry: 'You can see the target.' }] },
          { type: 'table', rows: [['1', 'A creature of the dark']] },
        ]),
      ),
    ).toBe('en');
  });

  it('keeps the page language for Polish, unclear, and built-in text', () => {
    expect(ownTextLanguage(item(['Cel otrzymuje obrażenia od ognia.']))).toBeUndefined();
    expect(ownTextLanguage(item(['Rzut na the Weave.', 'Cel i ty.']))).toBeUndefined();
    expect(ownTextLanguage(item(['{@spell the and you}', 7, null]))).toBeUndefined();
    expect(ownTextLanguage(item(undefined))).toBeUndefined();
    expect(ownTextLanguage(item(['The target.'], false))).toBeUndefined();
  });

  it('prefers the language of the entry over the language of the page', () => {
    const { rerender } = render(<Shown />, {
      wrapper: ({ children }) => (
        <MemoryRouter initialEntries={['/pl/compendium']}>{children}</MemoryRouter>
      ),
    });
    expect(screen.getByRole('status')).toHaveTextContent('pl');
    rerender(
      <EntryLanguage.Provider value="en">
        <Shown />
      </EntryLanguage.Provider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('en');
  });
});
