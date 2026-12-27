import { Copy, Share2 } from 'lucide-react';
import { useId, useState } from 'react';
import { localizePath } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, TextInput } from '@/features/ui/primitives';
import { encodeShare, LONG_LINK } from './codec';
import { hasPrivateNotes, prepareShare, type ShareEntry, shareName } from './entries';

export function ShareButton({
  entry,
  size = 'md',
  className,
  label,
}: {
  label?: string;
  entry: ShareEntry;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const { t, locale } = useT();
  const inputId = useId();
  const [link, setLink] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [withNotes, setWithNotes] = useState(false);
  const [copied, setCopied] = useState<'copied' | 'failed' | null>(null);
  const name = shareName(entry) || t('share.untitled');

  const prepare = (notes: boolean) => {
    const prepared = prepareShare(entry, notes);
    setWithNotes(notes);
    setOpen(true);
    setLink(null);
    setCopied(null);
    void encodeShare(prepared.kind, prepared.data, locale).then((fragment) =>
      setLink(
        `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}${localizePath(
          '/share',
          locale,
        )}#${fragment}`,
      ),
    );
  };

  const copy = () =>
    navigator.clipboard.writeText(link!).then(
      () => setCopied('copied'),
      () => setCopied('failed'),
    );

  return (
    <>
      <Button
        size={size}
        className={className}
        aria-label={label}
        onClick={() => prepare(false)}
      >
        <Share2 size={16} aria-hidden="true" /> {t('share.button')}
      </Button>
      {open && (
        <FormDialog
          title={t('share.dialog.title', { name })}
          onClose={() => setOpen(false)}
          actions={
            <Button disabled={!link} onClick={() => void copy()}>
              <Copy size={16} aria-hidden="true" /> {t('share.dialog.copy')}
            </Button>
          }
        >
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-ink-200">{t('share.dialog.description')}</p>
            {hasPrivateNotes(entry) && (
              <label className="flex min-h-10 items-center gap-2 text-ink-100">
                <input
                  type="checkbox"
                  className="accent-arcane-500"
                  checked={withNotes}
                  onChange={(event) => prepare(event.target.checked)}
                />
                {t('share.dialog.withNotes')}
              </label>
            )}
            <label htmlFor={inputId} className="field-label">
              {t('share.dialog.link')}
            </label>
            <TextInput
              id={inputId}
              data-dialog-focus
              readOnly
              value={link ?? t('share.dialog.preparing')}
              onFocus={(event) => event.target.select()}
            />
            {link && link.length > LONG_LINK && (
              <p className="notice notice-warning">{t('share.dialog.long')}</p>
            )}
            {copied && (
              <p
                role="status"
                className={`notice ${copied === 'copied' ? 'notice-success' : 'notice-error'}`}
              >
                {t(`share.dialog.${copied}`)}
              </p>
            )}
          </div>
        </FormDialog>
      )}
    </>
  );
}
