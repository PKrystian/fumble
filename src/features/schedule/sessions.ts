import { sessionDateValue, type Session } from '@/features/session-log/store';

export function sessionDate(session: Session) {
  return session.sessionDate ?? sessionDateValue(session.createdAt);
}

export function sessionRecap(session: Session) {
  return session.summary?.trim() || session.notes.trim();
}
