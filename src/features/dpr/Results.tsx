import { useT } from '@/i18n/useT';
import { panelClass } from '@/features/ui/styles';
import { formatNumber, formatPercent, type SetupResult } from './math';
import { AC_RANGE, type DprSetup, type DprTarget } from './model';

const LINE_STYLES = [
  { className: 'text-arcane-300', dash: undefined },
  { className: 'text-ember-400', dash: '8 4' },
  { className: 'text-cyan-300', dash: '2 4' },
  { className: 'text-violet-300', dash: '12 4 2 4' },
];

export function ResultsPanel({
  setup,
  name,
  result,
  target,
  attackName,
  riderName,
}: {
  setup: DprSetup;
  name: string;
  result: SetupResult;
  target: DprTarget;
  attackName: (index: number) => string;
  riderName: (index: number) => string;
}) {
  const { t, locale } = useT();
  const number = (value: number) => formatNumber(value, locale);
  const percent = (value: number) => formatPercent(value, locale);
  const rows = [
    ...setup.attacks.map((attack, index) => {
      const row = result.attacks[index]!;
      return {
        id: attack.id,
        name: attackName(index),
        valid: row.valid,
        chance:
          attack.kind === 'auto'
            ? t('dpr.results.always')
            : attack.kind === 'save'
              ? t('dpr.results.failedSave', { value: percent(row.chance) })
              : percent(row.chance),
        chanceCrit:
          attack.kind === 'attack'
            ? t('dpr.results.crit', { value: percent(row.crit) })
            : '',
        damage: number(row.normal),
        damageCrit:
          attack.kind === 'attack'
            ? t('dpr.results.crit', { value: number(row.critical) })
            : '',
        total: row.total,
      };
    }),
    ...setup.riders.map((rider, index) => {
      const row = result.riders[index]!;
      return {
        id: rider.id,
        name: riderName(index),
        valid: row.valid,
        chance: t('dpr.results.once'),
        chanceCrit: '',
        damage: '',
        damageCrit: '',
        total: row.total,
      };
    }),
  ];

  return (
    <section
      className={panelClass('flex flex-col gap-4 p-4')}
      aria-labelledby="dpr-results"
    >
      <div>
        <h2 id="dpr-results" className="text-lg font-semibold text-ink-50">
          {t('dpr.results.title')}
        </h2>
        <p className="text-sm text-ink-300">
          {t('dpr.results.against', { name, ac: target.ac })}
        </p>
      </div>
      <p className="text-4xl font-bold tabular-nums text-ink-50" aria-live="polite">
        {number(result.total)}
      </p>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {result.anyHit !== null && (
          <div>
            <dt className="text-ink-400">{t('dpr.results.anyHit')}</dt>
            <dd className="font-semibold tabular-nums text-ink-100">
              {percent(result.anyHit)}
            </dd>
          </div>
        )}
        {target.hp > 0 && (
          <div>
            <dt className="text-ink-400">{t('dpr.results.rounds', { hp: target.hp })}</dt>
            <dd className="font-semibold tabular-nums text-ink-100">
              {result.rounds === null ? t('dpr.results.never') : number(result.rounds)}
            </dd>
          </div>
        )}
      </dl>
      {rows.length === 0 ? (
        <p className="empty-state">{t('dpr.attacks.empty')}</p>
      ) : (
        <div className="table-scroll" tabIndex={0} aria-label={t('dpr.results.table')}>
          <table className="data-table w-full">
            <thead>
              <tr>
                <th scope="col">{t('dpr.results.columns.attack')}</th>
                <th scope="col">{t('dpr.results.columns.chance')}</th>
                <th scope="col">{t('dpr.results.columns.damage')}</th>
                <th scope="col" className="whitespace-nowrap text-right">
                  {t('dpr.results.columns.total')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className="font-semibold text-ink-100">
                    {row.name}
                  </th>
                  {row.valid ? (
                    <>
                      <td className="whitespace-nowrap tabular-nums">
                        {row.chance}
                        {row.chanceCrit && (
                          <span className="block text-xs text-ink-400">
                            {row.chanceCrit}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap tabular-nums">
                        {row.damage}
                        {row.damageCrit && (
                          <span className="block text-xs text-ink-400">
                            {row.damageCrit}
                          </span>
                        )}
                      </td>
                    </>
                  ) : (
                    <td colSpan={2} className="text-red-300">
                      {t('dpr.results.invalid')}
                    </td>
                  )}
                  <td className="whitespace-nowrap text-right tabular-nums">
                    {number(row.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-ink-400">{t('dpr.results.note')}</p>
    </section>
  );
}

function niceTop(max: number): number {
  const raw = Math.max(max, 1) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10]
    .map((value) => value * magnitude)
    .find((value) => value >= raw)!;
  return step * 4;
}

export interface Compared {
  id: string;
  name: string;
  result: SetupResult;
  curve: number[];
}

function Chart({ entries, ac }: { entries: Compared[]; ac: number }) {
  const { t, locale } = useT();
  const width = 360;
  const height = 220;
  const left = 40;
  const bottom = 28;
  const top = niceTop(Math.max(...entries.flatMap((entry) => entry.curve)));
  const x = (value: number) =>
    left + ((value - AC_RANGE[0]!) / (AC_RANGE.length - 1)) * (width - left - 24);
  const y = (value: number) => 8 + (1 - value / top) * (height - bottom - 8);
  return (
    <figure className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={t('dpr.compare.chart')}
        className="h-auto w-full"
      >
        {[0, 1, 2, 3, 4].map((step) => {
          const value = (top / 4) * step;
          return (
            <g key={step} className="text-ink-700">
              <line
                x1={left}
                x2={width - 24}
                y1={y(value)}
                y2={y(value)}
                stroke="currentColor"
              />
              <text
                x={left - 6}
                y={y(value) + 4}
                textAnchor="end"
                className="fill-ink-400 text-[11px]"
              >
                {value.toLocaleString(locale, { maximumFractionDigits: 1 })}
              </text>
            </g>
          );
        })}
        {[10, 15, 20, 25].map((value) => (
          <text
            key={value}
            x={x(value)}
            y={height - 8}
            textAnchor="middle"
            className="fill-ink-400 text-[11px]"
          >
            {t('dpr.compare.acTick', { ac: value })}
          </text>
        ))}
        {ac >= AC_RANGE[0]! && ac <= AC_RANGE.at(-1)! && (
          <line
            x1={x(ac)}
            x2={x(ac)}
            y1={8}
            y2={height - bottom}
            stroke="currentColor"
            strokeDasharray="3 3"
            className="text-ink-500"
          />
        )}
        {entries.map(({ id, curve }, index) => (
          <polyline
            key={id}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeDasharray={LINE_STYLES[index]!.dash}
            className={LINE_STYLES[index]!.className}
            points={curve
              .map((value, step) => `${x(AC_RANGE[step]!)},${y(value)}`)
              .join(' ')}
          />
        ))}
      </svg>
      <figcaption>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-200">
          {entries.map(({ id, name }, index) => (
            <li key={id} className="flex items-center gap-2">
              <svg
                width="28"
                height="8"
                aria-hidden="true"
                className={LINE_STYLES[index]!.className}
              >
                <line
                  x1="0"
                  x2="28"
                  y1="4"
                  y2="4"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeDasharray={LINE_STYLES[index]!.dash}
                />
              </svg>
              {name}
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

export function ComparisonPanel({
  entries,
  active,
  target,
}: {
  entries: Compared[];
  active: string;
  target: DprTarget;
}) {
  const { t, locale } = useT();
  const number = (value: number) => formatNumber(value, locale);
  return (
    <section className={panelClass('flex flex-col gap-4 p-4')}>
      <h2 className="text-lg font-semibold text-ink-50">{t('dpr.compare.title')}</h2>
      <div className="table-scroll" tabIndex={0} aria-label={t('dpr.compare.title')}>
        <table className="data-table w-full">
          <thead>
            <tr>
              <th scope="col">{t('dpr.compare.setup')}</th>
              <th scope="col" className="text-right">
                {t('dpr.compare.dpr', { ac: target.ac })}
              </th>
              {target.hp > 0 && (
                <th scope="col" className="text-right">
                  {t('dpr.compare.rounds')}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {entries.map(({ id, name, result }) => (
              <tr key={id} aria-current={id === active || undefined}>
                <th
                  scope="row"
                  className={id === active ? 'font-semibold text-ink-50' : 'font-normal'}
                >
                  {name}
                </th>
                <td className="text-right tabular-nums">{number(result.total)}</td>
                {target.hp > 0 && (
                  <td className="text-right tabular-nums">
                    {result.rounds === null
                      ? t('dpr.results.never')
                      : number(result.rounds)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Chart entries={entries} ac={target.ac} />
      <details className="text-sm">
        <summary className="cursor-pointer text-ink-200">
          {t('dpr.compare.values')}
        </summary>
        <div
          className="table-scroll mt-2"
          tabIndex={0}
          aria-label={t('dpr.compare.values')}
        >
          <table className="data-table w-full">
            <thead>
              <tr>
                <th scope="col">{t('dpr.compare.ac')}</th>
                {entries.map(({ id, name }) => (
                  <th key={id} scope="col" className="text-right">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {AC_RANGE.map((ac, step) => (
                <tr key={ac}>
                  <th scope="row">{ac}</th>
                  {entries.map(({ id, curve }) => (
                    <td key={id} className="text-right tabular-nums">
                      {number(curve[step]!)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
