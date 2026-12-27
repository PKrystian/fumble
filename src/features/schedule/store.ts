import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import {
  MEETING_LIMIT,
  SCHEDULE_KEY,
  SCHEDULE_VERSION,
  emptySchedule,
  isScheduleData,
  mergeShared,
  repeatDates,
  repeatedFields,
  type Meeting,
  type MeetingFields,
  type ScheduleData,
} from './model';

interface ScheduleState extends ScheduleData {
  add: (fields: MeetingFields, step: number, count: number) => string[];
  update: (id: string, patch: Partial<Omit<Meeting, 'id' | 'createdAt'>>) => void;
  remove: (id: string) => { meeting: Meeting; index: number } | null;
  restore: (meeting: Meeting, index: number) => void;
  importShared: (meetings: Meeting[]) => boolean;
}

export const useScheduleStore = create<ScheduleState>()(
  persist(
    (set, get) => ({
      ...emptySchedule(),
      add: (fields, step, count) => {
        const dates = repeatDates(fields.date, step, count).slice(
          0,
          Math.max(0, MEETING_LIMIT - get().meetings.length),
        );
        const now = Date.now();
        const added = dates.map((date, index) => ({
          ...repeatedFields(fields, index),
          date,
          id: crypto.randomUUID(),
          sessionId: null,
          createdAt: now,
          updatedAt: now,
        }));
        set({ meetings: [...get().meetings, ...added] });
        return added.map((meeting) => meeting.id);
      },
      update: (id, patch) =>
        set({
          meetings: get().meetings.map((meeting) =>
            meeting.id === id ? { ...meeting, ...patch, updatedAt: Date.now() } : meeting,
          ),
        }),
      remove: (id) => {
        const index = get().meetings.findIndex((meeting) => meeting.id === id);
        if (index < 0) return null;
        const meeting = get().meetings[index]!;
        set({ meetings: get().meetings.filter((item) => item.id !== id) });
        return { meeting, index };
      },
      restore: (meeting, index) => {
        if (get().meetings.some((item) => item.id === meeting.id)) return;
        const meetings = [...get().meetings];
        meetings.splice(Math.min(index, meetings.length), 0, meeting);
        set({ meetings });
      },
      importShared: (shared) => {
        const meetings = mergeShared(get().meetings, shared);
        if (!meetings) return false;
        set({ meetings });
        return true;
      },
    }),
    {
      name: SCHEDULE_KEY,
      version: SCHEDULE_VERSION,
      storage: protectedStorage(SCHEDULE_VERSION),
      partialize: ({ meetings }) => ({ meetings }),
      merge: mergeStored(SCHEDULE_KEY, isScheduleData),
    },
  ),
);

followStoredChanges(SCHEDULE_KEY, () => void useScheduleStore.persist.rehydrate());
