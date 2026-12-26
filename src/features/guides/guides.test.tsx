import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCreatorStore } from '@/features/creator/store';
import { ConfirmDialog } from '@/features/ui/ConfirmDialog';
import { useDialogStore } from '@/features/ui/confirmStore';
import { renderPublicPage } from '@/seo/staticEntryRenderer';
import { FirstCharacterGuidePage } from './FirstCharacterGuidePage';
import { PremadePage } from './PremadePage';
import { PremadesPage } from './PremadesPage';

vi.mock('@/seo/useSeo', () => ({ useSeo: vi.fn() }));
vi.mock('@/features/creator/data', () => ({
  loadCreatorData: Object.assign(
    () => Promise.resolve({ spells: [{ id: 'eldritch-blast', name: 'Eldritch Blast' }] }),
    { clear: vi.fn() },
  ),
}));

vi.mock('./premadeSheet', () => ({
  premadeSheet: () => ({
    armorClass: 12,
    hitPoints: 9,
    gold: 15,
    items: [
      { name: 'Dagger', quantity: 2 },
      { name: 'Leather Armor', quantity: 1 },
    ],
    feat: { id: 'crafter', name: 'Crafter' },
  }),
}));

function Where() {
  const location = useLocation();
  return <output data-testid="where">{location.pathname}</output>;
}

function mount(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/guides/first-character" element={<FirstCharacterGuidePage />} />
        <Route path="/premade-characters" element={<PremadesPage />} />
        <Route path="/premade-characters/:id" element={<PremadePage />} />
        <Route path="*" element={null} />
      </Routes>
      <ConfirmDialog />
      <Where />
    </MemoryRouter>,
  );
}

describe('guides', () => {
  beforeEach(() => {
    localStorage.clear();
    act(() => useCreatorStore.getState().reset());
  });

  it('walks through making a first character', () => {
    mount('/guides/first-character');
    expect(
      screen.getByRole('heading', { name: 'How to make your first D&D 2024 character' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1. Pick a class' })).toHaveAttribute(
      'href',
      '#class',
    );
    expect(screen.getByRole('link', { name: 'Browse all classes' })).toHaveAttribute(
      'href',
      '/compendium/classes/',
    );
    expect(screen.getByText(/Putting a low score into Constitution/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Start from a premade character' }),
    ).toHaveAttribute('href', '/premade-characters/');
  });

  it('suggests premade characters from three questions', () => {
    mount('/premade-characters');
    expect(screen.getByText(/Answer at least one question/)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /^Brakka/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'With powerful spells' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Talking, persuading, and lying' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Many options, I like planning' }),
    );
    expect(screen.getByRole('button', { name: 'With powerful spells' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getAllByRole('link', { name: /^Nyx/ })).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'With powerful spells' }));
    expect(screen.getByRole('button', { name: 'With powerful spells' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    expect(screen.getByText(/Answer at least one question/)).toBeInTheDocument();
  });

  it('shows a premade character and opens it in the creator', async () => {
    mount('/premade-characters/warlock');
    expect(
      screen.getByRole('heading', { name: 'Nyx, drow warlock, bound by a pact' }),
    ).toBeInTheDocument();
    expect(screen.getByText('17')).toBeInTheDocument();
    expect(screen.getByText(/Arcana, Deception/)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Eldritch Blast' })).toHaveAttribute(
      'href',
      '/compendium/spells/eldritch-blast/',
    );
    expect(screen.getByRole('link', { name: 'Hellish Rebuke' })).toBeInTheDocument();
    expect(screen.getByText('Dagger (2), Leather Armor, 15 GP')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Crafter' })).toHaveAttribute(
      'href',
      '/compendium/feats/crafter/',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Use this character' }));
    await waitFor(() =>
      expect(screen.getByTestId('where')).toHaveTextContent('/character/new/'),
    );
    expect(useCreatorStore.getState().draft).toMatchObject({
      classId: 'warlock',
      name: 'Nyx',
      step: 'details',
    });
  });

  it('asks before replacing a character in progress', async () => {
    act(() => useCreatorStore.getState().edit({ name: 'Mine' }));
    mount('/premade-characters/fighter');
    expect(screen.queryByRole('heading', { name: 'Cantrips' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use this character' }));
    await waitFor(() => expect(useDialogStore.getState().request).not.toBeNull());
    await act(async () => useDialogStore.getState().respond(false));
    expect(useCreatorStore.getState().draft.name).toBe('Mine');
    fireEvent.click(screen.getByRole('button', { name: 'Use this character' }));
    await waitFor(() => expect(useDialogStore.getState().request).not.toBeNull());
    await act(async () => useDialogStore.getState().respond(true));
    await waitFor(() => expect(useCreatorStore.getState().draft.name).toBe('Ruk'));
  });

  it('shows not found for an unknown premade', () => {
    mount('/premade-characters/artificer');
    expect(screen.queryByRole('button', { name: 'Use this character' })).toBeNull();
  });

  it('prerenders the guide and premade pages for search engines', () => {
    expect(renderPublicPage('/guides/first-character/')).toContain('Pick a background');
    expect(renderPublicPage('/pl/premade-characters/')).toContain('Gotowe postacie');
    expect(renderPublicPage('/premade-characters/rogue/')).toContain(
      'Pip, halfling rogue',
    );
    expect(renderPublicPage('/premade-characters/nope/')).toBeNull();
  });
});
