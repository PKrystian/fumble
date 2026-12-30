import { JumpLink } from '@/features/ui/JumpLink';
import { ArrowRight } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { NotFoundPage } from '@/features/NotFoundPage';
import { buttonClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { GUIDE_ARTICLES, isGuideSlug, type GuideSlug } from './articles';
import { MoreGuides } from './MoreGuides';
import { Paragraphs } from './Paragraphs';

function Article({ slug }: { slug: GuideSlug }) {
  const { t } = useT();
  const base = `guides.articles.${slug}`;
  const article = GUIDE_ARTICLES[slug];
  const links: Readonly<Record<string, string>> = article.links;
  useSeo(t(`${base}.title`), t(`${base}.description`));
  return (
    <article className="page-shell page-shell-reading">
      <header>
        <Link to="/guides" className="back-link">
          {t('guides.index.title')}
        </Link>
        <h1 className="page-title">{t(`${base}.title`)}</h1>
        <p className="page-description">{t(`${base}.intro`)}</p>
      </header>
      <section aria-labelledby="guide-summary" className={panelClass('mt-6 p-4')}>
        <h2 id="guide-summary" className="field-label">
          {t('guides.index.summary')}
        </h2>
        <Paragraphs text={t(`${base}.summary`)} />
      </section>
      <nav aria-labelledby="guide-contents" className="mt-6">
        <h2 id="guide-contents" className="field-label">
          {t('guides.index.contents')}
        </h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
          {article.sections.map((key) => (
            <li key={key}>
              <JumpLink
                target={key}
                className="text-arcane-300 underline underline-offset-4"
              >
                {t(`${base}.sections.${key}.title`)}
              </JumpLink>
            </li>
          ))}
        </ol>
      </nav>
      <div className="reading-content mt-8 space-y-8">
        {article.sections.map((key) => (
          <section key={key} id={key} className="scroll-mt-4">
            <h2 className="section-title text-ink-100">
              {t(`${base}.sections.${key}.title`)}
            </h2>
            <Paragraphs text={t(`${base}.sections.${key}.body`)} />
            {links[key] && (
              <Link
                to={links[key]}
                className="mt-2 inline-block text-arcane-300 underline underline-offset-4"
              >
                {t(`${base}.links.${key}`)}
              </Link>
            )}
          </section>
        ))}
        <section className={panelClass('p-4')}>
          <h2 className="section-title text-ink-100">{t(`${base}.cta.title`)}</h2>
          <p className="mt-2 leading-7 text-ink-300">{t(`${base}.cta.body`)}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {article.actions.map((action, index) => (
              <Link
                key={action.key}
                to={action.to}
                className={buttonClass(index === 0 ? { variant: 'primary' } : {})}
              >
                <ArrowRight size={16} aria-hidden="true" />
                {t(`${base}.cta.${action.key}`)}
              </Link>
            ))}
          </div>
        </section>
        <MoreGuides current={`/guides/${slug}`} />
      </div>
    </article>
  );
}

export function GuideArticlePage({ slug }: { slug?: string }) {
  const params = useParams();
  const value = slug ?? params.slug;
  return isGuideSlug(value) ? <Article slug={value} /> : <NotFoundPage />;
}
