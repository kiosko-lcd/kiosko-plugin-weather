/**
 * The weather in context: what Open-Meteo's forecast means for today. Is it
 * normal for the date (against 30 years of the place's own weather), what to
 * wear, rain in the next two hours (quarter by quarter) and the UV index.
 *
 * Pure functions: the addresses, reading the answers, the normals and the
 * advice. The source (context-source.ts) fetches and keeps; the widgets
 * (today.ts, rain.ts) paint.
 *
 * Everything is kept in metric (°C, mm, km/h) and converted only to be shown:
 * the advice's thresholds are in °C.
 */

export const FORECAST_HOST = 'api.open-meteo.com';
export const ARCHIVE_HOST = 'archive-api.open-meteo.com';
/** The years of the normals: the World Meteorological Organization's standard period. */
export const NORMALS_FROM = 1991;
export const NORMALS_TO = 2020;
/** A day's normal is taken from this many days either side of it, every year. */
const WINDOW_DAYS = 7;
const QUARTER = 15 * 60_000;
const HOUR = 3_600_000;

/** The place, rounded to a tenth of a degree (some 10 km: the models' own grid), so a small change does not fetch the normals again. */
export const roundPlace = (lat: number, lon: number) => ({ latitude: Math.round(lat * 10) / 10, longitude: Math.round(lon * 10) / 10 });

/** The forecast's address: rain by quarters for two hours, the next 24 hours and today's and tomorrow's extremes. */
export function forecastUrl(lat: number, lon: number): string {
  const q = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    minutely_15: 'precipitation,snowfall',
    // Each quarter's rain is of the 15 minutes before its time: from the one under way, two hours and a spare.
    forecast_minutely_15: '10',
    hourly: 'apparent_temperature,precipitation_probability,precipitation,uv_index,wind_gusts_10m',
    forecast_hours: '24',
    daily: 'temperature_2m_max,temperature_2m_min,uv_index_max',
    forecast_days: '2',
    timezone: 'auto',
    timeformat: 'unixtime',
  });
  return `https://${FORECAST_HOST}/v1/forecast?${q}`;
}

/** The archive's address: 30 years of daily highs and lows at the place (asked once, then kept). */
export function archiveUrl(lat: number, lon: number): string {
  const q = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    start_date: `${NORMALS_FROM}-01-01`,
    end_date: `${NORMALS_TO}-12-31`,
    daily: 'temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
  });
  return `https://${ARCHIVE_HOST}/v1/archive?${q}`;
}

/** Open-Meteo's forecast answer, as asked by `forecastUrl`. */
export interface ForecastAnswer {
  utc_offset_seconds: number;
  minutely_15?: { time: number[]; precipitation: (number | null)[]; snowfall?: (number | null)[] };
  hourly: { time: number[]; apparent_temperature: (number | null)[]; precipitation_probability: (number | null)[]; precipitation: (number | null)[]; uv_index: (number | null)[]; wind_gusts_10m: (number | null)[] };
  daily: { time: number[]; temperature_2m_max: (number | null)[]; temperature_2m_min: (number | null)[]; uv_index_max: (number | null)[] };
}

/** Open-Meteo's archive answer, as asked by `archiveUrl`. */
export interface ArchiveAnswer {
  daily: { time: string[]; temperature_2m_max: (number | null)[]; temperature_2m_min: (number | null)[] };
}

export interface Quarter {
  /** Start of the quarter of an hour, epoch ms (Open-Meteo dates each quarter by its end). */
  at: number;
  /** Rain and snow in it, mm of water. */
  mm: number;
  /** Of which snow, cm. */
  snowCm: number;
}

export interface Hour {
  /** The hour's time, epoch ms: feels like and UV are of that moment; rain, its chance and gusts of the hour before it (Open-Meteo's way). */
  at: number;
  /** Feels like, °C. */
  feels: number;
  /** Chance of rain, %. */
  pop: number;
  mm: number;
  uv: number;
  /** Gusts, km/h. */
  gust: number;
}

export interface Day {
  /** The place's date, `YYYY-MM-DD`, and its start (the place's midnight), epoch ms. */
  date: string;
  start: number;
  max: number;
  min: number;
  uvMax: number;
  /** The date's normals at the place, once the archive has been read. */
  normal?: { max: Normal; min: Normal };
}

/** A day's normal high or low: the average and the band of nine years in ten (10th to 90th percentile). */
export interface Normal {
  mean: number;
  p10: number;
  p90: number;
}

export interface ContextData {
  /** The place's name, as set. */
  place: string;
  latitude: number;
  longitude: number;
  /** How temperatures are shown (they are kept in °C). */
  units: 'metric' | 'imperial';
  quarters: Quarter[];
  hours: Hour[];
  days: Day[];
  fetched: number;
}

const num = (v: number | null | undefined, or = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : or);
/** The place's date of a day starting at `start`: from its middle, so a change of summer time between now and then (the offset is today's) can't move it to the day before. */
export const dateOf = (start: number, offset: number) => new Date(start + offset * 1000 + 12 * HOUR).toISOString().slice(0, 10);

/** The forecast answer, read. Throws on an answer without its parts. */
export function parseForecast(a: ForecastAnswer): Pick<ContextData, 'quarters' | 'hours' | 'days'> {
  if (!a?.hourly?.time || !a?.daily?.time) throw new Error('Open-Meteo answered without hours or days');
  const m = a.minutely_15;
  // A quarter's time is its end: its rain fell in the 15 minutes before.
  const quarters: Quarter[] = (m?.time ?? []).map((t, i) => ({ at: t * 1000 - QUARTER, mm: num(m!.precipitation[i]), snowCm: num(m!.snowfall?.[i]) }));
  const h = a.hourly;
  const hours: Hour[] = h.time.map((t, i) => ({ at: t * 1000, feels: num(h.apparent_temperature[i], NaN), pop: num(h.precipitation_probability[i]), mm: num(h.precipitation[i]), uv: num(h.uv_index[i]), gust: num(h.wind_gusts_10m[i]) })).filter((x) => Number.isFinite(x.feels));
  const d = a.daily;
  const days: Day[] = d.time.map((t, i) => ({ date: dateOf(t * 1000, a.utc_offset_seconds ?? 0), start: t * 1000, max: num(d.temperature_2m_max[i], NaN), min: num(d.temperature_2m_min[i], NaN), uvMax: num(d.uv_index_max[i]) })).filter((x) => Number.isFinite(x.max) && Number.isFinite(x.min));
  return { quarters, hours, days };
}

/** The normals of every day of the year, by `MM-DD`: [high mean, p10, p90, low mean, p10, p90], °C to a tenth. */
export type NormalsTable = Record<string, [number, number, number, number, number, number]>;

const percentile = (sorted: number[], p: number) => {
  if (!sorted.length) return NaN;
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (i - lo);
};
const tenth = (v: number) => Math.round(v * 10) / 10;

/**
 * The normals from 30 years of days: for each day of the year, every high
 * and low within a week of it, every year (some 450 of each), their average
 * and the band nine years in ten fall in.
 */
export function normalsOf(a: ArchiveAnswer): NormalsTable {
  const { time, temperature_2m_max: maxes, temperature_2m_min: mins } = a.daily;
  // Day of the year of each date, on a leap-year calendar so 29 February has its place.
  const doy = (iso: string) => {
    const m = Number(iso.slice(5, 7));
    const d = Number(iso.slice(8, 10));
    return Math.round((Date.UTC(2000, m - 1, d) - Date.UTC(2000, 0, 1)) / 86_400_000);
  };
  const byDay: { hi: number[]; lo: number[] }[] = Array.from({ length: 366 }, () => ({ hi: [], lo: [] }));
  time.forEach((iso, i) => {
    const hi = maxes[i];
    const lo = mins[i];
    if (typeof hi !== 'number' || typeof lo !== 'number') return;
    const k = doy(iso);
    for (let off = -WINDOW_DAYS; off <= WINDOW_DAYS; off++) {
      const b = byDay[(k + off + 366) % 366]!;
      b.hi.push(hi);
      b.lo.push(lo);
    }
  });
  const table: NormalsTable = {};
  byDay.forEach((b, k) => {
    if (b.hi.length < 30) return;
    const hi = [...b.hi].sort((x, y) => x - y);
    const lo = [...b.lo].sort((x, y) => x - y);
    const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
    const key = new Date(Date.UTC(2000, 0, 1) + k * 86_400_000).toISOString().slice(5, 10);
    table[key] = [tenth(mean(hi)), tenth(percentile(hi, 0.1)), tenth(percentile(hi, 0.9)), tenth(mean(lo)), tenth(percentile(lo, 0.1)), tenth(percentile(lo, 0.9))];
  });
  return table;
}

/** A date's normals from the table. */
export function normalOn(table: NormalsTable, date: string): Day['normal'] {
  const r = table[date.slice(5, 10)];
  if (!r) return undefined;
  return { max: { mean: r[0], p10: r[1], p90: r[2] }, min: { mean: r[3], p10: r[4], p90: r[5] } };
}

/** The day at `now`: today at the place, or the first day the forecast has. */
export function dayAt(data: Pick<ContextData, 'days'>, now: number): Day | undefined {
  return [...data.days].reverse().find((d) => d.start <= now) ?? data.days[0];
}

/** From this hour of the evening (the computer's clock), the day that matters is tomorrow. */
export const EVENING_HOUR = 20;

/** The day the card is about: today, or tomorrow in the evening when the forecast has it. */
export function dayFor(data: Pick<ContextData, 'days'>, now: number): { day: Day; tomorrow: boolean } | undefined {
  const today = dayAt(data, now);
  if (!today) return undefined;
  const next = data.days.find((d) => d.start > today.start);
  if (next && new Date(now).getHours() >= EVENING_HOUR) return { day: next, tomorrow: true };
  return { day: today, tomorrow: false };
}

export type Verdict = 'normal' | 'warmer' | 'cooler' | 'very-warm' | 'very-cold';

/**
 * Is today's high normal for the date? Out of the band nine years in ten fall
 * in: unusual. Within a degree and a half of the average: normal. Otherwise
 * warmer or cooler than usual, by so much.
 */
export function verdictOf(max: number, n: Normal): { verdict: Verdict; diff: number } {
  const diff = max - n.mean;
  if (max > n.p90) return { verdict: 'very-warm', diff };
  if (max < n.p10) return { verdict: 'very-cold', diff };
  if (Math.abs(diff) < 1.5) return { verdict: 'normal', diff };
  return { verdict: diff > 0 ? 'warmer' : 'cooler', diff };
}

export type Layer = 'winter' | 'coat' | 'jacket' | 'jumper' | 'sleeves' | 'tshirt';
export type Extra = 'layers' | 'umbrella' | 'maybe-umbrella' | 'sunscreen' | 'sunglasses' | 'windproof';

/** What the next hours ask for: one garment for the coldest of them, and what else. */
export interface Wear {
  layer: Layer;
  extras: Extra[];
  /** Feels-like range of the hours looked at, °C. */
  feelsMin: number;
  feelsMax: number;
  /** Highest chance of rain in them, %. */
  pop: number;
}

/**
 * What to wear for the next `hours` hours (twelve: the day ahead of whoever
 * looks): by how cold it will feel at its coldest, layers if the day swings
 * ten degrees or more, an umbrella from an even chance of rain (or a
 * millimetre), sun protection by the UV index, something windproof in gusts
 * of 50 km/h.
 */
export function wearFor(hours: Hour[], now: number, span = 12): Wear | undefined {
  const end = now + span * HOUR;
  // Feels like and UV at the hours from the one under way; rain, its chance and gusts of the hours that end after now.
  const next = hours.filter((h) => h.at + HOUR > now && h.at < end);
  const ending = hours.filter((h) => h.at > now && h.at - HOUR < end);
  if (!next.length) return undefined;
  const feelsMin = Math.min(...next.map((h) => h.feels));
  const feelsMax = Math.max(...next.map((h) => h.feels));
  const pop = Math.max(0, ...ending.map((h) => h.pop));
  const mm = ending.reduce((s, h) => s + h.mm, 0);
  const uv = Math.max(...next.map((h) => h.uv));
  const gust = Math.max(0, ...ending.map((h) => h.gust));
  const layer: Layer = feelsMin <= 0 ? 'winter' : feelsMin <= 7 ? 'coat' : feelsMin <= 13 ? 'jacket' : feelsMin <= 18 ? 'jumper' : feelsMin <= 23 ? 'sleeves' : 'tshirt';
  const extras: Extra[] = [];
  if (feelsMax - feelsMin >= 10) extras.push('layers');
  if (pop >= 50 || mm >= 1) extras.push('umbrella');
  else if (pop >= 30) extras.push('maybe-umbrella');
  if (uv >= 6) extras.push('sunscreen');
  else if (uv >= 3) extras.push('sunglasses');
  if (gust >= 50) extras.push('windproof');
  return { layer, extras, feelsMin, feelsMax, pop };
}

/** The UV index's band, as the WHO names them: 0–2 low, 3–5 moderate, 6–7 high, 8–10 very high, 11+ extreme. */
export type UvBand = 'low' | 'moderate' | 'high' | 'very-high' | 'extreme';
export const uvBand = (uv: number): UvBand => (uv < 2.5 ? 'low' : uv < 5.5 ? 'moderate' : uv < 7.5 ? 'high' : uv < 10.5 ? 'very-high' : 'extreme');

/**
 * The sun's strength today: now, and the most it reaches and when; until
 * when it stays at 3 or more (when protection starts to matter). Nothing
 * when it will not reach 3 today: nothing to say.
 */
export function uvToday(hours: Hour[], day: Day | undefined, now: number): { now: number; max: number; maxAt: number; until?: number } | undefined {
  const end = day ? day.start + 24 * HOUR : now + 24 * HOUR;
  const left = hours.filter((h) => h.at + HOUR > now && h.at < end);
  if (!left.length) return undefined;
  const peak = left.reduce((a, b) => (b.uv > a.uv ? b : a));
  if (peak.uv < 2.5) return undefined;
  const current = left[0]!.uv;
  const strong = left.filter((h) => h.uv >= 2.5);
  const until = strong.length ? strong[strong.length - 1]!.at + HOUR : undefined;
  return { now: current, max: peak.uv, maxAt: peak.at, ...(until !== undefined ? { until } : {}) };
}

/** Millimetres of water in a centimetre of Open-Meteo's snow (its documentation: 7 cm of snow = 10 mm of water). */
export const SNOW_MM_PER_CM = 10 / 7;

/** A quarter counts as wet from 0.1 mm (0.4 mm an hour): less is a few drops a radar would not see. */
export const WET_MM = 0.1;

export type RainKind = 'rain' | 'snow';
export type Intensity = 'light' | 'moderate' | 'heavy';

/** The next two hours of rain, in words: whether, from when and until when, how hard. */
export type RainOutlook =
  | { state: 'dry'; quarters: Quarter[] }
  | { state: 'starts'; at: number; until?: number; kind: RainKind; intensity: Intensity; quarters: Quarter[] }
  | { state: 'now'; until?: number; kind: RainKind; intensity: Intensity; quarters: Quarter[] };

/**
 * The quarters from now (the one under way first) for two hours, and what
 * they say: dry, rain from a time (and until when, if it stops within the
 * two hours), or rain now (and when it stops). How hard by the heaviest
 * quarter, in mm an hour: light under 2.5, heavy from 7.6. Snow when most of
 * it falls as snow.
 */
export function rainOutlook(quarters: Quarter[], now: number): RainOutlook | undefined {
  const next = quarters.filter((q) => q.at + QUARTER > now).slice(0, 8);
  if (next.length < 2) return undefined;
  const wet = next.map((q) => q.mm >= WET_MM);
  const first = wet.indexOf(true);
  if (first < 0) return { state: 'dry', quarters: next };
  const stop = wet.indexOf(false, first);
  const rainy = next.filter((_, i) => wet[i]);
  const peak = Math.max(...rainy.map((q) => q.mm * 4));
  const intensity: Intensity = peak < 2.5 ? 'light' : peak < 7.6 ? 'moderate' : 'heavy';
  // Snow by its water: Open-Meteo's centimetres of snow are 0.7 times the millimetres of water they make (7 cm = 10 mm).
  const snow = (rainy.reduce((s, q) => s + q.snowCm, 0) * SNOW_MM_PER_CM) / Math.max(0.01, rainy.reduce((s, q) => s + q.mm, 0));
  const kind: RainKind = snow > 0.5 ? 'snow' : 'rain';
  const until = stop >= 0 ? next[stop]!.at : undefined;
  if (first === 0) return { state: 'now', kind, intensity, quarters: next, ...(until !== undefined ? { until } : {}) };
  return { state: 'starts', at: next[first]!.at, kind, intensity, quarters: next, ...(until !== undefined ? { until } : {}) };
}

/** °C as the person reads it: °F with imperial units. */
export const tempIn = (c: number, units: ContextData['units']) => (units === 'imperial' ? c * 1.8 + 32 : c);
/** A difference of °C as the person reads it. */
export const deltaIn = (c: number, units: ContextData['units']) => (units === 'imperial' ? c * 1.8 : c);
