import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FormActions } from './FormActions';
import { useFormActions } from './useFormActions';
import type { Companion } from './model';

const mocks = vi.hoisted(() => ({ items: [] as unknown[] }));
vi.mock('@/features/compendium/useCategoryItems', () => ({
  useCategoryItems: () => ({ items: mocks.items }),
}));

const form: Companion = {
  id: 'c1',
  name: 'Wolf',
  kind: 'form',
  monsterId: 'wolf',
  ac: 12,
  hpCurrent: 11,
  hpMax: 11,
  speed: '40 ft.',
  initiativeBonus: 2,
  notes: '',
};
function Shown({ value }: { value: Companion | undefined }) {
  const actions = useFormActions(value);
  return actions.length ? <FormActions form={form} actions={actions} /> : null;
}
const mount = (value: Companion | undefined = form) =>
  render(
    <MemoryRouter>
      <Shown value={value} />
    </MemoryRouter>,
  );

describe('form actions', () => {
  beforeEach(() => {
    mocks.items = [];
  });

  it('shows nothing for an unknown creature', () => {
    expect(mount().container).toBeEmptyDOMElement();
  });

  it('lists the actions and bonus actions of the form', () => {
    mocks.items = [
      {
        id: 'wolf',
        actions: [{ name: 'Bite', entries: ['Deals damage.'] }],
        bonusActions: [{ name: 'Dash', entries: ['Moves again.'] }],
      },
    ];
    mount();
    expect(screen.getByRole('heading', { name: 'Form actions: Wolf' })).toBeVisible();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('Deals damage.')).toBeVisible();
    expect(screen.getByText('Moves again.')).toBeVisible();
  });
});
