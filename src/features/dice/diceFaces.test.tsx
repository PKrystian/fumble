import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DICE_ANIMATION_KEY, useDiceAnimationStore } from './animationStore';
import { DiceAnimation } from './DiceAnimation';
import { DiceSettings } from './DiceSettings';
import { DICE_SHOWN, TUMBLE_MS, VISIBLE_MS, animatedDice } from './diceFaces';
import type { RollOutcome } from './engine';
import { useRollStore } from './rollStore';

function outcome(groups: RollOutcome['groups'], total = 0): RollOutcome {
  return { expression: '1d20', mode: 'normal', groups, modifier: 0, total };
}

function motion(reduce: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: reduce && query.includes('reduce'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function push(result: RollOutcome, id: string) {
  act(() => useRollStore.setState({ log: [{ id, outcome: result }] }));
}

const overlay = () => screen.queryByTestId('dice-animation');

describe('dice animation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    motion(false);
    useRollStore.setState({ log: [{ id: 'old', outcome: outcome([]) }] });
    useDiceAnimationStore.setState({ enabled: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('lists dice, marks dropped ones, and caps how many are drawn', () => {
    expect(
      animatedDice(
        outcome([
          { sides: 20, rolls: [3, 17], kept: [17], keptIndices: [1] },
          { sides: 6, rolls: [4], kept: [4] },
        ]),
      ),
    ).toEqual({
      dice: [
        { sides: 20, value: 3, kept: false },
        { sides: 20, value: 17, kept: true },
        { sides: 6, value: 4, kept: true },
      ],
      hidden: 0,
    });
    const many = animatedDice(
      outcome([{ sides: 6, rolls: Array(DICE_SHOWN + 3).fill(1), kept: [] }]),
    );
    expect(many.dice).toHaveLength(DICE_SHOWN);
    expect(many.hidden).toBe(3);
  });

  it('tumbles new rolls, settles on the result, then disappears', () => {
    render(<DiceAnimation />);
    expect(overlay()).toBeNull();
    push(
      outcome(
        [
          { sides: 20, rolls: [20, 1], kept: [20], keptIndices: [0] },
          { sides: 20, rolls: [1, 7], kept: [1, 7] },
          { sides: 4, rolls: [3], kept: [3] },
          { sides: 6, rolls: [5], kept: [5] },
          { sides: 8, rolls: [2], kept: [2] },
          { sides: 10, rolls: [7], kept: [7] },
          { sides: 12, rolls: [9], kept: [9] },
          { sides: 100, rolls: [42], kept: [42] },
          { sides: 6, rolls: Array(8).fill(1), kept: [] },
        ],
        1234,
      ),
      'new',
    );
    expect(overlay()).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByText('1234')).toBeNull();
    act(() => vi.advanceTimersByTime(TUMBLE_MS));
    expect(screen.getByText('1234')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('+6')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(VISIBLE_MS));
    expect(overlay()).toBeNull();
  });

  it('stays still when off, with reduced motion, or for rolls without dice', () => {
    render(<DiceAnimation />);
    useDiceAnimationStore.setState({ enabled: false });
    push(outcome([{ sides: 6, rolls: [2], kept: [2] }]), 'a');
    expect(overlay()).toBeNull();
    useDiceAnimationStore.setState({ enabled: true });
    push(outcome([]), 'b');
    expect(overlay()).toBeNull();
    motion(true);
    push(outcome([{ sides: 6, rolls: [2], kept: [2] }]), 'c');
    expect(overlay()).toBeNull();
    act(() => useRollStore.setState({ log: [] }));
    expect(overlay()).toBeNull();
  });

  it('turns on from settings and previews the animation', () => {
    useDiceAnimationStore.setState({ enabled: false });
    render(
      <MemoryRouter>
        <DiceSettings />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Animate dice rolls' }));
    expect(useDiceAnimationStore.getState().enabled).toBe(true);
    const preview = screen.getByRole('button', { name: 'Try the animation' });
    fireEvent.click(preview);
    expect(preview).toBeDisabled();
    expect(overlay()).not.toBeNull();
    act(() => vi.advanceTimersByTime(VISIBLE_MS));
    expect(overlay()).toBeNull();
    expect(preview).toBeEnabled();
  });

  it('explains reduced motion in settings', () => {
    motion(true);
    render(
      <MemoryRouter>
        <DiceSettings />
      </MemoryRouter>,
    );
    expect(screen.getByText(/reduced motion/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try the animation' })).toBeNull();
  });

  it('reads the stored choice and ignores bad data', async () => {
    useDiceAnimationStore.setState({ enabled: false });
    localStorage.setItem(
      DICE_ANIMATION_KEY,
      JSON.stringify({ version: 1, state: { enabled: true } }),
    );
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: DICE_ANIMATION_KEY }));
    });
    expect(useDiceAnimationStore.getState().enabled).toBe(true);
    useDiceAnimationStore.setState({ enabled: false });
    localStorage.setItem(
      DICE_ANIMATION_KEY,
      JSON.stringify({ version: 1, state: { enabled: 'yes' } }),
    );
    await act(async () => useDiceAnimationStore.persist.rehydrate());
    expect(useDiceAnimationStore.getState().enabled).toBe(false);
    localStorage.removeItem(DICE_ANIMATION_KEY);
  });
});
