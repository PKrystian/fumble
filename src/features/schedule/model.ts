export const SCHEDULE_KEY = 'fumble-schedule';
export const SCHEDULE_VERSION = 1;
export const MEETING_LIMIT = 500;
export const REPEAT_LIMIT = 26;
export const REPEAT_STEPS = [0, 7, 14, 28] as const;
export const TEXT_LIMITS = {
  title: 200,
  campaign: 120,
  place: 300,
  plan: 5000,
  recap: 20000,
} as const;

export interface Meeting {
  id: string;
  date: string;
  time: string;
  hours: number | null;
  title: string;
  campaign: string;
  place: string;
  plan: string;
  recap: string;
  sessionId: string | null;
  createdAt: number;
  updatedAt: number;
}

export type MeetingFields = Omit<Meeting, 'id' | 'createdAt' | 'updatedAt' | 'sessionId'>;

export interface ScheduleData {
  meetings: Meeting[];
}

export interface SharedSchedule {
  name: string;
  meetings: Meeting[];
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit;
}

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isTime(value: unknown): value is string {
  return (
    value === '' || (typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value))
  );
}

export function isHours(value: unknown): value is number | null {
  return (
    value === null ||
    (typeof value === 'number' && value > 0 && value <= 24 && Number.isInteger(value * 4))
  );
}

export function isMeeting(value: unknown): value is Meeting {
  return (
    record(value) &&
    typeof value.id === 'string' &&
    Boolean(value.id.trim()) &&
    value.id.length <= 200 &&
    isDate(value.date) &&
    isTime(value.time) &&
    isHours(value.hours) &&
    text(value.title, TEXT_LIMITS.title) &&
    text(value.campaign, TEXT_LIMITS.campaign) &&
    text(value.place, TEXT_LIMITS.place) &&
    text(value.plan, TEXT_LIMITS.plan) &&
    text(value.recap, TEXT_LIMITS.recap) &&
    (value.sessionId === null || text(value.sessionId, 200)) &&
    Number.isFinite(value.createdAt) &&
    Number.isFinite(value.updatedAt)
  );
}

function meetingList(value: unknown): value is Meeting[] {
  return (
    Array.isArray(value) &&
    value.length <= MEETING_LIMIT &&
    value.every(isMeeting) &&
    new Set(value.map((meeting) => meeting.id)).size === value.length
  );
}

export function isScheduleData(value: unknown): value is ScheduleData {
  return record(value) && meetingList(value.meetings);
}

export function isScheduleBackup(
  value: unknown,
): value is { state: ScheduleData; version: number } {
  return (
    record(value) && value.version === SCHEDULE_VERSION && isScheduleData(value.state)
  );
}

export function isSharedSchedule(value: unknown): value is SharedSchedule {
  return (
    record(value) &&
    text(value.name, TEXT_LIMITS.campaign) &&
    meetingList(value.meetings) &&
    value.meetings.length > 0
  );
}

export function emptySchedule(): ScheduleData {
  return { meetings: [] };
}

export function localDate(time = Date.now()): string {
  const date = new Date(time);
  return new Date(time - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const value = new Date(date + 'T00:00:00Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000,
  );
}

export function repeatedFields(fields: MeetingFields, index: number): MeetingFields {
  if (index === 0) return fields;
  const numbered = /^(\D*)(\d+)/.exec(fields.title);
  return {
    ...fields,
    title: numbered ? `${numbered[1]}${Number(numbered[2]) + index}` : fields.title,
    plan: '',
    recap: '',
  };
}

export function repeatDates(date: string, step: number, count: number): string[] {
  const total = step > 0 ? Math.min(Math.max(1, count), REPEAT_LIMIT) : 1;
  return Array.from({ length: total }, (_, index) => addDays(date, index * step));
}

function compare(a: Meeting, b: Meeting) {
  return (
    a.date.localeCompare(b.date) ||
    (a.time || '99').localeCompare(b.time || '99') ||
    a.createdAt - b.createdAt
  );
}

export function splitMeetings(meetings: Meeting[], today: string) {
  const sorted = [...meetings].sort(compare);
  return {
    upcoming: sorted.filter((meeting) => meeting.date >= today),
    past: sorted.filter((meeting) => meeting.date < today).reverse(),
  };
}

export function monthCells(month: string, weekStart: 0 | 1): (string | null)[] {
  const first = new Date(month + '-01T00:00:00Z');
  const lead = (first.getUTCDay() - weekStart + 7) % 7;
  const next = new Date(first);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const length = Math.round((next.getTime() - first.getTime()) / 86_400_000);
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let day = 0; day < length; day += 1) cells.push(addDays(month + '-01', day));
  while (cells.length % 7) cells.push(null);
  return cells;
}

export function shiftMonth(month: string, offset: number): string {
  const value = new Date(month + '-01T00:00:00Z');
  value.setUTCMonth(value.getUTCMonth() + offset);
  return value.toISOString().slice(0, 7);
}

export function forPlayers(meeting: Meeting): Meeting {
  return { ...meeting, plan: '', sessionId: null };
}

export function mergeShared(current: Meeting[], shared: Meeting[]): Meeting[] | null {
  const byId = new Map(current.map((meeting) => [meeting.id, meeting]));
  const merged = [...current];
  for (const incoming of shared) {
    const existing = byId.get(incoming.id);
    const next = existing
      ? { ...incoming, plan: existing.plan, sessionId: existing.sessionId }
      : forPlayers(incoming);
    const index = merged.findIndex((meeting) => meeting.id === incoming.id);
    if (index >= 0) merged[index] = next;
    else merged.push(next);
  }
  return merged.length > MEETING_LIMIT ? null : merged;
}

function escapeIcs(value: string) {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function fold(line: string) {
  const parts: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    parts.push(rest.slice(0, 74));
    rest = ' ' + rest.slice(74);
  }
  parts.push(rest);
  return parts.join('\r\n');
}

function stamp(date: string, time: string) {
  return date.replace(/-/g, '') + 'T' + time.replace(':', '') + '00';
}

function endOf(date: string, time: string, hours: number) {
  const [h, m] = time.split(':').map(Number);
  const minutes = h! * 60 + m! + Math.round(hours * 60);
  const day = addDays(date, Math.floor(minutes / 1440));
  const rest = minutes % 1440;
  return stamp(
    day,
    String(Math.floor(rest / 60)).padStart(2, '0') +
      ':' +
      String(rest % 60).padStart(2, '0'),
  );
}

export function meetingName(meeting: Meeting, fallback: string) {
  return meeting.title.trim() || meeting.campaign.trim() || fallback;
}

export function toIcs(meetings: Meeting[], fallback: string, now = Date.now()): string {
  const created = new Date(now).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Fumble//Session schedule//EN',
    'CALSCALE:GREGORIAN',
  ];
  for (const meeting of [...meetings].sort(compare)) {
    lines.push('BEGIN:VEVENT', `UID:${meeting.id}@fumble`, `DTSTAMP:${created}`);
    if (meeting.time) {
      lines.push(`DTSTART:${stamp(meeting.date, meeting.time)}`);
      lines.push(`DTEND:${endOf(meeting.date, meeting.time, meeting.hours ?? 4)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${meeting.date.replace(/-/g, '')}`);
      lines.push(`DTEND;VALUE=DATE:${addDays(meeting.date, 1).replace(/-/g, '')}`);
    }
    lines.push(`SUMMARY:${escapeIcs(meetingName(meeting, fallback))}`);
    if (meeting.place.trim()) lines.push(`LOCATION:${escapeIcs(meeting.place.trim())}`);
    const description = [meeting.campaign.trim(), meeting.recap.trim()]
      .filter(Boolean)
      .join('\n\n');
    if (description) lines.push(`DESCRIPTION:${escapeIcs(description)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

export function meetingFields(meeting: Meeting): MeetingFields {
  const { date, time, hours, title, campaign, place, plan, recap } = meeting;
  return { date, time, hours, title, campaign, place, plan, recap };
}
