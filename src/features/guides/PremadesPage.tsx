import { useState } from 'react';
import { BookOpen, RotateCcw } from 'lucide-react';
import { Button, ToggleChip } from '@/features/ui/primitives';
import { buttonClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import {
  PREMADES,
  recommend,
  type Answers,
  type Complexity,
  type Premade,
  type Scene,
  type Style,
} from './premades';

const QUESTIONS = {
  style: ['melee', 'ranged', 'magic', 'support'] as Style[],
  scene: ['talk', 'explore', 'lore'] as Scene[],
  complexity: ['simple', 'medium', 'complex'] as Complexity[],
};

const EMPTY: Answers = { style: null, scene: null, complexity: null };

function PremadeCard({ item }: { item: Premade }) {
  const { t } = useT();
  return (
    <Link to={`/premade-characters/${item.id}`} className="catalog-card h-full">
      <span className="block font-semibold text-ink-50">
        {t('guides.premades.heading', {
          name: item.name,
          title: t(`guides.premades.items.${item.id}.title`),
        })}
      </span>
      <span className="mt-1 block text-xs text-ink-400">
        {t(`guides.premades.style.${item.style}`)},{' '}
        {t(`guides.premades.complexity.${item.complexity}`)}
      </span>
      <span className="mt-2 block text-sm text-ink-300">
        {t(`guides.premades.items.${item.id}.concept`)}
      </span>
    </Link>
  );
}

export function PremadesPage() {
  const { t } = useT();
  useSeo(t('guides.premades.title'), t('guides.premades.description'));
  const [answers, setAnswers] = useState<Answers>(EMPTY);
  const answered = Object.values(answers).some((value) => value !== null);
  const picks = answered ? recommend(answers) : [];

  return (
    <div className="page-shell space-y-6">
      <header>
        <h1 className="page-title">{t('guides.premades.title')}</h1>
        <p className="page-description">{t('guides.premades.intro')}</p>
        <Link to="/guides/first-character" className={buttonClass({ className: 'mt-3' })}>
          <BookOpen size={16} aria-hidden="true" />
          {t('guides.premades.guide')}
        </Link>
      </header>

      <section className={panelClass('space-y-4 p-4')} aria-labelledby="premade-quiz">
        <div>
          <h2 id="premade-quiz" className="section-title">
            {t('guides.premades.quiz.title')}
          </h2>
          <p className="mt-1 text-sm text-ink-300">{t('guides.premades.quiz.hint')}</p>
        </div>
        {(Object.keys(QUESTIONS) as (keyof typeof QUESTIONS)[]).map((question) => (
          <div key={question} className="flex flex-col gap-2">
            <span className="field-label" id={`premade-${question}`}>
              {t(`guides.premades.quiz.${question}.label`)}
            </span>
            <div
              className="flex flex-wrap gap-1"
              role="group"
              aria-labelledby={`premade-${question}`}
            >
              {QUESTIONS[question].map((option) => (
                <ToggleChip
                  key={option}
                  active={answers[question] === option}
                  onClick={() =>
                    setAnswers({
                      ...answers,
                      [question]: answers[question] === option ? null : option,
                    })
                  }
                >
                  {t(`guides.premades.quiz.${question}.${option}`)}
                </ToggleChip>
              ))}
            </div>
          </div>
        ))}
        <div aria-live="polite" className="space-y-3">
          {answered ? (
            <>
              <h3 className="text-base font-semibold text-ink-50">
                {t('guides.premades.quiz.result')}
              </h3>
              <ul className="grid gap-2 grid-cols-1 md:grid-cols-3">
                {picks.map((item) => (
                  <li key={item.id}>
                    <PremadeCard item={item} />
                  </li>
                ))}
              </ul>
              <Button size="sm" onClick={() => setAnswers(EMPTY)}>
                <RotateCcw size={16} aria-hidden="true" />
                {t('guides.premades.quiz.reset')}
              </Button>
            </>
          ) : (
            <p className="text-sm text-ink-400">{t('guides.premades.quiz.empty')}</p>
          )}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="premade-all">
        <h2 id="premade-all" className="section-title">
          {t('guides.premades.all')}
        </h2>
        <ul className="grid gap-2 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
          {PREMADES.map((item) => (
            <li key={item.id}>
              <PremadeCard item={item} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
