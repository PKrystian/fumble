import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { modifier } from './effects';
import {
  createCharacter,
  EFFECT_LIMIT,
  type ActiveEffect,
  type Character,
} from './model';
import { SheetStatusBar } from './SheetStatusBar';

vi.mock('@/i18n/useT', () => ({
  useT: () => ({
    locale: 'en',
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key} ${Object.values(params).join(' ')}` : key,
  }),
}));

function effect(patch: Partial<ActiveEffect> = {}): ActiveEffect {
  return {
    id: 'e1',
    name: 'Mark',
    active: true,
    concentration: false,
    modifiers: [modifier('damage', { dice: '1d6' })],
    ...patch,
  };
}

let latest: Character;

function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  return (
    <MemoryRouter>
      <SheetStatusBar
        character={character}
        update={(patch) =>
          setCharacter((current) => {
            latest = { ...current, ...patch };
            return latest;
          })
        }
      />
    </MemoryRouter>
  );
}

function renderBar(patch: Partial<Character> = {}) {
  latest = { ...createCharacter('Ayla'), ...patch };
  render(<Harness initial={latest} />);
}

function openDialog() {
  fireEvent.click(screen.getAllByRole('button', { name: 'character.effects.open' })[0]!);
  return screen.getByRole('dialog', { name: 'character.effects.title' });
}

describe('effects on the sheet', () => {
  it('adds a ready-made effect and shows it in the status bar', () => {
    renderBar({ speed: { walk: 30, swim: 0, climb: 0, fly: 0 } });
    const dialog = openDialog();
    expect(within(dialog).getByText('character.effects.empty')).toBeVisible();
    fireEvent.change(within(dialog).getByLabelText('character.effects.preset'), {
      target: { value: 'longstrider' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'character.effects.addPreset' }),
    );
    expect(latest.effects).toHaveLength(1);
    expect(within(dialog).getByText('character.effects.targets.speed +10')).toBeVisible();
    expect(screen.getByText('character.sheet.speedValue 40')).toBeVisible();
    fireEvent.click(
      within(dialog).getAllByRole('button', { name: 'common.close' }).at(-1)!,
    );
    const chip = screen.getByRole('button', {
      name: 'character.effects.end character.effects.presets.longstrider',
    });
    fireEvent.click(chip);
    expect(latest.effects[0]!.active).toBe(false);
    expect(screen.getByText('character.sheet.speedValue 30')).toBeVisible();
  });

  it('starts concentration and warns when it is not held', () => {
    renderBar({ concentration: 'Other' });
    const dialog = openDialog();
    fireEvent.change(within(dialog).getByLabelText('character.effects.preset'), {
      target: { value: 'bless' },
    });
    const caster = within(dialog).getByRole('checkbox', {
      name: 'character.effects.castByOther',
    });
    expect(caster).toBeChecked();
    fireEvent.click(caster);
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'character.effects.addPreset' }),
    );
    expect(latest.concentration).toBe('character.effects.presets.bless');
    expect(within(dialog).getByText('character.effects.concentrationTag')).toBeVisible();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'character.sheet.effects.end character.effects.presets.bless',
      }),
    );
    expect(within(dialog).getByText('character.effects.suppressed')).toBeVisible();
    const toggle = within(within(dialog).getByRole('listitem')).getByRole('checkbox');
    fireEvent.click(toggle);
    expect(latest.effects[0]!.active).toBe(false);
    fireEvent.click(toggle);
    expect(latest.concentration).toBe('character.effects.presets.bless');
  });

  it('creates, edits, and removes a custom effect', () => {
    renderBar();
    const dialog = openDialog();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'character.effects.newEffect' }),
    );
    const editor = within(dialog).getByRole('form', {
      name: 'character.effects.newTitle',
    });
    expect(
      within(dialog).getByRole('button', { name: 'character.effects.newEffect' }),
    ).toBeDisabled();
    fireEvent.click(within(editor).getByRole('button', { name: 'common.save' }));
    expect(within(editor).getByRole('alert')).toHaveTextContent(
      'character.effects.invalid',
    );

    fireEvent.change(within(editor).getByLabelText('character.effects.name'), {
      target: { value: 'Totem' },
    });
    fireEvent.click(within(editor).getByLabelText('character.effects.concentration'));
    const first = within(editor).getByRole('group', {
      name: 'character.effects.modifierNumber 1',
    });
    fireEvent.change(within(first).getByLabelText('character.effects.scope'), {
      target: { value: 'str' },
    });
    fireEvent.change(within(first).getByLabelText('character.effects.bonus'), {
      target: { value: '2' },
    });
    fireEvent.change(within(first).getByLabelText('character.effects.dice'), {
      target: { value: '1d4' },
    });
    fireEvent.change(within(first).getByLabelText('character.effects.roll'), {
      target: { value: 'advantage' },
    });
    fireEvent.click(
      within(editor).getByRole('button', { name: 'character.effects.addModifier' }),
    );
    const second = within(editor).getByRole('group', {
      name: 'character.effects.modifierNumber 2',
    });
    fireEvent.change(within(second).getByLabelText('character.effects.target'), {
      target: { value: 'ac' },
    });
    expect(within(second).queryByLabelText('character.effects.scope')).toBeNull();
    expect(within(second).queryByLabelText('character.effects.dice')).toBeNull();
    expect(within(second).queryByLabelText('character.effects.roll')).toBeNull();
    fireEvent.change(within(second).getByLabelText('character.effects.bonus'), {
      target: { value: '' },
    });
    fireEvent.click(
      within(editor).getByRole('button', { name: 'character.effects.addModifier' }),
    );
    fireEvent.click(
      within(editor).getByRole('button', { name: 'character.effects.removeModifier 3' }),
    );
    fireEvent.click(within(editor).getByRole('button', { name: 'common.save' }));
    expect(latest.effects[0]).toMatchObject({
      name: 'Totem',
      concentration: true,
      modifiers: [
        { target: 'attack', scope: 'str', bonus: 2, dice: '1d4', roll: 'advantage' },
      ],
    });
    expect(latest.concentration).toBe('Totem');

    fireEvent.click(
      within(dialog).getByRole('button', { name: 'character.effects.edit Totem' }),
    );
    const edit = within(dialog).getByRole('form', {
      name: 'character.effects.editTitle',
    });
    fireEvent.change(within(edit).getByLabelText('character.effects.name'), {
      target: { value: 'Totem II' },
    });
    fireEvent.click(within(edit).getByRole('button', { name: 'common.save' }));
    expect(latest.effects).toHaveLength(1);
    expect(latest.effects[0]!.name).toBe('Totem II');

    fireEvent.click(
      within(dialog).getByRole('button', { name: 'character.effects.edit Totem II' }),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'common.cancel' }));
    expect(within(dialog).queryByRole('form')).toBeNull();

    fireEvent.click(
      within(dialog).getByRole('button', { name: 'character.effects.remove Totem II' }),
    );
    expect(latest.effects).toEqual([]);
  });

  it('stops adding at the limit', () => {
    renderBar({
      effects: Array.from({ length: EFFECT_LIMIT }, (_, index) =>
        effect({ id: `e${index}`, active: false }),
      ),
    });
    const dialog = openDialog();
    expect(
      within(dialog).getByText(`character.effects.limit ${EFFECT_LIMIT}`),
    ).toBeVisible();
    expect(
      within(dialog).getByRole('button', { name: 'character.effects.addPreset' }),
    ).toBeDisabled();
  });

  it('limits the number of changes in one effect', () => {
    renderBar({
      effects: [
        effect({
          modifiers: Array.from({ length: 10 }, () => modifier('ac', { bonus: 1 })),
        }),
      ],
    });
    const dialog = openDialog();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'character.effects.edit Mark' }),
    );
    expect(
      within(dialog).getByRole('button', { name: 'character.effects.addModifier' }),
    ).toBeDisabled();
  });
});
