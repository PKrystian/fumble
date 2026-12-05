import { useEffect, useRef } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { Button } from '@/features/ui/primitives';
import { useFullscreen } from '@/features/ui/useFullscreen';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { sortCombatants, type Combatant } from './model';
import {
  healthStatus,
  usePlayerScreenOptions,
  useStoredInitiative,
  type HealthStatus,
  type PlayerScreenOptions,
} from './playerScreen';

const STATUS_CLASS: Record<HealthStatus, string> = {
  unhurt: 'border-ink-600 text-ink-200',
  wounded: 'border-ember-500 text-ember-200',
  bloodied: 'border-red-500 text-red-200',
  down: 'border-ink-600 text-ink-400 line-through',
};

function Health({
  row,
  options,
  big,
}: {
  row: Combatant;
  options: PlayerScreenOptions;
  big: boolean;
}) {
  const { t } = useT();
  const mode = row.isPlayer ? options.playerHealth : options.monsterHealth;
  if (mode === 'hidden') return null;
  if (mode === 'numbers' && row.hpCurrent !== null) {
    return (
      <span className="tabular-nums text-ink-100">
        {row.hpMax === null
          ? t('initiative.screen.hp', { current: row.hpCurrent })
          : t('initiative.screen.hpOf', { current: row.hpCurrent, max: row.hpMax })}
      </span>
    );
  }
  const status = healthStatus(row);
  if (!status) return null;
  return (
    <span
      className={`badge ${big ? 'px-3 py-1 text-2xl' : 'text-sm'} ${STATUS_CLASS[status]}`}
    >
      {t(`initiative.screen.health.${status}`)}
    </span>
  );
}

export function InitiativePlayerScreen() {
  const { t } = useT();
  useSeo(t('initiative.screen.title'), t('initiative.screen.description'), false);
  const stored = useStoredInitiative();
  const options = usePlayerScreenOptions();
  const root = useRef<HTMLDivElement>(null);
  const activeRow = useRef<HTMLLIElement>(null);
  const fullscreen = useFullscreen(root);
  const data = stored.status === 'ready' ? stored.data : null;
  const turnId = data?.turnId ?? null;
  const big = fullscreen.active;

  useEffect(() => {
    activeRow.current?.scrollIntoView?.({ block: 'nearest' });
  }, [turnId]);

  const sorted = data ? sortCombatants(data.combatants) : [];
  const order = sorted.filter((row) => !row.hidden);
  const activeIndex = sorted.findIndex((row) => row.id === turnId);
  const current =
    activeIndex >= 0 && !sorted[activeIndex]!.hidden ? sorted[activeIndex] : null;
  const upNext =
    activeIndex >= 0
      ? [...sorted.slice(activeIndex + 1), ...sorted.slice(0, activeIndex)].find(
          (row) => !row.hidden,
        )
      : undefined;
  const name = (row: Combatant) => row.name.trim() || t('initiative.unnamed');

  return (
    <div
      ref={root}
      className="page-shell page-shell-wide min-h-full overflow-y-auto bg-ink-950 fullscreen:p-8"
    >
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">{t('initiative.screen.title')}</h1>
          {!fullscreen.active && (
            <p className="page-description">{t('initiative.screen.intro')}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {fullscreen.supported && (
            <Button onClick={fullscreen.toggle}>
              {fullscreen.active ? (
                <Minimize2 size={16} aria-hidden="true" />
              ) : (
                <Maximize2 size={16} aria-hidden="true" />
              )}
              {t(
                fullscreen.active
                  ? 'initiative.screen.exitFullscreen'
                  : 'initiative.screen.fullscreen',
              )}
            </Button>
          )}
          {!fullscreen.active && (
            <Link to="/dm/initiative" className="back-link mb-0">
              {t('initiative.screen.back')}
            </Link>
          )}
        </div>
      </header>

      {!data ? (
        <p role="alert" className="notice notice-error">
          {t('initiative.screen.unreadable')}
        </p>
      ) : order.length === 0 ? (
        <p className="empty-state text-xl">{t('initiative.screen.waiting')}</p>
      ) : (
        <div className="flex flex-col gap-6">
          <div aria-live="polite" aria-atomic="true" className="flex flex-col gap-1">
            <p
              className={`font-semibold text-ink-200 tabular-nums ${big ? 'text-4xl' : 'text-2xl'}`}
            >
              {data.round
                ? t('initiative.roundNumber', { round: data.round })
                : t('initiative.notStarted')}
            </p>
            {current && (
              <p
                className={`font-display font-bold text-arcane-200 [overflow-wrap:anywhere] ${big ? 'text-7xl' : 'text-4xl sm:text-5xl'}`}
              >
                {t('initiative.screen.now', { name: name(current) })}
              </p>
            )}
            {upNext && upNext !== current && (
              <p
                className={`text-ink-300 [overflow-wrap:anywhere] ${big ? 'text-3xl' : 'text-xl'}`}
              >
                {t('initiative.screen.next', { name: name(upNext) })}
              </p>
            )}
          </div>
          <ol aria-label={t('initiative.queue')} className="flex flex-col gap-2">
            {order.map((row) => {
              const isCurrent = row.id === current?.id;
              const conditions = options.conditions
                ? [
                    ...(row.conditionIds ?? []).map((id) =>
                      t(`character.sheet.conditionNames.${id}`),
                    ),
                    ...(row.effects ?? []).map((effect) =>
                      effect.rounds === null
                        ? effect.name
                        : t('initiative.screen.effect', {
                            name: effect.name,
                            count: effect.rounds,
                          }),
                    ),
                    row.conditions.trim(),
                  ]
                    .filter(Boolean)
                    .join(', ')
                : '';
              return (
                <li
                  key={row.id}
                  ref={isCurrent ? activeRow : undefined}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-ink-700 bg-ink-900 px-4 py-3 aria-[current=step]:border-arcane-400 aria-[current=step]:bg-arcane-950 ${big ? 'text-4xl' : 'text-xl'}`}
                >
                  <span
                    className={`shrink-0 text-center font-display font-bold tabular-nums text-ink-300 ${big ? 'w-20' : 'w-12 text-2xl'}`}
                  >
                    {row.initiative ?? '-'}
                  </span>
                  <span className="min-w-0 flex-1 font-semibold text-ink-50 [overflow-wrap:anywhere]">
                    {name(row)}
                  </span>
                  <Health row={row} options={options} big={big} />
                  {conditions && (
                    <span
                      className={`basis-full text-ember-300 [overflow-wrap:anywhere] ${big ? 'pl-24 text-2xl' : 'pl-16 text-base'}`}
                    >
                      {conditions}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
