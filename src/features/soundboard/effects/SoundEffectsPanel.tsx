import { useState } from 'react';
import { Pencil, Plus, Repeat, Square, Trash2 } from 'lucide-react';
import { Button, IconButton, ToggleChip } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { SoundboardDialog } from '../SoundboardDialog';
import { VolumeSlider } from '../VolumeSlider';
import type { SoundEffect } from '../validation';
import { EffectClip } from './EffectClip';
import { EffectForm } from './EffectForm';
import { formatClipTime } from './time';
import { useEffectVolume } from './volumeStore';

const MAX_CLIPS = 4;

export function SoundEffectsPanel({
  effects,
  onAdd,
  onUpdate,
  onRemove,
}: {
  effects: SoundEffect[];
  onAdd: (effect: Omit<SoundEffect, 'id'>) => void;
  onUpdate: (id: string, effect: Omit<SoundEffect, 'id'>) => void;
  onRemove: (effect: SoundEffect) => void;
}) {
  const { t } = useT();
  const volume = useEffectVolume((state) => state.volume);
  const setVolume = useEffectVolume((state) => state.setVolume);
  const [clips, setClips] = useState<{ key: string; effect: SoundEffect }[]>([]);
  const [editing, setEditing] = useState<SoundEffect | 'new' | null>(null);
  const [status, setStatus] = useState('');
  const activeClips = clips.filter((clip) =>
    effects.some((effect) => effect.id === clip.effect.id),
  );
  const playClip = (effect: SoundEffect) =>
    setClips((list) =>
      effect.loop && list.some((clip) => clip.effect.id === effect.id)
        ? list.filter((clip) => clip.effect.id !== effect.id)
        : [...list, { key: crypto.randomUUID(), effect }].slice(-MAX_CLIPS),
    );
  const stopAll = () => {
    setClips([]);
    setStatus(t('soundboard.effects.stopped'));
  };
  const clipName = (effect: SoundEffect) =>
    effect.end === undefined
      ? `${effect.name} (${formatClipTime(effect.start)})`
      : `${effect.name} (${formatClipTime(effect.start)}-${formatClipTime(effect.end)})`;
  return (
    <section className="mb-8" aria-labelledby="sound-effects-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="sound-effects-title" className="section-title">
            {t('soundboard.effects.title')}
          </h2>
          <p className="mt-1 text-sm text-ink-400">
            {t('soundboard.effects.description')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <VolumeSlider
            label={t('soundboard.effects.volume')}
            value={volume}
            onChange={setVolume}
          />
          <Button disabled={activeClips.length === 0} onClick={stopAll}>
            <Square size={16} aria-hidden="true" />
            {t('soundboard.effects.stopAll')}
          </Button>
          <Button onClick={() => setEditing('new')}>
            <Plus size={16} aria-hidden="true" />
            {t('soundboard.effects.add')}
          </Button>
        </div>
      </div>
      <div aria-live="polite" aria-atomic="true" className="empty:hidden">
        <p className="mt-2 text-sm text-ink-300">{status}</p>
      </div>
      {activeClips.length > 0 && (
        <ul
          className="mb-4 flex flex-wrap gap-3"
          aria-label={t('soundboard.effects.clips')}
        >
          {activeClips.map((clip) => (
            <EffectClip
              key={clip.key}
              effect={clip.effect}
              volume={volume}
              onDone={() =>
                setClips((list) => list.filter((item) => item.key !== clip.key))
              }
            />
          ))}
        </ul>
      )}
      {effects.length === 0 ? (
        <p className="empty-state">{t('soundboard.effects.empty')}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {effects.map((effect) => (
            <li
              key={effect.id}
              className={panelClass('flex min-w-0 items-center gap-1 p-2')}
            >
              {effect.loop ? (
                <ToggleChip
                  active={activeClips.some((clip) => clip.effect.id === effect.id)}
                  onClick={() => playClip(effect)}
                  title={t('soundboard.effects.loop')}
                  aria-label={`${clipName(effect)} (${t('soundboard.effects.loop')})`}
                  className="min-w-0 flex-1 justify-start text-left [overflow-wrap:anywhere]"
                >
                  <Repeat size={14} aria-hidden="true" className="mr-1 inline" />
                  {clipName(effect)}
                </ToggleChip>
              ) : (
                <Button
                  size="sm"
                  onClick={() => playClip(effect)}
                  className="min-w-0 flex-1 justify-start text-left [overflow-wrap:anywhere]"
                >
                  {clipName(effect)}
                </Button>
              )}
              <IconButton
                label={t('soundboard.effects.edit', { name: effect.name })}
                variant="ghost"
                size="sm"
                onClick={() => setEditing(effect)}
              >
                <Pencil size={16} aria-hidden="true" />
              </IconButton>
              <IconButton
                variant="remove"
                label={t('soundboard.effects.remove', { name: effect.name })}
                size="sm"
                onClick={() => onRemove(effect)}
              >
                <Trash2 size={16} aria-hidden="true" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <SoundboardDialog
          title={
            editing === 'new'
              ? t('soundboard.effects.add')
              : t('soundboard.effects.edit', { name: editing.name })
          }
          onClose={() => setEditing(null)}
        >
          <EffectForm
            {...(editing === 'new' ? {} : { effect: editing })}
            onCancel={() => setEditing(null)}
            onSave={(effect) => {
              if (editing === 'new') onAdd(effect);
              else onUpdate(editing.id, effect);
              setEditing(null);
            }}
          />
        </SoundboardDialog>
      )}
    </section>
  );
}
