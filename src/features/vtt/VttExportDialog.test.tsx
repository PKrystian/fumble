import { fireEvent, render as baseRender, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { defaultDraft } from '@/features/monsters/model';
import { CharacterVttDialog, MonsterVttDialog, VttExportDialog } from './VttExportDialog';

const mocks = vi.hoisted(() => ({
  download: vi.fn(),
  spells: { index: new Map(), ready: false },
}));

vi.mock('@/features/storage/downloadFile', () => ({
  downloadTextFile: (...args: unknown[]) => mocks.download(...args),
}));

vi.mock('@/features/compendium/categories', () => ({
  getCategory: (id: string) => ({ id }),
}));

vi.mock('@/features/compendium/useCategoryItems', () => ({
  useCategoryItems: (category: { id: string }) => ({
    status: 'ready',
    items:
      category.id === 'classes'
        ? [{ id: 'wizard', name: 'Czarodziej', source: 'XPHB' }]
        : [],
  }),
}));

vi.mock('@/features/character/compendiumSync', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/character/compendiumSync')>();
  return { ...actual, useSpellIndex: () => mocks.spells };
});

function render(ui: ReactElement) {
  const result = baseRender(ui, { wrapper: MemoryRouter });
  return result;
}

function lastFile(): { text: string; name: string } {
  const [text, name] = mocks.download.mock.calls.at(-1) as [string, string];
  return { text, name };
}

describe('VttExportDialog', () => {
  beforeEach(() => {
    mocks.download.mockReset();
    mocks.spells = { index: new Map(), ready: false };
  });

  it('waits for spells, then downloads character files for both tabletops', () => {
    const character = {
      ...createCharacter('Ilya Brightwater'),
      className: 'wizard',
      spells: [
        { id: 's', name: 'Fire Bolt', level: 0, prepared: false, spellId: 'fire-bolt' },
        { id: 'm', name: 'Missing', level: 1, prepared: true, spellId: 'gone' },
        { id: 'c', name: 'Custom', level: 2, prepared: true },
      ],
      multiclass: [{ id: 'm1', className: 'homebrew-class', subclass: '', level: 1 }],
    };
    const onClose = vi.fn();
    const { rerender } = render(
      <CharacterVttDialog character={character} onClose={onClose} />,
    );
    expect(screen.getByRole('dialog', { name: /Ilya Brightwater/ })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Download for Foundry VTT' }),
    ).toBeDisabled();

    mocks.spells = {
      index: new Map([
        ['fire-bolt', { id: 'fire-bolt', school: 'Evocation', entries: ['Hurl fire.'] }],
      ]),
      ready: true,
    };
    rerender(<CharacterVttDialog character={{ ...character }} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Download for Foundry VTT' }));
    const foundry = lastFile();
    expect(foundry.name).toBe('ilya-brightwater-foundry.json');
    const actor = JSON.parse(foundry.text);
    expect(actor.items.find((item: { type: string }) => item.type === 'class').name).toBe(
      'Czarodziej',
    );
    expect(
      actor.items.find((item: { name: string }) => item.name === 'Fire Bolt').system,
    ).toMatchObject({
      school: 'evo',
      description: { value: '<p>Hurl fire.</p>' },
    });
    expect(screen.getByRole('status')).toHaveTextContent('Foundry VTT file downloaded.');

    fireEvent.click(screen.getByRole('button', { name: 'Download for Roll20' }));
    expect(lastFile().name).toBe('ilya-brightwater-roll20.json');
    expect(JSON.parse(lastFile().text).schema_version).toBe(2);
    expect(screen.getByRole('status')).toHaveTextContent('Roll20 file downloaded.');

    fireEvent.click(screen.getAllByRole('button', { name: 'Close' }).at(-1)!);
    expect(onClose).toHaveBeenCalled();
  });

  it('is ready at once for a character without compendium spells', () => {
    render(
      <CharacterVttDialog character={createCharacter('Bo')} onClose={() => undefined} />,
    );
    expect(screen.getByRole('button', { name: 'Download for Roll20' })).toBeEnabled();
  });

  it('downloads monster files and names an unnamed draft', () => {
    render(<MonsterVttDialog draft={defaultDraft()} onClose={() => undefined} />);
    expect(screen.getByRole('dialog', { name: /Unnamed monster/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Download for Foundry VTT' }));
    expect(lastFile().name).toBe('monster-foundry.json');
    expect(JSON.parse(lastFile().text).type).toBe('npc');
    fireEvent.click(screen.getByRole('button', { name: 'Download for Roll20' }));
    expect(JSON.parse(lastFile().text).character.attribs.length).toBeGreaterThan(0);
  });

  it('reports a failed download', () => {
    mocks.download.mockImplementation(() => {
      throw new Error('blocked');
    });
    render(
      <VttExportDialog
        name="X"
        kind="character"
        build={() => ({})}
        onClose={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Download for Roll20' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The file could not be downloaded.',
    );
  });
});
