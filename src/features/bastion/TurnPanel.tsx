import { useId } from 'react';
import { Hourglass, Undo2 } from 'lucide-react';
import { NumberField, Panel } from '@/features/character/fields';
import { Button, Select } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { orderOptions, type BastionCatalog, type OrderOption } from './data';
import {
  currentTurn,
  isClosed,
  recruitLimit,
  type Bastion,
  type BastionFacility,
} from './model';
import { useBastionStore } from './store';

function optionValue(option: Pick<OrderOption, 'order' | 'option'>): string {
  return option.option === undefined ? option.order : `${option.order}:${option.option}`;
}

function FacilityOrderRow({
  bastion,
  catalog,
  facility,
  turn,
}: {
  bastion: Bastion;
  catalog: BastionCatalog;
  facility: BastionFacility;
  turn: number;
}) {
  const { t } = useT();
  const id = useId();
  const entry = catalog.byId.get(facility.facilityId);
  const english = catalog.english.get(facility.facilityId);
  const name = entry?.name ?? t('bastion.facility.unknown');
  const closed = isClosed(facility, turn);
  const options =
    entry && english
      ? orderOptions(entry, english, (order) => t(`bastion.orders.${order}`))
      : [];
  const current = bastion.draft.orders.find((order) => order.facility === facility.id);
  const limit = current ? recruitLimit(facility.facilityId, current.order) : 0;

  const choose = (value: string) => {
    const others = bastion.draft.orders.filter((order) => order.facility !== facility.id);
    const option = options.find((item) => optionValue(item) === value);
    const recruits = option ? recruitLimit(facility.facilityId, option.order) : 0;
    useBastionStore.getState().setDraft(bastion.id, {
      ...bastion.draft,
      orders: option
        ? [
            ...others,
            {
              facility: facility.id,
              order: option.order,
              ...(option.option === undefined ? {} : { option: option.option }),
              ...(recruits ? { defenders: recruits } : {}),
            },
          ]
        : others,
    });
  };

  return (
    <li className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
      <label
        htmlFor={id}
        className="min-w-0 text-sm font-semibold text-ink-50 [overflow-wrap:anywhere]"
      >
        {name}
        {closed && (
          <span className="ml-2 text-xs font-normal text-ember-400">
            {t('bastion.turn.closed')}
          </span>
        )}
      </label>
      <Select
        id={id}
        value={current ? optionValue(current) : ''}
        disabled={closed || bastion.draft.maintain || options.length === 0}
        onChange={(event) => choose(event.target.value)}
      >
        <option value="">{t('bastion.turn.noOrder')}</option>
        {options.map((option) => (
          <option key={optionValue(option)} value={optionValue(option)}>
            {option.label}
          </option>
        ))}
      </Select>
      {current && limit > 0 && (
        <NumberField
          label={t('bastion.turn.recruits', { name })}
          value={current.defenders ?? 0}
          min={0}
          max={limit}
          className="sm:col-start-2"
          onChange={(defenders) =>
            useBastionStore.getState().setDraft(bastion.id, {
              ...bastion.draft,
              orders: bastion.draft.orders.map((order) =>
                order === current ? { ...order, defenders } : order,
              ),
            })
          }
        />
      )}
    </li>
  );
}

export function TurnPanel({
  bastion,
  catalog,
}: {
  bastion: Bastion;
  catalog: BastionCatalog;
}) {
  const { t } = useT();
  const turn = currentTurn(bastion);
  const ended = useBastionStore((state) => state.endedTurn);
  const special = bastion.facilities.filter((facility) => facility.kind === 'special');
  const issued = bastion.draft.orders.filter((order) =>
    special.some(
      (facility) => facility.id === order.facility && !isClosed(facility, turn),
    ),
  ).length;

  return (
    <Panel title={t('bastion.turn.title', { turn })}>
      <p className="text-sm text-ink-300">{t('bastion.turn.help')}</p>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={bastion.draft.maintain}
          onChange={(event) =>
            useBastionStore
              .getState()
              .setDraft(bastion.id, { ...bastion.draft, maintain: event.target.checked })
          }
        />
        {t('bastion.turn.maintain')}
      </label>
      {special.length === 0 ? (
        <p className="text-sm text-ink-400">{t('bastion.turn.noSpecial')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {special.map((facility) => (
            <FacilityOrderRow
              key={facility.id}
              bastion={bastion}
              catalog={catalog}
              facility={facility}
              turn={turn}
            />
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          onClick={() => useBastionStore.getState().endTurn(bastion.id)}
        >
          <Hourglass size={16} aria-hidden="true" />
          {t('bastion.turn.end')}
        </Button>
        <span className="text-sm text-ink-400">
          {bastion.draft.maintain
            ? t('bastion.turn.maintainSummary')
            : t('bastion.turn.ordersSummary', { count: issued })}
        </span>
      </div>
      {ended && ended.bastion.id === bastion.id && (
        <div
          role="status"
          className="notice notice-success flex flex-wrap items-center gap-3"
        >
          <span>{t('bastion.turn.ended', { turn: ended.number })}</span>
          <Button size="sm" onClick={() => useBastionStore.getState().undoTurn()}>
            <Undo2 size={16} aria-hidden="true" /> {t('bastion.turn.undo')}
          </Button>
        </div>
      )}
    </Panel>
  );
}
