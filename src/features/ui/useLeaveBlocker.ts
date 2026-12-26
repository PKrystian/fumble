import { useCallback, useEffect, useMemo } from 'react';
import { useBlocker, type BlockerFunction } from 'react-router-dom';
import { create } from 'zustand';
import { closeTopDialog, isDialogOpen } from './useDialogFocus';

interface LeaveBlocker {
  state: 'unblocked' | 'blocked' | 'proceeding';
  proceed: () => void;
  reset: () => void;
}

const useLeaveStore = create<{ pageGuards: number; closingDialog: boolean }>(() => ({
  pageGuards: 0,
  closingDialog: false,
}));

export function useLeaveBlocker(active: boolean): LeaveBlocker {
  const closingDialog = useLeaveStore((state) => state.closingDialog);
  const blocker = useBlocker(
    useCallback<BlockerFunction>(
      ({ historyAction }) => {
        const closing = historyAction === 'POP' && isDialogOpen();
        useLeaveStore.setState({ closingDialog: closing });
        return closing || active;
      },
      [active],
    ),
  );

  useEffect(() => {
    if (blocker.state !== 'blocked' || !closingDialog) return;
    blocker.reset();
    closeTopDialog();
  }, [blocker, closingDialog]);

  return useMemo(
    () => ({
      state: closingDialog ? 'unblocked' : blocker.state,
      proceed: () => blocker.proceed?.(),
      reset: () => blocker.reset?.(),
    }),
    [blocker, closingDialog],
  );
}

export function usePageLeaveBlocker(active: boolean): LeaveBlocker {
  useEffect(() => {
    useLeaveStore.setState(({ pageGuards }) => ({ pageGuards: pageGuards + 1 }));
    return () =>
      useLeaveStore.setState(({ pageGuards }) => ({ pageGuards: pageGuards - 1 }));
  }, []);
  return useLeaveBlocker(active);
}

export function useHasPageGuard(): boolean {
  return useLeaveStore((state) => state.pageGuards > 0);
}
