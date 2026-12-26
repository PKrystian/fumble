import { ArrowLeft, UserRoundPlus } from 'lucide-react';
import { useMemo } from 'react';
import { premadeSheet } from './premadeSheet';
import { useParams } from 'react-router-dom';
import {
  ABILITY_KEYS,
  abilityModifier,
  formatModifier,
} from '@/features/character/model';
import { loadCreatorData } from '@/features/creator/data';
import { useCreatorStore } from '@/features/creator/store';
import { useLocalizedData } from '@/features/generators/useLocalizedData';
import { NotFoundPage } from '@/features/NotFoundPage';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useNavigate } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { Paragraphs } from './Paragraphs';
import {
  findPremade,
  premadeDraft,
  premadeScores,
  premadeSkills,
  type Premade,
} from './premades';

function spellLabel(id: string): string {
  return id
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function inProgress(): boolean {
  const { draft } = useCreatorStore.getState();
  return Boolean(
    draft.classId || draft.backgroundId || draft.speciesId || draft.name.trim(),
  );
}

function PremadeDetail({ item }: { item: Premade }) {
  const { t } = useT();
  const navigate = useNavigate();
  const { data } = useLocalizedData(loadCreatorData);
  const heading = t('guides.premades.heading', {
    name: item.name,
    title: t(`guides.premades.items.${item.id}.title`),
  });
  useSeo(`${heading} - D&D 2024`, t(`guides.premades.items.${item.id}.seoDescription`));
  const scores = premadeScores(item);
  const sheet = useMemo(() => (data ? premadeSheet(data, item) : null), [data, item]);
  const spellName = (id: string) =>
    data?.spells.find((spell) => spell.id === id)?.name ?? spellLabel(id);
  const spellGroups = [
    { key: 'cantrips', ids: item.draft.cantrips ?? [] },
    { key: 'spells', ids: item.draft.spells ?? [] },
  ].filter((group) => group.ids.length > 0);

  const use = async () => {
    if (
      inProgress() &&
      !(await confirmDialog(t('guides.premades.replace', { name: item.name }), {
        confirmLabel: t('guides.premades.replaceConfirm'),
        tone: 'danger',
      }))
    )
      return;
    useCreatorStore.getState().replace(premadeDraft(item, item.name));
    navigate('/character/new');
  };

  return (
    <article className="page-shell page-shell-reading">
      <Link to="/premade-characters" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> {t('guides.premades.back')}
      </Link>
      <header>
        <h1 className="page-title">{heading}</h1>
        <p className="mt-2 flex flex-wrap gap-2">
          <span className="badge">{t(`guides.premades.style.${item.style}`)}</span>
          <span className="badge">
            {t(`guides.premades.complexity.${item.complexity}`)}
          </span>
        </p>
        <p className="page-description">
          {t(`guides.premades.items.${item.id}.concept`)}
        </p>
        <p className="mt-2 text-ink-200">
          <span className="font-semibold">{t('guides.premades.forWho')}</span>{' '}
          {t(`guides.premades.items.${item.id}.forWho`)}
        </p>
      </header>

      <section className={panelClass('mt-6 space-y-3 p-4')}>
        <Button variant="primary" onClick={() => void use()}>
          <UserRoundPlus size={16} aria-hidden="true" />
          {t('guides.premades.use')}
        </Button>
        <p className="text-sm text-ink-300">{t('guides.premades.useHint')}</p>
      </section>

      <div className="reading-content mt-8 space-y-8">
        <section aria-labelledby="premade-abilities">
          <h2 id="premade-abilities" className="section-title text-ink-100">
            {t('guides.premades.abilities')}
          </h2>
          <dl className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {ABILITY_KEYS.map((key) => (
              <div key={key} className={panelClass('p-2 text-center')}>
                <dt className="text-xs text-ink-400">
                  {t(`character.sheet.abilities.${key}`)}
                </dt>
                <dd className="text-lg font-semibold text-ink-50">
                  {scores[key]}{' '}
                  <span className="text-sm text-ink-300">
                    ({formatModifier(abilityModifier(scores[key]))})
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {sheet && (
          <section aria-labelledby="premade-combat">
            <h2 id="premade-combat" className="section-title text-ink-100">
              {t('guides.premades.combat')}
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['character.sheet.statusAc', sheet.armorClass],
                ['guides.premades.hitPoints', sheet.hitPoints],
              ].map(([label, value]) => (
                <div key={label} className={panelClass('p-2 text-center')}>
                  <dt className="text-xs text-ink-400">{t(String(label))}</dt>
                  <dd className="text-lg font-semibold text-ink-50">{value}</dd>
                </div>
              ))}
            </dl>
            {sheet.feat && (
              <p className="mt-3 leading-7 text-ink-300">
                {t('guides.premades.feat')}{' '}
                <Link to={`/compendium/feats/${sheet.feat.id}`} className="document-link">
                  {sheet.feat.name}
                </Link>
              </p>
            )}
          </section>
        )}

        <section aria-labelledby="premade-skills">
          <h2 id="premade-skills" className="section-title text-ink-100">
            {t('guides.premades.skills')}
          </h2>
          <p className="mt-3 leading-7 text-ink-300">
            {premadeSkills(item)
              .map((skill) => t(`character.sheet.skillNames.${skill}`))
              .join(', ')}
          </p>
        </section>

        {sheet && (
          <section aria-labelledby="premade-equipment">
            <h2 id="premade-equipment" className="section-title text-ink-100">
              {t('guides.premades.equipment')}
            </h2>
            <p className="mt-3 leading-7 text-ink-300">
              {[
                ...sheet.items.map(({ name, quantity }) =>
                  quantity > 1 ? `${name} (${quantity})` : name,
                ),
                ...(sheet.gold ? [t('guides.premades.gold', { gold: sheet.gold })] : []),
              ].join(', ')}
            </p>
          </section>
        )}

        {spellGroups.map((group) => (
          <section key={group.key} aria-labelledby={`premade-${group.key}`}>
            <h2 id={`premade-${group.key}`} className="section-title text-ink-100">
              {t(`guides.premades.${group.key}`)}
            </h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {group.ids.map((id) => (
                <li key={id}>
                  <Link to={`/compendium/spells/${id}`} className="badge underline">
                    {spellName(id)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section aria-labelledby="premade-play">
          <h2 id="premade-play" className="section-title text-ink-100">
            {t('guides.premades.howToPlay')}
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-7 text-ink-300">
            {t(`guides.premades.items.${item.id}.tips`)
              .split('\n')
              .map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
          </ul>
        </section>

        <section>
          <Paragraphs text={t('guides.first.cta.body')} />
          <Link
            to="/guides/first-character"
            className="mt-2 inline-block text-arcane-300 underline underline-offset-4"
          >
            {t('guides.premades.guide')}
          </Link>
        </section>
      </div>
    </article>
  );
}

export function PremadePage({ id }: { id?: string }) {
  const params = useParams();
  const item = findPremade(id ?? params.id);
  return item ? <PremadeDetail item={item} /> : <NotFoundPage />;
}
