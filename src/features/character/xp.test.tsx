import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import {
  XP_MAX,
  clampXp,
  createCharacter,
  levelForXp,
  xpForLevel,
  xpProgress,
  type Character,
} from './model';
import { SheetHarness } from './sheetTestHarness';
import { currentCharacter } from './sheetTestState';
import { SheetStatusBar } from './SheetStatusBar';
import { LevelUpReady } from './XpTracker';

const bar = () => within(screen.getByRole('region'));

function mount(changes: Partial<Character> = {}) {
  render(
    <SheetHarness
      initial={{ ...createCharacter('Mira'), ...changes }}
      component={SheetStatusBar}
    />,
  );
}

describe('experience points', () => {
  it('reads levels and progress from the 2024 table', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(4)).toBe(2700);
    expect(xpForLevel(0)).toBe(0);
    expect(xpForLevel(30)).toBe(355000);
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(-5)).toBe(1);
    expect(levelForXp(899)).toBe(2);
    expect(levelForXp(400000)).toBe(20);
    expect(xpProgress({ level: 3, xp: 3000 })).toEqual({
      xp: 3000,
      floor: 900,
      next: 2700,
      ready: true,
      reachedLevel: 4,
    });
    expect(xpProgress({ level: 20, xp: 1 })).toMatchObject({ next: null, ready: false });
    expect(clampXp(-3)).toBe(0);
    expect(clampXp(12.6)).toBe(13);
    expect(clampXp(XP_MAX + 5)).toBe(XP_MAX);
  });

  it('adds, subtracts, and sets experience from the status bar', () => {
    mount({ level: 2, xp: 300 });
    expect(
      bar().getByRole('progressbar', { name: 'Progress to level 3' }),
    ).toHaveAttribute('value', '0');
    fireEvent.click(
      bar().getByRole('button', { name: 'Experience points: 300 / 900. Change' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Experience points' });
    expect(within(dialog).getByRole('status')).toHaveTextContent(
      '300 XP. Level 3 at 900 XP.',
    );
    expect(within(dialog).getByText('Level 2 starts at 300 XP.')).toBeInTheDocument();
    const amount = within(dialog).getByLabelText('Amount');
    expect(within(dialog).getByRole('button', { name: 'Add' })).toBeDisabled();
    fireEvent.change(amount, { target: { value: '-4' } });
    expect(within(dialog).getByRole('button', { name: 'Add' })).toBeDisabled();
    fireEvent.change(amount, { target: { value: '250' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(currentCharacter().xp).toBe(550);
    expect(amount).toHaveValue(null);
    fireEvent.change(amount, { target: { value: '1000' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Subtract' }));
    expect(currentCharacter().xp).toBe(0);
    fireEvent.change(amount, { target: { value: '950' } });
    fireEvent.keyDown(amount, { key: 'Enter' });
    expect(currentCharacter().xp).toBe(950);
    fireEvent.keyDown(amount, { key: 'Enter' });
    fireEvent.change(amount, { target: { value: '120' } });
    fireEvent.keyDown(amount, { key: 'a' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Set as total' }));
    expect(currentCharacter().xp).toBe(120);
    expect(
      bar().getByRole('progressbar', { name: 'Progress to level 3' }),
    ).toHaveAttribute('value', '0');
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1)!);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the total alone at level 20 and hides experience for the DM', () => {
    mount({ level: 20, xp: 400000 });
    expect(screen.queryByRole('progressbar')).toBeNull();
    fireEvent.click(
      bar().getByRole('button', { name: 'Experience points: 400,000. Change' }),
    );
    expect(screen.getByRole('dialog')).toHaveTextContent(
      '400,000 XP. Highest level reached.',
    );
  });

  it('hides experience for the DM character', () => {
    mount({ role: 'dm' });
    expect(screen.queryByText('XP')).toBeNull();
  });

  it('offers a level up once enough experience is earned', () => {
    const onLevelUp = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <LevelUpReady
          character={{ ...createCharacter('A'), level: 1, xp: 100 }}
          onLevelUp={onLevelUp}
        />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    rerender(
      <MemoryRouter>
        <LevelUpReady
          character={{ ...createCharacter('A'), level: 1, xp: 1000 }}
          onLevelUp={onLevelUp}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Level up: 3 reached' }));
    expect(onLevelUp).toHaveBeenCalled();
  });
});
