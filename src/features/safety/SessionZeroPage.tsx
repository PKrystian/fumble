import { ClipboardCopy, RotateCcw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { combine } from './model';
import { AnswersPanel, ExpectationsPanel, GroupPanel } from './SafetyPanels';
import { useSafetyStore } from './store';
import { summaryText } from './summary';
import { TableCards } from './TableCards';

type Message = { text: string; tone: 'success' | 'error' };

export function SessionZeroPage() {
  const { t } = useT();
  useSeo(t('sessionZero.title'), t('sessionZero.seoDescription'));
  const [cards, setCards] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const copy = () => {
    const { sheet, responses, expectations } = useSafetyStore.getState();
    void navigator.clipboard
      .writeText(summaryText(expectations, combine([sheet, ...responses]), t, responses))
      .then(
        () => setMessage({ text: t('sessionZero.copied'), tone: 'success' }),
        () => setMessage({ text: t('sessionZero.copyFailed'), tone: 'error' }),
      );
  };

  const reset = async () => {
    if (
      !(await confirmDialog(t('sessionZero.resetConfirm'), {
        tone: 'danger',
        confirmLabel: t('sessionZero.reset'),
        initialFocus: 'cancel',
      }))
    )
      return;
    useSafetyStore.getState().reset();
    setMessage(null);
  };

  return (
    <div className="page-shell page-shell-wide">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4 sm:mb-8">
        <div className="min-w-0">
          <h1 className="page-title">{t('sessionZero.title')}</h1>
          <p className="page-description">{t('sessionZero.description')}</p>
        </div>
        <div className="header-actions">
          <Button variant="primary" onClick={() => setCards(true)}>
            <ShieldAlert size={16} aria-hidden="true" /> {t('sessionZero.cards.open')}
          </Button>
          <Button onClick={copy}>
            <ClipboardCopy size={16} aria-hidden="true" /> {t('sessionZero.copy')}
          </Button>
          <Button onClick={() => void reset()}>
            <RotateCcw size={16} aria-hidden="true" /> {t('sessionZero.reset')}
          </Button>
        </div>
      </header>
      {message && (
        <p
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={`notice ${message.tone === 'error' ? 'notice-error' : 'notice-success'} mb-6`}
        >
          {message.text}
        </p>
      )}
      <div className="grid items-start gap-6 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <AnswersPanel />
        <div className="flex min-w-0 flex-col gap-6">
          <GroupPanel />
          <ExpectationsPanel />
        </div>
      </div>
      {cards && <TableCards onClose={() => setCards(false)} />}
    </div>
  );
}
