import { useId, useState, type ReactNode } from 'react';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { parseMarkup } from '@/features/compendium/markup';
import { NumberField } from '@/features/character/fields';
import { Button } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { tableRow, type BastionCatalog } from './data';
import { aidSucceeded, aidTotal, eventGold, OPPORTUNITY_COST } from './events';
import type { Bastion, BastionEventRecord } from './model';
import { useBastionStore } from './store';

function AidForm({
  bastion,
  turn,
  index,
}: {
  bastion: Bastion;
  turn: number;
  index: number;
}) {
  const { t } = useT();
  const [sent, setSent] = useState(Math.min(2, bastion.defenders));
  const answer = (count: number) =>
    useBastionStore.getState().answerAid(bastion.id, turn, index, count);
  return (
    <div className="flex flex-wrap items-end gap-2">
      {bastion.defenders > 0 && (
        <>
          <NumberField
            label={t('bastion.event.send')}
            value={sent}
            min={1}
            max={bastion.defenders}
            onChange={setSent}
            className="w-32"
          />
          <Button variant="primary" onClick={() => answer(sent)}>
            {t('bastion.event.sendButton')}
          </Button>
        </>
      )}
      <Button onClick={() => answer(0)}>{t('bastion.event.decline')}</Button>
    </div>
  );
}

export function EventResult({
  bastion,
  catalog,
  turn,
  index,
  event,
}: {
  bastion: Bastion;
  catalog: BastionCatalog;
  turn: number;
  index: number;
  event: BastionEventRecord;
}) {
  const { t, locale } = useT();
  const titleId = useId();
  const rule = catalog.rules.events.find((item) => item.key === event.key);
  const facilityName = (id: string | undefined) => {
    const facility = bastion.facilities.find((item) => item.id === id);
    return (
      (facility && catalog.byId.get(facility.facilityId)?.name) ??
      t('bastion.facility.removed')
    );
  };
  const markup = (value: string | null) => (value ? parseMarkup(value, locale) : null);
  const gold = eventGold(event);
  const lines: ReactNode[] = [];

  switch (event.key) {
    case 'attack':
      if (event.dice)
        lines.push(
          t('bastion.event.attackDice', { dice: event.dice.join(', ') }),
          t('bastion.event.defendersLost', { count: event.lost! }),
        );
      else
        lines.push(
          event.facility
            ? t('bastion.event.noDefendersClosed', { name: facilityName(event.facility) })
            : t('bastion.event.noDefenders'),
        );
      break;
    case 'lost-hirelings':
      lines.push(
        event.facility
          ? t('bastion.event.closed', { name: facilityName(event.facility) })
          : t('bastion.event.noSpecial'),
      );
      break;
    case 'refugees':
      lines.push(t('bastion.event.refugees', { count: event.count! }));
      break;
    case 'extraordinary-opportunity':
      if (event.resolved)
        lines.push(
          t(event.accepted ? 'bastion.event.accepted' : 'bastion.event.declined', {
            gold: OPPORTUNITY_COST,
          }),
        );
      break;
    case 'request-for-aid':
      if (!event.resolved)
        lines.push(t('bastion.event.potentialReward', { gold: event.gold! }));
      else
        lines.push(
          event.sent
            ? t(
                aidSucceeded(event)
                  ? 'bastion.event.aidSuccess'
                  : 'bastion.event.aidFailure',
                {
                  count: event.sent,
                  dice: event.dice!.join(', '),
                  total: aidTotal(event),
                },
              )
            : t('bastion.event.declined'),
        );
      break;
    default:
      break;
  }
  if (event.detail !== undefined && rule)
    lines.unshift(markup(tableRow(rule.entries, event.detail)));
  if (gold !== undefined && event.key !== 'extraordinary-opportunity')
    lines.push(t(`bastion.event.gold.${event.key}`, { gold }));
  if (event.gained)
    lines.push(t('bastion.event.defenderGained', { count: event.gained }));

  return (
    <article
      aria-labelledby={titleId}
      className="flex flex-col gap-2 rounded-lg border border-ink-700 bg-ink-900 p-3"
    >
      <h4 id={titleId} className="font-semibold text-ink-50">
        {rule?.name ?? event.key}{' '}
        <span className="text-sm font-normal text-ink-400">
          {t('bastion.event.roll', { roll: event.roll })}
        </span>
      </h4>
      {lines.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-ink-200">
          {lines.map((line, position) => (
            <li key={position}>{line}</li>
          ))}
        </ul>
      )}
      {event.resolved === false && event.key === 'extraordinary-opportunity' && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            onClick={() =>
              useBastionStore.getState().answerOpportunity(bastion.id, turn, index, true)
            }
          >
            {t('bastion.event.accept', { gold: OPPORTUNITY_COST })}
          </Button>
          <Button
            onClick={() =>
              useBastionStore.getState().answerOpportunity(bastion.id, turn, index, false)
            }
          >
            {t('bastion.event.decline')}
          </Button>
        </div>
      )}
      {event.resolved === false && event.key === 'request-for-aid' && (
        <AidForm bastion={bastion} turn={turn} index={index} />
      )}
      {rule && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-ink-300">
            {t('bastion.event.rules')}
          </summary>
          <div className="reading-content mt-2 flex flex-col gap-2 text-sm">
            <EntryRenderer entries={rule.entries} headingLevel={5} />
          </div>
        </details>
      )}
    </article>
  );
}
