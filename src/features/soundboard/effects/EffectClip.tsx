import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { IconButton } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { commandPlayer, listenToPlayer } from '../playerApi';
import { useYouTubePlayer } from '../useYouTubePlayer';
import type { SoundEffect } from '../validation';
import { clipUrl } from '../youtube';

export function EffectClip({
  effect,
  volume,
  onDone,
}: {
  effect: SoundEffect;
  volume: number;
  onDone: () => void;
}) {
  const { t, locale } = useT();
  const frame = useRef<HTMLIFrameElement>(null);
  const [widgetId] = useState(() => crypto.getRandomValues(new Uint32Array(1))[0]!);
  const [state] = useYouTubePlayer(frame, widgetId);
  const [language] = useState(locale);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (state === 'ready' || state === 'playing')
      commandPlayer(frame.current!, widgetId, 'setVolume', [Math.round(volume * 100)]);
  }, [state, volume, widgetId]);
  useEffect(() => {
    if (state !== 'ended') return;
    if (!effect.loop) {
      done.current();
      return;
    }
    commandPlayer(frame.current!, widgetId, 'seekTo', [effect.start, true]);
    commandPlayer(frame.current!, widgetId, 'playVideo');
  }, [state, effect.loop, effect.start, widgetId]);
  return (
    <li
      className={panelClass('grid w-[240px] max-w-full min-w-0 content-start gap-2 p-2')}
    >
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold text-ink-50 [overflow-wrap:anywhere]">
            {effect.name}
          </p>
          <p role="status" className="text-xs text-ink-400">
            {t(`soundboard.playerState.${state}`)}
          </p>
        </div>
        <IconButton
          label={t('soundboard.effects.stopClip', { name: effect.name })}
          variant="ghost"
          size="sm"
          onClick={onDone}
        >
          <X size={16} aria-hidden="true" />
        </IconButton>
      </div>
      <iframe
        ref={frame}
        title={t('soundboard.effects.clip', { name: effect.name })}
        src={clipUrl(effect, widgetId, language)}
        onLoad={() => listenToPlayer(frame.current!, widgetId)}
        allow="autoplay; encrypted-media"
        className="h-[200px] w-full min-w-0"
      />
    </li>
  );
}
