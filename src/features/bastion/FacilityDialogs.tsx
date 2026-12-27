import { useId, useMemo, useState, type FormEvent } from 'react';
import type { FacilitySpace } from '@/data/compendium/types';
import { normalizeSearchText } from '@/data/compendium/searchText';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, SearchField, Select } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { facilityFacts, type BastionCatalog } from './data';
import { BUILD_COST, SPACES, type Bastion } from './model';
import type { NewFacility } from './store';

export function SpaceSelect({
  id,
  spaces,
  value,
  onChange,
}: {
  id: string;
  spaces: readonly FacilitySpace[];
  value: FacilitySpace;
  onChange: (space: FacilitySpace) => void;
}) {
  const { t } = useT();
  return (
    <Select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value as FacilitySpace)}
    >
      {spaces.map((space) => (
        <option key={space} value={space}>
          {t(`bastion.spaces.${space}`)}
        </option>
      ))}
    </Select>
  );
}

export function AddSpecialDialog({
  catalog,
  bastion,
  onAdd,
  onClose,
}: {
  catalog: BastionCatalog;
  bastion: Bastion;
  onAdd: (facility: NewFacility) => void;
  onClose: () => void;
}) {
  const { t, locale } = useT();
  const formId = useId();
  const spaceId = useId();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState('');
  const [space, setSpace] = useState<FacilitySpace>('roomy');
  const taken = new Set(bastion.facilities.map((facility) => facility.facilityId));
  const options = useMemo(() => {
    const term = normalizeSearchText(query.trim());
    const collator = new Intl.Collator(locale, { sensitivity: 'base' });
    return catalog.facilities
      .filter(
        (facility) =>
          !facility.bastion.basic &&
          facility.bastion.level <= bastion.level &&
          (!term || normalizeSearchText(facility.name).includes(term)),
      )
      .sort(
        (a, b) => a.bastion.level - b.bastion.level || collator.compare(a.name, b.name),
      );
  }, [catalog, bastion.level, query, locale]);
  const selected = catalog.byId.get(chosen);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    onAdd({ facilityId: selected.id, kind: 'special', space });
  };

  return (
    <FormDialog
      draft={[chosen, space]}
      title={t('bastion.facility.addSpecialTitle')}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={formId} variant="primary" disabled={!selected}>
            {t('bastion.facility.add')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <SearchField
          data-dialog-focus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onClear={() => setQuery('')}
          label={t('bastion.facility.search')}
          clearLabel={t('common.clearSearch')}
          placeholder={t('bastion.facility.searchPlaceholder')}
        />
        <p className="text-sm text-ink-400">
          {t('bastion.facility.eligible', { level: bastion.level })}
        </p>
        {options.length === 0 ? (
          <p className="empty-state">{t('bastion.facility.noMatches')}</p>
        ) : (
          <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto">
            {options.map((facility) => {
              const owned = taken.has(facility.id);
              return (
                <li key={facility.id}>
                  <button
                    type="button"
                    className="selection-row disabled:cursor-not-allowed disabled:opacity-50"
                    aria-pressed={facility.id === chosen}
                    disabled={owned}
                    onClick={() => {
                      setChosen(facility.id);
                      setSpace(facility.bastion.spaces[0]!);
                    }}
                  >
                    <span className="block font-semibold text-ink-50">
                      {facility.name}
                      {owned ? ` (${t('bastion.facility.owned')})` : ''}
                    </span>
                    <span className="text-xs text-ink-400">
                      {facilityFacts(facility, t)}
                    </span>
                    {facility.prerequisite && (
                      <span className="block text-xs font-normal text-ink-300">
                        {t('bastion.facility.prerequisite', {
                          value: facility.prerequisite,
                        })}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {selected && selected.bastion.spaces.length > 1 && (
          <div className="flex min-w-0 flex-col gap-1 text-sm sm:max-w-xs">
            <label htmlFor={spaceId} className="field-label">
              {t('bastion.facility.space')}
            </label>
            <SpaceSelect
              id={spaceId}
              spaces={selected.bastion.spaces}
              value={space}
              onChange={setSpace}
            />
          </div>
        )}
      </form>
    </FormDialog>
  );
}

export function AddBasicDialog({
  catalog,
  onAdd,
  onClose,
}: {
  catalog: BastionCatalog;
  onAdd: (facility: NewFacility) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const formId = useId();
  const kindId = useId();
  const spaceId = useId();
  const basics = catalog.facilities.filter((facility) => facility.bastion.basic);
  const [facilityId, setFacilityId] = useState(basics[0]!.id);
  const [space, setSpace] = useState<FacilitySpace>('cramped');
  const cost = BUILD_COST[space];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onAdd({ facilityId, kind: 'basic', space });
  };

  return (
    <FormDialog
      draft={[facilityId, space]}
      title={t('bastion.facility.addBasicTitle')}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={formId} variant="primary">
            {t('bastion.facility.add')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <label htmlFor={kindId} className="field-label">
              {t('bastion.facility.kind')}
            </label>
            <Select
              id={kindId}
              data-dialog-focus
              value={facilityId}
              onChange={(event) => setFacilityId(event.target.value)}
            >
              {basics.map((facility) => (
                <option key={facility.id} value={facility.id}>
                  {facility.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <label htmlFor={spaceId} className="field-label">
              {t('bastion.facility.space')}
            </label>
            <SpaceSelect id={spaceId} spaces={SPACES} value={space} onChange={setSpace} />
          </div>
        </div>
        <p className="text-sm text-ink-300">
          {t('bastion.facility.buildCost', { gold: cost.gold, days: cost.days })}
        </p>
      </form>
    </FormDialog>
  );
}
