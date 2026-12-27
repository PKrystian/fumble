import { RotateCcw, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { ImageCropperModal } from '@/features/ui/ImageCropperModal';
import { confirmDialog } from '@/features/ui/confirmStore';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { ACCENTS, type Character, isDmCharacter } from './model';
import type { UpdateCharacter } from './sections';
import { useLayoutStore } from './layoutStore';
import { buildSyncPatch } from './sync';

function AppearanceSettings({
  character,
  update,
}: {
  character: Character;
  update: UpdateCharacter;
}) {
  const { t } = useT();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const current = character.accent ?? 'arcane';
  return (
    <section className="flex flex-col gap-3">
      <h3 className="panel-title">{t('character.sheet.settingsModal.appearance')}</h3>
      <fieldset className="flex flex-col gap-2">
        <legend className="field-label mb-1">
          {t('character.sheet.settingsModal.accent')}
        </legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {ACCENTS.map((accent) => (
            <label key={accent} className="flex items-center gap-2" data-accent={accent}>
              <input
                type="radio"
                name={`accent-${character.id}`}
                checked={current === accent}
                onChange={() =>
                  update({ accent: accent === 'arcane' ? undefined : accent })
                }
                className="accent-arcane-500"
              />
              <span
                aria-hidden="true"
                className="h-4 w-4 rounded-full border border-ink-600 bg-arcane-500"
              />
              {t(`character.sheet.settingsModal.accents.${accent}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <span className="field-label">{t('character.sheet.settingsModal.backdrop')}</span>
        <p className="text-ink-400">{t('character.sheet.settingsModal.backdropHelp')}</p>
        {character.backdrop && (
          <img
            src={character.backdrop}
            alt={t('character.sheet.settingsModal.backdropPreview')}
            className="aspect-[4/1] w-full max-w-sm rounded-lg border border-ink-700 object-cover"
          />
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => fileInput.current?.click()}>
            {t(
              character.backdrop
                ? 'character.sheet.settingsModal.changeBackdrop'
                : 'character.sheet.settingsModal.addBackdrop',
            )}
          </Button>
          {character.backdrop && (
            <Button variant="danger" onClick={() => update({ backdrop: undefined })}>
              <Trash2 size={16} aria-hidden="true" />{' '}
              {t('character.sheet.settingsModal.removeBackdrop')}
            </Button>
          )}
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          tabIndex={-1}
          aria-label={t('character.sheet.settingsModal.addBackdrop')}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) setPendingFile(file);
            event.target.value = '';
          }}
        />
      </div>
      {pendingFile && (
        <ImageCropperModal
          file={pendingFile}
          aspect={4}
          outputWidth={1200}
          title={t('character.sheet.settingsModal.adjustBackdrop')}
          onCancel={() => setPendingFile(null)}
          onSave={(dataUrl) => {
            update({ backdrop: dataUrl });
            setPendingFile(null);
          }}
        />
      )}
    </section>
  );
}

interface CharacterSettingsModalProps {
  character: Character;
  update: UpdateCharacter;
  computed: Partial<Character> | null;
  onClose: () => void;
}

export function CharacterSettingsModal({
  character,
  update,
  computed,
  onClose,
}: CharacterSettingsModalProps) {
  const { t } = useT();
  const [status, setStatus] = useState<string | null>(null);

  const applyNow = async (data: Partial<Character>) => {
    const ok = await confirmDialog(t('character.sheet.settingsModal.applyConfirm'), {
      confirmLabel: t('character.sheet.settingsModal.apply'),
      initialFocus: 'cancel',
    });
    if (!ok) return;
    update(buildSyncPatch(character, data, true));
    setStatus(t('character.sheet.settingsModal.applied'));
  };

  const resetLayout = async () => {
    const ok = await confirmDialog(t('character.sheet.settingsModal.resetConfirm'), {
      confirmLabel: t('character.sheet.settingsModal.resetLayout'),
      initialFocus: 'cancel',
    });
    if (!ok) return;
    useLayoutStore.getState().reset();
    setStatus(t('character.sheet.settingsModal.layoutReset'));
  };

  return (
    <FormDialog
      title={t('character.sheet.settingsModal.title')}
      onClose={onClose}
      actions={
        <Button variant="primary" onClick={onClose}>
          {t('character.sheet.done')}
        </Button>
      }
    >
      <div className="flex flex-col gap-6 text-sm text-ink-200">
        <section className="flex flex-col gap-3">
          <h3 className="panel-title">{t('character.sheet.settingsModal.syncTitle')}</h3>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              data-dialog-focus
              checked={character.autoSyncFeatures}
              onChange={(event) => update({ autoSyncFeatures: event.target.checked })}
              className="mt-1 accent-arcane-500"
            />
            {t('character.sheet.settingsModal.autoSync')}
          </label>
          <p className="text-ink-400">{t('character.sheet.settingsModal.syncHelp')}</p>
          <Button
            className="self-start"
            disabled={!computed || !character.autoSyncFeatures}
            onClick={() => void applyNow(computed!)}
          >
            {t('character.sheet.settingsModal.apply')}
          </Button>
        </section>

        <AppearanceSettings character={character} update={update} />

        <section className="flex flex-col gap-3">
          <h3 className="panel-title">
            {t('character.sheet.settingsModal.preferences')}
          </h3>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={isDmCharacter(character)}
              onChange={(event) =>
                update({ role: event.target.checked ? 'dm' : 'party' })
              }
              className="mt-1 accent-arcane-500"
            />
            {t('character.sheet.settingsModal.dmCharacter')}
          </label>
          <Button className="self-start" onClick={() => void resetLayout()}>
            <RotateCcw size={16} aria-hidden="true" />{' '}
            {t('character.sheet.settingsModal.resetLayout')}
          </Button>
        </section>

        <p role="status" className="empty:hidden notice notice-success">
          {status}
        </p>
      </div>
    </FormDialog>
  );
}
