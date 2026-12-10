import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { characterToFoundry } from '@/features/vtt/foundry';
import { characterToRoll20 } from '@/features/vtt/roll20';
import { VttImportPanel } from './VttImportPanel';

const state = vi.hoisted(() => ({ fail: false }));
vi.mock('@/features/compendium/categories', () => ({
  getCategory: (id: string) => ({
    load: async () => {
      if (state.fail) throw new Error('offline');
      return generatedItems(id);
    },
  }),
}));

const context = {
  names: { className: (value: string) => value, species: '', background: 'Nowhere' },
  spells: new Map(),
};
const hero = { ...createCharacter('Ash'), className: 'wizard', level: 2 };

function mount() {
  render(
    <MemoryRouter>
      <VttImportPanel />
    </MemoryRouter>,
  );
}

const json = () => screen.getByLabelText('Character data (JSON)');
const importButton = () => screen.getByRole('button', { name: 'Import character' });

beforeEach(() => {
  state.fail = false;
  useCharacterStore.setState({ characters: {}, order: [] });
});

describe('Foundry VTT and Roll20 import panel', () => {
  it('imports a pasted Foundry VTT actor and lists what was not found', async () => {
    mount();
    expect(importButton()).toBeDisabled();
    fireEvent.change(json(), { target: { value: '{"nope":1}' } });
    fireEvent.click(importButton());
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This is not a Foundry VTT actor or a Roll20 character.',
    );
    fireEvent.change(json(), {
      target: { value: JSON.stringify(characterToFoundry(hero, context)) },
    });
    fireEvent.click(importButton());
    expect(screen.getByText('Importing the character...')).toBeVisible();
    expect(await screen.findByText(/Imported Ash from Foundry VTT\./)).toBeVisible();
    const id = useCharacterStore.getState().order[0]!;
    expect(useCharacterStore.getState().characters[id]).toMatchObject({
      className: 'wizard',
      level: 2,
    });
    expect(screen.getByRole('link', { name: 'Open the sheet' })).toHaveAttribute(
      'href',
      `/character/${id}/`,
    );
    expect(
      screen.getByText(/The background was not found in the Compendium/),
    ).toBeVisible();
    expect(json()).toHaveValue('');
  });

  it('reads a Roll20 file, rejects huge data, and reports a failed load', async () => {
    mount();
    fireEvent.change(json(), { target: { value: 'x'.repeat(5 * 1024 * 1024 + 1) } });
    fireEvent.click(importButton());
    expect(screen.getByRole('alert')).toHaveTextContent('The data is too large.');
    const input = screen.getByLabelText('Choose a file', { selector: 'input' });
    const click = vi.spyOn(input, 'click');
    fireEvent.click(screen.getByRole('button', { name: 'Choose a file' }));
    expect(click).toHaveBeenCalled();
    const file = new File(['{"name":"","attribs":[]}'], 'hero.json', {
      type: 'application/json',
    });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByText(/Imported Unnamed from Roll20\./)).toBeVisible();
    fireEvent.change(input, { target: { files: [] } });
    state.fail = true;
    fireEvent.change(json(), {
      target: { value: JSON.stringify(characterToRoll20(hero, context)) },
    });
    fireEvent.click(importButton());
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'The Compendium could not be loaded.',
      ),
    );
  });
});
