import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { generatedItems, polishItems } from '@/features/spellbook/testCatalog';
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

function mount(path = '/data') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <VttImportPanel />
    </MemoryRouter>,
  );
}

const json = () => screen.getByLabelText('Character data (JSON)');
const importButton = () => screen.getByRole('button', { name: 'Import character' });

beforeEach(() => {
  state.fail = false;
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
  }));
  useCharacterStore.setState({ characters: {}, order: [] });
});

afterEach(() => vi.unstubAllGlobals());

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

  it.each([
    ['/data', polishItems, 'pl'],
    ['/pl/data', generatedItems, 'en'],
    ['/pl/data', polishItems, 'pl'],
  ] as const)(
    'on %s reads a file made with the other language',
    async (path, items, code) => {
      mount(path);
      const name = (category: string, id: string) =>
        (items(category) as { id: string; name: string }[]).find(
          (entry) => entry.id === id,
        )!.name;
      const actor = characterToFoundry(hero, {
        names: {
          className: (id: string) => name('classes', id),
          species: name('species', 'elf-xphb'),
          background: '',
        },
        spells: new Map(),
      });
      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: JSON.stringify(actor) },
      });
      fireEvent.click(screen.getAllByRole('button')[0]!);
      await waitFor(() => expect(useCharacterStore.getState().order).toHaveLength(1));
      const [saved] = Object.values(useCharacterStore.getState().characters);
      expect(saved).toMatchObject({
        className: 'wizard',
        species: 'elf-xphb',
        contentLocale: code,
      });
    },
  );

  it('imports with its own language when the other one cannot be loaded', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 503 }));
    mount();
    fireEvent.change(json(), {
      target: { value: JSON.stringify(characterToFoundry(hero, context)) },
    });
    fireEvent.click(importButton());
    expect(await screen.findByText(/Imported Ash from Foundry VTT\./)).toBeVisible();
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
