import { useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { useDiscordSettings } from './settings';
import { sendToDiscord, type DiscordMessage } from './webhook';

type State = 'idle' | 'sending' | 'sent' | 'failed';

export function DiscordShareButton({
  build,
  size = 'md',
}: {
  build: () => DiscordMessage;
  size?: 'sm' | 'md';
}) {
  const { t } = useT();
  const url = useDiscordSettings((state) => state.url);
  const [state, setState] = useState<State>('idle');
  if (!url) return null;
  const share = async () => {
    setState('sending');
    setState((await sendToDiscord(build())) ? 'sent' : 'failed');
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button size={size} disabled={state === 'sending'} onClick={() => void share()}>
        <Send size={14} aria-hidden="true" />
        {t('discord.share')}
      </Button>
      <span
        role="status"
        className={state === 'failed' ? 'text-sm text-ember-300' : 'text-sm text-ink-300'}
      >
        {state === 'sent' && t('discord.sent')}
        {state === 'failed' && t('discord.failed')}
      </span>
    </span>
  );
}
