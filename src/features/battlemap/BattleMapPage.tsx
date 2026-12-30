import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  Eye,
  Grid3x3,
  Hand,
  MonitorUp,
  Plus,
  Ruler,
  RulerDimensionLine,
  Trash2,
  X,
} from 'lucide-react';
import { useStoredInitiative } from '@/features/initiative/playerScreen';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, IconButton, Select, TextInput } from '@/features/ui/primitives';
import { buttonClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { boardTokens, type BoardToken } from './boardTokens';
import { boardSize, pointOnBoard, pointToCell } from './geometry';
import { imageAspect, loadMapImage, useImageAspect } from './image';
import { MapBoard } from './MapBoard';
import {
  FREE_STEP,
  MAX_CELL_FEET,
  MAX_GRID,
  MIN_GRID,
  MIN_SCALE_LINE,
  SCALE_SPANS,
  TOKEN_COLORS,
  TOKEN_NAME_LIMIT,
  TOKEN_SIZES,
  GRID_KINDS,
  cellsAround,
  cellsInRect,
  gridDistance,
  imageSpan,
  squaresBetween,
  tokenAt,
  tokenCells,
  type Cell,
  type ImageArea,
  type TokenColor,
} from './model';
import { useBattleMapStore } from './store';

const TOOLS = ['move', 'measure', 'reveal', 'cover', 'scale'] as const;
type Tool = (typeof TOOLS)[number];
const TOOL_ICONS = {
  move: Hand,
  measure: Ruler,
  reveal: Eye,
  cover: Grid3x3,
  scale: RulerDimensionLine,
} as const;
const FIT_WIDTH = 0;
const ZOOMS = [FIT_WIDTH, 24, 32, 40, 56] as const;
const RADII = [1, 2, 3, 4, 6, 8, 12] as const;

type Gesture =
  | {
      kind: 'drag';
      id: string;
      dx: number;
      dy: number;
      x: number;
      y: number;
      room: number;
    }
  | { kind: 'measure' | 'scale'; from: Cell; to: Cell }
  | { kind: 'paint'; from: Cell; to: Cell };

export function BattleMapPage() {
  const { t } = useT();
  useSeo(t('seo.pageTitles.battleMap'), t('seo.pageDescriptions.battleMap'));
  const id = useId();
  const store = useBattleMapStore();
  const stored = useStoredInitiative();
  const initiative =
    stored.status === 'ready' ? stored.data : { combatants: [], round: 0, turnId: null };
  const [chosenTool, setTool] = useState<Tool>('move');
  const free = store.grid === 'none';
  const aspect = useImageAspect(store.image);
  const tools = TOOLS.filter((value) => value !== 'scale' || (free && store.image));
  const tool = tools.includes(chosenTool) ? chosenTool : 'move';
  const [span, setSpan] = useState<number>(SCALE_SPANS[0]);
  const [zoom, setZoom] = useState<number>(40);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [measure, setMeasure] = useState<{ from: Cell; to: Cell } | null>(null);
  const [status, setStatus] = useState('');
  const [tokenName, setTokenName] = useState('');
  const [nameError, setNameError] = useState(false);
  const [radius, setRadius] = useState(6);
  const [grid, setGrid] = useState({
    columns: String(store.columns),
    rows: String(store.rows),
    feet: String(store.cellFeet),
  });
  const [gridError, setGridError] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const unnamed = t('initiative.unnamed');
  const tokens = boardTokens(
    store,
    initiative.combatants,
    initiative.turnId,
    unnamed,
  ).map((token) =>
    gesture?.kind === 'drag' && gesture.id === token.id
      ? { ...token, x: gesture.x, y: gesture.y }
      : token,
  );
  const selected = tokens.find((token) => token.id === selectedId) ?? null;
  const feet = (squares: number) => Math.round(squares * store.cellFeet);
  const line =
    gesture?.kind === 'measure' || gesture?.kind === 'scale' ? gesture : measure;
  const lineSquares = line ? gridDistance(store.grid, line.from, line.to) : 0;
  const distanceText = t(free ? 'battleMap.distanceFree' : 'battleMap.distance', {
    feet: feet(lineSquares),
    squares: lineSquares,
  });
  const lineText =
    gesture?.kind === 'scale' ? t('battleMap.spaces', { count: span }) : distanceText;
  const paintCells =
    gesture?.kind === 'paint'
      ? new Set(cellsInRect(gesture.from, gesture.to, store.columns))
      : null;

  const showGrid = () => {
    const { columns, rows, cellFeet } = useBattleMapStore.getState();
    setGrid({ columns: String(columns), rows: String(rows), feet: String(cellFeet) });
    return { columns, rows };
  };

  const keepProportions = (image: string, before: (aspect: number) => ImageArea) =>
    imageAspect(image).then((aspect) => {
      const state = useBattleMapStore.getState();
      if (state.grid !== 'none' || state.image !== image) return;
      state.fitImage(aspect, state.columns, before(aspect));
      showGrid();
    });

  const applyScale = (length: number) => {
    if (length < MIN_SCALE_LINE) {
      setStatus(t('battleMap.scaleShort'));
      return;
    }
    imageAspect(store.image).then(
      (aspect) => {
        const width = imageSpan(store.columns, store.rows, aspect);
        const across = (width / length) * span;
        store.fitImage(aspect, across, { width, height: width / aspect });
        const size = showGrid();
        const exact = Math.abs(size.columns - across) <= 1;
        setMeasure(null);
        setTool('move');
        setZoom(FIT_WIDTH);
        setStatus(t(exact ? 'battleMap.scaleSet' : 'battleMap.scaleLimit', size));
      },
      () => setStatus(t('battleMap.imageErrors.read')),
    );
  };

  const cellAt = (event: PointerEvent<SVGSVGElement>, exact: boolean): Cell | null => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const board = boardSize(store.grid, store.columns, store.rows, aspect);
    const px = ((event.clientX - rect.left) / rect.width) * board.width;
    const py = ((event.clientY - rect.top) / rect.height) * board.height;
    return exact
      ? pointOnBoard(store.columns, store.rows, px, py)
      : pointToCell(store.grid, store.columns, store.rows, px, py);
  };

  const paints = tool === 'reveal' || tool === 'cover';

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const cell = cellAt(event, free && !paints);
    if (!cell) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (tool === 'move') {
      const index = cell.y * store.columns + cell.x;
      const token = free
        ? tokenAt(tokens, cell)
        : tokens.findLast((item) =>
            tokenCells(item, store.columns, store.rows, store.grid).includes(index),
          );
      if (!token) return;
      setSelectedId(token.id);
      setGesture({
        kind: 'drag',
        id: token.id,
        dx: cell.x - token.x,
        dy: cell.y - token.y,
        x: token.x,
        y: token.y,
        room: store.grid === 'hex' ? 1 : token.size,
      });
    } else setGesture({ kind: paints ? 'paint' : tool, from: cell, to: cell });
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!gesture) return;
    const cell = cellAt(event, free && gesture.kind !== 'paint');
    if (!cell) return;
    if (gesture.kind === 'drag')
      setGesture({
        ...gesture,
        x: Math.min(Math.max(0, cell.x - gesture.dx), store.columns - gesture.room),
        y: Math.min(Math.max(0, cell.y - gesture.dy), store.rows - gesture.room),
      });
    else setGesture({ ...gesture, to: cell });
  };

  const onPointerUp = () => {
    if (!gesture) return;
    if (gesture.kind === 'drag')
      store.updateToken(gesture.id, { x: gesture.x, y: gesture.y });
    else if (gesture.kind === 'measure') {
      setMeasure({ from: gesture.from, to: gesture.to });
      setStatus(distanceText);
    } else if (gesture.kind === 'scale') applyScale(lineSquares);
    else
      store.reveal(
        cellsInRect(gesture.from, gesture.to, store.columns),
        tool === 'reveal',
      );
    setGesture(null);
  };

  const onTokenKey = (token: BoardToken, event: KeyboardEvent<SVGGElement>) => {
    const step = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key];
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setSelectedId(token.id);
      return;
    }
    if (!step) return;
    event.preventDefault();
    setSelectedId(token.id);
    const length = free && !event.shiftKey ? FREE_STEP : 1;
    store.updateToken(token.id, {
      x: token.x + step[0]! * length,
      y: token.y + step[1]! * length,
    });
  };

  const addToken = () => {
    if (!tokenName.trim()) {
      setNameError(true);
      document.getElementById(id + '-token')?.focus();
      return;
    }
    if (
      store.addToken({
        name: tokenName.trim(),
        size: 1,
        color: 'gold',
        combatantId: null,
        hidden: false,
      })
    ) {
      setTokenName('');
      setNameError(false);
      setStatus(t('battleMap.tokenAdded', { name: tokenName.trim() }));
    } else setStatus(t('battleMap.tokenLimit'));
  };

  const applyGrid = () => {
    const columns = Number(grid.columns);
    const rows = Number(grid.rows);
    const cellFeet = Number(grid.feet);
    const valid =
      [columns, rows].every(
        (value) => Number.isInteger(value) && value >= MIN_GRID && value <= MAX_GRID,
      ) &&
      Number.isInteger(cellFeet) &&
      cellFeet >= 1 &&
      cellFeet <= MAX_CELL_FEET;
    setGridError(!valid);
    if (!valid) return;
    store.setGrid(columns, rows, cellFeet);
    setMeasure(null);
    setStatus(
      t(free ? 'battleMap.scaleSet' : 'battleMap.gridApplied', { columns, rows }),
    );
  };

  return (
    <div className="page-shell page-shell-wide space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">{t('battleMap.title')}</h1>
          <p className="page-description">{t('battleMap.description')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/dm/battle-map/players"
            target="fumble-battle-map-players"
            className={buttonClass({ variant: 'primary' })}
          >
            <MonitorUp size={16} aria-hidden="true" />
            {t('battleMap.openPlayers')}
          </Link>
          <Link to="/dm/initiative" className={buttonClass()}>
            {t('battleMap.initiative')}
          </Link>
        </div>
      </header>

      <section
        className={panelClass('flex flex-wrap items-end gap-3 p-3')}
        aria-label={t('battleMap.toolbar')}
      >
        <div
          role="group"
          aria-label={t('battleMap.tool')}
          className="flex flex-wrap gap-1"
        >
          {tools.map((value) => {
            const Icon = TOOL_ICONS[value];
            return (
              <Button
                key={value}
                size="sm"
                variant={tool === value ? 'primary' : 'secondary'}
                aria-pressed={tool === value}
                onClick={() => {
                  setTool(value);
                  setMeasure(null);
                  setStatus('');
                }}
              >
                <Icon size={16} aria-hidden="true" />
                {t('battleMap.tools.' + value)}
              </Button>
            );
          })}
        </div>
        <label className="flex min-h-10 items-center gap-2 text-sm text-ink-100">
          <input
            type="checkbox"
            className="accent-arcane-500"
            checked={store.fog}
            onChange={(event) => store.setFog(event.target.checked)}
          />
          {t('battleMap.fog')}
        </label>
        <Button size="sm" disabled={!store.fog} onClick={store.revealAll}>
          {t('battleMap.revealAll')}
        </Button>
        <Button size="sm" disabled={!store.fog} onClick={store.coverAll}>
          {t('battleMap.coverAll')}
        </Button>
        <div className="flex flex-col gap-1">
          <label className="field-label block" htmlFor={id + '-grid'}>
            {t('battleMap.gridKind')}
          </label>
          <Select
            size="sm"
            id={id + '-grid'}
            value={store.grid}
            onChange={(event) => {
              const kind = GRID_KINDS.find((value) => value === event.target.value)!;
              const before = { width: store.columns, height: store.rows };
              store.setGridKind(kind);
              setMeasure(null);
              setStatus(t('battleMap.gridKindSet.' + kind));
              if (kind === 'none' && store.image)
                void keepProportions(store.image, () => before).catch(() => undefined);
            }}
          >
            {GRID_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t('battleMap.gridKinds.' + kind)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="field-label" htmlFor={id + '-zoom'}>
            {t('battleMap.zoom')}
          </label>
          <Select
            id={id + '-zoom'}
            size="sm"
            value={String(zoom)}
            onChange={(event) => setZoom(Number(event.target.value))}
          >
            {ZOOMS.map((value) => (
              <option key={value} value={value}>
                {value === FIT_WIDTH
                  ? t('battleMap.zoomFit')
                  : t('battleMap.zoomValue', { size: value })}
              </option>
            ))}
          </Select>
        </div>
        {tool === 'scale' && (
          <div className="flex flex-col gap-1">
            <label className="field-label" htmlFor={id + '-span'}>
              {t('battleMap.scaleSpan')}
            </label>
            <Select
              id={id + '-span'}
              size="sm"
              value={String(span)}
              onChange={(event) => setSpan(Number(event.target.value))}
            >
              {SCALE_SPANS.map((value) => (
                <option key={value} value={value}>
                  {t('battleMap.spaces', { count: value })}
                </option>
              ))}
            </Select>
          </div>
        )}
        <p className="min-w-0 flex-1 basis-full text-sm text-ink-300" role="status">
          {status || t((free ? 'battleMap.freeHints.' : 'battleMap.hints.') + tool)}
        </p>
      </section>

      <div className="grid items-start gap-4 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div
          className="max-h-[75vh] overflow-auto rounded-lg border border-ink-700 bg-ink-950"
          tabIndex={0}
          aria-label={t('battleMap.scrollArea')}
        >
          <MapBoard
            data={store}
            tokens={tokens}
            players={false}
            label={t('battleMap.map')}
            zoom={zoom}
            selectedId={selectedId}
            paint={paintCells && { cells: paintCells, shown: tool === 'reveal' }}
            measure={line && { ...line, text: lineText }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onTokenKey={onTokenKey}
            onTokenFocus={(token) => setSelectedId(token.id)}
          />
        </div>

        <aside className="space-y-4">
          <section
            className={panelClass('space-y-3 p-4')}
            aria-labelledby={id + '-tokens'}
          >
            <h2 id={id + '-tokens'} className="panel-title">
              {t('battleMap.tokens')}
            </h2>
            <Button
              size="sm"
              onClick={() => {
                const count = store.addFromInitiative(initiative.combatants);
                setStatus(
                  count
                    ? t('battleMap.addedFromInitiative', { count })
                    : t('battleMap.noneFromInitiative'),
                );
              }}
            >
              <Plus size={16} aria-hidden="true" /> {t('battleMap.fromInitiative')}
            </Button>
            <form
              className="flex items-end gap-2"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                addToken();
              }}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <label className="field-label block" htmlFor={id + '-token'}>
                  {t('battleMap.tokenName')}
                </label>
                <TextInput
                  id={id + '-token'}
                  value={tokenName}
                  maxLength={TOKEN_NAME_LIMIT}
                  aria-invalid={nameError || undefined}
                  aria-describedby={nameError ? id + '-token-error' : undefined}
                  onChange={(event) => setTokenName(event.target.value)}
                />
              </div>
              <Button type="submit">{t('battleMap.addToken')}</Button>
            </form>
            {nameError && (
              <p id={id + '-token-error'} className="text-sm text-red-300">
                {t('battleMap.tokenNameRequired')}
              </p>
            )}
            {tokens.length === 0 ? (
              <p className="empty-state">{t('battleMap.noTokens')}</p>
            ) : (
              <ul className="space-y-2">
                {tokens.map((token) => (
                  <li
                    key={token.id}
                    className={`space-y-2 rounded-lg border p-2 ${
                      token.id === selectedId ? 'border-arcane-500' : 'border-ink-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="min-w-0 flex-1 justify-start"
                        aria-pressed={token.id === selectedId}
                        onClick={() => setSelectedId(token.id)}
                      >
                        <span className="truncate">{token.label}</span>
                      </Button>
                      {selected && selected.id !== token.id && (
                        <span className="text-xs whitespace-nowrap text-ink-300 tabular-nums">
                          {t('battleMap.distanceTo', {
                            feet: feet(squaresBetween(selected, token, store.grid)),
                          })}
                        </span>
                      )}
                      <IconButton
                        size="sm"
                        variant="remove"
                        label={t('battleMap.remove', { name: token.label })}
                        onClick={() => {
                          store.removeToken(token.id);
                          if (selectedId === token.id) setSelectedId(null);
                        }}
                      >
                        <X size={16} aria-hidden="true" />
                      </IconButton>
                    </div>
                    {token.id === selectedId && (
                      <div className="grid grid-cols-2 gap-2">
                        <Select
                          size="sm"
                          value={String(token.size)}
                          aria-label={t('battleMap.sizeFor', { name: token.label })}
                          onChange={(event) =>
                            store.updateToken(token.id, {
                              size: Number(event.target.value),
                            })
                          }
                        >
                          {TOKEN_SIZES.map((size) => (
                            <option key={size} value={size}>
                              {t('battleMap.sizes.' + size)}
                            </option>
                          ))}
                        </Select>
                        <Select
                          size="sm"
                          value={token.color}
                          aria-label={t('battleMap.colorFor', { name: token.label })}
                          onChange={(event) =>
                            store.updateToken(token.id, {
                              color: event.target.value as TokenColor,
                            })
                          }
                        >
                          {TOKEN_COLORS.map((color) => (
                            <option key={color} value={color}>
                              {t('battleMap.colors.' + color)}
                            </option>
                          ))}
                        </Select>
                        <label className="col-span-2 flex min-h-10 items-center gap-2 text-sm text-ink-100">
                          <input
                            type="checkbox"
                            className="accent-arcane-500"
                            checked={token.hidden}
                            disabled={
                              Boolean(token.combatantId) &&
                              initiative.combatants.some(
                                (row) => row.id === token.combatantId && row.hidden,
                              )
                            }
                            onChange={(event) =>
                              store.updateToken(token.id, {
                                hidden: event.target.checked,
                              })
                            }
                          />
                          {t('battleMap.hidden')}
                        </label>
                        {store.fog && (
                          <>
                            <div className="col-span-2">
                              <Select
                                size="sm"
                                value={String(radius)}
                                aria-label={t('battleMap.radius')}
                                onChange={(event) =>
                                  setRadius(Number(event.target.value))
                                }
                              >
                                {RADII.map((value) => (
                                  <option key={value} value={value}>
                                    {t('battleMap.radiusValue', {
                                      squares: value,
                                      feet: feet(value),
                                    })}
                                  </option>
                                ))}
                              </Select>
                            </div>
                            <Button
                              size="sm"
                              onClick={() => {
                                store.reveal(
                                  cellsAround(
                                    token,
                                    radius,
                                    store.columns,
                                    store.rows,
                                    store.grid,
                                  ),
                                  true,
                                );
                                setStatus(
                                  t('battleMap.revealedAround', { name: token.label }),
                                );
                              }}
                            >
                              {t('battleMap.revealAround')}
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <details className={panelClass('p-4')}>
            <summary className="cursor-pointer font-semibold text-ink-50">
              {t('battleMap.settings')}
            </summary>
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {(['columns', 'rows', 'feet'] as const).map((key) => (
                  <div key={key} className="min-w-0 space-y-1">
                    <label className="field-label block" htmlFor={id + '-' + key}>
                      {t('battleMap.' + key)}
                    </label>
                    <TextInput
                      id={id + '-' + key}
                      inputMode="numeric"
                      value={grid[key]}
                      aria-invalid={gridError || undefined}
                      aria-describedby={gridError ? id + '-grid-error' : undefined}
                      onChange={(event) =>
                        setGrid({ ...grid, [key]: event.target.value })
                      }
                    />
                  </div>
                ))}
              </div>
              {gridError && (
                <p id={id + '-grid-error'} className="text-sm text-red-300">
                  {t('battleMap.gridInvalid', { min: MIN_GRID, max: MAX_GRID })}
                </p>
              )}
              {free && <p className="text-xs text-ink-400">{t('battleMap.scaleHint')}</p>}
              <Button size="sm" onClick={applyGrid}>
                {t('battleMap.applyGrid')}
              </Button>
              <div className="space-y-1">
                <label className="field-label block" htmlFor={id + '-image'}>
                  {t('battleMap.image')}
                </label>
                <input
                  id={id + '-image'}
                  type="file"
                  accept="image/*"
                  className="block w-full text-sm text-ink-200"
                  aria-describedby={id + '-image-hint'}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file) return;
                    setImageError(null);
                    loadMapImage(file).then(
                      (image) => {
                        store.setImage(image);
                        setStatus(t('battleMap.imageAdded'));
                        void keepProportions(image, (aspect) => ({
                          width: store.columns,
                          height: store.columns / aspect,
                        })).catch(() => undefined);
                      },
                      (error: Error) =>
                        setImageError(
                          t(
                            'battleMap.imageErrors.' +
                              (['type', 'size'].includes(error.message)
                                ? error.message
                                : 'read'),
                          ),
                        ),
                    );
                  }}
                />
                <p id={id + '-image-hint'} className="text-xs text-ink-400">
                  {t(free ? 'battleMap.imageHintFree' : 'battleMap.imageHint')}
                </p>
                {imageError && (
                  <p role="alert" className="text-sm text-red-300">
                    {imageError}
                  </p>
                )}
              </div>
              {store.image && (
                <Button variant="danger" size="sm" onClick={() => store.setImage('')}>
                  <Trash2 size={16} aria-hidden="true" /> {t('battleMap.removeImage')}
                </Button>
              )}
              <Button
                size="sm"
                variant="danger"
                onClick={async () => {
                  if (
                    await confirmDialog(t('battleMap.clearConfirm'), {
                      tone: 'danger',
                      confirmLabel: t('battleMap.clear'),
                    })
                  ) {
                    store.reset();
                    showGrid();
                    setSelectedId(null);
                    setMeasure(null);
                    setStatus(t('battleMap.cleared'));
                  }
                }}
              >
                <Trash2 size={16} aria-hidden="true" />
                {t('battleMap.clear')}
              </Button>
            </div>
          </details>
        </aside>
      </div>
    </div>
  );
}
