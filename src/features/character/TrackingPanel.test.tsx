import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createCharacter, type Character } from './model';
import { SheetHarness } from './sheetTestHarness';
import { currentCharacter } from './sheetTestState';
import { TrackingPanel } from './TrackingPanel';

function mount(changes: Partial<Character> = {}) {
  const character = { ...createCharacter('Mira'), ...changes };
  character.spells = [
    { id: 'a', name: 'Bless', level: 1, prepared: true, concentration: true },
    { id: 'b', name: 'Shield', level: 1, prepared: true },
  ];
  render(<SheetHarness initial={character} component={TrackingPanel} />);
}

describe('TrackingPanel', () => {
  it('chooses a concentration spell or something else', () => {
    mount();
    const select = screen.getByRole('combobox', { name: 'Concentration' });
    expect(select).toHaveValue('');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Not concentrating',
      'Bless',
      'Something else',
    ]);
    fireEvent.change(select, { target: { value: 'Bless' } });
    expect(currentCharacter().concentration).toBe('Bless');
    expect(screen.queryByRole('textbox', { name: 'Concentrating on' })).toBeNull();
    fireEvent.change(select, { target: { value: '__other' } });
    expect(currentCharacter().concentration).toBe('');
    fireEvent.change(screen.getByRole('textbox', { name: 'Concentrating on' }), {
      target: { value: 'Staff of Charming' },
    });
    expect(currentCharacter().concentration).toBe('Staff of Charming');
    expect(select).toHaveValue('__other');
    fireEvent.change(select, { target: { value: '' } });
    expect(currentCharacter().concentration).toBe('');
    expect(screen.queryByRole('textbox', { name: 'Concentrating on' })).toBeNull();
  });

  it('shows a stored concentration that is not a spell as something else', () => {
    mount({ concentration: 'Hex from a ring' });
    expect(screen.getByRole('combobox', { name: 'Concentration' })).toHaveValue(
      '__other',
    );
    expect(screen.getByRole('textbox', { name: 'Concentrating on' })).toHaveValue(
      'Hex from a ring',
    );
  });

  it('toggles conditions and ends concentration when incapacitated', () => {
    mount({ concentration: 'Bless' });
    fireEvent.click(screen.getByRole('button', { name: 'Prone' }));
    expect(currentCharacter().conditionIds).toEqual(['prone']);
    expect(screen.getByRole('button', { name: 'Prone' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Stunned' }));
    expect(currentCharacter()).toMatchObject({
      conditionIds: ['prone', 'stunned'],
      concentration: '',
    });
    expect(
      screen.getByText(
        'Concentration on Bless ended because the character is incapacitated.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Prone' }));
    expect(currentCharacter().conditionIds).toEqual(['stunned']);
    expect(screen.queryByText(/ended because/)).toBeNull();
  });

  it('raises and lowers exhaustion with its effects', () => {
    mount({ exhaustion: 5 });
    const lower = screen.getByRole('button', { name: 'Lower exhaustion' });
    const raise = screen.getByRole('button', { name: 'Raise exhaustion' });
    expect(screen.getByText('Level 5 of 6')).toBeInTheDocument();
    expect(
      screen.getByText(
        'D20 Tests take a -10 penalty and speed drops by 25 ft (2024 rules). A long rest removes one level.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(raise);
    expect(currentCharacter().exhaustion).toBe(6);
    expect(screen.getByText('At level 6 the character dies.')).toBeInTheDocument();
    expect(raise).toBeDisabled();
    for (let index = 0; index < 6; index++) fireEvent.click(lower);
    expect(currentCharacter().exhaustion).toBe(0);
    expect(lower).toBeDisabled();
    expect(screen.queryByText(/D20 Tests/)).toBeNull();
  });
});
