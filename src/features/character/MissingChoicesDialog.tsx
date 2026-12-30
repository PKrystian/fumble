import { useState } from 'react';
import { loadCreatorData, type CreatorData } from '@/features/creator/data';
import { LoadErrorNotice } from '@/features/generators/DataStatus';
import { useLocalizedData } from '@/features/generators/useLocalizedData';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { sourceEdition } from '@/data/compendium/sources';
import { casterAbility, castingProfile } from '@/features/spellbook/casting';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { resolveGains, type GainPicks, type GainSource } from './gains';
import { GainChoices, LevelUpChoices } from './LevelUpChoiceFields';
import { gainsPatch } from './levelUp';
import {
  levelUpGains,
  levelUpGroups,
  type LevelUpInput,
  type LevelUpPicks,
} from './levelUpChoices';
import { missingSpells, missingSteps, type ChoiceRow } from './missingChoices';
import { abilityModifier, type Character } from './model';
import { useGainNames } from './useGainNames';

interface MissingChoicesProps {
  character: Character;
  rows: ChoiceRow[];
  onDone: (patch: Partial<Character>) => void;
  onClose: () => void;
}

export function MissingChoicesDialog(props: MissingChoicesProps) {
  const { t } = useT();
  const { data, status, retry } = useLocalizedData(loadCreatorData);
  if (data) return <MissingChoicesForm {...props} data={data} />;
  return (
    <FormDialog
      title={t('character.missingChoices.title')}
      onClose={props.onClose}
      actions={<Button onClick={props.onClose}>{t('common.cancel')}</Button>}
    >
      {status === 'error' ? (
        <LoadErrorNotice text={t('character.levelUp.loadError')} retry={retry} />
      ) : (
        <p role="status" className="text-sm text-ink-300">
          {t('common.loading')}
        </p>
      )}
    </FormDialog>
  );
}

function highestSpell({ cls, subclass, level }: ChoiceRow): number {
  const edition = sourceEdition(cls.english!.source);
  return (
    castingProfile(cls.english!, subclass.english, level, 0, edition)?.maxSpellLevel ?? 0
  );
}

function MissingChoicesForm({
  character,
  rows,
  onDone,
  onClose,
  data,
}: MissingChoicesProps & { data: CreatorData }) {
  const { t, locale } = useT();
  const visible = useFumbleVisible();
  const names = useGainNames();
  const [gainPicks, setGainPicks] = useState<GainPicks>({});
  const [spellPicks, setSpellPicks] = useState<Record<string, LevelUpPicks>>({});

  const spellRows = rows.flatMap((row) => {
    const cls = row.cls.english!;
    const ability = casterAbility(cls);
    const profiles =
      ability &&
      missingSpells(row, character, data, abilityModifier(character.abilities[ability]));
    if (!profiles) return [];
    const localClass = row.cls.localized ?? cls;
    const input: LevelUpInput = {
      character,
      data,
      cls,
      localClass,
      subclass: row.subclass.english,
      from: row.level,
      to: row.level,
      joining: false,
      ...profiles,
      picks: spellPicks[row.key] ?? {},
      swaps: {},
      gained: Object.values(gainPicks).flatMap((ids) => ids ?? []),
      locale,
      visible,
      skillName: names.skillName,
      orderName: (order) => t(`creator.orders.${order}`),
    };
    const groups = levelUpGroups(input);
    const gains = levelUpGains(input, groups, localClass.name, {
      mastery: '',
      order: '',
      proficiencies: names.proficiencies,
      arcanum: '',
    });
    return groups.length ? [{ key: row.key, groups, input, gains, ability }] : [];
  });
  const sources: GainSource[] = rows.map((row) => ({
    id: row.key,
    title: (row.subclass.localized ?? row.subclass.english!).name,
    steps: missingSteps(row, character, data),
    level: row.level,
    synced: true,
  }));
  const classSpells = spellRows.flatMap(({ gains }) => gains.spells);
  const gained = resolveGains(sources, gainPicks, {
    data,
    locale,
    ...names,
    skills: character.skillProficiencies,
    expertise: character.skillExpertise,
    classSkills: rows.flatMap(
      ({ cls }) => data.builder.classes[cls.english!.id]?.skills?.from ?? [],
    ),
    saves: character.savingThrowProficiencies,
    languages: character.languages,
    tools: `${character.toolProficiencies}, ${character.weaponProficiencies}`,
    options: character.features.flatMap((feature) => feature.optionalFeatureId ?? []),
    feats: character.features.flatMap((feature) => feature.featId ?? []),
    spells: [...character.spells, ...classSpells].flatMap((spell) => spell.spellId ?? []),
    maxSpellLevel: Math.max(0, ...rows.map(highestSpell)),
    visible,
  });
  const patch = gainsPatch(character, {
    features: gained.features,
    skills: gained.skills,
    expertise: gained.expertise,
    languages: gained.languages,
    spells: [...classSpells, ...gained.spells],
    spellcastingAbility: classSpells.length ? spellRows[0]!.ability : undefined,
  });
  const nothing = !Object.keys(patch).length;
  const empty = nothing && !gained.groups.length && !spellRows.length;

  return (
    <FormDialog
      draft={[gainPicks, spellPicks]}
      title={t('character.missingChoices.title')}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" disabled={nothing} onClick={() => onDone(patch)}>
            {t('character.missingChoices.confirm')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="text-sm text-ink-300">
          {t(empty ? 'character.missingChoices.none' : 'character.missingChoices.body')}
        </p>
        <GainChoices
          groups={gained.groups}
          picks={gainPicks}
          onChange={(key, value) => setGainPicks({ ...gainPicks, [key]: value })}
        />
        {spellRows.map(({ key, groups }) => (
          <LevelUpChoices
            key={key}
            groups={groups}
            picks={spellPicks[key] ?? {}}
            everyBook={false}
            onChange={(kind, value) =>
              setSpellPicks({
                ...spellPicks,
                [key]: { ...spellPicks[key], [kind]: value },
              })
            }
          />
        ))}
      </div>
    </FormDialog>
  );
}
