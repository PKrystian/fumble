import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useInitiativeStore } from '@/features/initiative/store';
import { companionFromMonster } from './companions';
import { CompanionsTab } from './CompanionsTab';
import { readCharacter } from './characterData';
import { createCharacter, type Character, type Companion } from './model';
import { SheetHarness } from './sheetTestHarness';
import { currentCharacter } from './sheetTestState';
import { SheetStatusBar } from './SheetStatusBar';

const wolf = {
  id: 'wolf',
  name: 'Wolf',
  source: 'XMM',
  srd: true,
  ac: '12',
  hp: '11 (2d8 + 2)',
  speed: '40 ft.',
  initiative: '+2 (12)',
  dex: 15,
  creatureType: 'Beast',
  cr: '1/4',
};

vi.mock('@/features/compendium/categories', () => ({
  getCategory: () => ({
    load: async () => [wolf],
    renderDetail: (entry: { name: string }) => <p>Stat block of {entry.name}</p>,
  }),
}));
vi.mock('@/data/compendium/overlay', () => ({
  loadLocalizedItems: (_id: string, load: () => Promise<unknown[]>) => load(),
}));
vi.mock('./CompendiumPicker', () => ({
  CompendiumPicker: ({
    label,
    onPick,
    describe,
  }: {
    label: string;
    onPick: (entry: unknown) => void;
    describe: (entry: unknown) => string;
  }) => (
    <div>
      <button type="button" onClick={() => onPick(wolf)}>
        {label}: {describe(wolf)}
      </button>
      <span>{describe({ id: 'x', name: 'X' })}</span>
    </div>
  ),
}));

function mount(changes: Partial<Character> = {}) {
  render(
    <SheetHarness
      initial={{ ...createCharacter('Kira'), ...changes }}
      component={CompanionsTab}
    />,
  );
}

const companion = (patch: Partial<Companion> = {}): Companion => ({
  ...companionFromMonster(wolf, 'form'),
  id: 'c1',
  ...patch,
});

beforeEach(() => {
  localStorage.removeItem('fumble-initiative');
  useInitiativeStore.getState().reloadStored();
});

describe('companions', () => {
  it('reads creatures from the bestiary', () => {
    expect(companionFromMonster(wolf, 'mount')).toMatchObject({
      name: 'Wolf',
      kind: 'mount',
      monsterId: 'wolf',
      ac: 12,
      hpCurrent: 11,
      hpMax: 11,
      speed: '40 ft.',
      initiativeBonus: 2,
    });
    expect(
      companionFromMonster({ id: 'odd', name: 'Odd', source: 'X', srd: false }, 'summon'),
    ).toMatchObject({ ac: null, hpMax: 0, speed: '', initiativeBonus: null });
  });

  it('adds, edits, shows, and removes companions', async () => {
    mount();
    expect(screen.getByText('No companions or forms yet.')).toBeVisible();
    fireEvent.change(screen.getByLabelText('Add as'), { target: { value: 'familiar' } });
    fireEvent.click(
      screen.getByRole('button', { name: /^Creature from the bestiary: Beast, CR 1\/4/ }),
    );
    expect(currentCharacter().companions).toEqual([
      expect.objectContaining({ name: 'Wolf', kind: 'familiar', hpMax: 11 }),
    ]);
    const card = screen.getByRole('listitem');
    fireEvent.change(within(card).getByLabelText('Name'), {
      target: { value: 'Shadow' },
    });
    fireEvent.change(within(card).getByLabelText('Current HP'), {
      target: { value: '7' },
    });
    fireEvent.blur(within(card).getByLabelText('Current HP'));
    fireEvent.change(within(card).getByLabelText('Notes'), {
      target: { value: 'Loyal' },
    });
    expect(currentCharacter().companions[0]).toMatchObject({
      name: 'Shadow',
      hpCurrent: 7,
      notes: 'Loyal',
    });
    expect(within(card).queryByRole('button', { name: 'Take this form' })).toBeNull();
    expect(within(card).getByRole('link', { name: 'Open in Bestiary' })).toHaveAttribute(
      'href',
      '/compendium/bestiary/wolf/',
    );
    fireEvent.click(within(card).getByRole('button', { name: 'Show stat block' }));
    expect(within(card).getByRole('status')).toHaveTextContent('Loading the stat block');
    expect(await within(card).findByText('Stat block of Wolf')).toBeVisible();
    fireEvent.click(within(card).getByRole('button', { name: 'Hide stat block' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Add to Initiative' }));
    expect(within(card).getByText('Added to Initiative.')).toBeVisible();
    expect(useInitiativeStore.getState().combatants).toMatchObject([
      {
        name: 'Shadow (Kira)',
        hpCurrent: 7,
        hpMax: 11,
        isPlayer: true,
        initiativeBonus: 2,
      },
    ]);
    fireEvent.click(within(card).getByRole('button', { name: 'Remove Shadow' }));
    expect(currentCharacter().companions).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: /Undo/ }));
    expect(currentCharacter().companions).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Add your own' }));
    expect(currentCharacter().companions[1]).toMatchObject({
      name: '',
      kind: 'familiar',
      monsterId: '',
    });
    expect(screen.getAllByRole('listitem')[1]!).not.toHaveTextContent('Show stat block');
  });

  it('takes and leaves a form and reports a missing creature', async () => {
    mount({ companions: [companion({ monsterId: 'gone' })] });
    const card = screen.getByRole('listitem');
    fireEvent.click(within(card).getByRole('button', { name: 'Take this form' }));
    expect(currentCharacter().activeForm).toBe('c1');
    expect(
      within(card).getByText(/^You are in this form now\. .*temporary/),
    ).toBeVisible();
    fireEvent.click(
      within(card).getByRole('button', { name: 'Return to your own form' }),
    );
    expect(currentCharacter().activeForm).toBeNull();
    fireEvent.click(within(card).getByRole('button', { name: 'Take this form' }));
    fireEvent.change(within(card).getByLabelText('Kind'), {
      target: { value: 'summon' },
    });
    expect(currentCharacter()).toMatchObject({ activeForm: null });
    fireEvent.change(within(card).getByLabelText('Kind'), { target: { value: 'form' } });
    fireEvent.click(within(card).getByRole('button', { name: 'Take this form' }));
    fireEvent.change(within(card).getByLabelText('Kind'), { target: { value: 'form' } });
    expect(currentCharacter().activeForm).toBe('c1');
    fireEvent.click(within(card).getByRole('button', { name: 'Show stat block' }));
    expect(
      await within(card).findByText('This creature is no longer in the bestiary.'),
    ).toBeVisible();
    fireEvent.click(within(card).getByRole('button', { name: 'Remove Wolf' }));
    expect(currentCharacter()).toMatchObject({ companions: [], activeForm: null });
  });

  it('spends Wild Shape uses and keeps them for forms from spells', () => {
    const uses = (used: number) => ({
      id: 'ws',
      key: 'wild-shape',
      name: 'Wild Shape',
      used,
      max: 2,
      reset: 'short' as const,
    });
    mount({ className: 'Druid', companions: [companion()], resources: [uses(1)] });
    const card = screen.getByRole('listitem');
    const take = () => within(card).getByRole('button', { name: 'Take this form' });
    const back = () =>
      fireEvent.click(
        within(card).getByRole('button', { name: 'Return to your own form' }),
      );
    const free = 'Take it without spending Wild Shape';
    expect(within(card).getByText(/Uses left: 1 of 2\./)).toBeVisible();
    fireEvent.click(take());
    expect(currentCharacter()).toMatchObject({ activeForm: 'c1', resources: [uses(2)] });
    expect(within(card).queryByRole('button', { name: free })).toBeNull();
    back();
    expect(within(card).getByText(/Uses left: 0 of 2\./)).toBeVisible();
    expect(take()).toBeDisabled();
    fireEvent.click(within(card).getByRole('button', { name: free }));
    expect(currentCharacter()).toMatchObject({ activeForm: 'c1', resources: [uses(2)] });
    back();
    expect(currentCharacter().activeForm).toBeNull();
  });

  it('keeps other companions when one is removed and names unnamed ones', async () => {
    mount({
      name: ' ',
      companions: [companion(), companion({ id: 'c2', name: ' ', ac: null })],
    });
    const cards = screen.getAllByRole('listitem');
    expect(within(cards[1]!).getByLabelText('AC')).toHaveValue('');
    for (const [label, value] of [
      ['AC', '13'],
      ['Maximum HP', '15'],
    ] as const) {
      fireEvent.change(within(cards[0]!).getByLabelText(label), { target: { value } });
      fireEvent.blur(within(cards[0]!).getByLabelText(label));
    }
    fireEvent.change(within(cards[0]!).getByLabelText('Speed'), {
      target: { value: '50 ft.' },
    });
    expect(currentCharacter().companions[0]).toMatchObject({
      ac: 13,
      hpMax: 15,
      speed: '50 ft.',
    });
    fireEvent.click(within(cards[0]!).getByRole('button', { name: 'Show stat block' }));
    fireEvent.click(within(cards[0]!).getByRole('button', { name: 'Hide stat block' }));
    fireEvent.click(within(cards[1]!).getByRole('button', { name: 'Add to Initiative' }));
    expect(useInitiativeStore.getState().combatants[0]!.name).toBe('Unnamed (Unnamed)');
    fireEvent.click(within(cards[1]!).getByRole('button', { name: 'Remove Unnamed' }));
    expect(currentCharacter().companions.map((item) => item.id)).toEqual(['c1']);
    await act(async () => {});
  });

  it('shows the active form in the status bar', () => {
    render(
      <SheetHarness
        initial={{
          ...createCharacter('Kira'),
          companions: [
            companion({ hpCurrent: 5 }),
            companion({ id: 'c2', kind: 'mount' }),
          ],
          activeForm: 'c1',
        }}
        component={SheetStatusBar}
      />,
    );
    const list = screen.getByRole('list', { name: 'Active effects' });
    expect(within(list).getByText('Form: Wolf')).toBeVisible();
    fireEvent.click(
      within(list).getByRole('button', { name: 'Return to your own form' }),
    );
    expect(currentCharacter().activeForm).toBeNull();
    expect(screen.queryByRole('list', { name: 'Active effects' })).toBeNull();
  });

  it('names an unnamed form in the status bar and ignores non-form ids', () => {
    render(
      <SheetHarness
        initial={{
          ...createCharacter('Kira'),
          edition: '2014' as const,
          companions: [companion({ name: '' }), companion({ id: 'c2', kind: 'mount' })],
          activeForm: 'c1',
        }}
        component={SheetStatusBar}
      />,
    );
    expect(screen.getByText('Form: Unnamed, HP 11/11')).toBeVisible();
  });

  it('validates stored companions', () => {
    const base = { ...createCharacter('Kira'), id: 'k' };
    expect(
      readCharacter({ ...base, companions: [companion()], activeForm: 'c1' }),
    ).toMatchObject({ activeForm: 'c1' });
    expect(
      readCharacter({ ...base, companions: [{ ...companion(), kind: 'pet' }] }),
    ).toBeNull();
    expect(readCharacter({ ...base, activeForm: 5 })).toBeNull();
    const legacy: Record<string, unknown> = { ...base };
    delete legacy.companions;
    delete legacy.activeForm;
    expect(readCharacter(legacy)).toMatchObject({ companions: [], activeForm: null });
  });
});
