import { diceText } from '@/features/dice/diceText';
import { useState } from 'react';
import { Copy, RotateCw } from 'lucide-react';
import { useT } from '@/i18n/useT';
import { Button } from '@/features/ui/primitives';
import { describeRolls, isKept, rollSum, type RollOutcome } from './engine';
import type { DamageType } from './damage';
import { DamageBadge } from './DamageBadge';
import { focusRollResult } from './resultFocus';
import { useRollStore, type RollLogEntry } from './rollStore';

function rollsText(outcome: RollOutcome, locale: string): string {
  return diceText(outcome.calculation ?? describeRolls(outcome), locale);
}

function SumLine({ outcome, type }: { outcome: RollOutcome; type?: DamageType }) {
  const { t } = useT();
  const sum = rollSum(outcome);
  const dropped = outcome.groups.flatMap((group) =>
    group.rolls.filter((_, index) => !isKept(group, index)),
  );
  const single = sum === String(outcome.total);
  if (single && !type && !dropped.length) return null;
  return (
    <div className="text-base text-ink-100 tabular-nums [overflow-wrap:anywhere]">
      {(!single || type) && (
        <p className="line-clamp-4">
          {single ? '' : `${sum} = `}
          <strong>{outcome.total}</strong>
          {type && ` ${t(`dice.damageTypes.${type}`)}`}
        </p>
      )}
      {dropped.length > 0 && (
        <p className="line-clamp-2 text-sm text-ink-400">
          {outcome.mode !== 'normal' &&
            `${t(outcome.mode === 'advantage' ? 'dice.modeAdvantage' : 'dice.modeDisadvantage')}. `}
          {t('dice.droppedDice', { values: dropped.join(', ') })}
        </p>
      )}
    </div>
  );
}

export function RollSummary({ outcome }: { outcome: RollOutcome }) {
  const { t } = useT();
  if (!outcome.damage) return <SumLine outcome={outcome} />;
  return (
    <>
      {outcome.damage.parts.map(({ component, outcome: part }, index) => (
        <SumLine key={`${component.id}-${index}`} outcome={part} type={component.type} />
      ))}
      {outcome.damage.totals
        .filter((group) => group.raw !== group.total)
        .map((group) => (
          <p key={group.type} className="text-sm text-ink-300 tabular-nums">
            {t('dice.afterDefenses', {
              type: t(`dice.damageTypes.${group.type}`),
              total: group.total,
            })}
          </p>
        ))}
    </>
  );
}

export function RollDetails({ outcome }: { outcome: RollOutcome }) {
  const { t, locale } = useT();
  if (outcome.damage)
    return (
      <div className="mt-4 space-y-4">
        <ul className="space-y-2">
          {outcome.damage.parts.map(({ component, outcome: part }, index) => (
            <li
              key={`${component.id}-${index}`}
              className="damage-panel p-3"
              data-damage={component.type}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink-50">
                  {component.name || t('dice.componentNumber', { number: index + 1 })}
                </span>
                <DamageBadge type={component.type} />
              </div>
              <p className="mt-2 break-words text-sm text-ink-300">
                {diceText(part.expression, locale)}
              </p>
              <RollDetails outcome={part} />
            </li>
          ))}
        </ul>
        <div className="space-y-2 border-t border-ink-700 pt-3">
          {outcome.damage.totals.map((group) => (
            <div
              key={group.type}
              className="damage-panel flex flex-wrap items-center justify-between gap-2 p-3"
              data-damage={group.type}
            >
              <DamageBadge type={group.type} />
              <span className="text-sm text-ink-200">
                {group.defense.immunity
                  ? t('dice.immunity')
                  : [
                      group.defense.resistance && t('dice.resistance'),
                      group.defense.vulnerability && t('dice.vulnerability'),
                    ]
                      .filter(Boolean)
                      .join(' + ') || t('dice.normalDamage')}
              </span>
              <span className="font-semibold text-ink-50 tabular-nums">
                {group.raw} = {group.total}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  return (
    <div className="mt-3 space-y-2 text-sm">
      {outcome.groups.map((group, index) => (
        <div key={index} className="flex flex-wrap items-center gap-2">
          <span className="text-ink-400">{diceText(`d${group.sides}`, locale)}</span>
          {group.rolls.map((face, faceIndex) => {
            const kept = isKept(group, faceIndex);
            return (
              <span
                key={faceIndex}
                className={
                  kept
                    ? 'badge tabular-nums'
                    : 'badge text-ink-500 line-through tabular-nums'
                }
                aria-label={t(kept ? 'dice.keptDie' : 'dice.discardedDie', {
                  value: face,
                })}
              >
                {face}
              </span>
            );
          })}
        </div>
      ))}
      <p className="break-words text-ink-200 [overflow-wrap:anywhere]">
        {rollsText(outcome, locale)} = <strong>{outcome.total}</strong>
      </p>
    </div>
  );
}

export function RollResult({
  entry,
  compact = false,
}: {
  entry: RollLogEntry;
  compact?: boolean;
}) {
  const { locale, t } = useT();
  const reroll = useRollStore((state) => state.reroll);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async () => {
    const outcome = entry.outcome;
    const damage = outcome.damage;
    const details = damage
      ? damage.parts
          .map(
            (part) =>
              `${part.component.name}: ${diceText(part.outcome.expression, locale)} = ${part.outcome.total} (${t(`dice.damageTypes.${part.component.type}`)})`,
          )
          .join('\n') +
        '\n' +
        damage.totals
          .map(
            (group) =>
              `${t(`dice.damageTypes.${group.type}`)}: ${group.raw} -> ${group.total}`,
          )
          .join('\n')
      : `${rollsText(outcome, locale)} = ${outcome.total}`;
    try {
      await navigator.clipboard.writeText(
        `${entry.label ? entry.label + ': ' : ''}${diceText(outcome.expression, locale)} (${t(`dice.mode${outcome.mode[0]!.toUpperCase()}${outcome.mode.slice(1)}`)})\n${details}\n${t('dice.total')}: ${outcome.total}`,
      );
      setCopyStatus('copied');
    } catch {
      setCopyStatus('failed');
    }
  };
  return (
    <div>
      {entry.label && (
        <p className="font-semibold text-ink-50 [overflow-wrap:anywhere]">
          {entry.label}
        </p>
      )}
      <p className="mt-1 break-words text-sm text-ink-300 [overflow-wrap:anywhere]">
        {diceText(entry.outcome.expression, locale)}
      </p>
      {entry.outcome.mode !== 'normal' && (
        <p className="mt-1 text-sm text-arcane-300">
          {t(
            entry.outcome.mode === 'advantage'
              ? 'dice.modeAdvantage'
              : 'dice.modeDisadvantage',
          )}
        </p>
      )}
      <p
        className={
          compact
            ? 'my-2 text-3xl font-bold text-ink-50 tabular-nums'
            : 'my-3 text-5xl font-bold text-ink-50 tabular-nums'
        }
      >
        <span className="sr-only">{t('dice.total')}: </span>
        {entry.outcome.total}
      </p>
      {entry.createdAt !== undefined && (
        <p className="text-xs text-ink-400">
          <time dateTime={new Date(entry.createdAt).toISOString()}>
            {new Intl.DateTimeFormat(locale, {
              dateStyle: 'short',
              timeStyle: 'medium',
            }).format(entry.createdAt)}
          </time>
        </p>
      )}
      <RollDetails outcome={entry.outcome} />
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          onClick={() => {
            if (reroll(entry)) focusRollResult();
            setCopyStatus('idle');
          }}
          size={compact ? 'sm' : 'md'}
        >
          <RotateCw size={16} aria-hidden="true" />
          {t('dice.reroll')}
        </Button>
        <Button onClick={() => void copy()} size={compact ? 'sm' : 'md'}>
          <Copy size={16} aria-hidden="true" />
          {t('dice.copyResult')}
        </Button>
      </div>
      <div className="mt-2 min-h-5 text-sm" aria-live="polite">
        {copyStatus === 'copied' && <p className="text-ink-300">{t('dice.copied')}</p>}
        {copyStatus === 'failed' && (
          <p role="alert" className="text-red-300">
            {t('dice.copyFailed')}
          </p>
        )}
      </div>
    </div>
  );
}

export function RollHistoryItem({ entry }: { entry: RollLogEntry }) {
  const { t, locale } = useT();
  const [expanded, setExpanded] = useState(false);
  return (
    <details
      className="rounded-lg border border-ink-700 p-3"
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary className="cursor-pointer text-sm text-ink-200 [overflow-wrap:anywhere]">
        <span className="font-semibold">
          {entry.label ? entry.label + ': ' : ''}
          {diceText(entry.outcome.expression, locale)}
        </span>
        <span className="ml-2 text-ink-50 tabular-nums">= {entry.outcome.total}</span>
        {entry.outcome.mode !== 'normal' && (
          <span className="ml-2 text-arcane-300">
            {t(
              entry.outcome.mode === 'advantage'
                ? 'dice.modeAdvantage'
                : 'dice.modeDisadvantage',
            )}
          </span>
        )}
      </summary>
      {expanded && <RollResult entry={entry} compact />}
    </details>
  );
}
