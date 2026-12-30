import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AttacksSection } from './AttacksSection';
import { createCharacter, type Character } from './model';

vi.mock('@/features/compendium/useCategoryItems', () => ({
  useCategoryItems: (_: unknown, enabled: boolean) => ({
    items: enabled
      ? [{ id: 'wolf', actions: [{ name: 'Bite', entries: ['Deals damage.'] }] }]
      : [],
  }),
}));

const druid = (monsterId: string, active = true): Character => ({
  ...createCharacter('Kira'),
  companions: [
    {
      id: 'c1',
      name: 'Wolf',
      kind: 'form',
      monsterId,
      ac: 12,
      hpCurrent: 11,
      hpMax: 11,
      speed: '40 ft.',
      initiativeBonus: 2,
      notes: '',
    },
  ],
  activeForm: active ? 'c1' : null,
});
const mount = (character: Character) =>
  render(
    <MemoryRouter>
      <AttacksSection character={character} />
    </MemoryRouter>,
  );

describe('attacks in a form', () => {
  it('replaces own attacks with the actions of the form', () => {
    const { unmount } = mount(druid('wolf'));
    expect(screen.getByRole('heading', { name: 'Form actions: Wolf' })).toBeVisible();
    expect(
      screen.getByText('Your own weapon attacks return with your own shape.'),
    ).toBeVisible();
    expect(screen.queryByText('Unarmed Strike')).toBeNull();
    unmount();
    mount(druid('wolf', false));
    expect(screen.getByText('Unarmed Strike')).toBeVisible();
  });

  it('keeps own attacks when the form has no known actions', () => {
    mount(druid(''));
    expect(screen.getByText('Unarmed Strike')).toBeVisible();
    expect(screen.queryByRole('heading', { name: /Form actions/ })).toBeNull();
  });
});
