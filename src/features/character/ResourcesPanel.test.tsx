import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createCharacter, type Character } from './model';
import { ResourcesPanel } from './ResourcesPanel';
import { SheetHarness } from './sheetTestHarness';
import { currentCharacter } from './sheetTestState';

function mount(changes: Partial<Character> = {}) {
  render(
    <SheetHarness
      initial={{ ...createCharacter('Mira'), ...changes }}
      component={ResourcesPanel}
    />,
  );
}

describe('ResourcesPanel', () => {
  it('adds and edits limited uses', () => {
    mount();
    expect(screen.getByText(/Track features with limited uses/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add limited use' }));
    expect(currentCharacter().resources).toEqual([
      expect.objectContaining({ name: '', max: 1, used: 0, reset: 'long' }),
    ]);
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Rage' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Uses' }), {
      target: { value: '3' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Recharges on' }), {
      target: { value: 'short' },
    });
    expect(currentCharacter().resources[0]).toMatchObject({
      name: 'Rage',
      max: 3,
      reset: 'short',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('Short rest')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Rage: use 2 of 3' }));
    expect(currentCharacter().resources[0]!.used).toBe(2);
    expect(screen.getByText('1 of 3 left')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Rage: use 2 of 3' }));
    expect(currentCharacter().resources[0]!.used).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Uses' }), {
      target: { value: '1' },
    });
    expect(currentCharacter().resources[0]).toMatchObject({ max: 1, used: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Rage' }));
    expect(currentCharacter().resources).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(currentCharacter().resources).toHaveLength(1);
  });

  it('counts large pools with buttons', () => {
    mount({
      resources: [
        { id: 'a', name: '', max: 25, used: 0, reset: 'none' },
        { id: 'b', name: 'Lay on Hands', max: 12, used: 30, reset: 'long' },
      ],
    });
    expect(screen.getByText('Manual')).toBeInTheDocument();
    const spend = screen.getByRole('button', { name: 'Spend one use of Unnamed entry' });
    const regain = screen.getByRole('button', {
      name: 'Regain one use of Unnamed entry',
    });
    expect(regain).toBeDisabled();
    fireEvent.click(spend);
    expect(currentCharacter().resources[0]!.used).toBe(1);
    fireEvent.click(regain);
    expect(currentCharacter().resources[0]!.used).toBe(0);
    expect(screen.getByText('0 of 12 left')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Spend one use of Lay on Hands' }),
    ).toBeDisabled();
  });

  it('fills uses from class features on request', () => {
    const rage = { key: 'rage', name: 'Rage', max: 3, reset: 'long' } as const;
    render(
      <SheetHarness
        initial={createCharacter('Mira')}
        component={(props) => <ResourcesPanel {...props} computed={[rage]} />}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Update from class features' }));
    expect(currentCharacter().resources).toEqual([
      expect.objectContaining({ ...rage, used: 0 }),
    ]);
    expect(
      screen.queryByRole('button', { name: 'Update from class features' }),
    ).toBeNull();
  });
});
