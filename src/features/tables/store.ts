import { create } from 'zustand';
import { followStoredChanges, writeLocalStorage } from '@/features/storage/safeStorage';
import {
  createTable,
  emptyTables,
  HISTORY_LIMIT,
  readTablesBackup,
  ROW_LIMIT,
  serializeTables,
  TABLE_LIMIT,
  TABLES_KEY,
  type RandomTable,
  type TableResult,
  type TableRow,
  type TablesData,
} from './model';
import { rollTable, type Rng } from './roll';

function readTables() {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(TABLES_KEY);
    if (raw === null)
      return { data: emptyTables(), saved: true, blocked: false, raw: null };
    const data = readTablesBackup(JSON.parse(raw));
    if (!data) throw new Error('invalid-tables');
    return { data, saved: true, blocked: false, raw: null };
  } catch {
    return { data: emptyTables(), saved: false, blocked: true, raw };
  }
}

export type TablePatch = Partial<Pick<RandomTable, 'name' | 'description' | 'dice'>>;

interface TablesState {
  data: TablesData;
  saved: boolean;
  blocked: boolean;
  raw: string | null;
  deleted: { table: RandomTable; index: number } | null;
  create: (
    name: string,
    rows?: Array<Omit<TableRow, 'id'>>,
    dice?: string,
  ) => string | null;
  update: (id: string, patch: TablePatch) => void;
  duplicate: (id: string, name: string) => string | null;
  remove: (id: string) => void;
  undoRemove: () => string | null;
  addRow: (id: string) => string | null;
  updateRow: (id: string, rowId: string, patch: Partial<Omit<TableRow, 'id'>>) => void;
  removeRow: (id: string, rowId: string) => void;
  moveRow: (id: string, rowId: string, offset: number) => void;
  replaceRows: (id: string, rows: TableRow[], append: boolean) => void;
  roll: (id: string, count: number, rng?: Rng) => TableResult[];
  clearHistory: (id: string) => void;
  retrySave: () => void;
  reload: () => void;
  replaceUnreadable: () => void;
  replaceData: (data: TablesData) => void;
}

export const useTablesStore = create<TablesState>((set, get) => {
  const commit = (data: TablesData) => {
    if (get().blocked) return false;
    const saved = writeLocalStorage(TABLES_KEY, serializeTables(data));
    set({ data, saved });
    return true;
  };
  const edit = (id: string, change: (table: RandomTable) => RandomTable | null) => {
    const { data } = get();
    const current = data.tables.find((table) => table.id === id);
    const next = current && change(current);
    if (!next) return false;
    return commit({
      tables: data.tables.map((table) =>
        table.id === id ? { ...next, updatedAt: Date.now() } : table,
      ),
    });
  };
  const rows = (id: string, change: (rows: TableRow[]) => TableRow[] | null) =>
    edit(id, (table) => {
      const next = change(table.rows);
      return next ? { ...table, rows: next.slice(0, ROW_LIMIT) } : null;
    });

  return {
    ...readTables(),
    deleted: null,
    create: (name, initial = [], dice = '') => {
      const { data } = get();
      if (data.tables.length >= TABLE_LIMIT) return null;
      const table = createTable(
        crypto.randomUUID(),
        name,
        initial.slice(0, ROW_LIMIT).map((row) => ({ ...row, id: crypto.randomUUID() })),
        Date.now(),
        dice,
      );
      return commit({ tables: [...data.tables, table] }) ? table.id : null;
    },
    update: (id, patch) => void edit(id, (table) => ({ ...table, ...patch })),
    duplicate: (id, name) => {
      const { data } = get();
      const index = data.tables.findIndex((table) => table.id === id);
      if (index < 0 || data.tables.length >= TABLE_LIMIT) return null;
      const now = Date.now();
      const copy = {
        ...data.tables[index]!,
        id: crypto.randomUUID(),
        name,
        history: [],
        createdAt: now,
        updatedAt: now,
      };
      const tables = [...data.tables];
      tables.splice(index + 1, 0, copy);
      return commit({ tables }) ? copy.id : null;
    },
    remove: (id) => {
      const { data } = get();
      const index = data.tables.findIndex((table) => table.id === id);
      if (index < 0) return;
      if (commit({ tables: data.tables.filter((table) => table.id !== id) }))
        set({ deleted: { table: data.tables[index]!, index } });
    },
    undoRemove: () => {
      const { data, deleted } = get();
      if (!deleted || data.tables.some((table) => table.id === deleted.table.id))
        return null;
      const tables = [...data.tables];
      tables.splice(Math.min(deleted.index, tables.length), 0, deleted.table);
      if (!commit({ tables })) return null;
      set({ deleted: null });
      return deleted.table.id;
    },
    addRow: (id) => {
      const row = { id: crypto.randomUUID(), text: '', weight: 1 };
      return rows(id, (current) =>
        current.length >= ROW_LIMIT ? null : [...current, row],
      )
        ? row.id
        : null;
    },
    updateRow: (id, rowId, patch) =>
      void rows(id, (current) =>
        current.map((row) => (row.id === rowId ? { ...row, ...patch } : row)),
      ),
    removeRow: (id, rowId) =>
      void rows(id, (current) => current.filter((row) => row.id !== rowId)),
    moveRow: (id, rowId, offset) =>
      void rows(id, (current) => {
        const index = current.findIndex((row) => row.id === rowId);
        const target = index + offset;
        if (index < 0 || target < 0 || target >= current.length) return null;
        const next = [...current];
        next.splice(target, 0, ...next.splice(index, 1));
        return next;
      }),
    replaceRows: (id, next, append) =>
      void rows(id, (current) => (append ? [...current, ...next] : next)),
    roll: (id, count, rng = Math.random) => {
      const { data } = get();
      const table = data.tables.find((item) => item.id === id);
      if (!table || !table.rows.length) return [];
      const now = Date.now();
      const results = Array.from({ length: count }, () => ({
        ...rollTable(table, data.tables, rng),
        at: now,
      }));
      edit(id, (current) => ({
        ...current,
        history: [...[...results].reverse(), ...current.history].slice(0, HISTORY_LIMIT),
      }));
      return results;
    },
    clearHistory: (id) =>
      void edit(id, (table) => (table.history.length ? { ...table, history: [] } : null)),
    retrySave: () => void commit(get().data),
    reload: () => set(readTables()),
    replaceUnreadable: () => {
      const data = emptyTables();
      if (writeLocalStorage(TABLES_KEY, serializeTables(data)))
        set({ data, saved: true, blocked: false, raw: null, deleted: null });
    },
    replaceData: (data) => {
      if (commit(data)) set({ deleted: null });
    },
  };
});

followStoredChanges(TABLES_KEY, () => {
  const state = useTablesStore.getState();
  if (state.saved && !state.blocked) state.reload();
});
