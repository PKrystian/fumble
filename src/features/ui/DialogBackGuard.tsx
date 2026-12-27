import { useHasPageGuard, useLeaveBlocker } from './useLeaveBlocker';

function BackGuard() {
  useLeaveBlocker(false);
  return null;
}

export function DialogBackGuard() {
  return useHasPageGuard() ? null : <BackGuard />;
}
