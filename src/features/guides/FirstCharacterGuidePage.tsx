import { JumpLink } from '@/features/ui/JumpLink';
import { UserRoundPlus, UsersRound } from 'lucide-react';
import { buttonClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { MoreGuides } from './MoreGuides';
import { Paragraphs } from './Paragraphs';

const GUIDE_SECTIONS = [
  'class',
  'background',
  'species',
  'abilities',
  'skills',
  'spells',
  'details',
] as const;

const LINKS: Partial<Record<(typeof GUIDE_SECTIONS)[number], string>> = {
  class: '/compendium/classes',
  background: '/compendium/backgrounds',
  species: '/compendium/species',
  abilities: '/stat-generator',
  spells: '/compendium/spells',
};

export function FirstCharacterGuidePage() {
  const { t } = useT();
  useSeo(t('guides.first.title'), t('guides.first.description'));
  return (
    <article className="page-shell page-shell-reading">
      <header>
        <h1 className="page-title">{t('guides.first.title')}</h1>
        <p className="page-description">{t('guides.first.intro')}</p>
      </header>
      <nav aria-labelledby="guide-steps" className={panelClass('mt-6 p-4')}>
        <h2 id="guide-steps" className="field-label">
          {t('guides.first.steps')}
        </h2>
        <ol className="mt-2 space-y-1 text-sm">
          {GUIDE_SECTIONS.map((key) => (
            <li key={key}>
              <JumpLink
                target={key}
                className="text-arcane-300 underline underline-offset-4"
              >
                {t(`guides.first.sections.${key}.title`)}
              </JumpLink>
            </li>
          ))}
        </ol>
      </nav>
      <div className="reading-content mt-8 space-y-8">
        {GUIDE_SECTIONS.map((key) => (
          <section key={key} id={key} className="scroll-mt-4">
            <h2 className="section-title text-ink-100">
              {t(`guides.first.sections.${key}.title`)}
            </h2>
            <Paragraphs text={t(`guides.first.sections.${key}.body`)} />
            {LINKS[key] && (
              <Link
                to={LINKS[key]}
                className="mt-2 inline-block text-arcane-300 underline underline-offset-4"
              >
                {t(`guides.first.links.${key}`)}
              </Link>
            )}
          </section>
        ))}
        <section>
          <h2 className="section-title text-ink-100">
            {t('guides.first.mistakes.title')}
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-7 text-ink-300">
            {t('guides.first.mistakes.body')
              .split('\n\n')
              .map((line) => (
                <li key={line}>{line}</li>
              ))}
          </ul>
        </section>
        <section className={panelClass('p-4')}>
          <h2 className="section-title text-ink-100">{t('guides.first.cta.title')}</h2>
          <p className="mt-2 leading-7 text-ink-300">{t('guides.first.cta.body')}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/character/new" className={buttonClass({ variant: 'primary' })}>
              <UserRoundPlus size={16} aria-hidden="true" />
              {t('guides.first.cta.creator')}
            </Link>
            <Link to="/premade-characters" className={buttonClass()}>
              <UsersRound size={16} aria-hidden="true" />
              {t('guides.first.cta.premades')}
            </Link>
          </div>
        </section>
        <MoreGuides current="/guides/first-character" />
      </div>
    </article>
  );
}
