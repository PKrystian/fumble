import { useId, useState, type FormEvent } from 'react';
import { Webhook } from 'lucide-react';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, TextInput } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { textMessage } from './messages';
import { DISCORD_EVENTS, isWebhookUrl, NAME_LIMIT, useDiscordSettings } from './settings';
import { sendToDiscord, useDiscordStatus } from './webhook';

type Feedback =
  'saved' | 'invalid' | 'testing' | 'tested' | 'testFailed' | 'cleared' | null;

export function DiscordPage() {
  const { t } = useT();
  useSeo(t('seo.pageTitles.discord'), t('seo.pageDescriptions.discord'));
  const urlId = useId();
  const nameId = useId();
  const settings = useDiscordSettings();
  const status = useDiscordStatus((state) => state.status);
  const [draft, setDraft] = useState(settings.url);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!isWebhookUrl(draft)) {
      setFeedback('invalid');
      return;
    }
    settings.setUrl(draft);
    setFeedback('saved');
  };

  const test = async () => {
    setFeedback('testing');
    const sent = await sendToDiscord(
      textMessage(t('discord.testTitle'), t('discord.testBody')),
    );
    setFeedback(sent ? 'tested' : 'testFailed');
  };

  const clear = async () => {
    const ok = await confirmDialog(t('discord.clearConfirm'), {
      title: t('discord.clearTitle'),
      confirmLabel: t('discord.clear'),
      tone: 'danger',
      initialFocus: 'cancel',
    });
    if (!ok) return;
    settings.clear();
    setDraft('');
    setFeedback('cleared');
  };

  return (
    <div className="page-shell page-shell-reading">
      <h1 className="page-title">{t('discord.title')}</h1>
      <p className="page-description">{t('discord.description')}</p>

      <section className={panelClass('mt-8 p-5')} aria-labelledby="discord-setup">
        <Webhook size={24} className="text-arcane-300" aria-hidden="true" />
        <h2 id="discord-setup" className="mt-3 section-title">
          {t('discord.setupTitle')}
        </h2>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm leading-6 text-ink-300">
          <li>{t('discord.stepServer')}</li>
          <li>{t('discord.stepCreate')}</li>
          <li>{t('discord.stepPaste')}</li>
        </ol>
        <form onSubmit={save} className="mt-4 flex flex-col gap-3" noValidate>
          <div className="flex flex-col gap-1">
            <label htmlFor={urlId} className="field-label">
              {t('discord.url')}
            </label>
            <TextInput
              id={urlId}
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={draft}
              placeholder="https://discord.com/api/webhooks/..."
              aria-describedby={urlId + '-help'}
              onChange={(event) => setDraft(event.target.value)}
            />
            <p id={urlId + '-help'} className="text-xs text-ink-400">
              {t('discord.urlHelp')}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={nameId} className="field-label">
              {t('discord.name')}
            </label>
            <TextInput
              id={nameId}
              value={settings.name}
              maxLength={NAME_LIMIT}
              placeholder="Fumble"
              onChange={(event) => settings.setName(event.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" disabled={!draft.trim()}>
              {t('discord.save')}
            </Button>
            <Button
              disabled={!settings.url || feedback === 'testing'}
              onClick={() => void test()}
            >
              {t('discord.test')}
            </Button>
            <Button
              variant="danger"
              disabled={!settings.url}
              onClick={() => void clear()}
            >
              {t('discord.clear')}
            </Button>
          </div>
        </form>
        <div className="mt-3 empty:hidden" aria-live="polite">
          {feedback && (
            <p
              role={
                feedback === 'invalid' || feedback === 'testFailed' ? 'alert' : undefined
              }
              className={
                feedback === 'invalid' || feedback === 'testFailed'
                  ? 'notice notice-error'
                  : feedback === 'testing'
                    ? 'notice'
                    : 'notice notice-success'
              }
            >
              {t(`discord.feedback.${feedback}`)}
            </p>
          )}
          {!feedback && status === 'failed' && (
            <p className="notice notice-warning">{t('discord.lastFailed')}</p>
          )}
        </div>
        <p className="mt-2 text-sm text-ink-400">{t('discord.privacy')}</p>
      </section>

      <section className={panelClass('mt-6 p-5')} aria-labelledby="discord-events">
        <h2 id="discord-events" className="section-title">
          {t('discord.eventsTitle')}
        </h2>
        <p className="mt-2 text-sm text-ink-300">{t('discord.eventsBody')}</p>
        <fieldset className="mt-4 flex flex-col gap-3" disabled={!settings.url}>
          <legend className="sr-only">{t('discord.eventsTitle')}</legend>
          {DISCORD_EVENTS.map((event) => (
            <label key={event} className="flex items-start gap-3 text-sm text-ink-200">
              <input
                type="checkbox"
                className="mt-1 accent-arcane-500"
                checked={settings.events[event]}
                onChange={(change) => settings.setEvent(event, change.target.checked)}
              />
              <span>
                <span className="block font-semibold text-ink-50">
                  {t(`discord.events.${event}.title`)}
                </span>
                <span className="block text-ink-400">
                  {t(`discord.events.${event}.body`)}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="mt-4 text-sm text-ink-400">{t('discord.manualHint')}</p>
      </section>
    </div>
  );
}
