import { useId, useMemo, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { ClassEntry } from '@/data/compendium/types';
import { sourceAbbrev } from '@/data/compendium/sources';
import { NumberField } from '@/features/character/fields';
import { formatModifier } from '@/features/character/model';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, Select, TextInput } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { LoadErrorNotice } from '@/features/generators/DataStatus';
import { useMulticlassNote } from '@/features/campaign/useMulticlassNote';
import { useT } from '@/i18n/useT';
import {
  casterAbility,
  englishName,
  isMulticlassOption,
  isSpellcastingClass,
  spellcastingSubclasses,
  subclassValue,
  THIRD_CASTERS,
} from './casting';
import { bookContext, type CatalogStatus, type SpellbookCatalog } from './catalog';
import {
  BONUS_CANTRIPS_MAX,
  characterLevel,
  LEVEL_RANGE,
  MODIFIER_RANGE,
  MULTICLASS_LIMIT,
  SPELLBOOK_NAME_LIMIT,
  type SpellbookClass,
  type SpellbookEdition,
  type SpellbookSettings,
} from './model';

function withBonus<T extends { bonusCantrips?: number }>(entry: T, bonus: number): T {
  const next = { ...entry };
  if (bonus > 0) next.bonusCantrips = bonus;
  else delete next.bonusCantrips;
  return next;
}

function MulticlassRow({
  index,
  entry,
  catalog,
  edition,
  taken,
  invalid,
  maxLevel,
  localizedById,
  collator,
  onChange,
  onRemove,
}: {
  index: number;
  entry: SpellbookClass;
  catalog: SpellbookCatalog;
  edition: SpellbookEdition;
  taken: Set<string>;
  invalid: boolean;
  maxLevel: number;
  localizedById: Map<string, ClassEntry>;
  collator: Intl.Collator;
  onChange: (entry: SpellbookClass) => void;
  onRemove: () => void;
}) {
  const { t } = useT();
  const classId = useId();
  const subclassId = useId();
  const errorId = useId();
  const selected = catalog.classes.find((cls) => cls.id === entry.classId);
  const ability = selected ? casterAbility(selected) : undefined;
  const options = catalog.classes
    .filter(
      (cls) =>
        isMulticlassOption(cls, edition) &&
        (cls.id === entry.classId || !taken.has(cls.id)),
    )
    .map((cls) => ({ id: cls.id, label: localizedById.get(cls.id)?.name ?? cls.name }))
    .sort((a, b) => collator.compare(a.label, b.label));
  const number = index + 2;

  return (
    <fieldset className="flex flex-col gap-3 rounded-xl border border-ink-700 p-3">
      <legend className="px-1 text-sm font-semibold text-ink-100">
        {t('spellbook.multiclass.classNumber', { number })}
      </legend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <label htmlFor={classId} className="field-label">
            {t('spellbook.form.class')}
          </label>
          <Select
            id={classId}
            value={selected ? entry.classId : ''}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? errorId : undefined}
            onChange={(event) =>
              onChange({ ...entry, classId: event.target.value, subclass: '' })
            }
          >
            <option value="">{t('spellbook.form.chooseClass')}</option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </Select>
          {invalid && (
            <span id={errorId} className="text-xs text-red-300">
              {t('spellbook.multiclass.classRequired')}
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <label htmlFor={subclassId} className="field-label">
            {t('spellbook.form.subclass')}
          </label>
          <Select
            id={subclassId}
            value={entry.subclass}
            disabled={!selected}
            onChange={(event) => onChange({ ...entry, subclass: event.target.value })}
          >
            <option value="">{t('spellbook.form.noSubclass')}</option>
            {(selected?.subclasses ?? []).map((sub, position) => (
              <option key={subclassValue(sub)} value={subclassValue(sub)}>
                {`${localizedById.get(selected!.id)?.subclasses[position]?.name ?? sub.name} (${sourceAbbrev(sub.source)})`}
              </option>
            ))}
          </Select>
        </div>
        <NumberField
          label={t('spellbook.form.level')}
          value={entry.level}
          min={LEVEL_RANGE.min}
          max={Math.max(LEVEL_RANGE.min, maxLevel)}
          onChange={(level) => onChange({ ...entry, level })}
        />
        {ability ? (
          <NumberField
            label={t('spellbook.form.modifier')}
            value={entry.modifier}
            min={MODIFIER_RANGE.min}
            max={MODIFIER_RANGE.max}
            hint={t('spellbook.form.modifierHint', {
              ability: t(`character.sheet.abilities.${ability}`),
            })}
            onChange={(modifier) => onChange({ ...entry, modifier })}
          />
        ) : (
          <span />
        )}
        {ability && (
          <NumberField
            label={t('spellbook.form.bonusCantrips')}
            value={entry.bonusCantrips ?? 0}
            min={0}
            max={BONUS_CANTRIPS_MAX}
            hint={t('spellbook.form.bonusCantripsHint')}
            onChange={(bonus) => onChange(withBonus(entry, bonus))}
          />
        )}
      </div>
      <div className="flex justify-end">
        <Button variant="danger" size="sm" onClick={onRemove}>
          <Trash2 size={16} aria-hidden="true" />
          {t('spellbook.multiclass.remove', { number })}
        </Button>
      </div>
    </fieldset>
  );
}

interface SpellbookDialogProps {
  title: string;
  submitLabel: string;
  initial: SpellbookSettings;
  catalog: SpellbookCatalog | null;
  status: CatalogStatus;
  retry: () => void;
  onSubmit: (settings: SpellbookSettings) => void;
  onClose: () => void;
}

export function SpellbookDialog({
  title,
  submitLabel,
  initial,
  catalog,
  status,
  retry,
  onSubmit,
  onClose,
}: SpellbookDialogProps) {
  const { t, locale } = useT();
  const formId = useId();
  const nameId = useId();
  const editionId = useId();
  const classId = useId();
  const subclassId = useId();
  const classErrorId = useId();
  const subclassErrorId = useId();
  const [form, setForm] = useState(initial);
  const [submitted, setSubmitted] = useState(false);

  const collator = useMemo(
    () => new Intl.Collator(locale, { sensitivity: 'base' }),
    [locale],
  );
  const localizedById = useMemo(
    () => new Map(catalog?.localizedClasses.map((cls) => [cls.id, cls]) ?? []),
    [catalog],
  );
  const classOptions = useMemo(
    () =>
      (catalog?.classes ?? [])
        .filter((cls) => isSpellcastingClass(cls, form.edition))
        .map((cls) => ({
          id: cls.id,
          label: localizedById.get(cls.id)?.name ?? cls.name,
        }))
        .sort((a, b) => collator.compare(a.label, b.label)),
    [catalog, form.edition, localizedById, collator],
  );
  const selectedClass = catalog?.classes.find((cls) => cls.id === form.classId);
  const className = selectedClass ? englishName(selectedClass) : '';
  const thirdCaster = Boolean(THIRD_CASTERS[className]);
  const subclassOptions = selectedClass
    ? spellcastingSubclasses(selectedClass).map((sub) => {
        const index = selectedClass.subclasses.indexOf(sub);
        const label =
          localizedById.get(selectedClass.id)?.subclasses[index]?.name ?? sub.name;
        return {
          value: subclassValue(sub),
          label: `${label} (${sourceAbbrev(sub.source)})`,
        };
      })
    : [];
  const classValid = classOptions.some((option) => option.id === form.classId);
  const subclassValid =
    !thirdCaster || subclassOptions.some((option) => option.value === form.subclass);
  const ability = selectedClass ? casterAbility(selectedClass) : undefined;
  const profile = bookContext(catalog, form).profile;
  const total = characterLevel(form);
  const multiclassNote = useMulticlassNote();
  const taken = new Set([form.classId, ...form.multiclass.map((entry) => entry.classId)]);
  const multiclassValid = form.multiclass.map((entry) =>
    Boolean(
      catalog?.classes.some(
        (cls) => cls.id === entry.classId && isMulticlassOption(cls, form.edition),
      ),
    ),
  );
  const levelValid = total <= LEVEL_RANGE.max;
  const setMulticlass = (multiclass: SpellbookClass[]) =>
    setForm({ ...form, multiclass });

  const changeEdition = (edition: SpellbookEdition) => {
    const counterpart = catalog?.classes.find(
      (cls) =>
        isSpellcastingClass(cls, edition) &&
        selectedClass &&
        englishName(cls) === className,
    );
    const multiclass = form.multiclass.flatMap((entry) => {
      const current = catalog?.classes.find((cls) => cls.id === entry.classId);
      const match = catalog?.classes.find(
        (cls) =>
          current &&
          isMulticlassOption(cls, edition) &&
          englishName(cls) === englishName(current),
      );
      return match ? [{ ...entry, classId: match.id, subclass: '' }] : [];
    });
    setForm({
      ...form,
      edition,
      classId: counterpart?.id ?? '',
      subclass: '',
      multiclass,
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (
      !classValid ||
      !subclassValid ||
      !levelValid ||
      multiclassValid.some((valid) => !valid)
    )
      return;
    onSubmit({
      ...form,
      name: form.name.trim().slice(0, SPELLBOOK_NAME_LIMIT) || t('spellbook.defaultName'),
    });
  };

  return (
    <FormDialog
      draft={form}
      title={title}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            disabled={status !== 'ready'}
          >
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <label htmlFor={nameId} className="field-label">
            {t('spellbook.form.name')}
          </label>
          <TextInput
            id={nameId}
            data-dialog-focus
            value={form.name}
            maxLength={SPELLBOOK_NAME_LIMIT}
            placeholder={t('spellbook.defaultName')}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
        </div>
        {status === 'loading' && (
          <p role="status" className="text-sm text-ink-300">
            {t('common.loading')}
          </p>
        )}
        {status === 'error' && (
          <LoadErrorNotice text={t('spellbook.form.loadError')} retry={retry} />
        )}
        {status === 'ready' && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-1 text-sm">
                <label htmlFor={editionId} className="field-label">
                  {t('spellbook.form.edition')}
                </label>
                <Select
                  id={editionId}
                  value={form.edition}
                  onChange={(event) =>
                    changeEdition(event.target.value as SpellbookEdition)
                  }
                >
                  <option value="2024">{t('spellbook.editions.2024')}</option>
                  <option value="2014">{t('spellbook.editions.2014')}</option>
                </Select>
              </div>
              <div className="flex min-w-0 flex-col gap-1 text-sm">
                <label htmlFor={classId} className="field-label">
                  {t('spellbook.form.class')}
                </label>
                <Select
                  id={classId}
                  value={classValid ? form.classId : ''}
                  aria-invalid={(submitted && !classValid) || undefined}
                  aria-describedby={submitted && !classValid ? classErrorId : undefined}
                  onChange={(event) =>
                    setForm({ ...form, classId: event.target.value, subclass: '' })
                  }
                >
                  <option value="">{t('spellbook.form.chooseClass')}</option>
                  {classOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </Select>
                {submitted && !classValid && (
                  <span id={classErrorId} className="text-xs text-red-300">
                    {t('spellbook.form.classRequired')}
                  </span>
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-1 text-sm sm:col-span-2">
                <label htmlFor={subclassId} className="field-label">
                  {t('spellbook.form.subclass')}
                </label>
                <Select
                  id={subclassId}
                  value={
                    subclassOptions.some((option) => option.value === form.subclass)
                      ? form.subclass
                      : ''
                  }
                  disabled={!classValid}
                  aria-invalid={(submitted && !subclassValid) || undefined}
                  aria-describedby={
                    submitted && !subclassValid ? subclassErrorId : undefined
                  }
                  onChange={(event) => setForm({ ...form, subclass: event.target.value })}
                >
                  <option value="">
                    {t(
                      thirdCaster
                        ? 'spellbook.form.chooseSubclass'
                        : 'spellbook.form.noSubclass',
                    )}
                  </option>
                  {subclassOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
                {submitted && !subclassValid && (
                  <span id={subclassErrorId} className="text-xs text-red-300">
                    {t('spellbook.form.subclassRequired')}
                  </span>
                )}
              </div>
              <NumberField
                label={t('spellbook.form.level')}
                value={form.level}
                min={LEVEL_RANGE.min}
                max={Math.max(LEVEL_RANGE.min, LEVEL_RANGE.max - (total - form.level))}
                onChange={(level) => setForm({ ...form, level })}
              />
              <NumberField
                label={t('spellbook.form.modifier')}
                value={form.modifier}
                min={MODIFIER_RANGE.min}
                max={MODIFIER_RANGE.max}
                hint={
                  ability
                    ? t('spellbook.form.modifierHint', {
                        ability: t(`character.sheet.abilities.${ability}`),
                      })
                    : undefined
                }
                onChange={(modifier) => setForm({ ...form, modifier })}
              />
              <NumberField
                label={t('spellbook.form.bonusCantrips')}
                value={form.bonusCantrips ?? 0}
                min={0}
                max={BONUS_CANTRIPS_MAX}
                hint={t('spellbook.form.bonusCantripsHint')}
                onChange={(bonus) => setForm(withBonus(form, bonus))}
              />
            </div>
            <section
              aria-labelledby={`${formId}-multiclass`}
              className="flex flex-col gap-3 border-t border-ink-700 pt-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id={`${formId}-multiclass`} className="panel-title">
                  {t('spellbook.multiclass.title')}
                </h3>
                <Button
                  size="sm"
                  disabled={
                    Boolean(multiclassNote) ||
                    total >= LEVEL_RANGE.max ||
                    form.multiclass.length >= MULTICLASS_LIMIT
                  }
                  onClick={() =>
                    setMulticlass([
                      ...form.multiclass,
                      { classId: '', subclass: '', level: 1, modifier: form.modifier },
                    ])
                  }
                >
                  <Plus size={16} aria-hidden="true" />
                  {t('spellbook.multiclass.add')}
                </Button>
              </div>
              {multiclassNote && <p className="text-xs text-ink-300">{multiclassNote}</p>}
              <p className="text-xs text-ink-400">
                {t('spellbook.multiclass.hint')}{' '}
                <Link
                  to={`/compendium/rules/${form.edition === '2024' ? 'multiclassing' : 'multiclassing-phb'}`}
                  className="document-link"
                >
                  {t('spellbook.multiclass.rules')}
                </Link>
              </p>
              {form.multiclass.map((entry, index) => (
                <MulticlassRow
                  key={index}
                  index={index}
                  entry={entry}
                  catalog={catalog!}
                  edition={form.edition}
                  taken={taken}
                  invalid={submitted && !multiclassValid[index]}
                  maxLevel={LEVEL_RANGE.max - (total - entry.level)}
                  localizedById={localizedById}
                  collator={collator}
                  onChange={(next) =>
                    setMulticlass(
                      form.multiclass.map((item, position) =>
                        position === index ? next : item,
                      ),
                    )
                  }
                  onRemove={() =>
                    setMulticlass(
                      form.multiclass.filter((_, position) => position !== index),
                    )
                  }
                />
              ))}
              {form.multiclass.length > 0 && (
                <p
                  className={`text-sm ${levelValid ? 'text-ink-300' : 'text-red-300'}`}
                  role={levelValid ? undefined : 'alert'}
                >
                  {t(
                    levelValid
                      ? 'spellbook.multiclass.total'
                      : 'spellbook.multiclass.tooHigh',
                    { level: total, max: LEVEL_RANGE.max },
                  )}
                </p>
              )}
            </section>
            {profile && (
              <p className="text-sm text-ink-300">
                {t('spellbook.form.preview', {
                  dc: profile.saveDc,
                  attack: formatModifier(profile.attackBonus),
                  cantrips: profile.cantrips,
                  limit: profile.limit,
                })}
              </p>
            )}
          </>
        )}
      </form>
    </FormDialog>
  );
}
