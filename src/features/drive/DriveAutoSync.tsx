import { useEffect } from 'react';
import { AUTO_SYNC_MS } from './config';
import { autoSyncDrive, useDriveStore } from './driveStore';

export function DriveAutoSync() {
  const active = useDriveStore((state) => state.token !== null && state.sync.auto);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => void autoSyncDrive(), AUTO_SYNC_MS);
    return () => window.clearInterval(id);
  }, [active]);
  return null;
}
