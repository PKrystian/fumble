import { ownShape } from '@/features/character/model';
import { Download } from 'lucide-react';
import { useState } from 'react';
import type { Character } from '@/features/character/model';
import type { MonsterDraft } from '@/features/monsters/model';
import { downloadTextFile } from '@/features/storage/downloadFile';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { fileSlug } from './common';
import { plainDraft } from './common';
import { characterToFoundry, monsterToFoundry } from './foundry';
import { characterToRoll20, monsterToRoll20 } from './roll20';
import { useCharacterVttContext } from './useCharacterVttContext';

export type VttTarget = 'foundry' | 'roll20';

const TARGETS: VttTarget[] = ['foundry', 'roll20'];

export function VttExportDialog({
  name,
  kind,
  ready = true,
  build,
  onClose,
}: {
  name: string;
  kind: 'character' | 'monster';
  ready?: boolean;
  build: (target: VttTarget) => unknown;
  onClose: () => void;
}) {
  const { t } = useT();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const download = (target: VttTarget) => {
    try {
      downloadTextFile(
        `${JSON.stringify(build(target), null, 2)}\n`,
        `${fileSlug(name, kind)}-${target}.json`,
      );
      setMessage({ text: t(`vtt.${target}.done`), error: false });
    } catch {
      setMessage({ text: t('vtt.failed'), error: true });
    }
  };

  return (
    <FormDialog
      title={t('vtt.title', { name: name.trim() || t(`vtt.${kind}`) })}
      onClose={onClose}
      actions={
        <Button data-dialog-focus onClick={onClose}>
          {t('common.close')}
        </Button>
      }
    >
      <p className="mb-4 text-sm text-ink-300">{t('vtt.description')}</p>
      {message && (
        <p
          role={message.error ? 'alert' : 'status'}
          className={`mb-4 ${message.error ? 'notice notice-error' : 'notice notice-success'}`}
        >
          {message.text}
        </p>
      )}
      <div className="grid gap-4">
        {TARGETS.map((target) => (
          <section
            key={target}
            className={panelClass('p-4')}
            aria-labelledby={`vtt-${target}`}
          >
            <h3 id={`vtt-${target}`} className="font-semibold text-ink-100">
              {t(`vtt.${target}.title`)}
            </h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-300">
              {[1, 2, 3].map((step) => (
                <li key={step}>{t(`vtt.${target}.step${step}`)}</li>
              ))}
            </ol>
            {target === 'roll20' && (
              <p className="mt-2 text-xs text-ink-400">{t('vtt.roll20.note')}</p>
            )}
            <Button
              className="mt-3 w-full sm:w-auto"
              disabled={!ready}
              onClick={() => download(target)}
            >
              <Download size={16} aria-hidden="true" /> {t(`vtt.${target}.download`)}
            </Button>
          </section>
        ))}
      </div>
    </FormDialog>
  );
}

export function CharacterVttDialog({
  character,
  onClose,
}: {
  character: Character;
  onClose: () => void;
}) {
  const { ready, context } = useCharacterVttContext(character);
  return (
    <VttExportDialog
      name={character.name}
      kind="character"
      ready={ready}
      build={(target) =>
        target === 'foundry'
          ? characterToFoundry(ownShape(character), context)
          : characterToRoll20(ownShape(character), context)
      }
      onClose={onClose}
    />
  );
}

export function MonsterVttDialog({
  draft,
  onClose,
}: {
  draft: MonsterDraft;
  onClose: () => void;
}) {
  const { locale } = useT();
  return (
    <VttExportDialog
      name={draft.name}
      kind="monster"
      build={(target) => {
        const plain = plainDraft(draft, locale);
        return target === 'foundry'
          ? monsterToFoundry(plain)
          : monsterToRoll20(plain, locale);
      }}
      onClose={onClose}
    />
  );
}
