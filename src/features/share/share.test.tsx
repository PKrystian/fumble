import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newSetup, SETUP_LIMIT } from '@/features/dpr/model';
import { useDprStore } from '@/features/dpr/store';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { defaultDraft } from '@/features/monsters/model';
import { useMonsterBuilderStore } from '@/features/monsters/store';
import { useHomebrewStore } from '@/features/homebrew/store';
import { emptySheet } from '@/features/safety/model';
import { useSafetyStore } from '@/features/safety/store';
import { useDialogStore } from '@/features/ui/confirmStore';
import { decodeShare, encodeShare } from './codec';
import type { ShareEntry } from './entries';
import { ShareButton } from './ShareButton';
import { SharePage } from './SharePage';
import { PROFILE_LIMIT } from '@/features/campaign/model';
import { activeProfile, useCampaignStore } from '@/features/campaign/store';
import { setExtras, testProfile } from '@/features/campaign/testCampaign';

const link = vi.hoisted(() => ({ failing: false }));
vi.mock('./compactCharacter', async (original) => {
  const actual = await original<typeof import('./compactCharacter')>();
  return {
    ...actual,
    unpackCharacter: (value: unknown) =>
      link.failing ? Promise.reject(new Error('offline')) : actual.unpackCharacter(value),
  };
});

function Where() {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
}

function mountPage(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/share" element={<SharePage />} />
        <Route path="/pl/share" element={<SharePage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

function mountButton(entry: ShareEntry, path = '/') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <ShareButton entry={entry} label="Share it" />
    </MemoryRouter>,
  );
}

const setup = { ...newSetup(), name: 'Archer' };

beforeEach(() => {
  localStorage.clear();
  useDprStore.getState().reset();
  useMonsterBuilderStore.getState().reset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('share button', () => {
  it('builds a link and copies it', async () => {
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('no'));
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    mountButton({ kind: 'dpr', data: setup });
    fireEvent.click(screen.getByRole('button', { name: 'Share it' }));
    const dialog = screen.getByRole('dialog', { name: 'Share Archer' });
    const input = within(dialog).getByLabelText('Link');
    expect(input).toHaveValue('Preparing the link...');
    expect(within(dialog).getByRole('button', { name: 'Copy link' })).toBeDisabled();
    await waitFor(() =>
      expect((input as HTMLInputElement).value).toMatch(
        /^http:\/\/localhost(:\d+)?\/share\/#2\.dpr\.z/,
      ),
    );
    fireEvent.focus(input);
    expect(within(dialog).queryByText(/This link is long/)).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy link' }));
    expect(await within(dialog).findByRole('status')).toHaveTextContent(
      'The link was copied.',
    );
    expect(writeText).toHaveBeenCalledWith((input as HTMLInputElement).value);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy link' }));
    await waitFor(() =>
      expect(within(dialog).getByRole('status')).toHaveTextContent('could not be copied'),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('leaves private notes out unless the player adds them', async () => {
    mountButton({
      kind: 'character',
      data: { ...createCharacter('Mira'), notes: 'Secret pact' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Share it' }));
    const box = screen.getByRole('checkbox', { name: 'Include notes and downtime' });
    expect(box).not.toBeChecked();
    const shared = async () => {
      const input = screen.getByLabelText('Link') as HTMLInputElement;
      await waitFor(() => expect(input.value).toMatch(/#2\.character/));
      const payload = await decodeShare(new URL(input.value).hash);
      return (payload!.data as { notes: string }).notes;
    };
    expect(await shared()).toBe('');
    fireEvent.click(box);
    expect(box).toBeChecked();
    expect(await shared()).toBe('Secret pact');
  });

  it('warns about long links and uses the Polish path', async () => {
    const rows = Array.from({ length: 400 }, (_, index) => ({
      ...setup.attacks[0]!,
      id: crypto.randomUUID(),
      name: `${index} ${crypto.randomUUID()}`,
    }));
    render(
      <MemoryRouter initialEntries={['/pl/']}>
        <ShareButton
          entry={{ kind: 'dpr', data: { ...setup, name: '', attacks: rows } }}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Udostępnij' }));
    const dialog = screen.getByRole('dialog', { name: 'Udostępnij: Bez nazwy' });
    await waitFor(() =>
      expect(
        (within(dialog).getByLabelText('Link') as HTMLInputElement).value.includes(
          '/pl/share/#2.dpr.',
        ),
      ).toBe(true),
    );
    expect(within(dialog).getByText(/Ten link jest długi/)).toBeVisible();
  });
});

describe('share page', () => {
  it('adds a shared setup and opens the tool', async () => {
    mountPage(`/share#${await encodeShare('dpr', setup)}`);
    expect(screen.getByRole('status')).toHaveTextContent('Reading the link...');
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Archer' }),
    ).toBeVisible();
    expect(screen.getByText('Damage Calculator setup')).toBeVisible();
    expect(screen.getByText('Attacks: 1')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Add to my Fumble' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/damage-calculator/');
    expect(useDprStore.getState().setups.at(-1)).toMatchObject({ name: 'Archer' });
  });

  it('shows a shared monster and adds it to My Homebrew', async () => {
    mountPage(
      `/share#${await encodeShare('monster', { ...defaultDraft(), name: 'Ogre King' })}`,
    );
    expect(
      await screen.findByRole('region', { name: 'Stat block preview' }),
    ).toHaveTextContent('Ogre King');
    fireEvent.click(screen.getByRole('button', { name: 'Add to my Fumble' }));
    const saved = useHomebrewStore
      .getState()
      .entries.find((entry) => entry.kind === 'imported');
    expect(saved).toMatchObject({ category: 'bestiary', name: 'Ogre King' });
    expect(screen.getByTestId('where')).toHaveTextContent(
      `/compendium/bestiary/${saved!.id}/`,
    );
  });

  it('asks before a shared monster replaces a draft', async () => {
    useMonsterBuilderStore.getState().load({ ...defaultDraft(), name: 'Mine' });
    mountPage(
      `/share#${await encodeShare('monster', { ...defaultDraft(), name: 'Theirs' })}`,
    );
    const edit = await screen.findByRole('button', {
      name: 'Open in the Monster Builder',
    });
    fireEvent.click(edit);
    await waitFor(() => expect(useDialogStore.getState().request).not.toBeNull());
    await act(async () => useDialogStore.getState().respond(false));
    expect(useMonsterBuilderStore.getState().draft.name).toBe('Mine');
    fireEvent.click(edit);
    await waitFor(() => expect(useDialogStore.getState().request).not.toBeNull());
    await act(async () => useDialogStore.getState().respond(true));
    await waitFor(() =>
      expect(useMonsterBuilderStore.getState().draft.name).toBe('Theirs'),
    );
  });

  it('reports a full tool', async () => {
    for (let index = 1; index < SETUP_LIMIT; index += 1)
      useDprStore.getState().addSetup('', false);
    mountPage(`/share#${await encodeShare('dpr', { ...setup, name: ' ' })}`);
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Untitled' }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Add to my Fumble' }));
    expect(screen.getByRole('alert')).toHaveTextContent('There is no room left.');
  });

  it('warns before replacing drafts', async () => {
    mountPage(
      `/pl/share#${await encodeShare('monster', { ...defaultDraft(), name: 'Ogr' })}`,
    );
    fireEvent.click(await screen.findByRole('button', { name: /kreatorze potworów/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/pl/dm/monster-builder/');
    expect(useMonsterBuilderStore.getState().draft.name).toBe('Ogr');
    cleanup();
    mountPage(
      `/share#${await encodeShare('encounter', {
        id: 'e1',
        name: 'Ambush',
        target: 'low',
        party: [{ id: 'g1', count: '4', level: '1' }],
        monsters: [],
      })}`,
    );
    expect(await screen.findByText(/replaces the current draft/)).toBeVisible();
  });

  it('explains broken links', async () => {
    mountPage(`/share#${await encodeShare('dpr', setup)}`);
    cleanup();
    await new Promise((resolve) => setTimeout(resolve, 20));
    mountPage('/share');
    expect(await screen.findByRole('alert')).toHaveTextContent('This link is broken');
    expect(screen.getByRole('link', { name: 'Go to the home page' })).toBeVisible();
    cleanup();
    mountPage(`/share#${await encodeShare('shop', { name: 'x' })}`);
    expect(await screen.findByRole('alert')).toBeVisible();
  });
});

describe('shared character page', () => {
  it('offers another try when the Compendium data does not load', async () => {
    const fragment = await encodeShare('character', {
      ...createCharacter('Mira'),
      level: 4,
    });
    link.failing = true;
    mountPage(`/share#${fragment}`);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The Compendium data this link needs could not be loaded.',
    );
    link.failing = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Mira' })).toBeVisible();
    expect(screen.getByText(/^Level 4/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Add to my Fumble' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/character/');
  });

  it('ignores a link that was closed before it loaded', async () => {
    const fragment = await encodeShare('character', createCharacter('Mira'));
    link.failing = true;
    mountPage(`/share#${fragment}`);
    cleanup();
    await act(async () => undefined);
    link.failing = false;
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('shared loot page', () => {
  const loot = {
    name: 'Mira',
    coins: { cp: 0, sp: 0, ep: 0, gp: 12, pp: 0 },
    items: [{ id: 'r', name: 'Rope', quantity: 1, notes: '' }],
  };

  it('asks for a character first', async () => {
    useCharacterStore.setState({ characters: {}, order: [] });
    mountPage(`/share#${await encodeShare('loot', loot)}`);
    expect(await screen.findByText('12 gp, Rope')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create a character' })).toHaveAttribute(
      'href',
      '/character/new/',
    );
    expect(screen.getByRole('button', { name: 'Add to the character' })).toBeDisabled();
  });

  it('adds the loot to the chosen character', async () => {
    const mira = { ...createCharacter('Mira'), id: 'mira', updatedAt: 1 };
    const tor = { ...createCharacter(' '), id: 'tor', updatedAt: 2 };
    useCharacterStore.setState({ characters: { mira, tor }, order: ['mira', 'tor'] });
    mountPage(`/share#${await encodeShare('loot', loot)}`);
    const select = await screen.findByRole('combobox', { name: 'Character' });
    expect(select).toHaveValue('tor');
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Mira', 'Unnamed']);
    fireEvent.change(select, { target: { value: 'mira' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to the character' }));
    expect(screen.getByTestId('where')).toHaveTextContent(
      '/character/mira/?tab=inventory',
    );
    expect(useCharacterStore.getState().characters.mira!.currency.gp).toBe(12);
  });

  it('reports a character that disappeared', async () => {
    const mira = { ...createCharacter('Mira'), id: 'mira' };
    useCharacterStore.setState({ characters: { mira }, order: ['mira'] });
    mountPage(`/share#${await encodeShare('loot', loot)}`);
    await screen.findByRole('combobox', { name: 'Character' });
    vi.spyOn(useCharacterStore, 'getState').mockReturnValue({
      ...useCharacterStore.getState(),
      characters: {},
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add to the character' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Choose a character to receive the loot.',
    );
  });
});

describe('shared schedule page', () => {
  it('explains the merge and opens the schedule', async () => {
    const meeting = {
      id: 'd1',
      date: '2999-01-05',
      time: '',
      hours: null,
      title: 'Temple',
      campaign: '',
      place: '',
      plan: '',
      recap: '',
      sessionId: null,
      createdAt: 1,
      updatedAt: 1,
    };
    mountPage(
      `/share#${await encodeShare('schedule', { name: 'Thymera', meetings: [meeting] })}`,
    );
    expect(await screen.findByText('Dates: 1, next on Sat, Jan 5, 2999')).toBeVisible();
    expect(screen.getByText(/The dates go to your Session Schedule/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Add to my Fumble' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/schedule/');
  });
  it('adds a shared campaign and puts it in use', async () => {
    setExtras(false);
    mountPage(
      `/share#${await encodeShare('campaign', testProfile({ id: 'dm', name: 'Strahd', sources: ['XPHB'], blocked: [{ id: 'a', name: 'A', category: 'spells' }], multiclass: false }))}`,
    );
    expect(
      await screen.findByText('Sources: 1, Blocked: 1, No multiclassing'),
    ).toBeVisible();
    expect(screen.getByText(/added to your campaigns and put in use/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Add to my Fumble' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/campaigns/');
    expect(activeProfile()).toMatchObject({ name: 'Strahd', sources: ['XPHB'] });
    expect(activeProfile()!.id).not.toBe('dm');
  });

  it('describes a campaign that allows everything and rejects a broken one', async () => {
    useCampaignStore.setState({
      profiles: Array.from({ length: PROFILE_LIMIT }, (_, index) =>
        testProfile({ id: `p${index}` }),
      ),
    });
    mountPage(`/share#${await encodeShare('campaign', testProfile({ name: 'Open' }))}`);
    expect(await screen.findByText('All sources')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Add to my Fumble' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/no room left/);
    setExtras(false);
  });

  it('refuses an old campaign link without an id', async () => {
    mountPage(`/share#1.campaign.j${btoa('{"name":"Broken"}').replace(/=+$/, '')}`);
    expect(await screen.findByText(/link is broken/)).toBeVisible();
  });
});

describe('repeated session zero answers', () => {
  const open = async (name: string, notes: string) => {
    const payload = await encodeShare('safety', { ...emptySheet(), name, notes });
    mountPage(`/share#${payload}`);
    fireEvent.click(await screen.findByRole('button', { name: /^Add/ }));
  };
  const notes = () => useSafetyStore.getState().responses.map((item) => item.notes);

  beforeEach(() => useSafetyStore.getState().reset());

  it('asks whether to replace the earlier answers', async () => {
    await open('Ana', 'First');
    await waitFor(() => expect(notes()).toEqual(['First']));
    cleanup();
    await open('Ana', 'Second');
    await waitFor(() =>
      expect(useDialogStore.getState().request?.message).toContain('Ana'),
    );
    await act(async () => useDialogStore.getState().respond(true));
    await waitFor(() => expect(notes()).toEqual(['Second']));
    cleanup();
    await open('Ana', 'Third');
    await waitFor(() => expect(useDialogStore.getState().request).not.toBeNull());
    await act(async () => useDialogStore.getState().respond(false));
    await waitFor(() => expect(notes()).toEqual(['Second', 'Third']));
  });

  it('names a player without a name', async () => {
    await open('', 'Same');
    await waitFor(() => expect(notes()).toEqual(['Same']));
    cleanup();
    await open('', 'Same');
    await waitFor(() =>
      expect(useDialogStore.getState().request?.message).toContain('unnamed player'),
    );
    await act(async () => useDialogStore.getState().respond(true));
    await waitFor(() => expect(notes()).toEqual(['Same']));
  });
});
