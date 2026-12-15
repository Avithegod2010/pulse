import { Activity, TrendingUp } from 'lucide-react';
import type { MeterView } from '../lib/derive';
import { forecastMeter } from '../lib/forecast';
import { cx } from './ui/Ui';

/**
 * "At this trend" forecast for the selected usage meter. Daily meters project
 * the next day from a linear trend; monthly meters project month-end. Meters
 * without limits, trends or daily cycles show an honest unavailable state.
 */
export function MeterForecastCard({ meter, windowEndDate }: { meter: MeterView; windowEndDate?: string }) {
  const forecast = forecastMeter(meter, windowEndDate);
  return (
    <div className={cx('forecast-card', `tone-${forecast.tone}`, !forecast.available && 'is-unavailable')} role="group" aria-label={`Forecast for ${meter.product}`}>
      <div className="forecast-head">
        <span className="forecast-title">
          <TrendingUp size={15} aria-hidden="true" />
          Forecast
        </span>
        <span className="forecast-tag">
          <Activity size={12} aria-hidden="true" />
          Trend based
        </span>
      </div>
      <div className="forecast-headline">{forecast.headline}</div>
      <p className="forecast-detail">{forecast.detail}</p>
      <p className="forecast-basis">{forecast.basis}</p>
    </div>
  );
}
