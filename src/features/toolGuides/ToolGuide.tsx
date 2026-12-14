import { useLocation } from 'react-router-dom';
import { panelClass } from '@/features/ui/styles';
import { stripLocale } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import {
  TOOL_GUIDE_QUESTIONS,
  TOOL_GUIDE_STEPS,
  toolGuideFor,
  type ToolGuideId,
} from './guides';

export function ToolGuideContent({ id }: { id: ToolGuideId }) {
  const { t } = useT();
  const base = `toolGuides.items.${id}`;
  return (
    <section
      aria-labelledby="tool-guide-title"
      className="page-shell page-shell-reading print:hidden"
      data-tool-guide={id}
    >
      <div className={panelClass('reading-content space-y-6 p-4 sm:p-6')}>
        <div>
          <h2 id="tool-guide-title" className="section-title text-ink-100">
            {t('toolGuides.title', { tool: t(`${base}.name`) })}
          </h2>
          <p className="mt-2 text-sm leading-6 text-ink-200">{t(`${base}.intro`)}</p>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-ink-200">
            {TOOL_GUIDE_STEPS.map((step) => (
              <li key={step}>{t(`${base}.step${step}`)}</li>
            ))}
          </ol>
        </div>
        <div>
          <h2 className="section-title text-ink-100">{t('toolGuides.faqTitle')}</h2>
          <dl className="mt-3 space-y-4 text-sm leading-6">
            {TOOL_GUIDE_QUESTIONS.map((question) => (
              <div key={question}>
                <dt className="font-semibold text-ink-100">
                  {t(`${base}.q${question}`)}
                </dt>
                <dd className="mt-1 text-ink-200">{t(`${base}.a${question}`)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

export function ToolGuide() {
  const { pathname } = useLocation();
  const id = toolGuideFor(stripLocale(pathname).rest);
  return id ? <ToolGuideContent id={id} /> : null;
}
