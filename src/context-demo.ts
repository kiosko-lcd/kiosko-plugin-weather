/**
 * A believable weather in context for the gallery and the editor: the
 * forecast's sample city on a mild autumn day, a few degrees above normal, a
 * shower due in half an hour and some sun at midday. Derived from `now` only.
 */
import { localize } from '@kiosko/sdk';
import type { ContextData, Day, Hour, Quarter } from './context.ts';
import { cityFor } from './demo.ts';

const HOUR = 3_600_000;
const QUARTER = 15 * 60_000;

export function demoContext(now: number, locale = 'en', o: { rainIn?: number; dry?: boolean } = {}): ContextData {
  const city = cityFor(locale);
  const warmer = city.warmer;
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const start = midnight.getTime();
  const hour0 = Math.floor(now / HOUR) * HOUR;
  const feelsAt = (t: number) => {
    const h = new Date(t).getHours() + new Date(t).getMinutes() / 60;
    return 9 + warmer + 6 * Math.cos(((h - 15) / 24) * 2 * Math.PI);
  };
  const hours: Hour[] = Array.from({ length: 24 }, (_, i) => {
    const at = hour0 + i * HOUR;
    const h = new Date(at).getHours();
    const sun = Math.max(0, Math.cos(((h - 13.5) / 12) * Math.PI));
    return { at, feels: Math.round(feelsAt(at) * 10) / 10, pop: i >= 1 && i <= 2 ? 65 : 10, mm: i === 1 ? 1.2 : 0, uv: Math.round(sun * 5.4 * 10) / 10, gust: 22 };
  });
  // A shower from half an hour from now (or `rainIn` quarters), three quarters of an hour long.
  const q0 = Math.floor(now / QUARTER) * QUARTER;
  const rainIn = o.rainIn ?? 2;
  const quarters: Quarter[] = Array.from({ length: 10 }, (_, i) => {
    const k = i - 1 - rainIn;
    const mm = o.dry || k < 0 || k > 2 ? 0 : [0.3, 0.9, 0.4][k]!;
    return { at: q0 + (i - 1) * QUARTER, mm, snowCm: 0 };
  });
  const days: Day[] = [0, 1].map((d) => {
    const s = new Date(start);
    s.setDate(s.getDate() + d);
    const iso = `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, '0')}-${String(s.getDate()).padStart(2, '0')}`;
    const normal = { max: { mean: 13.6 + warmer - d * 0.2, p10: 10.2 + warmer, p90: 17.6 + warmer }, min: { mean: 4.1 + warmer, p10: 0.6 + warmer, p90: 7.9 + warmer } };
    return { date: iso, start: s.getTime(), max: 17 + warmer - d * 2, min: 6 + warmer - d, uvMax: 5.4, normal };
  });
  return {
    place: localize(city.place, locale),
    latitude: city.latitude,
    longitude: city.longitude,
    units: 'metric',
    quarters,
    hours,
    days,
    fetched: now - 4 * 60_000,
  };
}
