import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DataManagementPage, type BackupSelection } from './DataManagementPage';
import type { FumbleBackup } from './backup';

const mocks = vi.hoisted(() => ({
  restoreBackup: vi.fn(),
  confirmDialog: vi.fn(),
  onRestored: vi.fn(),
}));

const copy: FumbleBackup = {
  app: 'fumble',
  version: 1,
  exportedAt: '2026-12-07T10:00:00.000Z',
  data: {},
};

vi.mock('./backup', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./backup')>()),
  restoreBackup: mocks.restoreBackup,
}));
vi.mock('@/features/ui/confirmStore', () => ({ confirmDialog: mocks.confirmDialog }));
vi.mock('@/i18n/useT', () => ({
  useT: () => ({ locale: 'en', t: (key: string) => key }),
}));
vi.mock('@/seo/useSeo', () => ({ useSeo: vi.fn() }));
vi.mock('@/features/drive/DrivePanel', () => ({
  DrivePanel: ({
    onPreview,
    onUploaded,
  }: {
    onPreview: (selection: BackupSelection) => void;
    onUploaded: () => void;
  }) => (
    <>
      <button
        type="button"
        onClick={() =>
          onPreview({
            backup: { ...copy, data: { 'fumble-notes-test': '"x"' } },
            summary: {
              characters: 0,
              sessions: 0,
              homebrew: 0,
              contexts: 0,
              combatants: 0,
              tracks: 0,
              customRolls: 0,
              rolls: 0,
              loot: 0,
              spellbooks: 0,
              plans: 0,
              bastions: 0,
              tables: 0,
              encounters: 0,
              encounterDraft: 0,
              npcs: 0,
              factions: 0,
              treasury: 0,
              shops: 0,
              calendar: 0,
              schedule: 0,
              campaigns: 0,
              reading: 0,
              maps: 0,
              settings: 0,
              other: 1,
            },
            filename: 'Google Drive',
            onRestored: mocks.onRestored,
          })
        }
      >
        drive-preview
      </button>
      <button type="button" onClick={onUploaded}>
        drive-uploaded
      </button>
    </>
  ),
}));

describe('data management page with Google Drive', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    mocks.confirmDialog.mockResolvedValue(true);
  });

  it('restores a Drive copy through the shared preview and marks it synced', async () => {
    const navigationError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    render(
      <MemoryRouter>
        <DataManagementPage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'drive-uploaded' }));
    fireEvent.click(screen.getByRole('button', { name: 'drive-preview' }));
    expect(await screen.findByText('Google Drive')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'data.importAction' }));
    await waitFor(() => expect(mocks.onRestored).toHaveBeenCalledOnce());
    expect(mocks.restoreBackup).toHaveBeenCalledWith(
      localStorage,
      expect.objectContaining({ data: { 'fumble-notes-test': '"x"' } }),
    );
    navigationError.mockRestore();
  });
});
