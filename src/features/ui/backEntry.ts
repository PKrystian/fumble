interface EntryState {
  idx?: number;
  dialogEntry?: boolean;
}

let added = false;
let entryUrl = '';
let isOpen = () => false;
let closeTop = () => {};

function onPopState(event: PopStateEvent): void {
  const state = event.state as EntryState | null;
  if (!added || state?.idx !== 0 || state.dialogEntry) return;
  if (isOpen()) {
    event.stopImmediatePropagation();
    addEntry(state);
    closeTop();
    return;
  }
  added = false;
  if (window.location.href !== entryUrl) return;
  event.stopImmediatePropagation();
  window.history.back();
}

function addEntry(state: EntryState): void {
  added = true;
  entryUrl = window.location.href;
  window.history.pushState({ ...state, dialogEntry: true }, '');
}

export function watchBack(): () => void {
  window.addEventListener('popstate', onPopState, true);
  return () => window.removeEventListener('popstate', onPopState, true);
}

export function connectDialogs(open: () => boolean, close: () => void): void {
  isOpen = open;
  closeTop = close;
}

export function keepPageOnBack(): void {
  const state = window.history.state as EntryState | null;
  if (added || state?.idx !== 0) return;
  addEntry(state);
}
