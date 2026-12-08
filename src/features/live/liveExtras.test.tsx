import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ItemEntry, SpellEntry } from '@/data/compendium/types';
import { AddToCharacter } from '@/features/character/AddToCharacter';
import { createCharacter, type Character } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { useLiveHost } from './hostStore';
import { LiveCharacterDialog } from './LiveCharacterDialog';
import { LivePage } from './LivePage';
import { LiveNotices } from './LiveWidgets';
import { leaveLive, useLivePlayer } from './playerStore';

const m = vi.hoisted(() => ({ loot: vi.fn(), note: vi.fn(), all: vi.fn() }));

vi.mock('./hostStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./hostStore')>()),
  sendLiveLoot: m.loot,
  sendLiveNote: m.note,
  broadcastLiveNote: m.all,
  resumeLiveHost: vi.fn(),
}));
vi.mock('@/features/character/useCharacterLabels', () => ({
  useCharacterLabels: () => (character: Character) => ({
    className: character.className,
    species: character.species,
    background: '',
    englishClass: '',
    englishSpecies: '',
  }),
}));
vi.mock('@/seo/useSeo', () => ({ useSeo: vi.fn() }));
vi.mock('@/i18n/useT', () => ({
  useT: () => ({
    locale: 'en',
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key} ${Object.values(params).join(' ')}` : key,
  }),
}));

const ring = {
  id: 'ring',
  name: 'Ring of Protection',
  type: 'Ring',
  rarity: 'rare',
  attunement: '',
  ac: '',
} as ItemEntry;

const caster: Character = {
  ...createCharacter('Ayla'),
  id: 'ayla',
  className: 'Wizard',
  species: 'Elf',
  portrait: 'data:image/png;base64,x',
  spellcastingAbility: 'int',
  inspiration: true,
  concentration: 'Bless',
  skillProficiencies: ['arcana'],
  skillExpertise: ['history'],
  currency: { cp: 0, sp: 0, ep: 0, gp: 12, pp: 0 },
  spellSlots: [
    { level: 1, longRestMax: 2, usedLongRest: 1, shortRestMax: 0, usedShortRest: 0 },
    { level: 2, longRestMax: 0, usedLongRest: 0, shortRestMax: 0, usedShortRest: 0 },
    { level: 10, longRestMax: 1, usedLongRest: 0, shortRestMax: 0, usedShortRest: 0 },
  ],
  spells: [
    { id: 's2', name: 'Shield', level: 1, prepared: true },
    { id: 's1', name: 'Light', level: 0, prepared: false },
    { id: 's3', name: 'Alarm', level: 1, prepared: false },
  ],
  inventory: [
    { id: 'i1', name: 'Rope', notes: '', quantity: 2 },
    { id: 'i2', name: 'Staff', notes: '', quantity: 1, equipped: true, attuned: true },
  ],
  features: [{ id: 'f1', name: 'Arcane Recovery', notes: '', source: 'Wizard' }],
  resources: [{ id: 'r1', name: 'Recovery', max: 1, used: 0, reset: 'long' }],
  hp: { current: 5, max: 10, temp: 2 },
  effects: [
    {
      id: 'e1',
      name: 'Longstrider',
      active: true,
      concentration: false,
      modifiers: [{ target: 'speed', scope: 'all', bonus: 10, dice: '', roll: 'normal' }],
    },
  ],
};

function renderIn(element: React.ReactNode) {
  return render(<MemoryRouter>{element}</MemoryRouter>);
}

describe('live session extras', () => {
  beforeEach(() => {
    leaveLive();
    m.loot.mockReset();
    m.note.mockReset();
    m.all.mockReset();
    useCharacterStore.setState({ characters: {}, order: [], status: 'saved' });
    useLiveHost.setState({ players: {}, status: 'idle', code: null, rolls: [] });
  });

  it('shows the details of a connected character', () => {
    const onClose = vi.fn();
    renderIn(<LiveCharacterDialog character={caster} onClose={onClose} />);
    const dialog = screen.getByRole('dialog', { name: 'Ayla' });
    expect(
      within(dialog).getByRole('img', { name: 'live.details.portrait Ayla' }),
    ).toBeVisible();
    expect(dialog).toHaveTextContent('Wizard - Elf');
    expect(dialog).toHaveTextContent('5/10 +2');
    expect(dialog).toHaveTextContent('live.details.effects Longstrider');
    expect(dialog).toHaveTextContent('live.details.speed40');
    expect(dialog).toHaveTextContent('live.details.yes');
    expect(dialog).toHaveTextContent('character.sheet.effects.concentrating Bless');
    expect(dialog).toHaveTextContent(
      'character.sheet.skillNames.arcana +2, live.details.proficient',
    );
    expect(dialog).toHaveTextContent(
      'character.sheet.skillNames.history +4, live.details.expertise',
    );
    expect(dialog).toHaveTextContent('live.details.spellStats 10 +2');
    expect(dialog).toHaveTextContent('live.details.slot 1 1 2');
    expect(dialog).not.toHaveTextContent('live.details.slot 2');
    expect(dialog).not.toHaveTextContent('live.details.slot 10');
    const spells = within(dialog)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(spells).toEqual(
      expect.arrayContaining([
        'Light, live.details.cantrip',
        'Alarm, live.details.level 1',
        'Shield, live.details.level 1, live.details.prepared',
        '2 x Rope',
        'Staff, live.details.equipped, live.details.attuned',
        'Arcane Recovery',
        'Recovery: 1/1',
      ]),
    );
    expect(spells.indexOf('Alarm, live.details.level 1')).toBeLessThan(
      spells.indexOf('Shield, live.details.level 1, live.details.prepared'),
    );
    expect(dialog).toHaveTextContent('12 treasury.short.gp');
    fireEvent.click(
      within(dialog).getAllByRole('button', { name: 'common.close' }).at(-1)!,
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('shows an empty sheet with placeholders', () => {
    const blank = { ...createCharacter(''), id: 'blank' };
    renderIn(<LiveCharacterDialog character={blank} onClose={() => undefined} />);
    const dialog = screen.getByRole('dialog', { name: 'character.unnamed' });
    expect(within(dialog).queryByRole('img')).toBeNull();
    expect(dialog).toHaveTextContent('live.details.no');
    expect(dialog).not.toHaveTextContent('live.details.spells');
    expect(dialog).not.toHaveTextContent('live.details.resources');
    expect(within(dialog).getAllByText('live.details.none').length).toBeGreaterThan(2);
  });

  it('opens a sheet and sends a message from the room', async () => {
    m.note.mockReturnValueOnce(false).mockReturnValueOnce(true);
    useLiveHost.setState({
      status: 'open',
      code: 'ABCD23',
      players: { p1: { id: 'p1', joinedAt: 1, character: caster } },
    });
    renderIn(<LivePage />);
    fireEvent.click(screen.getByRole('button', { name: 'live.host.details Ayla' }));
    expect(screen.getByRole('dialog', { name: 'Ayla' })).toBeVisible();
    fireEvent.click(screen.getAllByRole('button', { name: 'common.close' }).at(-1)!);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'live.host.note Ayla' }));
    const dialog = screen.getByRole('dialog', { name: 'live.note.title Ayla' });
    const send = within(dialog).getByRole('button', { name: 'live.note.send' });
    expect(send).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('live.note.label'), {
      target: { value: 'Psst' },
    });
    fireEvent.click(send);
    expect(within(dialog).getByRole('alert')).toHaveTextContent('live.note.failed');
    fireEvent.click(send);
    expect(m.note).toHaveBeenLastCalledWith('p1', 'Psst');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('live.note.sent Ayla')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'live.host.note Ayla' }));
    expect(screen.queryByText('live.note.sent Ayla')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'live.host.details Ayla' }));
    act(() => useLiveHost.setState({ players: {} }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('messages all players and shows reconnecting', () => {
    m.all.mockReturnValue(1);
    useLiveHost.setState({
      status: 'open',
      code: 'ABCD23',
      players: { p1: { id: 'p1', joinedAt: 1, character: caster } },
    });
    useLivePlayer.setState({ status: 'reconnecting', code: 'WXYZ23', attempt: 2 });
    renderIn(<LivePage />);
    fireEvent.click(screen.getByRole('button', { name: 'live.host.noteAll' }));
    const dialog = screen.getByRole('dialog', { name: 'live.note.titleAll' });
    fireEvent.change(within(dialog).getByLabelText('live.note.label'), {
      target: { value: 'Rest' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'live.note.send' }));
    expect(screen.getByText('live.note.sent live.note.everyone')).toBeVisible();
    expect(screen.getByText('live.player.reconnecting WXYZ23 2 6')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'live.player.cancel' }));
    expect(useLivePlayer.getState().status).toBe('idle');
  });

  it('lists and announces messages from the DM', () => {
    const note = { id: 'n1', text: 'Check the door', sentAt: 0 };
    useLivePlayer.setState({ notes: [note], unread: note });
    renderIn(
      <>
        <LivePage />
        <LiveNotices />
      </>,
    );
    expect(screen.getByRole('heading', { name: 'live.player.notes' })).toBeVisible();
    const toast = screen
      .getAllByRole('status')
      .find((item) => item.textContent?.includes('live.note.received'))!;
    expect(toast).toHaveTextContent('Check the door');
    fireEvent.click(within(toast).getByRole('button', { name: 'common.close' }));
    expect(useLivePlayer.getState().unread).toBeNull();
    expect(screen.getAllByText('Check the door')).toHaveLength(1);
  });

  it('sends compendium items to connected players', async () => {
    m.loot.mockReturnValueOnce(true).mockReturnValueOnce(false);
    const local = { ...createCharacter('Local'), id: 'local', updatedAt: 1 };
    const remote = { ...createCharacter('Remote'), id: 'remote', updatedAt: 2 };
    useCharacterStore.setState({ characters: { local }, order: ['local'] });
    useLiveHost.setState({
      players: { p1: { id: 'p1', joinedAt: 1, character: remote } },
    });
    renderIn(<AddToCharacter kind="items" entry={ring} />);
    fireEvent.click(screen.getByRole('button', { name: 'character.add.open' }));
    const select = screen.getByLabelText('character.add.character');
    expect(select).toHaveValue('remote');
    expect(screen.getByRole('option', { name: 'Remote (live.badge)' })).toBeVisible();
    expect(screen.getByText('character.add.liveHint Remote')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'character.add.submit' }));
    expect(m.loot).toHaveBeenCalledWith('remote', {
      name: 'Remote',
      coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
      items: [expect.objectContaining({ name: 'Ring of Protection', quantity: 1 })],
    });
    expect(
      screen.getByText('character.add.sentLive Ring of Protection Remote'),
    ).toBeVisible();
    expect(screen.queryByRole('link', { name: 'character.add.openSheet' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'character.add.open' }));
    fireEvent.click(screen.getByRole('button', { name: 'character.add.submit' }));
    expect(
      await screen.findByText('character.add.liveFailed Ring of Protection Remote'),
    ).toHaveClass('text-ember-300');

    fireEvent.click(screen.getByRole('button', { name: 'character.add.open' }));
    fireEvent.change(screen.getByLabelText('character.add.character'), {
      target: { value: 'local' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'character.add.submit' }));
    await waitFor(() =>
      expect(useCharacterStore.getState().characters.local!.inventory).toHaveLength(1),
    );
    expect(screen.getByRole('link', { name: 'character.add.openSheet' })).toBeVisible();
  });

  it('offers connected players only for items', () => {
    useLiveHost.setState({
      players: { p1: { id: 'p1', joinedAt: 1, character: caster } },
    });
    const { container } = renderIn(
      <AddToCharacter
        kind="spells"
        entry={{ id: 'bless', name: 'Bless', level: 1 } as SpellEntry}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
