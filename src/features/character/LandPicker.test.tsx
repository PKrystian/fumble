import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { createCharacter } from './model';
import { SheetHarness } from './sheetTestHarness';
import { SpellsTab } from './SpellsTab';

const state = vi.hoisted(() => ({ classes: [] as unknown[] }));
vi.mock('./CompendiumPicker', () => ({ CompendiumPicker: () => null }));
vi.mock('./compendiumSync', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./compendiumSync')>()),
  useClassLists: () => ({
    english: state.classes,
    localized: state.classes,
    ready: true,
  }),
}));

beforeAll(() => {
  state.classes = (generatedItems('classes') as ClassEntry[]).filter((entry) =>
    entry.id.startsWith('druid'),
  );
});

const druid = (subclass: string, level = 3) => ({
  ...createCharacter('Ola'),
  className: 'druid',
  subclass,
  level,
});

describe('circle land', () => {
  it('lets a Circle of the Land druid pick a land', () => {
    render(
      <SheetHarness initial={druid('Circle of the Land|XPHB')} component={SpellsTab} />,
    );
    const select = screen.getByRole('combobox', { name: 'Circle land' });
    expect(
      [...select.querySelectorAll('option')].map((item) => item.textContent),
    ).toEqual(['Choose a land', 'Arid', 'Polar', 'Temperate', 'Tropical']);
    fireEvent.change(select, { target: { value: 'Polar Land' } });
    expect(select).toHaveValue('Polar Land');
    expect(screen.getByTestId('character-state')).toHaveTextContent(
      '"circleLand":"Polar Land"',
    );
  });

  it('stays hidden for other druids', () => {
    render(
      <SheetHarness initial={druid('Circle of the Moon|XPHB')} component={SpellsTab} />,
    );
    expect(screen.queryByRole('combobox', { name: 'Circle land' })).toBeNull();
  });
});
