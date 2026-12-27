import type { Entry } from '@/data/compendium/entry';
import { localizeCompendiumValue } from '@/data/compendium/localizeValue';
import type { MonsterEntry, StatBlockSection } from '@/data/compendium/types';
import { agreeSize } from '@/features/compendium/creatureMeta';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { localizeFormula } from '@/features/compendium/formula';
import { parseMarkup } from '@/features/compendium/markup';
import type { Locale } from '@/i18n/locales';
import { useT } from '@/i18n/useT';

function modifier(score: number): string {
  const mod = Math.floor((score - 10) / 2);
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

function Property({ label, value }: { label: string; value: string }) {
  const { locale } = useT();
  if (!value) return null;
  return (
    <p>
      <strong>{label}</strong> {parseMarkup(value, locale)}
    </p>
  );
}

function Section({ section, locale }: { section: StatBlockSection; locale: Locale }) {
  const [first, ...rest] = section.entries;
  const inline = typeof first === 'string';
  return (
    <div className="hb-section">
      <p>
        {section.name && (
          <strong>
            <em>{parseMarkup(section.name, locale)}.</em>
          </strong>
        )}{' '}
        {inline && parseMarkup(first, locale)}
      </p>
      <EntryRenderer entries={(inline ? rest : section.entries) as Entry[]} />
    </div>
  );
}

function Group({ title, sections }: { title?: string; sections: StatBlockSection[] }) {
  const { locale } = useT();
  if (sections.length === 0) return null;
  return (
    <>
      {title && <h3>{title}</h3>}
      {sections.map((section, index) => (
        <Section key={`${section.name}-${index}`} section={section} locale={locale} />
      ))}
    </>
  );
}

export function PrintStatblock({ monster }: { monster: MonsterEntry }) {
  const { t, locale } = useT();
  const value = (text: string, field: string) =>
    localizeCompendiumValue(text, locale, field)!;
  const type = value(monster.creatureType, 'creatureType');
  const size = localizeCompendiumValue(monster.size, locale, 'objectSize');
  const kind = [size && agreeSize(size, type), type].filter(Boolean).join(' ');
  const alignment = monster.alignment && value(monster.alignment, 'alignment');
  const abilities = [
    [t('compendium.detail.abbrStr'), monster.str],
    [t('compendium.detail.abbrDex'), monster.dex],
    [t('compendium.detail.abbrCon'), monster.con],
    [t('compendium.detail.abbrInt'), monster.int],
    [t('compendium.detail.abbrWis'), monster.wis],
    [t('compendium.detail.abbrCha'), monster.cha],
  ] as const;
  const cr = value(monster.crDisplay || monster.cr, 'crDisplay');

  return (
    <div className="monster frame">
      {monster.name && <h2>{monster.name}</h2>}
      <p>{[kind, alignment].filter(Boolean).join(', ')}</p>
      <div className="hb-rule" />
      <div className="hb-properties">
        <Property label={t('compendium.detail.ac')} value={monster.ac} />
        <Property label={t('compendium.detail.initiative')} value={monster.initiative} />
        <Property
          label={t('compendium.detail.hp')}
          value={localizeFormula(monster.hp, locale)}
        />
        <Property
          label={t('compendium.detail.speed')}
          value={value(monster.speed, 'speed')}
        />
      </div>
      <div className="hb-rule" />
      <table className="hb-abilities">
        <thead>
          <tr>
            {abilities.map(([label]) => (
              <th key={label}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {abilities.map(([label, score]) => (
              <td key={label}>
                {score} ({modifier(score)})
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <div className="hb-rule" />
      <div className="hb-properties">
        <Property
          label={t('compendium.detail.savingThrows')}
          value={value(monster.saves, 'saves')}
        />
        <Property
          label={t('compendium.detail.skills')}
          value={value(monster.skills, 'skills')}
        />
        <Property
          label={t('compendium.detail.vulnerabilities')}
          value={value(monster.vulnerabilities, 'vulnerabilities')}
        />
        <Property
          label={t('compendium.detail.resistances')}
          value={value(monster.resistances, 'resistances')}
        />
        <Property
          label={t('compendium.detail.immunities')}
          value={value(monster.immunities, 'immunities')}
        />
        <Property
          label={t('compendium.detail.conditionImmunities')}
          value={value(monster.conditionImmunities, 'conditionImmunities')}
        />
        <Property
          label={t('compendium.detail.senses')}
          value={value(monster.senses, 'senses')}
        />
        <Property
          label={t('compendium.detail.languages')}
          value={value(monster.languages, 'languages')}
        />
        <Property label={t('compendium.detail.cr')} value={cr} />
      </div>
      <div className="hb-rule" />
      <Group sections={monster.traits} />
      <Group sections={monster.spellcasting} />
      <Group title={t('compendium.detail.actions')} sections={monster.actions} />
      <Group
        title={t('compendium.detail.bonusActions')}
        sections={monster.bonusActions}
      />
      <Group title={t('compendium.detail.reactions')} sections={monster.reactions} />
      {monster.legendaryActions.length > 0 && (
        <>
          <h3>{t('compendium.detail.legendaryActions')}</h3>
          {monster.legendaryIntro && <p>{parseMarkup(monster.legendaryIntro, locale)}</p>}
          {monster.legendaryActions.map((section, index) => (
            <Section key={`${section.name}-${index}`} section={section} locale={locale} />
          ))}
        </>
      )}
      {monster.lairActions.length > 0 && (
        <>
          <h3>{t('compendium.detail.lairActions')}</h3>
          <EntryRenderer entries={monster.lairActions} />
        </>
      )}
      {monster.regionalEffects.length > 0 && (
        <>
          <h3>{t('compendium.detail.regionalEffects')}</h3>
          <EntryRenderer entries={monster.regionalEffects} />
        </>
      )}
    </div>
  );
}
