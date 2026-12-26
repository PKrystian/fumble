import { useId, useState } from 'react';
import { Button, TextInput } from '@/features/ui/primitives';
import { useDialogDraft } from '@/features/ui/discardGuard';
import { useT } from '@/i18n/useT';
import { parseYouTubeSource } from '../youtube';
import type { SoundEffect } from '../validation';
import { formatClipTime, linkStart, parseClipTime } from './time';

type EffectError = 'invalidLink' | 'invalidStart' | 'invalidEnd';

export function EffectForm({
  effect,
  onSave,
  onCancel,
}: {
  effect?: SoundEffect;
  onSave: (effect: Omit<SoundEffect, 'id'>) => void;
  onCancel: () => void;
}) {
  const { t } = useT();
  const id = useId();
  const [name, setName] = useState(effect?.name ?? '');
  const [url, setUrl] = useState(
    effect ? `https://www.youtube.com/watch?v=${effect.videoId}` : '',
  );
  const [start, setStart] = useState(effect ? formatClipTime(effect.start) : '');
  const [end, setEnd] = useState(
    effect?.end === undefined ? '' : formatClipTime(effect.end),
  );
  const [loop, setLoop] = useState(Boolean(effect?.loop));
  const [error, setError] = useState<EffectError | null>(null);
  useDialogDraft([name, url, start, end, loop]);
  const describe = (field: EffectError) =>
    `${id}-help${error === field ? ` ${id}-error` : ''}`;
  return (
    <form
      className="grid min-w-0 gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const source = parseYouTubeSource(url);
        const from = start.trim() ? parseClipTime(start) : (linkStart(url) ?? 0);
        const to = end.trim() ? parseClipTime(end) : undefined;
        const problem: EffectError | null = !source?.videoId
          ? 'invalidLink'
          : from === null
            ? 'invalidStart'
            : to === null || (to !== undefined && to <= from)
              ? 'invalidEnd'
              : null;
        setError(problem);
        if (problem) return;
        onSave({
          name: name.trim() || t('soundboard.effects.untitled'),
          videoId: source!.videoId,
          start: from!,
          ...(to === undefined ? {} : { end: to! }),
          ...(loop ? { loop } : {}),
        });
      }}
    >
      <label className="min-w-0">
        <span className="field-label">{t('soundboard.name')}</span>
        <TextInput
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t('soundboard.effects.namePlaceholder')}
        />
      </label>
      <label className="min-w-0">
        <span className="field-label">{t('soundboard.youtubeLink')}</span>
        <TextInput
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder={t('soundboard.linkPlaceholder')}
          aria-invalid={error === 'invalidLink'}
          aria-describedby={describe('invalidLink')}
        />
      </label>
      <div className="grid min-w-0 gap-3 grid-cols-1 sm:grid-cols-2">
        <label className="min-w-0">
          <span className="field-label">{t('soundboard.effects.start')}</span>
          <TextInput
            value={start}
            inputMode="numeric"
            onChange={(event) => setStart(event.target.value)}
            placeholder="0:00"
            aria-invalid={error === 'invalidStart'}
            aria-describedby={describe('invalidStart')}
          />
        </label>
        <label className="min-w-0">
          <span className="field-label">{t('soundboard.effects.end')}</span>
          <TextInput
            value={end}
            inputMode="numeric"
            onChange={(event) => setEnd(event.target.value)}
            placeholder="0:10"
            aria-invalid={error === 'invalidEnd'}
            aria-describedby={describe('invalidEnd')}
          />
        </label>
      </div>
      <p id={`${id}-help`} className="text-sm text-ink-400">
        {t('soundboard.effects.timeHelp')}
      </p>
      <label className="flex cursor-pointer items-start gap-3 py-2 text-sm text-ink-200">
        <input
          type="checkbox"
          checked={loop}
          onChange={(event) => setLoop(event.target.checked)}
          className="mt-1 accent-arcane-500"
        />
        <span>{t('soundboard.effects.loopLabel')}</span>
      </label>
      {error && (
        <p id={`${id}-error`} role="alert" className="notice notice-error">
          {t(`soundboard.effects.${error}`)}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary">
          {t(effect ? 'common.save' : 'soundboard.add')}
        </Button>
      </div>
    </form>
  );
}
