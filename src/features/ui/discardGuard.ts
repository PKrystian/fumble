import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { useT } from '@/i18n/useT';
import { confirmDialog } from './confirmStore';

type ReportDraft = (id: string, changed: boolean) => void;

export const DialogDraftContext = createContext<ReportDraft>(() => {});

export function useChanged(draft: unknown): boolean {
  const serialized = JSON.stringify(draft);
  const [initial] = useState(serialized);
  return serialized !== initial;
}

export function useDialogDraft(draft: unknown): void {
  const report = useContext(DialogDraftContext);
  const changed = useChanged(draft);
  const id = useId();
  useEffect(() => {
    report(id, changed);
    return () => report(id, false);
  }, [changed, id, report]);
}

export function useDiscardGuard(onClose: () => void, ownChange: boolean) {
  const { t } = useT();
  const [reported, setReported] = useState<readonly string[]>([]);
  const [report] = useState<ReportDraft>(
    () => (id: string, changed: boolean) =>
      setReported((current) => {
        if (current.includes(id) === changed) return current;
        return changed ? [...current, id] : current.filter((item) => item !== id);
      }),
  );
  const changed = ownChange || reported.length > 0;
  const asking = useRef(false);

  const close = () => {
    if (!changed) {
      onClose();
      return;
    }
    if (asking.current) return;
    asking.current = true;
    void confirmDialog(t('common.discardChanges'), {
      tone: 'danger',
      initialFocus: 'cancel',
      confirmLabel: t('common.discard'),
    }).then((accepted) => {
      asking.current = false;
      if (accepted) onClose();
    });
  };

  useEffect(() => {
    if (!changed) return;
    const prevent = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', prevent);
    return () => window.removeEventListener('beforeunload', prevent);
  }, [changed]);

  return { close, report };
}
