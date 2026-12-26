import { useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { IconButton } from '@/features/ui/primitives';
import {
  DialogDraftContext,
  useChanged,
  useDiscardGuard,
} from '@/features/ui/discardGuard';
import { useDialogFocus } from '@/features/ui/useDialogFocus';
import { useT } from '@/i18n/useT';

export function InitiativeDialog({
  title,
  onClose,
  draft,
  children,
}: {
  title: string;
  onClose: () => void;
  draft?: unknown;
  children: ReactNode;
}) {
  const { t } = useT();
  const titleId = useId();
  const { close, report } = useDiscardGuard(onClose, useChanged(draft));
  const ref = useDialogFocus(true, close);

  return (
    <div className="dialog-overlay z-[70]" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={ref}
        tabIndex={-1}
        className="dialog-panel flex max-w-lg flex-col overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 border-b border-ink-700 p-4">
          <h2 id={titleId} className="section-title min-w-0 [overflow-wrap:anywhere]">
            {title}
          </h2>
          <IconButton label={t('common.close')} variant="ghost" size="sm" onClick={close}>
            <X size={16} aria-hidden="true" />
          </IconButton>
        </div>
        <div className="min-h-0 space-y-4 overflow-y-auto p-4">
          <DialogDraftContext value={report}>{children}</DialogDraftContext>
        </div>
      </div>
    </div>
  );
}
