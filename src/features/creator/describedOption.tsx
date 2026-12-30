import type { Entry } from '@/data/compendium/entry';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import type { Option } from './parts';

export function describedOption({
  entries,
  ...option
}: Omit<Option, 'detail'> & { entries?: Entry[] }): Option {
  return entries?.length
    ? { ...option, detail: () => <EntryRenderer entries={entries} /> }
    : option;
}
