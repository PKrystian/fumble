import { Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { CheckField, SelectField, TextField } from '@/features/dpr/Fields';
import { ShareButton } from '@/features/share/ShareButton';
import { Button, IconButton } from '@/features/ui/primitives';
import { inputClass, panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import {
  combine,
  CUSTOM_LIMIT,
  DEATHS,
  LABEL_LIMIT,
  NAME_LIMIT,
  PILLARS,
  PVP,
  rating,
  type Rating,
  RATINGS,
  TEXT_LIMIT,
  TONES,
  TOOLS,
  TOPIC_GROUPS,
  unanswered,
} from './model';
import { useSafetyStore } from './store';
import { topicLabel } from './summary';

const store = useSafetyStore.getState;

const RATING_STYLES: Record<Rating, string> = {
  ok: 'peer-checked:border-ink-400 peer-checked:bg-ink-700',
  discuss: 'peer-checked:border-amber-400 peer-checked:bg-amber-500/20',
  veil: 'peer-checked:border-violet-400 peer-checked:bg-violet-500/20',
  line: 'peer-checked:border-rose-400 peer-checked:bg-rose-500/20',
};

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={panelClass('flex flex-col gap-4 p-4')}>
      <h2 className="panel-title">{title}</h2>
      {children}
    </section>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="field-label">{label}</span>
      <textarea
        className={inputClass('resize-y')}
        rows={3}
        maxLength={TEXT_LIMIT}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function RatingRow({
  id,
  label,
  value,
}: {
  id: string;
  label: string;
  value: Rating | null;
}) {
  const { t } = useT();
  const labelId = useId();
  return (
    <div className="flex flex-col gap-2 border-b border-ink-800 pb-3 sm:flex-row sm:items-center sm:justify-between">
      <span id={labelId} className="text-sm text-ink-100">
        {label}
        {value === null && (
          <span className="block text-xs text-ink-400">
            {t('sessionZero.unanswered')}
          </span>
        )}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="grid grid-cols-2 gap-1 sm:flex sm:shrink-0"
      >
        {RATINGS.map((item) => (
          <label key={item} className="cursor-pointer">
            <input
              type="radio"
              className="peer sr-only"
              name={`rating-${id}`}
              value={item}
              checked={value === item}
              onChange={() => store().setRating(id, item)}
            />
            <span
              className={`flex min-h-9 items-center justify-center rounded-md border border-ink-700 px-3 text-xs text-ink-200 peer-focus-visible:ring-2 peer-focus-visible:ring-arcane-400 ${RATING_STYLES[item]}`}
            >
              {t(`sessionZero.ratings.${item}`)}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

export function AnswersPanel() {
  const { t } = useT();
  const sheet = useSafetyStore((state) => state.sheet);
  const [custom, setCustom] = useState('');
  return (
    <Panel title={t('sessionZero.answers.title')}>
      <p className="text-sm text-ink-300">{t('sessionZero.answers.help')}</p>
      <p role="status" className="text-sm text-ink-200">
        {t('sessionZero.answers.left', { count: unanswered(sheet) })}
      </p>
      <dl className="grid gap-1 text-xs text-ink-300 grid-cols-1 sm:grid-cols-2">
        {RATINGS.map((item) => (
          <div key={item}>
            <dt className="inline font-semibold text-ink-100">
              {t(`sessionZero.ratings.${item}`)}:{' '}
            </dt>
            <dd className="inline">{t(`sessionZero.ratingHelp.${item}`)}</dd>
          </div>
        ))}
      </dl>
      <TextField
        label={t('sessionZero.answers.name')}
        value={sheet.name}
        maxLength={NAME_LIMIT}
        onChange={(name) => store().updateSheet({ name })}
      />
      {Object.entries(TOPIC_GROUPS).map(([group, topics]) => (
        <div key={group} className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold uppercase text-ink-300">
            {t(`sessionZero.groups.${group}`)}
          </h3>
          {topics.map((topic) => (
            <RatingRow
              key={topic}
              id={topic}
              label={t(`sessionZero.topics.${topic}`)}
              value={rating(sheet, topic)}
            />
          ))}
        </div>
      ))}
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold uppercase text-ink-300">
          {t('sessionZero.groups.custom')}
        </h3>
        {sheet.custom.map((item) => (
          <div key={item.id} className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <RatingRow id={item.id} label={item.label} value={rating(sheet, item.id)} />
            </div>
            <IconButton
              variant="remove"
              label={t('sessionZero.answers.removeTopic', { name: item.label })}
              size="sm"
              onClick={() => store().removeCustom(item.id)}
            >
              <Trash2 size={16} aria-hidden="true" />
            </IconButton>
          </div>
        ))}
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            store().addCustom(custom.trim());
            setCustom('');
          }}
        >
          <div className="min-w-0 flex-1">
            <TextField
              label={t('sessionZero.answers.custom')}
              value={custom}
              maxLength={LABEL_LIMIT}
              onChange={setCustom}
            />
          </div>
          <Button
            type="submit"
            disabled={!custom.trim() || sheet.custom.length >= CUSTOM_LIMIT}
          >
            <Plus size={16} aria-hidden="true" /> {t('sessionZero.answers.add')}
          </Button>
        </form>
      </div>
      <TextAreaField
        label={t('sessionZero.answers.notes')}
        value={sheet.notes}
        onChange={(notes) => store().updateSheet({ notes })}
      />
      <div className="flex flex-col gap-2 border-t border-ink-700 pt-4">
        <p className="text-sm text-ink-300">{t('sessionZero.answers.shareHelp')}</p>
        <ShareButton className="self-start" entry={{ kind: 'safety', data: sheet }} />
      </div>
    </Panel>
  );
}

export function ExpectationsPanel() {
  const { t } = useT();
  const expectations = useSafetyStore((state) => state.expectations);
  const set = store().setExpectations;
  return (
    <Panel title={t('sessionZero.expectations.title')}>
      <div className="grid gap-3">
        <SelectField
          label={t('sessionZero.expectations.tone')}
          value={expectations.tone}
          onChange={(value) => set({ tone: value as typeof expectations.tone })}
        >
          {TONES.map((item) => (
            <option key={item} value={item}>
              {t(`sessionZero.tones.${item}`)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('sessionZero.expectations.death')}
          value={expectations.death}
          onChange={(value) => set({ death: value as typeof expectations.death })}
        >
          {DEATHS.map((item) => (
            <option key={item} value={item}>
              {t(`sessionZero.deaths.${item}`)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('sessionZero.expectations.pvp')}
          value={expectations.pvp}
          onChange={(value) => set({ pvp: value as typeof expectations.pvp })}
        >
          {PVP.map((item) => (
            <option key={item} value={item}>
              {t(`sessionZero.pvp.${item}`)}
            </option>
          ))}
        </SelectField>
        {PILLARS.map((pillar) => (
          <SelectField
            key={pillar}
            label={t('sessionZero.expectations.pillar', {
              pillar: t(`sessionZero.pillars.${pillar}`),
            })}
            value={String(expectations.pillars[pillar])}
            onChange={(value) =>
              set({ pillars: { ...expectations.pillars, [pillar]: Number(value) } })
            }
          >
            {[1, 2, 3, 4, 5].map((level) => (
              <option key={level} value={level}>
                {t(`sessionZero.levels.${level}`)}
              </option>
            ))}
          </SelectField>
        ))}
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className="field-label mb-1">
          {t('sessionZero.expectations.tools')}
        </legend>
        {TOOLS.map((tool) => (
          <div key={tool}>
            <CheckField
              label={t(`sessionZero.tools.${tool}.name`)}
              checked={expectations.tools.includes(tool)}
              onChange={() => store().toggleTool(tool)}
            />
            <p className="-mt-2 pb-1 pl-6 text-xs text-ink-400">
              {t(`sessionZero.tools.${tool}.description`)}
            </p>
          </div>
        ))}
      </fieldset>
      <TextAreaField
        label={t('sessionZero.expectations.houseRules')}
        value={expectations.houseRules}
        onChange={(houseRules) => set({ houseRules })}
      />
      <TextAreaField
        label={t('sessionZero.expectations.schedule')}
        value={expectations.schedule}
        onChange={(schedule) => set({ schedule })}
      />
      <TextAreaField
        label={t('sessionZero.expectations.notes')}
        value={expectations.notes}
        onChange={(notes) => set({ notes })}
      />
    </Panel>
  );
}

export function GroupPanel() {
  const { t, locale } = useT();
  const sheet = useSafetyStore((state) => state.sheet);
  const responses = useSafetyStore((state) => state.responses);
  const combined = combine([sheet, ...responses]);
  const open = combined.filter((row) => row.rating === null);
  const total = responses.length + 1;
  return (
    <Panel title={t('sessionZero.group.title')}>
      <p className="text-sm text-ink-300">{t('sessionZero.group.help')}</p>
      {responses.length === 0 ? (
        <p className="text-sm text-ink-300">{t('sessionZero.group.none')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {responses.map((response, index) => {
            const name =
              response.name.trim() || t('sessionZero.group.player', { n: index + 1 });
            return (
              <li key={response.id} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 text-ink-100">
                  {name}
                  <span className="ml-2 text-xs text-ink-400">
                    {new Date(response.receivedAt).toLocaleDateString(locale)}
                  </span>
                  {response.notes.trim() && (
                    <span className="block text-xs text-ink-300">{response.notes}</span>
                  )}
                </span>
                <IconButton
                  variant="remove"
                  label={t('sessionZero.group.remove', { name })}
                  size="sm"
                  onClick={() => store().removeResponse(response.id)}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </IconButton>
              </li>
            );
          })}
        </ul>
      )}
      {(['line', 'veil', 'discuss'] as const).map((value) => {
        const rows = combined.filter((row) => row.rating === value);
        return (
          <div key={value} className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold text-ink-100">
              {t(`sessionZero.group.${value}`, { count: rows.length })}
            </h3>
            {rows.length === 0 ? (
              <p className="text-sm text-ink-400">{t('sessionZero.summary.none')}</p>
            ) : (
              <ul className="list-disc pl-5 text-sm text-ink-200">
                {rows.map((row) => (
                  <li key={row.topic}>
                    {topicLabel(row, t)}
                    {total > 1 && (
                      <span className="ml-1 text-xs text-ink-400">
                        {t('sessionZero.group.count', {
                          count: row.counts[value],
                          total,
                        })}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      {open.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold text-ink-100">
            {t('sessionZero.group.unanswered', { count: open.length })}
          </h3>
          <p className="text-sm text-ink-300">
            {open.map((row) => topicLabel(row, t)).join(', ')}
          </p>
        </div>
      )}
    </Panel>
  );
}
