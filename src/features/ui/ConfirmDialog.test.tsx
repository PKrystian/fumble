import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, expect, it } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';
import { confirmDialog, useDialogStore } from './confirmStore';
import { DialogBackGuard } from './DialogBackGuard';
import { FormDialog } from './FormDialog';
import { usePageLeaveBlocker } from './useLeaveBlocker';

function Editor() {
  const [open, setOpen] = useState(true);
  const [picked, setPicked] = useState(false);
  if (!open) return <p>Editor closed</p>;
  return (
    <FormDialog
      title="Editor"
      onClose={() => setOpen(false)}
      draft={{ picked }}
      actions={null}
    >
      <button type="button" onClick={() => setPicked(!picked)}>
        Pick
      </button>
    </FormDialog>
  );
}

function PageGuard({ dirty }: { dirty: boolean }) {
  const blocker = usePageLeaveBlocker(dirty);
  return blocker.state === 'blocked' ? (
    <>
      <button type="button" onClick={blocker.proceed}>
        Leave
      </button>
      <button type="button" onClick={blocker.reset}>
        Stay
      </button>
    </>
  ) : null;
}

function open(page: React.ReactNode) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>Home</p> },
      { path: '/tool', element: page },
    ].map((route) => ({
      ...route,
      element: (
        <>
          {route.element}
          <ConfirmDialog />
          <DialogBackGuard />
        </>
      ),
    })),
    { initialEntries: ['/', '/tool'] },
  );
  render(<RouterProvider router={router} />);
  return () => act(() => router.navigate(-1));
}

beforeEach(() => useDialogStore.setState({ request: null }));

it('cancels the question when the browser goes back', async () => {
  const back = open(<p>Tool</p>);
  let answer: Promise<boolean>;
  act(() => {
    answer = confirmDialog('Remove?');
  });
  await back();
  await expect(answer!).resolves.toBe(false);
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(screen.getByText('Tool')).toBeInTheDocument();
  await back();
  expect(screen.getByText('Home')).toBeInTheDocument();
});

it('closes the open dialog instead of leaving the page', async () => {
  const back = open(<Editor />);
  await back();
  expect(await screen.findByText('Editor closed')).toBeInTheDocument();
  await back();
  expect(screen.getByText('Home')).toBeInTheDocument();
});

it('asks before going back discards a change made with a click', async () => {
  const back = open(<Editor />);
  fireEvent.click(screen.getByRole('button', { name: 'Pick' }));
  const leave = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(leave);
  expect(leave.defaultPrevented).toBe(true);
  await back();
  expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  await back();
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Pick' }));
  await back();
  expect(await screen.findByText('Editor closed')).toBeInTheDocument();
});

it('leaves unsaved work on a page to the guard of that page', async () => {
  const back = open(<PageGuard dirty />);
  await back();
  fireEvent.click(await screen.findByRole('button', { name: 'Stay' }));
  expect(screen.queryByRole('button', { name: 'Leave' })).toBeNull();
  await back();
  fireEvent.click(await screen.findByRole('button', { name: 'Leave' }));
  expect(await screen.findByText('Home')).toBeInTheDocument();
});
