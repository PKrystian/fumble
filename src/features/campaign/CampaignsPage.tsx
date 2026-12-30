import { useState } from 'react';
import { Check, Copy, Library, Pencil, Plus, Trash2, Undo2 } from 'lucide-react';
import { ShareButton } from '@/features/share/ShareButton';
import { copyName } from '@/features/ui/copyName';
import { Button } from '@/features/ui/primitives';
import { buttonClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { CampaignDialog } from './CampaignDialog';
import { profileName, profileSummary } from './labels';
import {
  EXAMPLE_PROFILES,
  PROFILE_LIMIT,
  blankProfile,
  isExample,
  type CampaignProfile,
  type ProfileFields,
} from './model';
import { useActiveProfile, useCampaignStore } from './store';

function fieldsOf(profile: CampaignProfile): ProfileFields {
  return {
    name: profile.name,
    notes: profile.notes,
    edition: profile.edition,
    sources: profile.sources,
    extras: profile.extras,
    extraCategories: profile.extraCategories,
    blocked: profile.blocked,
    multiclass: profile.multiclass,
  };
}

export function CampaignsPage() {
  const { t } = useT();
  useSeo(t('seo.pageTitles.campaigns'), t('seo.pageDescriptions.campaigns'));
  const profiles = useCampaignStore((state) => state.profiles);
  const active = useActiveProfile();
  const [dialog, setDialog] = useState<
    | { mode: 'new'; fields: ProfileFields }
    | { mode: 'edit'; profile: CampaignProfile }
    | null
  >(null);
  const [message, setMessage] = useState<string | null>(null);
  const [removed, setRemoved] = useState<{
    profile: CampaignProfile;
    index: number;
  } | null>(null);
  const full = profiles.length >= PROFILE_LIMIT;
  const store = () => useCampaignStore.getState();

  const startNew = (fields: ProfileFields) => {
    setRemoved(null);
    setDialog({ mode: 'new', fields });
  };

  const save = (fields: ProfileFields) => {
    if (dialog?.mode === 'edit') {
      store().save(dialog.profile.id, fields);
      setMessage(t('campaigns.saved'));
    } else {
      const id = store().create(fields);
      if (id) store().activate(id);
      setMessage(
        id ? t('campaigns.created') : t('campaigns.limit', { count: PROFILE_LIMIT }),
      );
    }
    setDialog(null);
  };

  const activate = (id: string | null) => {
    store().activate(id);
    setMessage(null);
  };

  const remove = (profile: CampaignProfile) => {
    const result = store().remove(profile.id);
    setMessage(null);
    setRemoved(result);
  };

  const card = (profile: CampaignProfile) => {
    const name = profileName(profile, t);
    const using = active?.id === profile.id;
    const example = isExample(profile.id);
    const summary = profileSummary(profile, t);
    return (
      <li key={profile.id} className={panelClass('flex h-full flex-col gap-3 p-4')}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="min-w-0 text-base font-semibold text-ink-50 [overflow-wrap:anywhere]">
            {name}
          </h3>
          {using && <span className="badge">{t('campaigns.using')}</span>}
        </div>
        {summary.length > 0 && (
          <p className="text-sm text-ink-300">{summary.join(', ')}</p>
        )}
        {profile.notes && (
          <p className="whitespace-pre-wrap text-sm text-ink-200 [overflow-wrap:anywhere]">
            {profile.notes}
          </p>
        )}
        <div className="mt-auto flex flex-wrap gap-2">
          {using ? (
            <Button size="sm" onClick={() => activate(null)}>
              {t('campaigns.stop')}
            </Button>
          ) : (
            <Button size="sm" variant="primary" onClick={() => activate(profile.id)}>
              <Check size={16} aria-hidden="true" />
              {t('campaigns.use')}
            </Button>
          )}
          {example ? (
            <>
              <Link
                to={{
                  pathname: '/fumble-homebrew',
                  search: `campaign=${profile.extras[0]}`,
                }}
                className={buttonClass({ size: 'sm' })}
              >
                <Library size={16} aria-hidden="true" />
                {t('campaigns.browse')}
              </Link>
              <Button
                size="sm"
                disabled={full}
                onClick={() =>
                  startNew({
                    ...fieldsOf(profile),
                    name: copyName(
                      name,
                      profiles.map((item) => item.name),
                      t,
                    ),
                  })
                }
              >
                <Copy size={16} aria-hidden="true" />
                {t('campaigns.copy')}
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" onClick={() => setDialog({ mode: 'edit', profile })}>
                <Pencil size={16} aria-hidden="true" />
                {t('campaigns.edit')}
              </Button>
              <ShareButton size="sm" entry={{ kind: 'campaign', data: profile }} />
              <Button
                variant="danger"
                size="sm"
                aria-label={t('campaigns.removeNamed', { name })}
                onClick={() => remove(profile)}
              >
                <Trash2 size={16} aria-hidden="true" />
                {t('campaigns.remove')}
              </Button>
            </>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="page-shell space-y-6">
      <header>
        <h1 className="page-title">{t('campaigns.title')}</h1>
        <p className="page-description">{t('campaigns.description')}</p>
      </header>

      <section
        className={panelClass('flex flex-wrap items-center justify-between gap-3 p-4')}
        aria-labelledby="campaign-active"
      >
        <div className="min-w-0">
          <h2 id="campaign-active" className="field-label">
            {t('campaigns.active')}
          </h2>
          <p className="text-lg font-semibold text-ink-50 [overflow-wrap:anywhere]">
            {active ? profileName(active, t) : t('campaigns.none')}
          </p>
          {!active && <p className="text-sm text-ink-300">{t('campaigns.noneHint')}</p>}
        </div>
        <Button
          variant="primary"
          className="w-full sm:w-auto"
          disabled={full}
          onClick={() => startNew(blankProfile())}
        >
          <Plus size={16} aria-hidden="true" />
          {t('campaigns.create')}
        </Button>
      </section>

      {full && <p className="notice">{t('campaigns.limit', { count: PROFILE_LIMIT })}</p>}
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      {removed && (
        <div className="notice flex flex-wrap items-center gap-2">
          <span role="status">
            {t('campaigns.removed', { name: profileName(removed.profile, t) })}
          </span>
          <Button
            size="sm"
            onClick={() => {
              store().restore(removed.profile, removed.index);
              setRemoved(null);
            }}
          >
            <Undo2 size={16} aria-hidden="true" /> {t('campaigns.undo')}
          </Button>
        </div>
      )}

      <section className="space-y-3" aria-labelledby="campaign-yours">
        <h2 id="campaign-yours" className="section-title">
          {t('campaigns.yours')}
        </h2>
        {profiles.length === 0 ? (
          <p className="empty-state">{t('campaigns.empty')}</p>
        ) : (
          <ul className="grid gap-3 grid-cols-1 md:grid-cols-2">{profiles.map(card)}</ul>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="campaign-examples">
        <div>
          <h2 id="campaign-examples" className="section-title">
            {t('campaigns.examples')}
          </h2>
          <p className="mt-1 text-sm text-ink-300">{t('campaigns.examplesHint')}</p>
        </div>
        <ul className="grid gap-3 grid-cols-1 md:grid-cols-2">
          {EXAMPLE_PROFILES.map(card)}
        </ul>
      </section>

      {dialog && (
        <CampaignDialog
          initial={dialog.mode === 'edit' ? fieldsOf(dialog.profile) : dialog.fields}
          editing={dialog.mode === 'edit'}
          onSave={save}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
