import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Dices, Minus, Plus, RotateCcw, UserRoundCheck } from 'lucide-react';
import { NumberField, Panel } from '@/features/character/fields';
import {
  ABILITY_KEYS,
  abilityModifier,
  formatModifier,
  type AbilityKey,
} from '@/features/character/model';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, IconButton, Select, ToggleChip } from '@/features/ui/primitives';
import { useUrlSearchState } from '@/features/ui/useUrlSearchState';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { ApplyScoresDialog } from './ApplyScoresDialog';
import { useBackgroundOptions } from './backgrounds';
import {
  BONUS_RANGE,
  BUDGET_RANGE,
  backgroundBonus,
  baseScores,
  canRaise,
  characterLabel,
  completeScores,
  CREATION_MAX,
  METHODS,
  POINT_BUY_COSTS,
  POINT_BUY_RANGE,
  pointBuySpent,
  ROLL_LIMITS,
  STANDARD_ARRAY,
  totalScores,
  MANUAL_RANGE,
  type StatgenMethod,
} from './model';
import { useStatgenStore } from './store';

const ROW_GRID = 'sm:grid-cols-[9rem_minmax(0,16rem)_7rem_6rem_5rem_6rem]';

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function RolledPanel() {
  const { t } = useT();
  const roll = useStatgenStore((state) => state.roll);
  const rolled = useStatgenStore((state) => state.rolled);
  const store = useStatgenStore.getState;
  const set = (patch: Partial<typeof roll>) => store().setRoll({ ...roll, ...patch });

  return (
    <Panel
      title={t('statgen.rolled.title')}
      action={
        <Button variant="primary" size="sm" onClick={() => store().rollAll()}>
          <Dices size={14} aria-hidden="true" />
          {t(rolled.length ? 'statgen.rolled.reroll' : 'statgen.rolled.roll')}
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <NumberField
          label={t('statgen.rolled.dice')}
          value={roll.dice}
          min={ROLL_LIMITS.dice.min}
          max={ROLL_LIMITS.dice.max}
          onChange={(dice) => set({ dice })}
        />
        <NumberField
          label={t('statgen.rolled.sides')}
          value={roll.sides}
          min={ROLL_LIMITS.sides.min}
          max={ROLL_LIMITS.sides.max}
          onChange={(sides) => set({ sides })}
        />
        <NumberField
          label={t('statgen.rolled.drop')}
          value={roll.drop}
          min={0}
          max={roll.dice - 1}
          onChange={(drop) => set({ drop })}
        />
        <NumberField
          label={t('statgen.rolled.bonus')}
          value={roll.bonus}
          min={ROLL_LIMITS.bonus.min}
          max={ROLL_LIMITS.bonus.max}
          onChange={(bonus) => set({ bonus })}
        />
        <NumberField
          label={t('statgen.rolled.count')}
          value={roll.count}
          min={ROLL_LIMITS.count.min}
          max={ROLL_LIMITS.count.max}
          onChange={(count) => set({ count })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ToggleChip
          active={roll.rerollOnes}
          onClick={() => set({ rerollOnes: !roll.rerollOnes })}
        >
          {t('statgen.rolled.rerollOnes')}
        </ToggleChip>
        <span className="text-sm text-ink-300">
          {t('statgen.rolled.formula', {
            dice: roll.dice,
            sides: roll.sides,
            drop: roll.drop,
            bonus: roll.bonus ? ` ${signed(roll.bonus)}` : '',
          })}
        </span>
      </div>
      {rolled.length === 0 ? (
        <p className="text-sm text-ink-400">{t('statgen.rolled.empty')}</p>
      ) : (
        <>
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {rolled.map((score, index) => (
              <li key={index} className="stat-tile gap-1">
                <span className="stat-tile-label">
                  {t('statgen.rolled.number', { number: index + 1 })}
                </span>
                <span className="stat-tile-value">{score.total}</span>
                <span className="flex flex-wrap justify-center gap-1 text-xs text-ink-400">
                  {score.rolls.map((value, die) =>
                    score.dropped.includes(die) ? (
                      <s key={die} title={t('statgen.rolled.dropped')}>
                        {value}
                      </s>
                    ) : (
                      <span key={die}>{value}</span>
                    ),
                  )}
                </span>
              </li>
            ))}
          </ol>
          <p className="text-sm text-ink-300">
            {t('statgen.rolled.sum', {
              sum: rolled.reduce((sum, score) => sum + score.total, 0),
            })}
          </p>
        </>
      )}
    </Panel>
  );
}

function PointBuyPanel() {
  const { t } = useT();
  const budget = useStatgenStore((state) => state.budget);
  const pointBuy = useStatgenStore((state) => state.pointBuy);
  const spent = pointBuySpent(pointBuy);
  return (
    <Panel title={t('statgen.pointbuy.title')}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[12rem_1fr] sm:items-end">
        <NumberField
          label={t('statgen.pointbuy.budget')}
          value={budget}
          min={BUDGET_RANGE.min}
          max={BUDGET_RANGE.max}
          onChange={(value) => useStatgenStore.getState().setBudget(value)}
        />
        <p
          role="status"
          className={`text-sm ${spent > budget ? 'text-ember-400' : 'text-ink-300'}`}
        >
          {t('statgen.pointbuy.remaining', { remaining: budget - spent, budget })}
        </p>
      </div>
      <p className="text-xs text-ink-400">
        {t('statgen.pointbuy.costs', {
          costs: Object.entries(POINT_BUY_COSTS)
            .map(([score, cost]) => `${score}: ${cost}`)
            .join(', '),
        })}
      </p>
    </Panel>
  );
}

function BaseControl({
  method,
  ability,
}: {
  method: StatgenMethod;
  ability: AbilityKey;
}) {
  const { t } = useT();
  const data = useStatgenStore();
  const name = t(`character.sheet.abilities.${ability}`);
  if (method === 'pointbuy') {
    const score = data.pointBuy[ability];
    return (
      <span className="flex items-center gap-1">
        <IconButton
          label={t('statgen.pointbuy.lower', { ability: name })}
          size="sm"
          disabled={score <= POINT_BUY_RANGE.min}
          onClick={() => data.lower(ability)}
        >
          <Minus size={14} aria-hidden="true" />
        </IconButton>
        <span className="min-w-8 text-center tabular-nums text-ink-50">{score}</span>
        <IconButton
          label={t('statgen.pointbuy.raise', { ability: name })}
          size="sm"
          disabled={!canRaise(data.pointBuy, ability, data.budget)}
          onClick={() => data.raise(ability)}
        >
          <Plus size={14} aria-hidden="true" />
        </IconButton>
        <span className="text-xs text-ink-400">
          {t('statgen.pointbuy.cost', { cost: POINT_BUY_COSTS[score]! })}
        </span>
      </span>
    );
  }
  if (method === 'manual')
    return (
      <NumberField
        label={t('statgen.table.baseFor', { ability: name })}
        hideLabel
        value={data.manual[ability]}
        min={MANUAL_RANGE.min}
        max={MANUAL_RANGE.max}
        className="w-20"
        inputClassName="text-center"
        onChange={(value) => data.setManual(ability, value)}
      />
    );
  const rolled = method === 'rolled';
  const values: readonly number[] = rolled
    ? data.rolled.map((score) => score.total)
    : STANDARD_ARRAY;
  const assign = rolled ? data.rolledAssign : data.arrayAssign;
  const current = assign[ability];
  return (
    <Select
      aria-label={t('statgen.table.baseFor', { ability: name })}
      value={current === null ? '' : String(current)}
      disabled={values.length === 0}
      className="min-w-28"
      onChange={(event) => {
        const index = event.target.value === '' ? null : Number(event.target.value);
        if (rolled) data.assignRolled(ability, index);
        else data.assignArray(ability, index);
      }}
    >
      <option value="">{t('statgen.table.unassigned')}</option>
      {values.map((value, index) => {
        const holder = ABILITY_KEYS.find(
          (key) => key !== ability && assign[key] === index,
        );
        return (
          <option key={index} value={String(index)}>
            {holder
              ? t('statgen.table.taken', {
                  value,
                  ability: t(`character.sheet.abilityAbbr.${holder}`),
                })
              : String(value)}
          </option>
        );
      })}
    </Select>
  );
}

function BackgroundPanel() {
  const { t } = useT();
  const { status, options, retry } = useBackgroundOptions();
  const background = useStatgenStore((state) => state.background);
  const setBackground = useStatgenStore((state) => state.setBackground);
  const backgroundId = useId();
  const plus2Id = useId();
  const plus1Id = useId();
  const abilityName = (key: AbilityKey) => t(`character.sheet.abilities.${key}`);

  return (
    <Panel title={t('statgen.background.title')}>
      <p className="text-sm text-ink-300">{t('statgen.background.hint')}</p>
      {status === 'loading' && (
        <p role="status" className="text-sm text-ink-300">
          {t('common.loading')}
        </p>
      )}
      {status === 'error' && (
        <div
          role="alert"
          className="notice notice-error flex flex-wrap items-center gap-2"
        >
          <span>{t('statgen.background.loadError')}</span>
          <Button size="sm" onClick={retry}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {status === 'ready' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1 text-sm sm:col-span-2">
            <label htmlFor={backgroundId} className="field-label">
              {t('statgen.background.label')}
            </label>
            <Select
              id={backgroundId}
              value={background?.id ?? ''}
              onChange={(event) => {
                const option = options.find((item) => item.id === event.target.value);
                setBackground(
                  option
                    ? {
                        id: option.id,
                        abilities: option.abilities,
                        mode: 'split',
                        plus2: option.abilities[0]!,
                        plus1: option.abilities[1]!,
                      }
                    : null,
                );
              }}
            >
              <option value="">{t('statgen.background.none')}</option>
              {background && !options.some((item) => item.id === background.id) && (
                <option value={background.id}>{background.id}</option>
              )}
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {`${option.name} (${option.abilities.map((key) => t(`character.sheet.abilityAbbr.${key}`)).join(', ')})`}
                </option>
              ))}
            </Select>
          </div>
          {background && (
            <>
              <div
                role="group"
                aria-label={t('statgen.background.mode')}
                className="flex flex-wrap gap-1 sm:col-span-2"
              >
                <ToggleChip
                  active={background.mode === 'split'}
                  onClick={() => setBackground({ ...background, mode: 'split' })}
                >
                  {t('statgen.background.split')}
                </ToggleChip>
                <ToggleChip
                  active={background.mode === 'spread'}
                  onClick={() => setBackground({ ...background, mode: 'spread' })}
                >
                  {t('statgen.background.spread')}
                </ToggleChip>
              </div>
              {background.mode === 'split' && (
                <>
                  <div className="flex min-w-0 flex-col gap-1 text-sm">
                    <label htmlFor={plus2Id} className="field-label">
                      {t('statgen.background.plus2')}
                    </label>
                    <Select
                      id={plus2Id}
                      value={background.plus2 ?? ''}
                      onChange={(event) => {
                        const plus2 = event.target.value as AbilityKey;
                        setBackground({
                          ...background,
                          plus2,
                          plus1:
                            background.plus1 === plus2
                              ? (background.abilities.find((key) => key !== plus2) ??
                                null)
                              : background.plus1,
                        });
                      }}
                    >
                      {background.abilities.map((key) => (
                        <option key={key} value={key}>
                          {abilityName(key)}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="flex min-w-0 flex-col gap-1 text-sm">
                    <label htmlFor={plus1Id} className="field-label">
                      {t('statgen.background.plus1')}
                    </label>
                    <Select
                      id={plus1Id}
                      value={background.plus1 ?? ''}
                      onChange={(event) =>
                        setBackground({
                          ...background,
                          plus1: event.target.value as AbilityKey,
                        })
                      }
                    >
                      {background.abilities
                        .filter((key) => key !== background.plus2)
                        .map((key) => (
                          <option key={key} value={key}>
                            {abilityName(key)}
                          </option>
                        ))}
                    </Select>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
    </Panel>
  );
}

const TAB_LABELS: Record<StatgenMethod, string> = {
  rolled: 'statgen.methods.rolled',
  array: 'statgen.methods.array',
  pointbuy: 'statgen.methods.pointbuy',
  manual: 'statgen.methods.manual',
};

export function StatgenPage() {
  const { t } = useT();
  useSeo(t('seo.pageTitles.statgen'), t('seo.pageDescriptions.statgen'));
  const { params, update } = useUrlSearchState();
  const stored = useStatgenStore((state) => state.method);
  const data = useStatgenStore();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [applying, setApplying] = useState(false);
  const [notice, setNotice] = useState<{ id: string; text: string } | null>(null);
  const requested = params.get('method') as StatgenMethod | null;
  const method: StatgenMethod =
    requested && METHODS.includes(requested) ? requested : stored;
  const view = { ...data, method };
  const base = baseScores(view);
  const background = backgroundBonus(data.background);
  const totals = totalScores(view);
  const complete = completeScores(view);
  const sum = ABILITY_KEYS.reduce((total, key) => total + (totals[key] ?? 0), 0);

  const select = (next: StatgenMethod, focus = false) => {
    useStatgenStore.getState().setMethod(next);
    update({ method: next }, true);
    if (focus) tabRefs.current[METHODS.indexOf(next)]?.focus();
  };
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = METHODS.indexOf(method);
    const target =
      event.key === 'ArrowRight'
        ? METHODS[(index + 1) % METHODS.length]
        : event.key === 'ArrowLeft'
          ? METHODS[(index + METHODS.length - 1) % METHODS.length]
          : event.key === 'Home'
            ? METHODS[0]
            : event.key === 'End'
              ? METHODS[METHODS.length - 1]
              : undefined;
    if (!target) return;
    event.preventDefault();
    select(target, true);
  };

  return (
    <div className="page-shell">
      <header className="mb-6">
        <h1 className="page-title">{t('statgen.title')}</h1>
        <p className="page-description">{t('statgen.description')}</p>
      </header>

      <div
        role="tablist"
        aria-label={t('statgen.methods.label')}
        className="mb-4 flex flex-wrap gap-1 border-b border-ink-700"
      >
        {METHODS.map((value, index) => (
          <button
            key={value}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`statgen-tab-${value}`}
            aria-selected={method === value}
            aria-controls="statgen-panel"
            tabIndex={method === value ? 0 : -1}
            onClick={() => select(value)}
            onKeyDown={onTabKey}
            className={`-mb-px min-h-10 border-b-2 px-3 text-sm font-semibold transition-colors ${method === value ? 'border-arcane-400 text-ink-50' : 'border-transparent text-ink-400 hover:text-ink-200'}`}
          >
            {t(TAB_LABELS[value])}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="statgen-panel"
        aria-labelledby={`statgen-tab-${method}`}
        className="flex flex-col gap-6"
      >
        <p className="text-sm text-ink-300">{t(`statgen.hints.${method}`)}</p>
        {method === 'rolled' && <RolledPanel />}
        {method === 'pointbuy' && <PointBuyPanel />}

        <Panel
          title={t('statgen.table.title')}
          action={
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                if (await confirmDialog(t('statgen.resetConfirm')))
                  useStatgenStore.getState().resetMethod();
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              {t('statgen.reset')}
            </Button>
          }
        >
          <div
            aria-hidden="true"
            className={`hidden gap-x-3 px-[13px] text-xs font-semibold uppercase tracking-wide text-ink-400 sm:grid ${ROW_GRID}`}
          >
            <span>{t('statgen.table.ability')}</span>
            <span>{t('statgen.table.base')}</span>
            <span>{t('statgen.table.background')}</span>
            <span>{t('statgen.table.other')}</span>
            <span>{t('statgen.table.total')}</span>
            <span>{t('statgen.table.modifier')}</span>
          </div>
          <ul className="flex flex-col divide-y divide-ink-800 rounded-xl border border-ink-700 bg-ink-900">
            {ABILITY_KEYS.map((key) => {
              const name = t(`character.sheet.abilities.${key}`);
              const total = totals[key];
              return (
                <li
                  key={key}
                  data-ability={key}
                  aria-label={name}
                  className={`grid grid-cols-2 items-center gap-x-3 gap-y-2 px-3 py-2 ${ROW_GRID}`}
                >
                  <span className="order-1 font-medium text-ink-50">{name}</span>
                  <span className="order-2 flex items-center justify-end gap-3 sm:contents">
                    <span className="text-lg font-semibold tabular-nums text-ink-50 sm:order-5 sm:text-base">
                      <span className="sr-only">{t('statgen.table.total')} </span>
                      {total ?? '-'}
                      {total !== null && total > CREATION_MAX && (
                        <span className="ml-2 badge border-ember-500/50 text-ember-400">
                          {t('statgen.table.overMax', { max: CREATION_MAX })}
                        </span>
                      )}
                    </span>
                    <span className="tabular-nums text-ink-300 sm:order-6 sm:font-semibold sm:text-ink-50">
                      <span className="sr-only">{t('statgen.table.modifier')} </span>
                      {total === null ? '-' : formatModifier(abilityModifier(total))}
                    </span>
                  </span>
                  <span className="order-3 col-span-2 sm:order-2 sm:col-span-1">
                    <BaseControl method={method} ability={key} />
                  </span>
                  <span className="order-4 text-sm tabular-nums text-ink-200 sm:order-3">
                    <span className="text-xs text-ink-400 sm:sr-only">
                      {t('statgen.table.background')}{' '}
                    </span>
                    {background[key] ? signed(background[key]) : '-'}
                  </span>
                  <span className="order-5 flex items-center justify-end gap-2 sm:order-4 sm:justify-start">
                    <span aria-hidden="true" className="text-xs text-ink-400 sm:hidden">
                      {t('statgen.table.other')}
                    </span>
                    <NumberField
                      label={t('statgen.table.otherFor', { ability: name })}
                      hideLabel
                      value={data.bonus[key]}
                      min={BONUS_RANGE.min}
                      max={BONUS_RANGE.max}
                      className="w-20"
                      inputClassName="text-center"
                      onChange={(value) => data.setBonus(key, value)}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-ink-300">
            {complete
              ? t('statgen.table.summary', {
                  sum,
                  modifiers: formatModifier(
                    ABILITY_KEYS.reduce(
                      (total, key) => total + abilityModifier(complete[key]),
                      0,
                    ),
                  ),
                })
              : t('statgen.table.incomplete', {
                  count: ABILITY_KEYS.filter((key) => base[key] === null).length,
                })}
          </p>
        </Panel>

        <BackgroundPanel />

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              disabled={!complete}
              onClick={() => setApplying(true)}
            >
              <UserRoundCheck size={16} aria-hidden="true" />
              {t('statgen.apply.open')}
            </Button>
          </div>
          <div role="status" className="text-sm">
            {notice && (
              <span className="text-ink-300">
                {notice.text}{' '}
                <Link to={`/character/${notice.id}`} className="document-link">
                  {t('statgen.apply.openCharacter')}
                </Link>
              </span>
            )}
          </div>
        </div>
      </div>

      {applying && complete && (
        <ApplyScoresDialog
          scores={complete}
          onApplied={(character) => {
            setApplying(false);
            setNotice({
              id: character.id,
              text: t('statgen.apply.done', { name: characterLabel(character, t) }),
            });
          }}
          onClose={() => setApplying(false)}
        />
      )}
    </div>
  );
}
