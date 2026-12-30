import { beforeEach, describe, expect, it } from 'vitest';
import { useSessionStore } from '@/features/session-log/store';
import { dateText, monthText, weekdayNames, whenText } from './format';
import {
  MEETING_LIMIT,
  SCHEDULE_KEY,
  addDays,
  daysBetween,
  forPlayers,
  isDate,
  isHours,
  isMeeting,
  isScheduleBackup,
  isScheduleData,
  isSharedSchedule,
  isTime,
  localDate,
  meetingFields,
  meetingName,
  mergeShared,
  monthCells,
  repeatDates,
  repeatedFields,
  shiftMonth,
  splitMeetings,
  toIcs,
  type Meeting,
} from './model';
import { sessionDate, sessionRecap } from './sessions';
import { useScheduleStore } from './store';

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

beforeEach(() => useScheduleStore.setState({ meetings: [] }));

describe('schedule values', () => {
  it('validates dates, times, and lengths', () => {
    expect(isDate('2026-02-28')).toBe(true);
    expect(isDate('2026-02-30')).toBe(false);
    expect(isDate('2026-2-3')).toBe(false);
    expect(isDate(5)).toBe(false);
    expect(isTime('')).toBe(true);
    expect(isTime('23:59')).toBe(true);
    expect(isTime('24:00')).toBe(false);
    expect(isTime(null)).toBe(false);
    expect(isHours(null)).toBe(true);
    expect(isHours(2.25)).toBe(true);
    expect(isHours(2.2)).toBe(false);
    expect(isHours(0)).toBe(false);
    expect(isHours(25)).toBe(false);
  });

  it('validates meetings, stored data, backups, and shared schedules', () => {
    expect(isMeeting(meeting())).toBe(true);
    expect(isMeeting(meeting({ sessionId: 's1' }))).toBe(true);
    for (const patch of [
      { id: ' ' },
      { date: 'x' },
      { time: '7pm' },
      { hours: -1 },
      { title: 'x'.repeat(201) },
      { plan: 5 as never },
      { sessionId: 3 as never },
      { createdAt: Number.NaN },
    ])
      expect(isMeeting(meeting(patch))).toBe(false);
    expect(isMeeting([])).toBe(false);
    expect(isScheduleData({ meetings: [meeting(), meeting({ id: 'm2' })] })).toBe(true);
    expect(isScheduleData({ meetings: [meeting(), meeting()] })).toBe(false);
    expect(
      isScheduleData({
        meetings: Array.from({ length: MEETING_LIMIT + 1 }, (_, i) =>
          meeting({ id: 'x' + i }),
        ),
      }),
    ).toBe(false);
    expect(isScheduleBackup({ version: 1, state: { meetings: [] } })).toBe(true);
    expect(isScheduleBackup({ version: 2, state: { meetings: [] } })).toBe(false);
    expect(isSharedSchedule({ name: 'Thymera', meetings: [meeting()] })).toBe(true);
    expect(isSharedSchedule({ name: 'Thymera', meetings: [] })).toBe(false);
    expect(isSharedSchedule({ name: 3, meetings: [meeting()] })).toBe(false);
  });

  it('counts days, repeats dates, and splits the schedule', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2026-12-04', '2026-12-25')).toBe(21);
    expect(repeatDates('2026-12-04', 0, 5)).toEqual(['2026-12-04']);
    expect(repeatDates('2026-12-04', 14, 3)).toEqual([
      '2026-12-04',
      '2026-12-18',
      '2027-01-01',
    ]);
    expect(repeatDates('2026-12-04', 7, 99)).toHaveLength(26);
    expect(repeatDates('2026-12-04', 7, 0)).toHaveLength(1);
    const late = meeting({ id: 'late', time: '' });
    const early = meeting({ id: 'early', time: '17:00' });
    const twin = meeting({ id: 'twin', time: '17:00', createdAt: 2 });
    const old = meeting({ id: 'old', date: '2026-11-01' });
    const older = meeting({ id: 'older', date: '2026-10-01' });
    const { upcoming, past } = splitMeetings(
      [late, older, twin, old, early],
      '2026-12-04',
    );
    expect(upcoming.map((item) => item.id)).toEqual(['early', 'twin', 'late']);
    expect(past.map((item) => item.id)).toEqual(['old', 'older']);
    expect(localDate(Date.parse('2026-12-04T12:00:00'))).toBe('2026-12-04');
  });

  it('lays out a month for both week starts', () => {
    const monday = monthCells('2026-12', 1);
    expect(monday.slice(0, 2)).toEqual([null, '2026-12-01']);
    expect(monday.length % 7).toBe(0);
    expect(monday.filter(Boolean)).toHaveLength(31);
    expect(monthCells('2026-12', 0).slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(monthCells('2026-02', 0)).toHaveLength(28);
    expect(monthCells('2026-02', 1)).toHaveLength(35);
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });

  it('strips DM plans for players and merges shared dates', () => {
    const own = meeting({ id: 'own' });
    const known = meeting({ id: 'known', plan: 'Mine', sessionId: 's1', recap: 'Old' });
    expect(forPlayers(own)).toMatchObject({ plan: '', sessionId: null });
    const merged = mergeShared(
      [own, known],
      [meeting({ id: 'known', recap: 'New', plan: '' }), meeting({ id: 'new' })],
    )!;
    expect(merged.map((item) => item.id)).toEqual(['own', 'known', 'new']);
    expect(merged[1]).toMatchObject({ recap: 'New', plan: 'Mine', sessionId: 's1' });
    expect(merged[2]).toMatchObject({ plan: '', sessionId: null });
    expect(
      mergeShared(
        Array.from({ length: MEETING_LIMIT }, (_, i) => meeting({ id: 'x' + i })),
        [meeting({ id: 'extra' })],
      ),
    ).toBeNull();
    expect(meetingFields(known)).toEqual({
      date: known.date,
      time: '18:00',
      hours: 4,
      title: 'Sunken Temple',
      campaign: 'Thymera',
      place: 'Discord',
      plan: 'Mine',
      recap: 'Old',
    });
  });

  it('writes calendar files with timed and all-day events', () => {
    const ics = toIcs(
      [
        meeting({
          id: 'night',
          time: '22:30',
          hours: 3.5,
          title: '',
          place: 'Anna; flat, 2',
          recap: 'Line one\nLine two',
        }),
        meeting({ id: 'day', time: '', title: '', campaign: '', place: '', hours: null }),
        meeting({
          id: 'plain',
          date: '2026-12-11',
          hours: null,
          campaign: '',
          recap: 'x'.repeat(100),
        }),
      ],
      'Session',
      Date.parse('2026-12-04T10:00:00Z'),
    );
    const lines = ics.split('\r\n');
    const utc = (time: string) =>
      new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, '');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTAMP:20261204T100000Z');
    expect(ics).toContain(
      `DTSTART:${utc('2026-12-10T22:30')}\r\nDTEND:${utc('2026-12-11T02:00')}`,
    );
    expect(ics).toContain('SUMMARY:Thymera');
    expect(ics).toContain('LOCATION:Anna\\; flat\\, 2');
    expect(ics).toContain('DESCRIPTION:Thymera\\n\\nLine one\\nLine two');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261211');
    expect(ics).toContain('SUMMARY:Session');
    expect(ics).toContain(
      `DTSTART:${utc('2026-12-11T18:00')}\r\nDTEND:${utc('2026-12-11T22:00')}`,
    );
    expect(lines.every((line) => line.length <= 75)).toBe(true);
    expect(lines.some((line) => line.startsWith(' '))).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(meetingName(meeting({ title: ' ', campaign: ' ' }), 'Session')).toBe(
      'Session',
    );
    expect(toIcs([meeting({ place: 'a\\b' })], 'S')).toContain('LOCATION:a\\\\b');
  });

  it('formats dates in both languages', () => {
    expect(dateText('2026-12-04', 'en')).toBe('Fri, Dec 4, 2026');
    expect(dateText('2026-12-04', 'pl', true)).toBe('piątek, 4 grudnia 2026');
    expect(monthText('2026-12', 'en')).toBe('December 2026');
    expect(weekdayNames('en', 0)[0]).toBe('Sun');
    expect(weekdayNames('pl', 1)[0]).toBe('pon.');
    expect(whenText(meeting(), 'en', '4 h')).toBe('Thu, Dec 10, 2026, 18:00, 4 h');
    expect(whenText(meeting({ time: '', hours: null }), 'en', '')).toBe(
      'Thu, Dec 10, 2026',
    );
  });

  it('reads the date and recap of a session log entry', () => {
    const base = {
      id: 's',
      title: 'S',
      createdAt: Date.parse('2026-11-02T12:00:00'),
      durationMs: 0,
      notes: ' Notes ',
      entries: [],
    };
    expect(sessionDate(base)).toBe('2026-11-02');
    expect(sessionDate({ ...base, sessionDate: '2026-11-05' })).toBe('2026-11-05');
    expect(sessionRecap(base)).toBe('Notes');
    expect(sessionRecap({ ...base, summary: ' Sum ' })).toBe('Sum');
    expect(useSessionStore.getState().sessions).toBeDefined();
  });
});

describe('schedule store', () => {
  it('adds repeated dates up to the limit, updates, removes, and restores', () => {
    const store = useScheduleStore.getState();
    const fields = meetingFields(meeting());
    const ids = store.add(fields, 7, 3);
    expect(ids).toHaveLength(3);
    const meetings = useScheduleStore.getState().meetings;
    expect(meetings.map((item) => item.date)).toEqual([
      '2026-12-10',
      '2026-12-17',
      '2026-12-24',
    ]);
    expect(meetings[0]).toMatchObject({ sessionId: null, plan: 'Ambush' });
    store.update(ids[1]!, { title: 'Changed' });
    expect(useScheduleStore.getState().meetings[1]!.title).toBe('Changed');
    expect(store.remove('missing')).toBeNull();
    const removed = store.remove(ids[0]!)!;
    expect(removed.index).toBe(0);
    store.restore(removed.meeting, removed.index);
    store.restore(removed.meeting, removed.index);
    expect(useScheduleStore.getState().meetings.map((item) => item.id)).toEqual(ids);
    useScheduleStore.setState({
      meetings: Array.from({ length: MEETING_LIMIT - 1 }, (_, i) =>
        meeting({ id: 'x' + i }),
      ),
    });
    expect(store.add(fields, 7, 3)).toHaveLength(1);
    expect(store.add(fields, 0, 1)).toHaveLength(0);
    expect(store.importShared([meeting({ id: 'extra' })])).toBe(false);
    useScheduleStore.setState({ meetings: [] });
    expect(store.importShared([meeting({ id: 'extra' })])).toBe(true);
    expect(useScheduleStore.getState().meetings[0]).toMatchObject({ plan: '' });
  });

  it('numbers repeated dates and leaves out private notes', () => {
    const fields = meeting({ title: 'Session 1: The Mine', plan: 'Secret', recap: 'x' });
    expect(repeatedFields(fields, 0)).toBe(fields);
    expect(repeatedFields(fields, 2)).toMatchObject({
      title: 'Session 3: The Mine',
      plan: '',
      recap: '',
    });
    expect(repeatedFields({ ...fields, title: 'Game night' }, 1).title).toBe(
      'Game night',
    );
    expect(repeatedFields({ ...fields, title: '13 warriors' }, 1).title).toBe(
      '13 warriors',
    );
    expect(repeatedFields({ ...fields, title: '4' }, 1).title).toBe('5');
    expect(repeatedFields({ ...fields, title: 'Sesja 3 Zamek' }, 1).title).toBe(
      'Sesja 4 Zamek',
    );
  });

  it('follows changes from another tab', async () => {
    localStorage.setItem(
      SCHEDULE_KEY,
      JSON.stringify({ state: { meetings: [meeting({ id: 'tab' })] }, version: 1 }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: SCHEDULE_KEY }));
    await useScheduleStore.persist.rehydrate();
    expect(useScheduleStore.getState().meetings.map((item) => item.id)).toEqual(['tab']);
    localStorage.removeItem(SCHEDULE_KEY);
  });

  it('keeps stored data only when it is valid', () => {
    const { merge } = useScheduleStore.persist.getOptions();
    const current = useScheduleStore.getState();
    expect(merge!({ meetings: [meeting()] }, current).meetings).toHaveLength(1);
    expect(merge!({ meetings: 'x' }, current)).toEqual(current);
  });
});
