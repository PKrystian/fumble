import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KeptDataPanel } from '@/features/data/KeptDataPanel';
import { ConfirmDialog } from '@/features/ui/ConfirmDialog';
import { navSections } from '@/app/navigation';
import { useKeptDataStore, type KeptReason } from './keptData';
import { KeptDataNotice } from './KeptDataNotice';
import { keptLabelKey } from './keptLabels';

const download = vi.hoisted(() => vi.fn());
vi.mock('./downloadFile', () => ({ downloadTextFile: download }));

const show = (node: React.ReactNode, path = '/') =>
  render(<MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>);
const notice = (reason: KeptReason, key = 'fumble-npcs') =>
  useKeptDataStore.setState({ notices: [{ key, reason }] });

beforeEach(() => {
  localStorage.clear();
  download.mockClear();
  useKeptDataStore.setState({ notices: [] });
});

describe('kept data notice', () => {
  it('names the tool and links to the backup page', () => {
    notice('unreadable');
    show(<KeptDataNotice />);
    expect(screen.getByRole('alert')).toHaveTextContent('could not be read: NPCs');
    fireEvent.click(screen.getByRole('link', { name: 'Data Backup' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('offers a reload for data from a newer version', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    notice('newer', 'fumble-unknown');
    show(<KeptDataNotice />);
    expect(screen.getByRole('alert')).toHaveTextContent('fumble-unknown');
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(reload).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('alert')).toBeNull();
    vi.unstubAllGlobals();
  });

  it('labels stores with names from the menu', () => {
    const names = new Set(
      navSections.flatMap((section) => section.items.map((item) => item.labelKey)),
    );
    expect(names).toContain(keptLabelKey('fumble-treasury'));
    expect(keptLabelKey('other')).toBeUndefined();
  });
});

describe('kept data panel', () => {
  it('stays hidden without kept copies', () => {
    const { container } = show(<KeptDataPanel />);
    expect(container).toBeEmptyDOMElement();
  });

  it('downloads and deletes kept originals', async () => {
    localStorage.setItem('fumble.unreadable.fumble-npcs', '{broken');
    localStorage.setItem('fumble.unreadable.custom.2', 'raw');
    show(
      <>
        <KeptDataPanel />
        <ConfirmDialog />
      </>,
    );
    expect(screen.getByRole('heading', { name: 'Kept originals' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      expect.stringContaining('custom'),
      expect.stringContaining('NPCs'),
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Download original: NPCs' }));
    expect(download).toHaveBeenCalledWith('{broken', 'fumble-npcs-original.json');

    fireEvent.click(screen.getByRole('button', { name: 'Delete: NPCs' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getAllByRole('listitem')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Delete: NPCs' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));
    expect(localStorage.getItem('fumble.unreadable.fumble-npcs')).toBeNull();
  });
});
