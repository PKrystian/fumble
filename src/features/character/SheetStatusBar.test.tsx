import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createCharacter, type Character } from './model';
import { SheetHarness } from './sheetTestHarness';
import { currentCharacter } from './sheetTestState';
import { SheetStatusBar } from './SheetStatusBar';

function mount(changes: Partial<Character> = {}) {
  render(
    <SheetHarness
      initial={{ ...createCharacter('Mira'), ...changes }}
      component={SheetStatusBar}
    />,
  );
}

describe('SheetStatusBar effects', () => {
  it('hides the effects list when nothing is active', () => {
    mount();
    expect(screen.queryByRole('list', { name: 'Active effects' })).toBeNull();
  });

  it('lists concentration, conditions and exhaustion with links', () => {
    mount({ concentration: 'Bless', conditionIds: ['poisoned'], exhaustion: 2 });
    const list = screen.getByRole('list', { name: 'Active effects' });
    expect(
      within(list).getByRole('link', { name: 'Concentrating: Bless' }),
    ).toHaveAttribute('href', '/compendium/conditions/concentration/');
    expect(within(list).getByRole('link', { name: 'Poisoned' })).toHaveAttribute(
      'href',
      '/compendium/conditions/poisoned/',
    );
    expect(within(list).getByRole('link', { name: 'Exhaustion 2' })).toHaveAttribute(
      'href',
      '/compendium/conditions/exhaustion/',
    );
    fireEvent.click(screen.getByRole('button', { name: 'End concentration on Bless' }));
    expect(currentCharacter().concentration).toBe('');
    expect(screen.queryByRole('link', { name: /Concentrating/ })).toBeNull();
  });
});
