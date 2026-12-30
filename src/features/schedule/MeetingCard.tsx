import { useId } from 'react';
import { BookOpen, Pencil, Trash2 } from 'lucide-react';
import { useSessionStore, type Session } from '@/features/session-log/store';
import { Button, IconButton, Select } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { dateText, whenText } from './format';
import { meetingName, type Meeting } from './model';
import { sessionDate, sessionRecap } from './sessions';
import { useScheduleStore } from './store';

export function SessionLink({ session }: { session: Session }) {
  const { t } = useT();
  return (
    <Link
      to="/session-log"
      className="back-link inline-flex items-center gap-1 text-sm"
      onClick={() => useSessionStore.getState().selectSession(session.id)}
    >
      <BookOpen size={14} aria-hidden="true" />
      {t('schedule.openSession')}
    </Link>
  );
}

export function MeetingCard({
  meeting,
  past,
  sessions,
  onEdit,
  onRemove,
}: {
  meeting: Meeting;
  past: boolean;
  sessions: Session[];
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { t, locale } = useT();
  const id = useId();
  const name = meetingName(meeting, t('schedule.untitled'));
  const linked = sessions.find((session) => session.id === meeting.sessionId);
  const recap = linked ? sessionRecap(linked) : '';
  const details = [meeting.title && meeting.campaign, meeting.place]
    .filter(Boolean)
    .join(', ');
  const options = [...sessions].sort(
    (a, b) =>
      Number(sessionDate(b) === meeting.date) - Number(sessionDate(a) === meeting.date) ||
      sessionDate(b).localeCompare(sessionDate(a)),
  );
  const update = useScheduleStore((state) => state.update);
  const createSession = () => {
    const store = useSessionStore.getState();
    const sessionId = store.addSession(name);
    store.updateSession(sessionId, {
      sessionDate: meeting.date,
      campaign: meeting.campaign,
    });
    update(meeting.id, { sessionId });
  };

  return (
    <li className={panelClass('min-w-0 space-y-3 p-3 sm:p-4')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
          <h3 className="text-base font-semibold text-ink-50">{name}</h3>
          <p className="text-sm text-ink-200 tabular-nums">
            {whenText(
              meeting,
              locale,
              t('schedule.hoursValue', {
                hours: (meeting.hours ?? 0).toLocaleString(locale),
              }),
            )}
          </p>
          {details && <p className="text-sm text-ink-300">{details}</p>}
        </div>
        <div className="flex items-center gap-1">
          <IconButton
            variant="ghost"
            size="sm"
            label={t('schedule.edit', { name })}
            onClick={onEdit}
          >
            <Pencil size={16} aria-hidden="true" />
          </IconButton>
          <IconButton
            variant="remove"
            size="sm"
            label={t('schedule.remove', { name })}
            onClick={onRemove}
          >
            <Trash2 size={16} aria-hidden="true" />
          </IconButton>
        </div>
      </div>
      {meeting.plan.trim() && (
        <div className="space-y-1">
          <p className="field-label">{t('schedule.plan')}</p>
          <p className="whitespace-pre-wrap text-sm text-ink-200 [overflow-wrap:anywhere]">
            {meeting.plan}
          </p>
        </div>
      )}
      {meeting.recap.trim() && (
        <div className="space-y-1">
          <p className="field-label">{t('schedule.recap')}</p>
          <p className="whitespace-pre-wrap text-sm text-ink-200 [overflow-wrap:anywhere]">
            {meeting.recap}
          </p>
        </div>
      )}
      {(past || linked || meeting.sessionId) && (
        <div className="space-y-2 border-t border-ink-700 pt-3">
          <label className="field-label block" htmlFor={id + '-session'}>
            {t('schedule.sessionLink')}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              id={id + '-session'}
              size="sm"
              className="min-w-0 flex-1 basis-48"
              value={linked ? linked.id : ''}
              onChange={(event) =>
                update(meeting.id, { sessionId: event.target.value || null })
              }
            >
              <option value="">{t('schedule.noSession')}</option>
              {options.map((session) => (
                <option key={session.id} value={session.id}>
                  {(session.title.trim() || t('sessionLog.untitled')) +
                    ' (' +
                    dateText(sessionDate(session), locale) +
                    ')'}
                </option>
              ))}
            </Select>
            {!linked && (
              <Button size="sm" onClick={createSession}>
                {t('schedule.createSession')}
              </Button>
            )}
          </div>
          {meeting.sessionId && !linked && (
            <p className="text-sm text-ink-300">{t('schedule.sessionMissing')}</p>
          )}
          {linked && (
            <div className="space-y-2">
              {recap ? (
                <p className="line-clamp-6 whitespace-pre-wrap text-sm text-ink-200 [overflow-wrap:anywhere]">
                  {recap}
                </p>
              ) : (
                <p className="text-sm text-ink-300">{t('schedule.sessionEmpty')}</p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <SessionLink session={linked} />
                {recap && recap !== meeting.recap.trim() && (
                  <Button size="sm" onClick={() => update(meeting.id, { recap })}>
                    {t('schedule.useRecap')}
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
