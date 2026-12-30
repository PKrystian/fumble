import { describedOption } from '@/features/creator/describedOption';
import { CheckGroup } from '@/features/creator/parts';
import { SpellGroup } from '@/features/creator/BuildSteps';
import { Select } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import type { GainGroup, GainPicks } from './gains';
import {
  SWAP_KINDS,
  type LevelUpChoice,
  type LevelUpGroup,
  type LevelUpOption,
  type LevelUpPicks,
  type LevelUpSwaps,
  type SwapKind,
} from './levelUpChoices';

export function LevelUpSwapFields({
  options,
  swaps,
  missing,
  onChange,
}: {
  options: Partial<Record<SwapKind, LevelUpOption[]>>;
  swaps: LevelUpSwaps;
  missing: boolean;
  onChange: (kind: SwapKind, value: string) => void;
}) {
  const { t } = useT();
  const kinds = SWAP_KINDS.filter((kind) => options[kind]);
  if (!kinds.length) return null;
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-semibold text-ink-100">
        {t('character.levelUp.swaps')}
      </legend>
      <p className="text-xs text-ink-400">{t('character.levelUp.swapsHint')}</p>
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
        {kinds.map((kind) => (
          <label key={kind} className="flex min-w-0 flex-col gap-1 text-sm">
            <span className="field-label">{t(`character.levelUp.swap.${kind}`)}</span>
            <Select
              value={swaps[kind] ?? ''}
              onChange={(event) => onChange(kind, event.target.value)}
            >
              <option value="">{t('character.levelUp.noSwap')}</option>
              {options[kind]!.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </label>
        ))}
      </div>
      {missing && (
        <p className="text-sm text-red-300" role="alert">
          {t('character.levelUp.swapMissing')}
        </p>
      )}
    </fieldset>
  );
}

export function LevelUpChoices({
  groups,
  picks,
  onChange,
  everyBook,
}: {
  groups: LevelUpGroup[];
  everyBook: boolean;
  picks: LevelUpPicks;
  onChange: (kind: LevelUpChoice, value: string[]) => void;
}) {
  const { t } = useT();
  if (!groups.length) return null;
  return (
    <section className="flex flex-col gap-4" aria-label={t('character.levelUp.choices')}>
      <p className="text-xs text-ink-400">{t('character.levelUp.choicesHint')}</p>
      {groups.map(({ kind, max, options, spells, arcanum }) => {
        const ids = [...options, ...(spells ?? [])].map((item) => item.id);
        const value = (picks[kind] ?? []).filter((id) => ids.includes(id));
        const legend = t(`character.levelUp.kinds.${kind}`, { level: arcanum ?? 0 });
        return spells ? (
          <SpellGroup
            key={kind}
            legend={legend}
            spells={spells}
            value={value}
            max={max}
            everyBook={everyBook}
            onChange={(next) => onChange(kind, next)}
          />
        ) : (
          <CheckGroup
            key={kind}
            legend={legend}
            options={options.map(describedOption)}
            value={value}
            max={max}
            onChange={(next) => onChange(kind, next)}
          />
        );
      })}
    </section>
  );
}

export function GainChoices({
  groups,
  picks,
  onChange,
}: {
  groups: GainGroup[];
  picks: GainPicks;
  onChange: (key: string, value: string[]) => void;
}) {
  const { t } = useT();
  if (!groups.length) return null;
  const plain = ({ title, kind }: GainGroup) =>
    t('character.gains.legend', {
      name: title,
      kind: t(`character.gains.kinds.${kind}`),
    });
  const levelled = (group: GainGroup) => {
    const same = groups.filter((item) => plain(item) === plain(group));
    return same.length > 1 && group.at !== undefined
      ? t('character.gains.legendAt', {
          name: group.title,
          level: group.at,
          kind: t(`character.gains.kinds.${group.kind}`),
        })
      : plain(group);
  };
  const legendFor = (group: GainGroup) => {
    const legend = levelled(group);
    const same = groups.filter((item) => levelled(item) === legend);
    return same.length > 1
      ? t('character.gains.legendNumber', { legend, number: same.indexOf(group) + 1 })
      : legend;
  };
  return (
    <section className="flex flex-col gap-4" aria-label={t('character.gains.title')}>
      {groups.map((group) => {
        const { key, max, options, spells } = group;
        const ids = [...options, ...(spells ?? [])].map((item) => item.id);
        const value = (picks[key] ?? []).filter((id) => ids.includes(id));
        const shared = {
          legend: legendFor(group),
          value,
          max,
          onChange: (next: string[]) => onChange(key, next),
        };
        return spells ? (
          <SpellGroup key={key} spells={spells} {...shared} />
        ) : (
          <CheckGroup key={key} options={options.map(describedOption)} {...shared} />
        );
      })}
    </section>
  );
}
