import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RollResultDock } from './RollResultDock';
import { rollDamage, type DamageType } from './damage';
import { rollExpression, type RollOutcome } from './engine';
import { useRollStore } from './rollStore';
vi.mock('@/i18n/useT', () => ({
  useT: () => ({ locale: 'en', t: (key: string) => key }),
}));
function dock(path = '/character/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <RollResultDock />
    </MemoryRouter>,
  );
}
describe('result dock', () => {
  beforeEach(() => {
    useRollStore.setState({ log: [], dockOpen: false, error: null });
  });
  it('is hidden without a result and on both dice page locales', () => {
    const view = dock();
    expect(view.container).toBeEmptyDOMElement();
    view.unmount();
    useRollStore.getState().roll('1d6');
    for (const path of ['/dice/', '/pl/dice/']) {
      const result = dock(path);
      expect(result.container).toBeEmptyDOMElement();
      result.unmount();
    }
  });
  it('starts compact, expands, preserves the mode on reroll and closes', () => {
    useRollStore.getState().roll('1d20+5', 'advantage', 'Attack');
    dock();
    expect(screen.queryByText('dice.copyResult')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'dice.reroll' }));
    expect(useRollStore.getState().log[0]?.outcome.mode).toBe('advantage');
    fireEvent.click(screen.getByRole('button', { name: 'dice.expandResult' }));
    expect(screen.getByRole('button', { name: 'dice.copyResult' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'dice.modeDisadvantage' }));
    expect(useRollStore.getState().log[0]?.outcome.mode).toBe('disadvantage');
    fireEvent.click(screen.getByRole('button', { name: 'dice.modeAdvantage' }));
    expect(useRollStore.getState().log[0]?.outcome.mode).toBe('advantage');
    fireEvent.click(screen.getByRole('button', { name: 'dice.collapseResult' }));
    fireEvent.click(screen.getByRole('button', { name: 'dice.closeDiceResult' }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });
  describe('in the compact view', () => {
    const show = (outcome: RollOutcome) => {
      useRollStore.getState().pushOutcome(outcome);
      dock();
    };
    const faces = (sides: number, ...values: number[]) => {
      const next = values.map((value) => (value - 0.5) / sides);
      return () => next.shift()!;
    };

    it('adds up every die and the modifier', () => {
      show(rollExpression('3d4+2', 'normal', faces(4, 4, 3, 4))!);
      expect(screen.getByText('4 + 3 + 4 + 2 =', { exact: false })).toHaveTextContent(
        /^4 \+ 3 \+ 4 \+ 2 = 13$/,
      );
      expect(screen.queryByText('dice.droppedDice')).not.toBeInTheDocument();
    });

    it('shows only the total for a single die', () => {
      show(rollExpression('1d6', 'normal', faces(6, 5))!);
      expect(screen.getAllByText('5')).toHaveLength(1);
      expect(screen.queryByText(/=/)).not.toBeInTheDocument();
    });

    it('lists discarded dice', () => {
      show(rollExpression('1d20', 'advantage', faces(20, 7, 15))!);
      expect(screen.getByText(/dice\.modeAdvantage\. dice\.droppedDice/)).toBeVisible();
      expect(screen.queryByText(/=/)).not.toBeInTheDocument();
    });

    it('gives each kind of damage its own line', () => {
      const component = (id: string, expression: string, type: DamageType) => ({
        id,
        name: id,
        expression,
        type,
      });
      show(
        rollDamage(
          [component('a', '2d6+1', 'slashing'), component('b', '1d6', 'fire')],
          { fire: { resistance: true, vulnerability: false, immunity: false } },
          faces(6, 2, 5, 4),
        ),
      );
      expect(screen.getByText(/2 \+ 5 \+ 1 =/)).toHaveTextContent(
        '2 + 5 + 1 = 8 dice.damageTypes.slashing',
      );
      expect(screen.getByText('dice.damageTypes.fire')).toHaveTextContent(
        /^4 dice.damageTypes.fire$/,
      );
      expect(screen.getAllByText('dice.afterDefenses')).toHaveLength(1);
    });

    it('adds up older results saved without a calculation', () => {
      show({
        expression: '2d6 - 1d4 - 1',
        mode: 'normal',
        groups: [
          { sides: 6, rolls: [2, 5], kept: [2, 5] },
          { sides: 4, rolls: [3], kept: [-3] },
        ],
        modifier: -1,
        total: 3,
      });
      expect(screen.getByText(/2 \+ 5/)).toHaveTextContent(/^2 \+ 5 - 3 - 1 = 3$/);
      expect(screen.queryByText('dice.droppedDice')).not.toBeInTheDocument();
    });
  });
  it('expands a non-d20 result without offering d20 modes', () => {
    useRollStore.getState().roll('1d6');
    dock();
    fireEvent.click(screen.getByRole('button', { name: 'dice.expandResult' }));
    expect(
      screen.queryByRole('button', { name: 'dice.modeAdvantage' }),
    ).not.toBeInTheDocument();
  });
});
