import { CheckGroup } from '@/features/creator/parts';
import { SpellGroup } from '@/features/creator/BuildSteps';
import { useT } from '@/i18n/useT';
import type { GainGroup, GainPicks } from './gains';
import type { LevelUpChoice, LevelUpGroup, LevelUpPicks } from './levelUpChoices';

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
            options={options}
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
  return (
    <section className="flex flex-col gap-4" aria-label={t('character.gains.title')}>
      {groups.map(({ key, kind, title, max, options, spells }) => {
        const ids = [...options, ...(spells ?? [])].map((item) => item.id);
        const value = (picks[key] ?? []).filter((id) => ids.includes(id));
        const legend = t('character.gains.legend', {
          name: title,
          kind: t(`character.gains.kinds.${kind}`),
        });
        const shared = {
          legend,
          value,
          max,
          onChange: (next: string[]) => onChange(key, next),
        };
        return spells ? (
          <SpellGroup key={key} spells={spells} {...shared} />
        ) : (
          <CheckGroup key={key} options={options} {...shared} />
        );
      })}
    </section>
  );
}
