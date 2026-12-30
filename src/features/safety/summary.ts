import {
  type CombinedTopic,
  type Expectations,
  PILLARS,
  type Rating,
  type ResponseSheet,
} from './model';

type Translate = (key: string, values?: Record<string, string | number>) => string;

export function topicLabel(
  row: Pick<CombinedTopic, 'topic' | 'label'>,
  t: Translate,
): string {
  return row.label ?? t(`sessionZero.topics.${row.topic}`);
}

export function summaryText(
  expectations: Expectations,
  combined: CombinedTopic[],
  t: Translate,
  responses: ResponseSheet[] = [],
): string {
  const list = (rating: Rating | null) =>
    combined
      .filter((row) => row.rating === rating)
      .map((row) => topicLabel(row, t))
      .join(', ') || t('sessionZero.summary.none');
  const optional = (key: string, value: string) =>
    value.trim() ? [`${t(`sessionZero.summary.${key}`)}: ${value.trim()}`] : [];
  return [
    t('sessionZero.title'),
    `${t('sessionZero.expectations.tone')}: ${t(`sessionZero.tones.${expectations.tone}`)}`,
    `${t('sessionZero.expectations.death')}: ${t(`sessionZero.deaths.${expectations.death}`)}`,
    `${t('sessionZero.expectations.pvp')}: ${t(`sessionZero.pvp.${expectations.pvp}`)}`,
    `${t('sessionZero.expectations.pillars')}: ${PILLARS.map(
      (pillar) =>
        `${t(`sessionZero.pillars.${pillar}`)} ${expectations.pillars[pillar]}/5`,
    ).join(', ')}`,
    `${t('sessionZero.summary.tools')}: ${
      expectations.tools.map((tool) => t(`sessionZero.tools.${tool}.name`)).join(', ') ||
      t('sessionZero.summary.none')
    }`,
    `${t('sessionZero.ratings.line')}: ${list('line')}`,
    `${t('sessionZero.ratings.veil')}: ${list('veil')}`,
    `${t('sessionZero.ratings.discuss')}: ${list('discuss')}`,
    ...(combined.some((row) => row.rating === null)
      ? [`${t('sessionZero.unanswered')}: ${list(null)}`]
      : []),
    ...optional('houseRules', expectations.houseRules),
    ...optional('schedule', expectations.schedule),
    ...optional('notes', expectations.notes),
    ...responses.flatMap((response, index) =>
      response.notes.trim()
        ? [
            `${t('sessionZero.summary.playerNotes', {
              name:
                response.name.trim() || t('sessionZero.group.player', { n: index + 1 }),
            })}: ${response.notes.trim()}`,
          ]
        : [],
    ),
  ].join('\n');
}
