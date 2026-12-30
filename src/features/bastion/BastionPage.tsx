import { useId, useState, type ReactNode } from 'react';
import { ArrowLeft, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Panel, TextArea } from '@/features/character/fields';
import { useCharacterStore } from '@/features/character/store';
import { characterLabel } from '@/features/statgen/model';
import { DataStatusNotice } from '@/features/generators/DataStatus';
import { useLocalizedData } from '@/features/generators/useLocalizedData';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, IconButton } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { BastionDataNotice } from './BastionDataNotice';
import { BastionDialog } from './BastionDialog';
import {
  hirelingCount,
  loadBastionCatalog,
  orderLabel,
  type BastionCatalog,
} from './data';
import { EventResult } from './EventResult';
import { AddBasicDialog, AddSpecialDialog, SpaceSelect } from './FacilityDialogs';
import {
  BASTION_NOTES_LIMIT,
  currentTurn,
  DEFENDER_LIMIT,
  ENLARGE_COST,
  FACILITY_NOTES_LIMIT,
  isClosed,
  nextSpace,
  specialSlots,
  type Bastion,
  type BastionFacility,
} from './model';
import { useBastionStore } from './store';
import { TurnPanel } from './TurnPanel';

function Stat({
  label,
  value,
  children,
}: {
  label: string;
  value: string | number;
  children?: ReactNode;
}) {
  return (
    <div className="stat-tile">
      <span className="stat-tile-label">{label}</span>
      <span className="stat-tile-value">{value}</span>
      {children}
    </div>
  );
}

function SpecialFacility({
  bastion,
  catalog,
  facility,
}: {
  bastion: Bastion;
  catalog: BastionCatalog;
  facility: BastionFacility;
}) {
  const { t } = useT();
  const entry = catalog.byId.get(facility.facilityId);
  const name = entry?.name ?? t('bastion.facility.unknown');
  const hirelings = entry && hirelingCount(entry, facility.space);
  const store = useBastionStore.getState();
  const spaceId = useId();

  const remove = async () => {
    const ok = await confirmDialog(t('bastion.facility.removeConfirm', { name }), {
      tone: 'danger',
      confirmLabel: t('common.delete'),
      initialFocus: 'cancel',
    });
    if (ok) store.removeFacility(bastion.id, facility.id);
  };

  return (
    <li className="flex flex-col gap-3 rounded-lg border border-ink-700 bg-ink-900 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="font-display text-lg font-semibold text-ink-50 [overflow-wrap:anywhere]">
            {entry ? (
              <Link to={`/compendium/facilities/${entry.id}`} className="document-link">
                {name}
              </Link>
            ) : (
              name
            )}
          </h3>
          {entry && (
            <p className="text-xs text-ink-400">
              {[
                t('bastion.facility.levelValue', { level: entry.bastion.level }),
                entry.bastion.orders
                  .map((order) => t(`bastion.orders.${order}`))
                  .join(', '),
                hirelings &&
                  t(
                    hirelings.min
                      ? 'bastion.facility.hirelingsMin'
                      : 'bastion.facility.hirelings',
                    {
                      count: hirelings.count,
                    },
                  ),
              ]
                .filter(Boolean)
                .join(' - ')}
            </p>
          )}
          {isClosed(facility, currentTurn(bastion)) && (
            <span className="badge self-start">{t('bastion.turn.closed')}</span>
          )}
        </div>
        <IconButton
          variant="danger"
          label={t('bastion.facility.removeLabel', { name })}
          size="sm"
          onClick={() => void remove()}
        >
          <Trash2 size={16} aria-hidden="true" />
        </IconButton>
      </div>
      {entry && entry.bastion.spaces.length > 1 && (
        <div className="flex min-w-0 flex-col gap-1 text-sm sm:max-w-xs">
          <label htmlFor={spaceId} className="field-label">
            {t('bastion.facility.space')}
          </label>
          <SpaceSelect
            id={spaceId}
            spaces={entry.bastion.spaces}
            value={facility.space}
            onChange={(space) => store.updateFacility(bastion.id, facility.id, { space })}
          />
        </div>
      )}
      <TextArea
        label={t('bastion.facility.notes')}
        value={facility.notes}
        rows={2}
        placeholder={t('bastion.facility.notesPlaceholder')}
        onChange={(notes) =>
          store.updateFacility(bastion.id, facility.id, {
            notes: notes.slice(0, FACILITY_NOTES_LIMIT),
          })
        }
      />
    </li>
  );
}

function BasicFacility({
  bastion,
  catalog,
  facility,
}: {
  bastion: Bastion;
  catalog: BastionCatalog;
  facility: BastionFacility;
}) {
  const { t } = useT();
  const name =
    catalog.byId.get(facility.facilityId)?.name ?? t('bastion.facility.unknown');
  const larger = nextSpace(facility.space);
  const cost = ENLARGE_COST[facility.space];
  const store = useBastionStore.getState();

  const enlarge = async () => {
    const ok = await confirmDialog(
      t('bastion.facility.enlargeConfirm', {
        name,
        space: t(`bastion.spaces.${larger}`),
        gold: cost!.gold,
        days: cost!.days,
      }),
      { confirmLabel: t('bastion.facility.enlarge') },
    );
    if (ok) store.updateFacility(bastion.id, facility.id, { space: larger! });
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-700 bg-ink-900 px-3 py-2">
      <span className="min-w-0 text-sm text-ink-50 [overflow-wrap:anywhere]">
        <span className="font-semibold">{name}</span>{' '}
        <span className="text-ink-400">
          {t('bastion.facility.space')}:{' '}
          {t(`bastion.spaces.${facility.space}`).toLocaleLowerCase()}
        </span>
      </span>
      <span className="flex gap-1">
        {larger && (
          <Button size="sm" onClick={() => void enlarge()}>
            {t('bastion.facility.enlarge')}
          </Button>
        )}
        <IconButton
          variant="danger"
          label={t('bastion.facility.removeLabel', { name })}
          size="sm"
          onClick={() => store.removeFacility(bastion.id, facility.id)}
        >
          <Trash2 size={16} aria-hidden="true" />
        </IconButton>
      </span>
    </li>
  );
}

function History({ bastion, catalog }: { bastion: Bastion; catalog: BastionCatalog }) {
  const { t } = useT();
  return (
    <Panel title={t('bastion.history.title')}>
      {bastion.turns.length === 0 ? (
        <p className="text-sm text-ink-400">{t('bastion.history.empty')}</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {bastion.turns.map((turn) => (
            <li key={turn.number} className="flex flex-col gap-2">
              <h3 className="font-semibold text-ink-50">
                {t('bastion.history.turn', { turn: turn.number })}
              </h3>
              {turn.maintain ? (
                <p className="text-sm text-ink-300">{t('bastion.history.maintain')}</p>
              ) : turn.orders.length === 0 ? (
                <p className="text-sm text-ink-400">{t('bastion.history.noOrders')}</p>
              ) : (
                <ul className="flex flex-col gap-1 text-sm text-ink-200">
                  {turn.orders.map((order) => (
                    <li key={order.facility}>
                      {orderLabel(catalog, bastion, order, t)}
                      {order.defenders
                        ? `, ${t('bastion.history.recruited', { count: order.defenders })}`
                        : ''}
                    </li>
                  ))}
                </ul>
              )}
              {turn.events.map((event, index) => (
                <EventResult
                  key={`${index}-${event.key}`}
                  bastion={bastion}
                  catalog={catalog}
                  turn={turn.number}
                  index={index}
                  event={event}
                />
              ))}
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

function BastionView({ bastion }: { bastion: Bastion }) {
  const { t } = useT();
  const { status, data: catalog, retry } = useLocalizedData(loadBastionCatalog);
  const owner = useCharacterStore((state) => state.characters[bastion.characterId]);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<'special' | 'basic' | null>(null);
  const store = useBastionStore.getState();
  const name = bastion.name.trim() || t('bastion.defaultName');
  const special = bastion.facilities.filter((facility) => facility.kind === 'special');
  const basic = bastion.facilities.filter((facility) => facility.kind === 'basic');
  const slots = specialSlots(bastion.level);
  const nextLevels = [9, 13, 17].filter((level) => level > bastion.level).join(', ');

  return (
    <div className="page-shell">
      <Link to="/bastions" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> {t('bastion.back')}
      </Link>
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title [overflow-wrap:anywhere]">{name}</h1>
          <p className="page-description">
            {owner
              ? t('bastion.list.owner', {
                  name: characterLabel(owner, t),
                  level: bastion.level,
                })
              : t('bastion.list.level', { level: bastion.level })}
            <Link to="/books/xdmg/7" className="document-link ml-3 inline-block">
              {t('bastion.rulesLink')}
            </Link>
          </p>
        </div>
        <Button onClick={() => setEditing(true)}>
          <Pencil size={16} aria-hidden="true" /> {t('bastion.edit')}
        </Button>
      </header>

      <BastionDataNotice />
      <DataStatusNotice status={status} retry={retry} />

      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label={t('bastion.stats.turn')} value={currentTurn(bastion)} />
          <Stat
            label={t('bastion.stats.special')}
            value={t('bastion.stats.slots', { count: special.length, max: slots })}
          />
          <Stat label={t('bastion.stats.defenders')} value={bastion.defenders}>
            <span className="mt-1 flex gap-1">
              <IconButton
                label={t('bastion.stats.removeDefender')}
                size="sm"
                disabled={bastion.defenders === 0}
                onClick={() =>
                  store.update(bastion.id, { defenders: bastion.defenders - 1 })
                }
              >
                <Minus size={16} aria-hidden="true" />
              </IconButton>
              <IconButton
                label={t('bastion.stats.addDefender')}
                size="sm"
                disabled={bastion.defenders >= DEFENDER_LIMIT}
                onClick={() =>
                  store.update(bastion.id, { defenders: bastion.defenders + 1 })
                }
              >
                <Plus size={16} aria-hidden="true" />
              </IconButton>
            </span>
          </Stat>
          <div className="stat-tile">
            <span className="stat-tile-label">{t('bastion.stats.walls')}</span>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink-100">
              <input
                type="checkbox"
                checked={bastion.walls}
                onChange={(event) =>
                  store.update(bastion.id, { walls: event.target.checked })
                }
              />
              {t('bastion.stats.wallsLabel')}
            </label>
          </div>
        </div>

        {catalog && (
          <>
            <TurnPanel bastion={bastion} catalog={catalog} />

            <Panel
              title={t('bastion.facility.special')}
              action={
                <Button
                  size="sm"
                  disabled={special.length >= slots}
                  onClick={() => setAdding('special')}
                >
                  <Plus size={16} aria-hidden="true" /> {t('bastion.facility.addSpecial')}
                </Button>
              }
            >
              <p className="text-sm text-ink-300">
                {special.length > slots
                  ? t('bastion.facility.overLimit', { count: special.length - slots })
                  : [
                      t('bastion.facility.slotsHelp', {
                        count: slots,
                        level: bastion.level,
                      }),
                      nextLevels.length
                        ? t('bastion.facility.slotsNext', { levels: nextLevels })
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
              </p>
              {special.length > 0 && (
                <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {special.map((facility) => (
                    <SpecialFacility
                      key={facility.id}
                      bastion={bastion}
                      catalog={catalog}
                      facility={facility}
                    />
                  ))}
                </ul>
              )}
            </Panel>

            <Panel
              title={t('bastion.facility.basic')}
              action={
                <Button size="sm" onClick={() => setAdding('basic')}>
                  <Plus size={16} aria-hidden="true" /> {t('bastion.facility.addBasic')}
                </Button>
              }
            >
              <p className="text-sm text-ink-300">{t('bastion.facility.basicHelp')}</p>
              {basic.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {basic.map((facility) => (
                    <BasicFacility
                      key={facility.id}
                      bastion={bastion}
                      catalog={catalog}
                      facility={facility}
                    />
                  ))}
                </ul>
              )}
            </Panel>

            <History bastion={bastion} catalog={catalog} />
          </>
        )}

        <Panel title={t('bastion.notes')}>
          <TextArea
            label={t('bastion.notes')}
            hideLabel
            rows={5}
            value={bastion.notes}
            placeholder={t('bastion.notesPlaceholder')}
            onChange={(notes) =>
              store.update(bastion.id, { notes: notes.slice(0, BASTION_NOTES_LIMIT) })
            }
          />
        </Panel>
      </div>

      {editing && (
        <BastionDialog
          title={t('bastion.form.editTitle')}
          submitLabel={t('common.save')}
          initial={{
            name: bastion.name,
            characterId: bastion.characterId,
            level: bastion.level,
          }}
          onSubmit={(settings) => {
            store.update(bastion.id, settings);
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      )}
      {adding === 'special' && catalog && (
        <AddSpecialDialog
          catalog={catalog}
          bastion={bastion}
          onAdd={(facility) => {
            store.addFacility(bastion.id, facility);
            setAdding(null);
          }}
          onClose={() => setAdding(null)}
        />
      )}
      {adding === 'basic' && catalog && (
        <AddBasicDialog
          catalog={catalog}
          onAdd={(facility) => {
            store.addFacility(bastion.id, facility);
            setAdding(null);
          }}
          onClose={() => setAdding(null)}
        />
      )}
    </div>
  );
}

export function BastionPage() {
  const { id = '' } = useParams();
  const { t } = useT();
  const bastion = useBastionStore((state) =>
    state.data.bastions.find((item) => item.id === id),
  );
  const blocked = useBastionStore((state) => state.blocked);
  useSeo(
    bastion?.name.trim() || t('bastion.title'),
    t('seo.pageDescriptions.bastions'),
    false,
  );

  if (!bastion)
    return (
      <div className="page-shell">
        <Link to="/bastions" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" /> {t('bastion.back')}
        </Link>
        <BastionDataNotice />
        <div className="empty-state">
          {t(blocked ? 'bastion.unavailable' : 'bastion.notFound')}
        </div>
      </div>
    );
  return <BastionView bastion={bastion} />;
}
