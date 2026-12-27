import { expect, it } from 'vitest';
import { sortedByLabel } from './sortedByLabel';

it('sorts by the visible label in the current language', () => {
  const labels: Record<string, string> = {
    blinded: 'Oślepiony',
    charmed: 'Oczarowany',
    invisible: 'Niewidzialny',
    restrained: 'Świętujący',
    prone: 'Silny',
  };
  const ids = Object.keys(labels);
  expect(sortedByLabel(ids, (id) => labels[id]!, 'pl')).toEqual([
    'invisible',
    'charmed',
    'blinded',
    'prone',
    'restrained',
  ]);
  expect(ids[0]).toBe('blinded');
});
