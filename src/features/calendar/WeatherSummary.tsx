import { useT } from '@/i18n/useT';
import type { WeatherDay } from './model';
import { formatTemperature, temperatureTier } from './world';

export function WeatherSummary({ weather }: { weather: WeatherDay }) {
  const { t, locale } = useT();
  const tier = temperatureTier(weather.temperature);
  const snow = weather.temperature <= 0;
  const effects = [
    tier === 'extremeCold' || tier === 'extremeHeat'
      ? t(`calendar.weather.effects.${tier}`)
      : null,
    weather.wind === 'strong' ? t('calendar.weather.effects.strongWind') : null,
    weather.precipitation === 'heavy'
      ? t(
          snow
            ? 'calendar.weather.effects.heavySnow'
            : 'calendar.weather.effects.heavyRain',
        )
      : null,
  ].filter((effect): effect is string => effect !== null);
  return (
    <div className="flex flex-col gap-2 text-sm">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
        <dt className="text-ink-400">{t('calendar.weather.temperature')}</dt>
        <dd className="text-ink-100">
          {t('calendar.weather.temperatureValue', {
            value: formatTemperature(weather.temperature, locale),
            tier: t(`calendar.weather.tiers.${tier}`),
          })}
        </dd>
        <dt className="text-ink-400">{t('calendar.weather.wind')}</dt>
        <dd className="text-ink-100">{t(`calendar.weather.winds.${weather.wind}`)}</dd>
        <dt className="text-ink-400">{t('calendar.weather.precipitation')}</dt>
        <dd className="text-ink-100">
          {weather.precipitation === 'none'
            ? t('calendar.weather.precipitations.none')
            : t(
                `calendar.weather.precipitations.${weather.precipitation}${snow ? 'Snow' : 'Rain'}`,
              )}
        </dd>
      </dl>
      {effects.length > 0 && (
        <ul className="list-disc pl-5 text-ink-200">
          {effects.map((effect) => (
            <li key={effect}>{effect}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
