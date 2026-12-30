import { create } from 'zustand';
import type { FacilitySpace } from '@/data/compendium/types';
import { followStoredChanges, writeLocalStorage } from '@/features/storage/safeStorage';
import { OPPORTUNITY_COST, rollEvent, sendAid, type Rng } from './events';
import {
  BASTION_LIMIT,
  BASTIONS_KEY,
  createBastion,
  currentTurn,
  emptyBastions,
  FACILITY_LIMIT,
  isClosed,
  readBastionBackup,
  serializeBastions,
  TURN_LIMIT,
  type Bastion,
  type BastionData,
  type BastionDraft,
  type BastionEventRecord,
  type BastionFacility,
  type BastionSettings,
  type FacilityKind,
  DEFENDER_LIMIT,
} from './model';

function readBastions() {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(BASTIONS_KEY);
    if (raw === null)
      return { data: emptyBastions(), saved: true, blocked: false, raw: null };
    const data = readBastionBackup(JSON.parse(raw));
    if (!data) throw new Error('invalid-bastions');
    return { data, saved: true, blocked: false, raw: null };
  } catch {
    return { data: emptyBastions(), saved: false, blocked: true, raw };
  }
}

export type BastionPatch = Partial<
  Pick<Bastion, 'name' | 'characterId' | 'level' | 'defenders' | 'walls' | 'notes'>
>;

export interface NewFacility {
  facilityId: string;
  kind: FacilityKind;
  space: FacilitySpace;
}

interface BastionState {
  data: BastionData;
  saved: boolean;
  blocked: boolean;
  raw: string | null;
  deleted: { bastion: Bastion; index: number } | null;
  endedTurn: { bastion: Bastion; number: number } | null;
  create: (settings: BastionSettings, basics?: NewFacility[]) => string | null;
  update: (id: string, patch: BastionPatch) => void;
  remove: (id: string) => void;
  undoRemove: () => string | null;
  addFacility: (id: string, facility: NewFacility) => boolean;
  updateFacility: (
    id: string,
    facilityId: string,
    patch: Partial<Pick<BastionFacility, 'space' | 'notes' | 'facilityId'>>,
  ) => void;
  removeFacility: (id: string, facilityId: string) => void;
  setDraft: (id: string, draft: BastionDraft) => void;
  endTurn: (id: string, rng?: Rng) => void;
  undoTurn: () => void;
  answerOpportunity: (
    id: string,
    turn: number,
    index: number,
    accept: boolean,
    rng?: Rng,
  ) => void;
  answerAid: (id: string, turn: number, index: number, sent: number, rng?: Rng) => void;
  retrySave: () => void;
  reload: () => void;
  replaceUnreadable: () => void;
  replaceData: (data: BastionData) => void;
}

function withFacility(facility: NewFacility): BastionFacility {
  return { id: crypto.randomUUID(), ...facility, notes: '' };
}

export const useBastionStore = create<BastionState>((set, get) => {
  const commit = (data: BastionData) => {
    if (get().blocked) return false;
    const saved = writeLocalStorage(BASTIONS_KEY, serializeBastions(data));
    set({ data, saved, endedTurn: null });
    return true;
  };
  const edit = (id: string, change: (bastion: Bastion) => Bastion | null) => {
    const { data } = get();
    const current = data.bastions.find((bastion) => bastion.id === id);
    const next = current && change(current);
    if (!next) return false;
    return commit({
      bastions: data.bastions.map((bastion) =>
        bastion.id === id ? { ...next, updatedAt: Date.now() } : bastion,
      ),
    });
  };
  const editEvent = (
    id: string,
    turn: number,
    index: number,
    change: (
      bastion: Bastion,
      event: BastionEventRecord,
    ) => { bastion: Bastion; events: BastionEventRecord[] } | null,
  ) =>
    void edit(id, (bastion) => {
      const record = bastion.turns.find((item) => item.number === turn);
      const event = record?.events[index];
      if (!record || !event || event.resolved !== false) return null;
      const result = change(bastion, event);
      if (!result) return null;
      const events = [...record.events];
      events.splice(index, 1, ...result.events);
      return {
        ...result.bastion,
        turns: result.bastion.turns.map((item) =>
          item.number === turn ? { ...item, events } : item,
        ),
      };
    });

  return {
    ...readBastions(),
    endedTurn: null,
    deleted: null,
    create: (settings, basics = []) => {
      const { data } = get();
      if (data.bastions.length >= BASTION_LIMIT) return null;
      const bastion = createBastion(
        settings,
        crypto.randomUUID(),
        Date.now(),
        basics.map(withFacility),
      );
      return commit({ bastions: [...data.bastions, bastion] }) ? bastion.id : null;
    },
    update: (id, patch) => void edit(id, (bastion) => ({ ...bastion, ...patch })),
    remove: (id) => {
      const { data } = get();
      const index = data.bastions.findIndex((bastion) => bastion.id === id);
      if (index < 0) return;
      if (commit({ bastions: data.bastions.filter((bastion) => bastion.id !== id) }))
        set({ deleted: { bastion: data.bastions[index]!, index } });
    },
    undoRemove: () => {
      const { data, deleted } = get();
      if (!deleted || data.bastions.some((item) => item.id === deleted.bastion.id))
        return null;
      const bastions = [...data.bastions];
      bastions.splice(Math.min(deleted.index, bastions.length), 0, deleted.bastion);
      if (!commit({ bastions })) return null;
      set({ deleted: null });
      return deleted.bastion.id;
    },
    addFacility: (id, facility) =>
      edit(id, (bastion) =>
        bastion.facilities.length >= FACILITY_LIMIT
          ? null
          : { ...bastion, facilities: [...bastion.facilities, withFacility(facility)] },
      ),
    updateFacility: (id, facilityId, patch) =>
      void edit(id, (bastion) => ({
        ...bastion,
        facilities: bastion.facilities.map((facility) =>
          facility.id === facilityId ? { ...facility, ...patch } : facility,
        ),
      })),
    removeFacility: (id, facilityId) =>
      void edit(id, (bastion) => ({
        ...bastion,
        facilities: bastion.facilities.filter((facility) => facility.id !== facilityId),
        draft: {
          ...bastion.draft,
          orders: bastion.draft.orders.filter((order) => order.facility !== facilityId),
        },
      })),
    setDraft: (id, draft) => void edit(id, (bastion) => ({ ...bastion, draft })),
    undoTurn: () => {
      const ended = get().endedTurn;
      if (ended) edit(ended.bastion.id, () => ended.bastion);
    },
    endTurn: (id, rng = Math.random) => {
      const before = get().data.bastions.find((bastion) => bastion.id === id);
      const done = edit(id, (bastion) => {
        const number = currentTurn(bastion);
        const open = new Set(
          bastion.facilities
            .filter(
              (facility) => facility.kind === 'special' && !isClosed(facility, number),
            )
            .map((facility) => facility.id),
        );
        const maintain = bastion.draft.maintain;
        const orders = maintain
          ? []
          : bastion.draft.orders.filter((order) => open.has(order.facility));
        const rolled = maintain ? rollEvent(bastion, number, rng) : null;
        const next = rolled?.bastion ?? bastion;
        const recruited = orders.reduce((sum, order) => sum + (order.defenders ?? 0), 0);
        return {
          ...next,
          defenders: Math.min(DEFENDER_LIMIT, next.defenders + recruited),
          draft: { maintain, orders: [] },
          turns: [
            { number, maintain, orders, events: rolled ? [rolled.event] : [] },
            ...next.turns,
          ].slice(0, TURN_LIMIT),
        };
      });
      if (done && before)
        set({ endedTurn: { bastion: before, number: currentTurn(before) } });
    },
    answerOpportunity: (id, turn, index, accept, rng = Math.random) =>
      editEvent(id, turn, index, (bastion, event) => {
        if (event.key !== 'extraordinary-opportunity') return null;
        const answered = {
          ...event,
          accepted: accept,
          resolved: true,
          ...(accept ? { gold: OPPORTUNITY_COST } : {}),
        };
        if (!accept) return { bastion, events: [answered] };
        const extra = rollEvent(bastion, turn, rng, event.key);
        return { bastion: extra.bastion, events: [answered, extra.event] };
      }),
    answerAid: (id, turn, index, sent, rng = Math.random) =>
      editEvent(id, turn, index, (bastion, event) => {
        if (event.key !== 'request-for-aid') return null;
        const result = sendAid(bastion, event, sent, rng);
        return { bastion: result.bastion, events: [result.event] };
      }),
    retrySave: () => void commit(get().data),
    reload: () => set(readBastions()),
    replaceUnreadable: () => {
      const data = emptyBastions();
      if (writeLocalStorage(BASTIONS_KEY, serializeBastions(data)))
        set({ data, saved: true, blocked: false, raw: null, deleted: null });
    },
    replaceData: (data) => {
      if (commit(data)) set({ deleted: null });
    },
  };
});

followStoredChanges(BASTIONS_KEY, () => {
  const state = useBastionStore.getState();
  if (state.saved && !state.blocked) state.reload();
});
