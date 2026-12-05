import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SAMPLE from '@/features/character/__fixtures__/ddbCharacter.json';
import { useCharacterStore } from '@/features/character/store';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { DdbImportPanel } from './DdbImportPanel';

const state = vi.hoisted(() => ({ fail: false }));
vi.mock('@/features/compendium/categories', () => ({
  getCategory: (id: string) => ({
    load: async () => {
      if (state.fail) throw new Error('offline');
      return generatedItems(id);
    },
  }),
}));

function mount() {
  render(
    <MemoryRouter>
      <DdbImportPanel />
    </MemoryRouter>,
  );
}

const json = () => screen.getByLabelText('Character data (JSON)');
const importButton = () => screen.getByRole('button', { name: 'Import character' });

beforeEach(() => {
  state.fail = false;
  useCharacterStore.setState({ characters: {}, order: [] });
});

describe('D&D Beyond import panel', () => {
  it('links to the character data and imports pasted JSON', async () => {
    mount();
    expect(importButton()).toBeDisabled();
    const url = screen.getByLabelText('Character link (optional)');
    fireEvent.change(url, { target: { value: 'https://example.com/x' } });
    expect(
      screen.getByText(/does not look like a D&D Beyond character link/),
    ).toBeVisible();
    fireEvent.change(url, {
      target: { value: 'https://www.dndbeyond.com/characters/42' },
    });
    expect(screen.getByRole('link', { name: 'Open the character data' })).toHaveAttribute(
      'href',
      'https://character-service.dndbeyond.com/character/v5/character/42',
    );
    fireEvent.change(json(), { target: { value: '{"nope":1}' } });
    fireEvent.click(importButton());
    expect(screen.getByRole('alert')).toHaveTextContent('This is not D&D Beyond');
    fireEvent.change(json(), { target: { value: JSON.stringify(SAMPLE) } });
    fireEvent.click(importButton());
    expect(screen.getByText('Importing the character...')).toBeVisible();
    expect(await screen.findByText(/Imported Thalia Brightwood\./)).toBeVisible();
    const id = useCharacterStore.getState().order[0]!;
    expect(screen.getByRole('link', { name: 'Open the sheet' })).toHaveAttribute(
      'href',
      `/character/${id}/`,
    );
    expect(json()).toHaveValue('');
  });

  it('reads a file, rejects huge data, and reports a failed load', async () => {
    mount();
    fireEvent.change(json(), { target: { value: 'x'.repeat(5 * 1024 * 1024 + 1) } });
    fireEvent.click(importButton());
    expect(screen.getByRole('alert')).toHaveTextContent('The data is too large.');
    const input = screen.getByLabelText('Choose a file', { selector: 'input' });
    const click = vi.spyOn(input, 'click');
    fireEvent.click(screen.getByRole('button', { name: 'Choose a file' }));
    expect(click).toHaveBeenCalled();
    const sample = {
      ...SAMPLE.data,
      name: '',
      classes: [{ level: 1, definition: { name: 'Psion' } }],
    };
    const file = new File([JSON.stringify(sample)], 'hero.json', {
      type: 'application/json',
    });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByText('Imported Unnamed.')).toBeVisible();
    expect(screen.getByText(/The class was not found in the Compendium/)).toBeVisible();
    expect(screen.queryByText(/notes:/)).toBeNull();
    fireEvent.change(input, { target: { files: [] } });
    state.fail = true;
    fireEvent.change(json(), { target: { value: JSON.stringify(SAMPLE) } });
    fireEvent.click(importButton());
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('could not be loaded'),
    );
    await act(async () => {});
  });
});
