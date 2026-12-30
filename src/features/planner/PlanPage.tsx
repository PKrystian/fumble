import { useId, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronsUp, Minus, Pencil, Plus } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { useContentFilter } from '@/features/campaign/store';
import { Panel } from '@/features/character/fields';
import { useCharacterStore } from '@/features/character/store';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { DataStatusNotice } from '@/features/generators/DataStatus';
import {
  bookContext,
  useSpellbookCatalog,
  useVisibleSpellbookCatalog,
  type SpellbookCatalog,
} from '@/features/spellbook/catalog';
import { useSpellbookStore } from '@/features/spellbook/store';
import { characterLabel } from '@/features/statgen/model';
import { Button, Select, TextInput } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useNavigate } from '@/i18n/pathUtils';
import { useMulticlassNote } from '@/features/campaign/useMulticlassNote';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import {
  className,
  levelFeatures,
  planClasses,
  planSummary,
  subclassOptions,
  tableExtras,
  type LevelFeature,
} from './catalog';
import {
  classLevelAt,
  classLevels,
  dieSize,
  hitPoints,
  MAX_LEVEL,
  NOTE_LIMIT,
  spellbookSettings,
  type Plan,
} from './model';
import { PlanDialog } from './PlanDialog';
import { PlansDataNotice } from './PlansDataNotice';
import { usePlansStore } from './store';
import { ShareButton } from '@/features/share/ShareButton';

function slotsText(slots: number[]): string {
  return slots.filter((count) => count > 0).join(' / ');
}

function FeatureItem({ item }: { item: LevelFeature }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <details onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary
          className={`cursor-pointer text-sm font-semibold ${item.subclass ? 'text-arcane-300' : 'text-ink-50'}`}
        >
          {item.feature.name}
        </summary>
        {open && (
          <div className="reading-content mt-2 flex flex-col gap-2 text-sm">
            <EntryRenderer entries={item.feature.entries} headingLevel={5} />
          </div>
        )}
      </details>
    </li>
  );
}

function LevelCard({
  plan,
  catalog,
  choices,
  index,
  hp,
}: {
  plan: Plan;
  catalog: SpellbookCatalog;
  choices: SpellbookCatalog;
  index: number;
  hp: { gain: number; total: number };
}) {
  const { t, locale } = useT();
  const classId = useId();
  const notesId = useId();
  const level = plan.levels[index]!;
  const classLevel = classLevelAt(plan.levels, index);
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  const multiclassNote = useMulticlassNote();
  const others = plan.levels.flatMap((item, at) => (at === index ? [] : item.classId));
  const options = planClasses(choices, plan.edition, collator).filter(
    (item) => !multiclassNote || !others.length || others.includes(item.id),
  );
  const features = levelFeatures(
    catalog,
    level.classId,
    classLevel,
    plan.subclasses[level.classId] ?? '',
  );
  const extras = tableExtras(catalog, level.classId, classLevel);
  const context = bookContext(catalog, spellbookSettings(plan, index + 1, '')!);
  const previous = index > 0 ? spellbookSettings(plan, index, '') : null;
  const before = previous ? bookContext(catalog, previous) : null;
  const multiclass =
    classLevel === 1 &&
    index > 0 &&
    !plan.levels.slice(0, index).some((item) => item.classId === level.classId);
  const slots = slotsText(context.slots);
  const store = usePlansStore.getState();

  return (
    <li className="flex flex-col gap-3 rounded-lg border border-ink-700 bg-ink-900 p-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h3 className="font-display text-lg font-semibold text-ink-50">
          {t('planner.level.title', { level: index + 1 })}
        </h3>
        <div className="flex min-w-0 flex-col gap-1 text-sm sm:w-64">
          <label htmlFor={classId} className="field-label">
            {t('planner.level.class')}
          </label>
          <Select
            id={classId}
            value={level.classId}
            onChange={(event) => store.setLevelClass(plan.id, index, event.target.value)}
          >
            {!options.some((item) => item.id === level.classId) && (
              <option value={level.classId}>{className(catalog, level.classId)}</option>
            )}
            {options.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <p className="text-sm text-ink-300">
        {[
          t('planner.level.classLevel', {
            name: className(catalog, level.classId),
            level: classLevel,
          }),
          t('planner.level.hp', { gain: hp.gain, total: hp.total }),
          t('planner.level.proficiency', { bonus: context.proficiencyBonus }),
          slots && t('planner.level.slots', { slots }),
          context.pact &&
            t('planner.level.pact', {
              count: context.pact.count,
              level: context.pact.level,
            }),
        ]
          .filter(Boolean)
          .join(' - ')}
      </p>
      {before && before.proficiencyBonus !== context.proficiencyBonus && (
        <p className="text-sm text-arcane-300">
          {t('planner.level.proficiencyUp', { bonus: context.proficiencyBonus })}
        </p>
      )}
      {multiclass && (
        <p className="notice text-sm">
          {t('planner.level.multiclass')}{' '}
          <Link
            to={`/compendium/rules/${plan.edition === '2024' ? 'multiclassing' : 'multiclassing-phb'}`}
            className="document-link"
          >
            {t('planner.level.multiclassRules')}
          </Link>
        </p>
      )}
      {features.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {features.map((item) => (
            <FeatureItem key={item.key} item={item} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-400">{t('planner.level.noFeatures')}</p>
      )}
      {extras.length > 0 && (
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-300">
          {extras.map((extra) => (
            <div key={extra.label} className="flex gap-1">
              <dt className="text-ink-400">{extra.label}:</dt>
              <dd className="font-semibold text-ink-100">{extra.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="flex min-w-0 flex-col gap-1 text-sm">
        <label htmlFor={notesId} className="field-label">
          {t('planner.level.notes')}
        </label>
        <TextInput
          id={notesId}
          value={level.notes}
          maxLength={NOTE_LIMIT}
          placeholder={t('planner.level.notesPlaceholder')}
          onChange={(event) => store.setLevelNotes(plan.id, index, event.target.value)}
        />
      </div>
    </li>
  );
}

function PlanView({ plan }: { plan: Plan }) {
  const { t, locale } = useT();
  const navigate = useNavigate();
  const { status, catalog, retry } = useSpellbookCatalog();
  const choices = useVisibleSpellbookCatalog(catalog, [
    ...plan.levels.map((level) => level.classId),
    ...Object.values(plan.subclasses),
  ]);
  const { mode } = useContentFilter();
  const owner = useCharacterStore((state) => state.characters[plan.characterId]);
  const [editing, setEditing] = useState(false);
  const nextId = useId();
  const [nextClass, setNextClass] = useState('');
  const store = usePlansStore.getState();
  const name = plan.name.trim() || t('planner.untitled');
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  const multiclassNote = useMulticlassNote();
  const taken = plan.levels.map((level) => level.classId);
  const options = (choices ? planClasses(choices, plan.edition, collator) : []).filter(
    (item) => !multiclassNote || !taken.length || taken.includes(item.id),
  );
  const last = plan.levels[plan.levels.length - 1]?.classId;
  const next =
    options.find((item) => item.id === nextClass)?.id ?? last ?? options[0]?.id ?? '';
  const totals = [...classLevels(plan.levels)];

  const hp = hitPoints(
    plan.levels,
    (id) => dieSize(catalog?.classes.find((item) => item.id === id)?.hitDie ?? ''),
    plan.con,
  );
  const hpTotal = hp[hp.length - 1]?.total ?? 0;

  const planned = spellbookSettings(plan, plan.levels.length, name);
  const casts = Boolean(
    catalog && planned && bookContext(catalog, planned).casters.length,
  );
  const createSpellbook = () => {
    const settings = spellbookSettings(plan, plan.levels.length, name);
    const id = settings && useSpellbookStore.getState().create(settings);
    if (id) navigate(`/spellbooks/${id}`);
  };

  return (
    <div className="page-shell">
      <Link to="/plans" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> {t('planner.back')}
      </Link>
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title [overflow-wrap:anywhere]">{name}</h1>
          <p className="page-description">
            {[
              catalog && planSummary(plan, catalog),
              t(`spellbook.editions.${plan.edition}`),
              owner && characterLabel(owner, t),
            ]
              .filter(Boolean)
              .join(' - ')}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <Button onClick={() => setEditing(true)}>
            <Pencil size={16} aria-hidden="true" /> {t('planner.edit')}
          </Button>
          <ShareButton entry={{ kind: 'plan', data: plan }} />
        </div>
      </header>

      <PlansDataNotice />
      <DataStatusNotice status={status} retry={retry} />

      {catalog && choices && (
        <div className="flex flex-col gap-6">
          <Panel title={t('planner.summary.title', { level: plan.levels.length })}>
            {totals.length === 0 ? (
              <p className="text-sm text-ink-400">{t('planner.noLevels')}</p>
            ) : (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {totals.map(([id, level]) => {
                  const subclasses = subclassOptions(
                    choices,
                    id,
                    mode,
                    plan.subclasses[id],
                  ).sort((a, b) => collator.compare(a.name, b.name));
                  const label = t('planner.summary.subclass', {
                    name: className(catalog, id),
                  });
                  return (
                    <li key={id} className="flex flex-col gap-1 text-sm">
                      <span className="font-semibold text-ink-50">
                        {t('planner.level.classLevel', {
                          name: className(catalog, id),
                          level,
                        })}
                      </span>
                      {subclasses.length > 0 && (
                        <Select
                          aria-label={label}
                          value={plan.subclasses[id] ?? ''}
                          onChange={(event) =>
                            store.setSubclass(plan.id, id, event.target.value)
                          }
                        >
                          <option value="">{t('planner.summary.noSubclass')}</option>
                          {subclasses.map((item) => (
                            <option key={item.value} value={item.value}>
                              {item.name}
                            </option>
                          ))}
                        </Select>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {plan.levels.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-ink-300">
                  {t('planner.summary.hp', { total: hpTotal })}
                </span>
                {casts && (
                  <Button size="sm" onClick={createSpellbook}>
                    <BookOpen size={16} aria-hidden="true" />{' '}
                    {t('planner.summary.spellbook')}
                  </Button>
                )}
              </div>
            )}
          </Panel>

          {plan.levels.length > 0 && (
            <ol className="flex flex-col gap-3">
              {plan.levels.map((_, index) => (
                <LevelCard
                  key={index}
                  plan={plan}
                  catalog={catalog}
                  choices={choices}
                  index={index}
                  hp={hp[index]!}
                />
              ))}
            </ol>
          )}

          <div className="flex flex-wrap items-end gap-2">
            <div className="flex min-w-0 flex-col gap-1 text-sm sm:w-64">
              <label htmlFor={nextId} className="field-label">
                {t('planner.nextClass')}
              </label>
              <Select
                id={nextId}
                value={next}
                onChange={(event) => setNextClass(event.target.value)}
              >
                {options.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              variant="primary"
              disabled={plan.levels.length >= MAX_LEVEL || !next}
              onClick={() => store.addLevel(plan.id, next)}
            >
              <Plus size={16} aria-hidden="true" />
              {t('planner.addLevel', { level: plan.levels.length + 1 })}
            </Button>
            <Button
              disabled={plan.levels.length >= MAX_LEVEL || !next}
              onClick={() => store.fillLevels(plan.id, next)}
            >
              <ChevronsUp size={16} aria-hidden="true" />
              {t('planner.fillLevels', { level: MAX_LEVEL })}
            </Button>
            <Button
              disabled={plan.levels.length === 0}
              onClick={() => store.removeLastLevel(plan.id)}
            >
              <Minus size={16} aria-hidden="true" /> {t('planner.removeLevel')}
            </Button>
          </div>
          {multiclassNote && <p className="text-xs text-ink-300">{multiclassNote}</p>}
        </div>
      )}

      {editing && (
        <PlanDialog
          title={t('planner.form.editTitle')}
          submitLabel={t('common.save')}
          initial={{
            name: plan.name,
            edition: plan.edition,
            characterId: plan.characterId,
            con: plan.con,
          }}
          onSubmit={(settings) => {
            store.update(plan.id, settings);
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

export function PlanPage() {
  const { id = '' } = useParams();
  const { t } = useT();
  const plan = usePlansStore((state) => state.data.plans.find((item) => item.id === id));
  const blocked = usePlansStore((state) => state.blocked);
  useSeo(
    plan?.name.trim() || t('planner.title'),
    t('seo.pageDescriptions.planner'),
    false,
  );

  if (!plan)
    return (
      <div className="page-shell">
        <Link to="/plans" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" /> {t('planner.back')}
        </Link>
        <PlansDataNotice />
        <div className="empty-state">
          {t(blocked ? 'planner.unavailable' : 'planner.notFound')}
        </div>
      </div>
    );
  return <PlanView plan={plan} />;
}
