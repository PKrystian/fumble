import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import { useCampaignStore } from '@/features/campaign/store';
import {
  setExtras,
  TEST_PROFILE_ID,
  testProfile,
} from '@/features/campaign/testCampaign';
import type { SpellbookCatalog } from './catalog';
import { SpellbookDialog } from './SpellbookDialog';
import { generatedItems } from './testCatalog';

const classes = generatedItems('classes') as ClassEntry[];
const wizard = classes.find((item) => item.id === 'wizard')!;
const catalog: SpellbookCatalog = { classes: [wizard], localizedClasses: [], spells: [] };

describe('spellbook dialog', () => {
  it('falls back to English names and clears classes missing in another edition', () => {
    const submit = vi.fn();
    render(
      <MemoryRouter>
        <SpellbookDialog
          title="Book"
          submitLabel="Go"
          initial={{
            name: 'A',
            edition: '2024',
            classId: 'wizard',
            subclass: '',
            level: 3,
            modifier: 3,
            multiclass: [],
          }}
          catalog={catalog}
          status="ready"
          retry={vi.fn()}
          onSubmit={submit}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('option', { name: 'Wizard' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /^Evoker/ })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Edition' }), {
      target: { value: '2014' },
    });
    expect(screen.getByRole('combobox', { name: 'Class' })).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(submit).not.toHaveBeenCalled();
  });

  it('blocks extra classes when the campaign has no multiclassing', () => {
    useCampaignStore.setState({
      profiles: [testProfile({ name: 'Strahd', multiclass: false })],
      activeId: TEST_PROFILE_ID,
    });
    render(
      <MemoryRouter>
        <SpellbookDialog
          title="Book"
          submitLabel="Go"
          initial={{
            name: 'A',
            edition: '2024',
            classId: 'wizard',
            subclass: '',
            level: 3,
            modifier: 3,
            multiclass: [],
          }}
          catalog={catalog}
          status="ready"
          retry={vi.fn()}
          onSubmit={vi.fn()}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('Multiclassing is off in Strahd.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add a class' })).toBeDisabled();
    setExtras(false);
  });
});
