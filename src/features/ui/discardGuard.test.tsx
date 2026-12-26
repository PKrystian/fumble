import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';
import { DialogDraftContext, useDialogDraft, useDiscardGuard } from './discardGuard';

function Field({ label }: { label: string }) {
  const [value, setValue] = useState('');
  useDialogDraft(value);
  return (
    <input
      aria-label={label}
      value={value}
      onChange={(event) => setValue(event.target.value)}
    />
  );
}

function Window({ onClose }: { onClose: () => void }) {
  const [second, setSecond] = useState(true);
  const { close, report } = useDiscardGuard(onClose, false);
  return (
    <DialogDraftContext.Provider value={report}>
      <Field label="First" />
      {second && <Field label="Second" />}
      <button type="button" onClick={() => setSecond(false)}>
        Drop second
      </button>
      <button type="button" onClick={close}>
        Leave
      </button>
    </DialogDraftContext.Provider>
  );
}

function mount() {
  const onClose = vi.fn();
  render(
    <MemoryRouter>
      <Window onClose={onClose} />
      <ConfirmDialog />
    </MemoryRouter>,
  );
  return onClose;
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function unloadStopped() {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('discard guard', () => {
  it('closes at once while nothing changed or a change was taken back', () => {
    const onClose = mount();
    press('Leave');
    type('First', 'x');
    type('First', '');
    press('Leave');
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(unloadStopped()).toBe(false);
  });

  it('asks once before losing a change in any field', async () => {
    const onClose = mount();
    type('First', 'x');
    type('Second', 'y');
    expect(unloadStopped()).toBe(true);
    press('Leave');
    fireEvent.click(screen.getByText('Leave'));
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1);
    press('Cancel');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText('First')).toHaveValue('x');
    press('Leave');
    press('Discard changes');
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it('forgets a field that is no longer shown', () => {
    const onClose = mount();
    type('Second', 'y');
    press('Drop second');
    press('Leave');
    expect(onClose).toHaveBeenCalledOnce();
  });
});
