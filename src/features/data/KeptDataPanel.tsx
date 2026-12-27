import { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { downloadTextFile } from '@/features/storage/downloadFile';
import { keptCopies, type KeptCopy } from '@/features/storage/keptData';
import { keptLabelKey } from '@/features/storage/keptLabels';
import { removeLocalStorage } from '@/features/storage/safeStorage';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';

export function KeptDataPanel() {
  const { t } = useT();
  const [copies, setCopies] = useState(keptCopies);
  if (!copies.length) return null;

  const name = ({ key }: KeptCopy) => {
    const labelKey = keptLabelKey(key);
    return labelKey ? t(labelKey) : key;
  };

  const remove = async (copy: KeptCopy) => {
    const accepted = await confirmDialog(
      t('data.kept.confirmRemove', { tool: name(copy) }),
      {
        tone: 'danger',
        initialFocus: 'cancel',
        confirmLabel: t('common.delete'),
      },
    );
    if (!accepted) return;
    removeLocalStorage(copy.id);
    setCopies(keptCopies());
  };

  return (
    <section className={panelClass('mt-6 p-5')} aria-labelledby="kept-data-title">
      <h2 id="kept-data-title" className="section-title">
        {t('data.kept.title')}
      </h2>
      <p className="mt-2 text-sm text-ink-300">{t('data.kept.description')}</p>
      <ul className="mt-4 flex flex-col divide-y divide-ink-700">
        {copies.map((copy) => (
          <li
            key={copy.id}
            className="flex flex-wrap items-center justify-between gap-2 py-3"
          >
            <span className="font-medium text-ink-50">{name(copy)}</span>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                aria-label={t('data.kept.downloadNamed', { tool: name(copy) })}
                onClick={() => downloadTextFile(copy.text, `${copy.key}-original.json`)}
              >
                <Download size={16} aria-hidden="true" />
                {t('data.kept.download')}
              </Button>
              <Button
                size="sm"
                variant="danger"
                aria-label={t('data.kept.removeNamed', { tool: name(copy) })}
                onClick={() => void remove(copy)}
              >
                <Trash2 size={16} aria-hidden="true" />
                {t('common.delete')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
