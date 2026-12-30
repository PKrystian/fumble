import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import type { Combatant } from '@/features/initiative/model';
import {
  BATTLE_MAP_KEY,
  BATTLE_MAP_VERSION,
  MAX_CELL_FEET,
  MAX_GRID,
  MAX_TOKENS,
  MIN_GRID,
  TOKEN_NAME_LIMIT,
  TOKEN_SPREAD,
  clampToken,
  decodeRanges,
  defaultBattleMap,
  encodeRanges,
  fitToImage,
  freeSpot,
  isBattleMapData,
  type BattleMapData,
  type GridKind,
  type ImageArea,
  type MapToken,
} from './model';

export type NewToken = Omit<MapToken, 'id' | 'x' | 'y'> &
  Partial<Pick<MapToken, 'x' | 'y'>>;

interface BattleMapState extends BattleMapData {
  setGrid: (columns: number, rows: number, cellFeet: number) => void;
  setGridKind: (grid: GridKind) => void;
  setImage: (image: string) => void;
  fitImage: (aspect: number, across: number, before: ImageArea) => void;
  setFog: (fog: boolean) => void;
  reveal: (cells: readonly number[], shown: boolean) => void;
  revealAll: () => void;
  coverAll: () => void;
  addToken: (token: NewToken) => boolean;
  updateToken: (id: string, patch: Partial<Omit<MapToken, 'id'>>) => void;
  removeToken: (id: string) => void;
  addFromInitiative: (combatants: readonly Combatant[]) => number;
  reset: () => void;
}

const clampNumber = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.trunc(value)));

export const useBattleMapStore = create<BattleMapState>()(
  persist(
    (set, get) => ({
      ...defaultBattleMap(),
      setGrid: (columnsInput, rowsInput, feetInput) => {
        const columns = clampNumber(columnsInput, MIN_GRID, MAX_GRID);
        const rows = clampNumber(rowsInput, MIN_GRID, MAX_GRID);
        const cellFeet = clampNumber(feetInput, 1, MAX_CELL_FEET);
        const state = get();
        const revealed = [...decodeRanges(state.revealed)].flatMap((cell) => {
          const x = cell % state.columns;
          const y = Math.floor(cell / state.columns);
          return x < columns && y < rows ? [y * columns + x] : [];
        });
        set({
          columns,
          rows,
          cellFeet,
          revealed: encodeRanges(revealed),
          tokens: state.tokens.map((token) =>
            clampToken(token, columns, rows, state.grid),
          ),
        });
      },
      setGridKind: (grid) => {
        const { columns, rows, tokens } = get();
        set({
          grid,
          tokens: tokens.map((token) => clampToken(token, columns, rows, grid)),
        });
      },
      setImage: (image) => set({ image }),
      fitImage: (aspect, across, before) =>
        set(fitToImage(get(), aspect, across, before)),
      setFog: (fog) => set({ fog }),
      reveal: (cells, shown) => {
        const current = decodeRanges(get().revealed);
        for (const cell of cells) {
          if (shown) current.add(cell);
          else current.delete(cell);
        }
        set({ revealed: encodeRanges(current) });
      },
      revealAll: () => set({ revealed: [`0-${get().columns * get().rows - 1}`] }),
      coverAll: () => set({ revealed: [] }),
      addToken: (token) => {
        const state = get();
        if (state.tokens.length >= MAX_TOKENS) return false;
        const spot =
          token.x === undefined || token.y === undefined
            ? freeSpot(state.tokens, state.columns, state.rows, false, state.grid)
            : { x: token.x, y: token.y };
        set({
          tokens: [
            ...state.tokens,
            clampToken(
              {
                ...token,
                ...spot,
                name: token.name.slice(0, TOKEN_NAME_LIMIT),
                id: crypto.randomUUID(),
              },
              state.columns,
              state.rows,
              state.grid,
            ),
          ],
        });
        return true;
      },
      updateToken: (id, patch) => {
        const { columns, rows, grid } = get();
        set({
          tokens: get().tokens.map((token) =>
            token.id === id
              ? clampToken({ ...token, ...patch }, columns, rows, grid)
              : token,
          ),
        });
      },
      removeToken: (id) =>
        set({ tokens: get().tokens.filter((token) => token.id !== id) }),
      addFromInitiative: (combatants) => {
        let added = 0;
        for (const row of combatants) {
          const state = get();
          if (row.lair || state.tokens.some((token) => token.combatantId === row.id))
            continue;
          const spot = freeSpot(
            state.tokens,
            state.columns,
            state.rows,
            !row.isPlayer,
            state.grid,
            TOKEN_SPREAD,
            row.size,
          );
          if (
            !state.addToken({
              name: row.name.trim(),
              size: row.size ?? 1,
              color: row.isPlayer ? 'blue' : 'red',
              combatantId: row.id,
              hidden: Boolean(row.hidden),
              ...spot,
            })
          )
            break;
          added += 1;
        }
        return added;
      },
      reset: () => set(defaultBattleMap()),
    }),
    {
      name: BATTLE_MAP_KEY,
      version: BATTLE_MAP_VERSION,
      storage: protectedStorage(BATTLE_MAP_VERSION),
      partialize: ({ grid, columns, rows, cellFeet, image, fog, revealed, tokens }) => ({
        grid,
        columns,
        rows,
        cellFeet,
        image,
        fog,
        revealed,
        tokens,
      }),
      merge: mergeStored(BATTLE_MAP_KEY, isBattleMapData),
    },
  ),
);

followStoredChanges(BATTLE_MAP_KEY, () => void useBattleMapStore.persist.rehydrate());
