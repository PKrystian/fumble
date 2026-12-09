import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSessionStore, type Session } from '@/features/session-log/store';
import { useDiscordSettings } from '@/features/discord/settings';
import { MEETING_LIMIT, type Meeting } from './model';
import { SchedulePage } from './SchedulePage';
import { useScheduleStore } from './store';

vi.mock('@/seo/useSeo', () => ({ useSeo: vi.fn() }));
const download = vi.hoisted(() => vi.fn());
vi.mock('@/features/session-log/journal', () => ({ downloadJournalFile: download }));
vi.mock('@/features/share/ShareButton', () => ({
  ShareButton: ({
    entry,
  }: {
    entry: { data: { name: string; meetings: Meeting[] } };
  }) => (
    <button type="button" data-meetings={JSON.stringify(entry.data.meetings)}>
      Share {entry.data.name}
    </button>
  ),
}));

const discord = vi.hoisted(() => vi.fn());
vi.mock('@/features/discord/webhook', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/discord/webhook')>()),
  sendToDiscord: discord,
}));

const NOW = Date.parse('2026-12-04T12:00:00');

function meeting(patch: Partial<Meeting> = {}): Meeting {
  return {
    id: 'm1',
    date: '2026-12-10',
    time: '18:00',
    hours: 4,
    title: 'Sunken Temple',
    campaign: 'Thymera',
    place: 'Discord',
    plan: 'Ambush',
    recap: '',
    sessionId: null,
    createdAt: 1,
    updatedAt: 1,
    ...patch,
  };
}

function session(patch: Partial<Session> = {}): Session {
  return {
    id: 's1',
    title: 'Logged night',
    createdAt: NOW,
    durationMs: 0,
    notes: '',
    entries: [],
    sessionDate: '2026-12-01',
    campaign: 'Thymera',
    summary: 'The party found the key.',
    ...patch,
  };
}

function seed(meetings: Meeting[], sessions: Session[] = []) {
  useScheduleStore.setState({ meetings });
  useSessionStore.setState({ sessions, selectedSessionId: null });
}

function open(path = '/schedule') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <SchedulePage />
    </MemoryRouter>,
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  download.mockReset();
  seed([]);
});

afterEach(() => vi.restoreAllMocks());

describe('session schedule', () => {
  it('starts empty and adds repeated dates with validation', async () => {
    const user = userEvent.setup();
    open();
    expect(screen.getByText(/No upcoming session/)).toBeVisible();
    expect(screen.getByText('No upcoming dates.')).toBeVisible();
    expect(screen.getByText('No past dates yet.')).toBeVisible();
    expect(button('Download dates (.ics)')).toBeDisabled();
    expect(screen.queryByRole('button', { name: /^Share/ })).toBeNull();
    await user.click(button('Add date'));
    const dialog = screen.getByRole('dialog');
    const date = within(dialog).getByLabelText('Date');
    expect(date).toHaveValue('2026-12-04');
    await user.clear(date);
    await user.type(within(dialog).getByLabelText('Length in hours'), 'abc');
    await user.click(within(dialog).getByRole('button', { name: 'Add date' }));
    expect(date).toHaveFocus();
    expect(date).toHaveAccessibleDescription('Choose a valid date.');
    fireEvent.change(date, { target: { value: '2026-12-11' } });
    await user.click(within(dialog).getByRole('button', { name: 'Add date' }));
    const hours = within(dialog).getByLabelText('Length in hours');
    expect(hours).toHaveFocus();
    await user.clear(hours);
    await user.type(hours, '3,5');
    fireEvent.change(within(dialog).getByLabelText('Start time'), {
      target: { value: '18:30' },
    });
    await user.type(within(dialog).getByLabelText('Title'), '  Temple  ');
    await user.type(within(dialog).getByLabelText('Campaign'), 'Thymera');
    await user.type(within(dialog).getByLabelText('Place or link'), 'Discord');
    await user.type(within(dialog).getByLabelText('Plan for the DM'), 'Ambush');
    await user.type(within(dialog).getByLabelText('Recap for players'), 'Bring dice');
    await user.selectOptions(within(dialog).getByLabelText('Repeat'), '7');
    const total = within(dialog).getByLabelText('Number of dates');
    await user.clear(total);
    await user.type(total, '30');
    await user.click(within(dialog).getByRole('button', { name: 'Add date' }));
    expect(total).toHaveAccessibleDescription('Enter a whole number from 2 to 26.');
    await user.clear(total);
    await user.type(total, '3');
    await user.click(within(dialog).getByRole('button', { name: 'Add date' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Dates added: 3.')).toBeVisible();
    expect(useScheduleStore.getState().meetings).toMatchObject([
      {
        date: '2026-12-11',
        time: '18:30',
        hours: 3.5,
        title: 'Temple',
        plan: 'Ambush',
        recap: 'Bring dice',
      },
      { date: '2026-12-18' },
      { date: '2026-12-25' },
    ]);
    const next = screen.getByRole('region', { name: 'Next session' });
    expect(next).toHaveTextContent('Temple');
    expect(next).toHaveTextContent('Days to go: 7');
    expect(screen.getByRole('heading', { name: 'Upcoming (3)' })).toBeVisible();
    expect(
      screen.getByRole('button', {
        name: 'Friday, December 11, 2026, planned sessions: 1',
      }),
    ).toBeVisible();
    await user.click(button('Download dates (.ics)'));
    expect(download).toHaveBeenCalledWith(
      expect.stringContaining('SUMMARY:Temple'),
      'fumble-schedule.ics',
      'text/calendar',
    );
    const shared = JSON.parse(button('Share Session Schedule').dataset.meetings!);
    expect(shared).toHaveLength(3);
    expect(shared[0]).toMatchObject({ plan: '', sessionId: null });
  });

  it('shows today and tomorrow, edits, removes, and restores dates', async () => {
    const user = userEvent.setup();
    seed([
      meeting({ id: 'a', date: '2026-12-04', title: 'Tonight' }),
      meeting({ id: 'b', date: '2026-12-05', title: '', campaign: 'Other' }),
    ]);
    open();
    expect(screen.getByRole('region', { name: 'Next session' })).toHaveTextContent(
      'Today',
    );
    await user.click(button('Edit Tonight'));
    const dialog = screen.getByRole('dialog', { name: 'Edit session date' });
    expect(within(dialog).queryByLabelText('Repeat')).toBeNull();
    const title = within(dialog).getByLabelText('Title');
    await user.clear(title);
    await user.type(title, 'Renamed');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Date saved.')).toBeVisible();
    expect(useScheduleStore.getState().meetings[0]).toMatchObject({
      id: 'a',
      title: 'Renamed',
      plan: 'Ambush',
    });
    await user.click(button('Remove Renamed'));
    expect(screen.getByText('Removed Renamed.')).toBeVisible();
    expect(screen.getByRole('region', { name: 'Next session' })).toHaveTextContent(
      'Tomorrow',
    );
    expect(screen.getByRole('heading', { name: 'Other' })).toBeVisible();
    await user.click(button('Undo'));
    expect(useScheduleStore.getState().meetings.map((item) => item.id)).toEqual([
      'a',
      'b',
    ]);
    await user.click(button('Edit Other'));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('sends the next session to Discord', async () => {
    const user = userEvent.setup();
    discord.mockReset();
    discord.mockResolvedValue(true);
    useDiscordSettings
      .getState()
      .setUrl('https://discord.com/api/webhooks/123456/abcdefghijklmnopqrstuvwxyz');
    seed([meeting({ hours: 0, place: '', time: '' })]);
    open();
    await user.click(button('Send to Discord'));
    expect(discord.mock.calls[0]![0].embeds[0]).toMatchObject({
      title: 'Next session: Sunken Temple',
    });
    expect(discord.mock.calls[0]![0].embeds[0].description).not.toContain('\n');
    act(() => seed([meeting()]));
    await user.click(button('Send to Discord'));
    expect(discord.mock.calls[1]![0].embeds[0].description).toMatch(
      /18:00\n4 h\nDiscord$/,
    );
    useDiscordSettings.getState().clear();
  });

  it('links past dates to the session log and copies the recap', async () => {
    const user = userEvent.setup();
    seed(
      [
        meeting({ id: 'linked', date: '2026-12-01', sessionId: 's1', recap: '' }),
        meeting({ id: 'lost', date: '2026-11-24', title: 'Lost', sessionId: 'gone' }),
        meeting({ id: 'plain', date: '2026-11-17', title: 'Plain', campaign: '' }),
      ],
      [
        session(),
        session({
          id: 's2',
          title: '',
          sessionDate: '2026-11-17',
          summary: '',
          notes: '',
        }),
      ],
    );
    open();
    expect(screen.getByRole('heading', { name: 'Past (3)' })).toBeVisible();
    expect(screen.getByText('The party found the key.')).toBeVisible();
    await user.click(button('Use as player recap'));
    expect(useScheduleStore.getState().meetings[0]!.recap).toBe(
      'The party found the key.',
    );
    expect(screen.queryByRole('button', { name: 'Use as player recap' })).toBeNull();
    expect(screen.getByText(/linked session log entry was deleted/)).toBeVisible();
    const selects = screen.getAllByLabelText('Session log entry');
    expect(
      within(selects[2]!)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([
      'Not linked',
      'Untitled session (Tue, Nov 17, 2026)',
      'Logged night (Tue, Dec 1, 2026)',
    ]);
    await user.selectOptions(selects[2]!, 's2');
    expect(
      screen.getByText('The linked entry has no summary or notes yet.'),
    ).toBeVisible();
    await user.selectOptions(screen.getAllByLabelText('Session log entry')[2]!, '');
    expect(useScheduleStore.getState().meetings[2]!.sessionId).toBeNull();
    const create = screen.getAllByRole('button', { name: 'Create a session log entry' });
    await user.click(create[0]!);
    const created = useSessionStore.getState().sessions[0]!;
    expect(created).toMatchObject({
      title: 'Lost',
      sessionDate: '2026-11-24',
      campaign: 'Thymera',
    });
    expect(useScheduleStore.getState().meetings[1]!.sessionId).toBe(created.id);
    await user.click(screen.getAllByRole('link', { name: 'Open in Session Log' })[0]!);
    expect(useSessionStore.getState().selectedSessionId).toBe('s1');
  });

  it('browses months, shows a chosen day, and filters by campaign', async () => {
    const user = userEvent.setup();
    const noCampaign = session({ id: 's4', title: ' ', summary: '', notes: '' });
    delete noCampaign.campaign;
    seed(
      [
        meeting({ id: 'dec', date: '2026-12-01', sessionId: 's1' }),
        meeting({ id: 'jan', date: '2027-01-08', campaign: 'Other', title: 'Jan' }),
      ],
      [
        session(),
        session({ id: 's3', title: 'Side', summary: '', notes: 'Notes only' }),
        noCampaign,
      ],
    );
    open();
    expect(screen.getByRole('heading', { name: 'January 2027' })).toBeVisible();
    await user.click(button('Previous month'));
    expect(screen.getByRole('heading', { name: 'December 2026' })).toBeVisible();
    const today = button(/^Friday, December 4, 2026/);
    expect(today).toHaveAttribute('aria-current', 'date');
    await user.click(today);
    expect(screen.getByText('Nothing planned or logged on this day.')).toBeVisible();
    const day = button(
      'Tuesday, December 1, 2026, planned sessions: 1, session log entries: 3',
    );
    await user.click(day);
    expect(day).toHaveAttribute('aria-pressed', 'true');
    const panel = screen.getByRole('region', { name: 'Tuesday, December 1, 2026' });
    expect(within(panel).getByText('Session log entry, linked to a date')).toBeVisible();
    expect(within(panel).getAllByText('Session log entry')).toHaveLength(3);
    expect(within(panel).getByText('Notes only')).toBeVisible();
    await user.click(button('Add date'));
    expect(within(screen.getByRole('dialog')).getByLabelText('Date')).toHaveValue(
      '2026-12-01',
    );
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }),
    );
    await user.click(day);
    expect(
      screen.queryByRole('region', { name: 'Tuesday, December 1, 2026' }),
    ).toBeNull();
    await user.click(button('Next month'));
    await user.click(button('Next month'));
    expect(screen.getByRole('heading', { name: 'February 2027' })).toBeVisible();
    await user.click(button('This month'));
    expect(screen.getByRole('heading', { name: 'December 2026' })).toBeVisible();
    await user.selectOptions(screen.getByLabelText('Campaign'), 'Other');
    expect(screen.getByRole('heading', { name: 'Past (0)' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Upcoming (1)' })).toBeVisible();
    expect(button('Share Other')).toBeVisible();
    expect(button('Tuesday, December 1, 2026')).toBeVisible();
  });

  it('starts weeks on Monday in Polish', () => {
    seed([meeting({ date: '2026-12-07' })]);
    open('/pl/schedule');
    expect(screen.getByRole('heading', { name: 'grudzień 2026' })).toBeVisible();
    const names = screen.getAllByText(/^(pon\.|wt\.|śr\.|czw\.|pt\.|sob\.|niedz\.)$/);
    expect(names[0]).toHaveTextContent('pon.');
    expect(screen.getByRole('region', { name: 'Następna sesja' })).toHaveTextContent(
      'Dni do sesji: 3',
    );
  });

  it('stops adding at the limit and reports a partial add', async () => {
    const user = userEvent.setup();
    seed(
      Array.from({ length: MEETING_LIMIT - 1 }, (_, i) =>
        meeting({ id: 'x' + i, date: '2026-10-01' }),
      ),
    );
    open();
    await user.click(button('Add date'));
    const dialog = screen.getByRole('dialog');
    await user.selectOptions(within(dialog).getByLabelText('Repeat'), '14');
    await user.click(within(dialog).getByRole('button', { name: 'Add date' }));
    expect(
      screen.getByText('Dates added: 1. The schedule holds up to 500 dates.'),
    ).toBeVisible();
    expect(button('Add date')).toBeDisabled();
    act(() => useScheduleStore.setState({ meetings: [] }));
    expect(button('Add date')).toBeEnabled();
  });
});
