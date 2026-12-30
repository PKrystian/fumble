import { useState } from 'react';
import { CalendarPlus, Download, Undo2 } from 'lucide-react';
import { downloadJournalFile } from '@/features/session-log/journal';
import { useSessionStore } from '@/features/session-log/store';
import { ShareButton } from '@/features/share/ShareButton';
import { DiscordShareButton } from '@/features/discord/DiscordShareButton';
import { textMessage } from '@/features/discord/messages';
import { Button, Select } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { dateText } from './format';
import { MeetingCard, SessionLink } from './MeetingCard';
import { sessionDate, sessionRecap } from './sessions';
import { MeetingDialog } from './MeetingDialog';
import { MonthCalendar } from './MonthCalendar';
import {
  MEETING_LIMIT,
  daysBetween,
  forPlayers,
  localDate,
  meetingFields,
  meetingName,
  splitMeetings,
  toIcs,
  type Meeting,
  type MeetingFields,
} from './model';
import { useScheduleStore } from './store';

function count(dates: string[]) {
  const map = new Map<string, number>();
  for (const date of dates) map.set(date, (map.get(date) ?? 0) + 1);
  return map;
}

export function SchedulePage() {
  const { t, locale } = useT();
  useSeo(t('seo.pageTitles.schedule'), t('seo.pageDescriptions.schedule'));
  const today = localDate();
  const meetings = useScheduleStore((state) => state.meetings);
  const sessions = useSessionStore((state) => state.sessions);
  const [campaign, setCampaign] = useState('');
  const [dialog, setDialog] = useState<'new' | Meeting | null>(null);
  const [removed, setRemoved] = useState<{ meeting: Meeting; index: number } | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const campaigns = [
    ...new Set(
      [...meetings, ...sessions]
        .map((item) => (item.campaign ?? '').trim())
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, locale));
  const active = campaigns.includes(campaign) ? campaign : '';
  const shown = meetings.filter((meeting) => !active || meeting.campaign === active);
  const logged = sessions.filter((session) => !active || session.campaign === active);
  const { upcoming, past } = splitMeetings(shown, today);
  const next = upcoming[0];
  const [month, setMonth] = useState((next?.date ?? today).slice(0, 7));
  const linkedIds = new Set(meetings.map((meeting) => meeting.sessionId));
  const dayMeetings = selected
    ? shown.filter((meeting) => meeting.date === selected)
    : [];
  const daySessions = selected
    ? logged.filter((session) => sessionDate(session) === selected)
    : [];
  const fallback = t('schedule.untitled');

  const save = (fields: MeetingFields, step: number, total: number) => {
    if (dialog && dialog !== 'new') {
      useScheduleStore.getState().update(dialog.id, fields);
      setMessage(t('schedule.saved'));
    } else {
      const added = useScheduleStore.getState().add(fields, step, total);
      setMessage(
        added.length < total
          ? t('schedule.addedPartly', { count: added.length, limit: MEETING_LIMIT })
          : t('schedule.added', { count: added.length }),
      );
    }
    setMonth(fields.date.slice(0, 7));
    setDialog(null);
  };
  const remove = (meeting: Meeting) => {
    setRemoved(useScheduleStore.getState().remove(meeting.id));
    setMessage(null);
  };
  const card = (meeting: Meeting) => (
    <MeetingCard
      key={meeting.id}
      meeting={meeting}
      past={meeting.date < today}
      sessions={sessions}
      onEdit={() => setDialog(meeting)}
      onRemove={() => remove(meeting)}
    />
  );
  const blank: MeetingFields = {
    date: selected ?? today,
    time: next?.time ?? '',
    hours: next?.hours ?? null,
    title: '',
    campaign: active,
    place: next?.place ?? '',
    plan: '',
    recap: '',
  };

  return (
    <div className="page-shell space-y-6">
      <header>
        <h1 className="page-title">{t('schedule.title')}</h1>
        <p className="page-description">{t('schedule.description')}</p>
      </header>

      <section className={panelClass('space-y-2 p-4')} aria-labelledby="schedule-next">
        <h2 id="schedule-next" className="panel-title">
          {t('schedule.next')}
        </h2>
        {next ? (
          <>
            <p className="text-lg font-semibold text-ink-50 [overflow-wrap:anywhere]">
              {meetingName(next, fallback)}
            </p>
            <p className="text-sm text-ink-200">
              {[dateText(next.date, locale, true), next.time, next.place]
                .filter(Boolean)
                .join(', ')}
            </p>
            <p className="badge self-start">
              {next.date === today
                ? t('schedule.today')
                : daysBetween(today, next.date) === 1
                  ? t('schedule.tomorrow')
                  : t('schedule.inDays', { count: daysBetween(today, next.date) })}
            </p>
            <DiscordShareButton
              size="sm"
              build={() =>
                textMessage(
                  t('discord.messages.session', { name: meetingName(next, fallback) }),
                  [
                    dateText(next.date, locale, true),
                    next.time,
                    next.hours
                      ? t('discord.messages.hours', {
                          hours: next.hours.toLocaleString(locale),
                        })
                      : '',
                    next.place,
                  ]
                    .filter(Boolean)
                    .join('\n'),
                )
              }
            />
          </>
        ) : (
          <p className="empty-state">{t('schedule.noNext')}</p>
        )}
      </section>

      <div className="header-actions sm:items-end">
        <label className="block min-w-0 space-y-1">
          <span className="field-label">{t('schedule.campaign')}</span>
          <Select value={active} onChange={(event) => setCampaign(event.target.value)}>
            <option value="">{t('schedule.allCampaigns')}</option>
            {campaigns.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
        </label>
        <Button
          variant="primary"
          disabled={meetings.length >= MEETING_LIMIT}
          onClick={() => setDialog('new')}
        >
          <CalendarPlus size={16} aria-hidden="true" />
          {t('schedule.add')}
        </Button>
        {shown.length > 0 && (
          <ShareButton
            entry={{
              kind: 'schedule',
              data: {
                name: active || t('schedule.title'),
                meetings: shown.map(forPlayers),
              },
            }}
          />
        )}
        <Button
          disabled={upcoming.length === 0}
          onClick={() =>
            downloadJournalFile(
              toIcs(upcoming, fallback),
              'fumble-schedule.ics',
              'text/calendar',
            )
          }
        >
          <Download size={16} aria-hidden="true" />
          {t('schedule.ics')}
        </Button>
      </div>
      {upcoming.length > 0 && (
        <p className="text-sm text-ink-300">{t('schedule.shareHint')}</p>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {removed && (
        <div className="notice flex flex-wrap items-center gap-2">
          <span role="status">
            {t('schedule.removed', { name: meetingName(removed.meeting, fallback) })}
          </span>
          <Button
            size="sm"
            onClick={() => {
              useScheduleStore.getState().restore(removed.meeting, removed.index);
              setRemoved(null);
            }}
          >
            <Undo2 size={16} aria-hidden="true" /> {t('schedule.undo')}
          </Button>
        </div>
      )}

      <MonthCalendar
        month={month}
        today={today}
        selected={selected}
        meetings={count(shown.map((meeting) => meeting.date))}
        sessions={count(logged.map(sessionDate))}
        onMonth={setMonth}
        onSelect={setSelected}
      />

      {selected && (
        <section className="space-y-3" aria-labelledby="schedule-day">
          <h2 id="schedule-day" className="panel-title">
            {dateText(selected, locale, true)}
          </h2>
          {dayMeetings.length === 0 && daySessions.length === 0 && (
            <p className="empty-state">{t('schedule.dayEmpty')}</p>
          )}
          {dayMeetings.length > 0 && (
            <ul className="space-y-2">{dayMeetings.map(card)}</ul>
          )}
          {daySessions.length > 0 && (
            <ul className="space-y-2">
              {daySessions.map((session) => (
                <li key={session.id} className={panelClass('min-w-0 space-y-2 p-3')}>
                  <p className="text-xs font-semibold uppercase text-ink-300">
                    {t(
                      linkedIds.has(session.id)
                        ? 'schedule.loggedLinked'
                        : 'schedule.logged',
                    )}
                  </p>
                  <h3 className="font-semibold text-ink-50 [overflow-wrap:anywhere]">
                    {session.title.trim() || t('sessionLog.untitled')}
                  </h3>
                  {sessionRecap(session) && (
                    <p className="line-clamp-6 whitespace-pre-wrap text-sm text-ink-200 [overflow-wrap:anywhere]">
                      {sessionRecap(session)}
                    </p>
                  )}
                  <SessionLink session={session} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="space-y-3" aria-labelledby="schedule-upcoming">
        <h2 id="schedule-upcoming" className="panel-title">
          {t('schedule.upcoming', { count: upcoming.length })}
        </h2>
        {upcoming.length === 0 ? (
          <p className="empty-state">{t('schedule.noUpcoming')}</p>
        ) : (
          <ul className="space-y-2">{upcoming.map(card)}</ul>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="schedule-past">
        <h2 id="schedule-past" className="panel-title">
          {t('schedule.past', { count: past.length })}
        </h2>
        {past.length === 0 ? (
          <p className="empty-state">{t('schedule.noPast')}</p>
        ) : (
          <ul className="space-y-2">{past.map(card)}</ul>
        )}
      </section>

      {dialog && (
        <MeetingDialog
          initial={dialog === 'new' ? blank : meetingFields(dialog)}
          campaigns={campaigns}
          editing={dialog !== 'new'}
          onSave={save}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
