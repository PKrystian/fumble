import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useT } from '@/i18n/useT';
import { visibleToPlayers, type BoardToken } from './boardTokens';
import { useImageAspect } from './image';
import { CELL, boardSize, cellCenter, hexPoints, tokenCenter } from './geometry';
import {
  TOKEN_FILL,
  decodeRanges,
  initials,
  type BattleMapData,
  type Cell,
} from './model';

interface Props {
  data: BattleMapData;
  tokens: BoardToken[];
  players: boolean;
  label: string;
  zoom?: number;
  fit?: boolean;
  selectedId?: string | null;
  paint?: { cells: ReadonlySet<number>; shown: boolean } | null;
  measure?: { from: Cell; to: Cell; text: string } | null;
  onPointerDown?: (event: PointerEvent<SVGSVGElement>) => void;
  onPointerMove?: (event: PointerEvent<SVGSVGElement>) => void;
  onPointerUp?: (event: PointerEvent<SVGSVGElement>) => void;
  onTokenKey?: (token: BoardToken, event: KeyboardEvent<SVGGElement>) => void;
  onTokenFocus?: (token: BoardToken) => void;
}

export function MapBoard({
  data,
  tokens,
  players,
  label,
  zoom,
  fit = false,
  selectedId = null,
  paint = null,
  measure = null,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onTokenKey,
  onTokenFocus,
}: Props) {
  const { t } = useT();
  const id = useId();
  const revealed = decodeRanges(data.revealed);
  const hex = data.grid === 'hex';
  const aspect = useImageAspect(data.image);
  const [missing, setMissing] = useState('');
  const fogRuns: { x: number; y: number; length: number }[] = [];
  if (data.fog && !hex)
    for (let y = 0; y < data.rows; y += 1) {
      let x = 0;
      while (x < data.columns) {
        if (revealed.has(y * data.columns + x)) {
          x += 1;
          continue;
        }
        const start = x;
        while (x < data.columns && !revealed.has(y * data.columns + x)) x += 1;
        fogRuns.push({ x: start, y, length: x - start });
      }
    }
  const shown = players
    ? tokens.filter((token) => visibleToPlayers(token, data, revealed))
    : tokens;
  const { width: mapWidth, height: mapHeight } = boardSize(
    data.grid,
    data.columns,
    data.rows,
    aspect,
  );
  const center = (cell: Cell) => cellCenter(data.grid, cell);
  const width = zoom ? (mapWidth * zoom) / CELL : undefined;
  const cellOf = (index: number) => ({
    x: index % data.columns,
    y: Math.floor(index / data.columns),
  });
  const hexCells = hex
    ? Array.from({ length: data.columns * data.rows }, (_, index) => index)
    : [];

  return (
    <svg
      role="group"
      aria-label={label}
      viewBox={`0 0 ${mapWidth} ${mapHeight}`}
      width={width ?? '100%'}
      height={fit ? '100%' : undefined}
      className="block touch-none select-none"
      style={width ? { width, height: (width / mapWidth) * mapHeight } : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <defs>
        <pattern
          id={id + '-grid'}
          width={CELL}
          height={CELL}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={`M ${CELL} 0 L 0 0 0 ${CELL}`}
            fill="none"
            stroke={data.image ? 'rgba(255,255,255,0.22)' : 'var(--map-grid)'}
            strokeWidth={1}
          />
        </pattern>
      </defs>
      <rect width={mapWidth} height={mapHeight} fill="var(--map-board)" />
      {data.image && data.image === missing && (
        <text
          x={mapWidth / 2}
          y={mapHeight / 2}
          textAnchor="middle"
          fontSize={Math.min(CELL / 2, mapWidth / 24)}
          fill="var(--map-measure)"
        >
          {t('battleMap.imageMissing')}
        </text>
      )}
      {data.image && data.image !== missing && (
        <image
          onError={() => setMissing(data.image)}
          href={data.image}
          width={mapWidth}
          height={mapHeight}
          preserveAspectRatio={data.grid === 'none' ? 'xMinYMin meet' : 'none'}
        />
      )}
      {hex && (
        <g aria-hidden="true">
          {hexCells.map((index) => (
            <polygon
              key={index}
              points={hexPoints(cellOf(index))}
              fill="none"
              stroke={data.image ? 'rgba(255,255,255,0.22)' : 'var(--map-grid)'}
              strokeWidth={1}
            />
          ))}
        </g>
      )}
      {data.grid === 'square' && (
        <rect width={mapWidth} height={mapHeight} fill={`url(#${id}-grid)`} />
      )}
      {measure && (
        <g aria-hidden="true">
          {[
            { stroke: '#0a0a0a', strokeWidth: 6 },
            { stroke: 'var(--map-measure)', strokeWidth: 3, strokeDasharray: '8 6' },
          ].map((style) => (
            <line
              key={style.stroke}
              x1={center(measure.from).x}
              y1={center(measure.from).y}
              x2={center(measure.to).x}
              y2={center(measure.to).y}
              {...style}
            />
          ))}
          <text
            x={center(measure.to).x}
            y={center(measure.to).y - CELL / 2 - 4}
            textAnchor="middle"
            fill="#fde1a0"
            stroke="#0a0a0a"
            strokeWidth={4}
            paintOrder="stroke"
            fontSize={16}
            fontWeight={700}
          >
            {measure.text}
          </text>
        </g>
      )}
      {shown.map((token) => {
        const size = token.size * CELL;
        const selected = token.id === selectedId;
        return (
          <g
            key={token.id}
            data-token={token.id}
            role={players ? 'img' : 'button'}
            tabIndex={players ? undefined : 0}
            aria-label={t('battleMap.tokenLabel', {
              name: token.label,
              initials: initials(token.label),
              x: Math.round(token.x) + 1,
              y: Math.round(token.y) + 1,
            })}
            aria-pressed={players ? undefined : selected}
            opacity={token.down ? 0.45 : 1}
            className={players ? undefined : 'cursor-grab outline-none'}
            onKeyDown={onTokenKey ? (event) => onTokenKey(token, event) : undefined}
            onFocus={onTokenFocus ? () => onTokenFocus(token) : undefined}
          >
            <circle
              cx={tokenCenter(data.grid, token).x}
              cy={tokenCenter(data.grid, token).y}
              r={size / 2 - 3}
              fill={TOKEN_FILL[token.color]}
              stroke={token.active ? '#e3b341' : selected ? '#f5f5f5' : '#0a0a0a'}
              strokeWidth={token.active || selected ? 4 : 2}
              strokeDasharray={selected && !token.active ? '6 4' : undefined}
              opacity={!players && token.hidden ? 0.55 : 1}
            />
            <text
              x={tokenCenter(data.grid, token).x}
              y={tokenCenter(data.grid, token).y}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#ffffff"
              fontSize={Math.min(16, 10 + token.size * 3)}
              fontWeight={700}
              pointerEvents="none"
            >
              {initials(token.label)}
            </text>
          </g>
        );
      })}
      {fogRuns.map((run) => (
        <rect
          key={`${run.x}-${run.y}`}
          x={run.x * CELL}
          y={run.y * CELL}
          width={run.length * CELL}
          height={CELL}
          fill="#000000"
          opacity={players ? 1 : 0.55}
          shapeRendering="crispEdges"
          pointerEvents="none"
        />
      ))}
      {hex &&
        data.fog &&
        hexCells
          .filter((index) => !revealed.has(index))
          .map((index) => (
            <polygon
              key={'fog' + index}
              points={hexPoints(cellOf(index))}
              fill="#000000"
              stroke="#000000"
              strokeWidth={1}
              opacity={players ? 1 : 0.55}
              pointerEvents="none"
            />
          ))}
      {paint &&
        [...paint.cells].map((cell) =>
          hex ? (
            <polygon
              key={cell}
              points={hexPoints(cellOf(cell))}
              fill={paint.shown ? '#79c0ff' : '#000000'}
              opacity={0.35}
              pointerEvents="none"
            />
          ) : (
            <rect
              key={cell}
              x={(cell % data.columns) * CELL}
              y={Math.floor(cell / data.columns) * CELL}
              width={CELL}
              height={CELL}
              fill={paint.shown ? '#79c0ff' : '#000000'}
              opacity={0.35}
              pointerEvents="none"
            />
          ),
        )}
    </svg>
  );
}
