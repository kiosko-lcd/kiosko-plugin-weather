// The weather in context, with Open-Meteo's real answers recorded on 7 December
// 2026 at 22:46 UTC (src/fixtures/open-meteo-*): Madrid dry on a mild night,
// Shanghai in the rain, Taipei unusually warm; and 30 years of daily highs and
// lows of Madrid and Taipei from its historical archive.
process.env.TZ = 'Europe/Madrid';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { HttpError, type HttpClient } from '@kiosko/sdk';
import { archiveUrl, dayAt, dayFor, forecastUrl, normalOn, normalsOf, parseForecast, rainOutlook, roundPlace, uvBand, uvToday, verdictOf, wearFor, type ArchiveAnswer, type ContextData, type ForecastAnswer, type Hour, type Quarter } from './context.ts';
import { ARCHIVE_RETRY_MS, CONTEXT, context, http, normals, resetArchiveRest, type NormalsData } from './context-source.ts';
import { withNormals } from './today.ts';

const fx = (n: string) => new URL(`fixtures/${n}`, import.meta.url);
const forecast = (city: string): ForecastAnswer => JSON.parse(readFileSync(fx(`open-meteo-forecast-${city}-2026-12-07.json`), 'utf8'));
const archive = (city: string): ArchiveAnswer => JSON.parse(gunzipSync(readFileSync(fx(`open-meteo-archive-${city}-1991-2020.json.gz`))).toString());
/** When the answers were recorded: five minutes into the quarter under way. */
const recorded = Date.parse('2026-12-07T22:50:00Z');
const HOUR = 3_600_000;
const Q = 15 * 60_000;

test('the addresses ask Open-Meteo for what is used and nothing about the person', () => {
  const f = new URL(forecastUrl(40.4, -3.7));
  assert.equal(f.host, 'api.open-meteo.com');
  assert.equal(f.searchParams.get('minutely_15'), 'precipitation,snowfall');
  assert.equal(f.searchParams.get('forecast_hours'), '24');
  // From the quarter under way (dated by its end), two hours and a spare; none of the past.
  assert.deepEqual([f.searchParams.get('forecast_minutely_15'), f.searchParams.get('past_minutely_15')], ['10', null]);
  assert.equal(f.searchParams.get('latitude'), '40.4');
  const a = new URL(archiveUrl(40.4, -3.7));
  assert.equal(a.host, 'archive-api.open-meteo.com');
  assert.equal(a.searchParams.get('start_date'), '1991-01-01');
  assert.equal(a.searchParams.get('end_date'), '2020-12-31');
  // A tenth of a degree: a few hundred metres do not ask the archive again.
  assert.deepEqual(roundPlace(40.4168, -3.7038), { latitude: 40.4, longitude: -3.7 });
});

test('the forecast read: quarters, hours and the place’s own days', () => {
  const m = parseForecast(forecast('madrid'));
  assert.equal(m.quarters.length, 10);
  assert.equal(m.hours.length, 24);
  assert.deepEqual(m.days.map((d) => [d.date, d.max, d.min]), [['2026-12-07', 14, 4.8], ['2026-12-08', 11.8, 0.7]]);
  // Shanghai is eight hours ahead: its today is already the 8th.
  assert.deepEqual(parseForecast(forecast('shanghai')).days.map((d) => d.date), ['2026-12-08', '2026-12-09']);
  assert.throws(() => parseForecast({} as ForecastAnswer), /without hours or days/);
  // A quarter's rain is of the 15 minutes before its time: the one dated 23:00 UTC fell from 22:45.
  const sh = forecast('shanghai');
  assert.equal(parseForecast(sh).quarters[2]!.at, sh.minutely_15!.time[2]! * 1000 - Q);
  assert.equal(parseForecast(sh).quarters[2]!.at, Date.parse('2026-12-07T22:45:00Z'));
});

test('the night summer time starts: tomorrow is still tomorrow (the offset Open-Meteo gives is today’s)', () => {
  // Madrid, 29 March 2026 at 01:00 (still +01:00): today began at 23:00 UTC on the 28th, tomorrow at 22:00 UTC on the 29th (+02:00).
  const at = (iso: string) => Date.parse(iso) / 1000;
  const answer = { ...forecast('madrid'), utc_offset_seconds: 3600, daily: { time: [at('2026-03-28T23:00:00Z'), at('2026-03-29T22:00:00Z')], temperature_2m_max: [18, 19], temperature_2m_min: [7, 8], uv_index_max: [5, 5] } };
  assert.deepEqual(parseForecast(answer).days.map((d) => d.date), ['2026-03-29', '2026-03-30']);
  // And the night it ends, and far from home.
  assert.deepEqual(parseForecast({ ...answer, utc_offset_seconds: 7200, daily: { ...answer.daily, time: [at('2026-10-24T22:00:00Z'), at('2026-10-25T23:00:00Z')] } }).days.map((d) => d.date), ['2026-10-25', '2026-10-26']);
});

test('the normals: 30 years of each day, a week either side, average and nine years in ten', () => {
  const madrid = normalsOf(archive('madrid'));
  assert.equal(Object.keys(madrid).length, 366);
  assert.deepEqual(madrid['12-07'], [10.5, 7.6, 13.7, 2.3, -1.5, 6.2]);
  assert.deepEqual(madrid['07-15'], [32.6, 27.8, 36.4, 18.5, 14.8, 21.6]);
  assert.ok(madrid['02-29'], '29 February has its normal');
  const taipei = normalsOf(archive('taipei'));
  assert.deepEqual(normalOn(taipei, '2026-12-08'), { max: { mean: 20.2, p10: 16.2, p90: 24.3 }, min: { mean: 16.1, p10: 12.9, p90: 18.9 } });
});

test('is it normal? Out of nine years in ten: unusual; within a degree and a half: normal', () => {
  const n = { mean: 10.5, p10: 7.6, p90: 13.7 };
  // Madrid's 14 °C on 7 December: warmer than nine years in ten.
  assert.equal(verdictOf(14, n).verdict, 'very-warm');
  assert.equal(verdictOf(7, n).verdict, 'very-cold');
  assert.equal(verdictOf(11.4, n).verdict, 'normal');
  assert.deepEqual(verdictOf(12.5, n), { verdict: 'warmer', diff: 2 });
  assert.equal(verdictOf(8.5, n).verdict, 'cooler');
});

test('what to wear: by how cold the next twelve hours feel, and what else they ask for', () => {
  const at = (city: string) => wearFor(parseForecast(forecast(city)).hours, recorded)!;
  // Madrid's night feels down to minus 2 °C: the warmest.
  assert.deepEqual(at('madrid'), { layer: 'winter', extras: [], feelsMin: -2.1, feelsMax: 3.1, pop: 0 });
  // Shanghai in the rain at 7–9 °C.
  assert.deepEqual(at('shanghai').layer, 'coat');
  assert.deepEqual(at('shanghai').extras, ['umbrella']);
  // Taipei's warm morning, showers and UV 5.
  assert.deepEqual(at('taipei').layer, 'tshirt');
  assert.deepEqual(at('taipei').extras, ['umbrella', 'sunglasses']);
  // A day that swings ten degrees, gusts of 60 km/h, strong sun.
  const hours: Hour[] = Array.from({ length: 12 }, (_, i) => ({ at: recorded + i * HOUR, feels: 12 + i, pop: 0, mm: 0, uv: 7, gust: i === 5 ? 60 : 10 }));
  assert.deepEqual(wearFor(hours, recorded)!.extras, ['layers', 'sunscreen', 'windproof']);
  assert.equal(wearFor([], recorded), undefined);
  // Rain, its chance and gusts are of the hour before each time: the hour that ended at 22:00 is over at 22:50 and doesn't count;
  // the one ending twelve and a bit hours on still starts within them, and counts.
  const flat = (o: Partial<Hour>[]) => o.map((x, i) => ({ at: Date.parse('2026-12-07T22:00:00Z') + i * HOUR, feels: 15, pop: 0, mm: 0, uv: 0, gust: 0, ...x }));
  assert.deepEqual(wearFor(flat([{ pop: 90, mm: 3, gust: 70 }, {}]), recorded)!.extras, []);
  assert.deepEqual(wearFor(flat([{}, { pop: 60 }]), recorded)!.extras, ['umbrella']);
  const last = flat(Array.from({ length: 14 }, (_, i) => (i === 13 ? { mm: 2 } : {})));
  assert.deepEqual(wearFor(last, recorded)!.extras, ['umbrella']);
});

test('the UV: nothing to say under 3 or at night; how strong, its peak and until when', () => {
  const m = parseForecast(forecast('madrid'));
  assert.equal(uvToday(m.hours, dayAt(m, recorded), recorded), undefined);
  const t = parseForecast(forecast('taipei'));
  // Taipei, 6:50 in the morning: up to 5 at noon, 3 or more until 14:00 (its time).
  assert.deepEqual(uvToday(t.hours, dayAt(t, recorded), recorded), { now: 0, max: 4.8, maxAt: Date.parse('2026-12-08T12:00:00+08:00'), until: Date.parse('2026-12-08T14:00:00+08:00') });
  assert.deepEqual([1, 3, 6, 9, 12].map(uvBand), ['low', 'moderate', 'high', 'very-high', 'extreme']);
});

test('rain in the next two hours: dry, now and until when, from when, how hard, snow', () => {
  assert.equal(rainOutlook(parseForecast(forecast('madrid')).quarters, recorded)!.state, 'dry');
  // Shanghai: raining now, easing, dry from 01:00 (Madrid time): the quarter dated 00:15 UTC is the 15 minutes before it, and dry.
  const s = rainOutlook(parseForecast(forecast('shanghai')).quarters, recorded)!;
  assert.equal(s.state, 'now');
  assert.ok(s.state === 'now' && s.until === Date.parse('2026-12-08T01:00:00+01:00') && s.intensity === 'moderate' && s.kind === 'rain');
  assert.equal(s.quarters.length, 8);
  const q0 = Date.parse('2026-12-07T22:45:00Z');
  const qs = (mm: number[], snow: number[] = []): Quarter[] => mm.map((x, i) => ({ at: q0 + i * Q, mm: x, snowCm: snow[i] ?? 0 }));
  const later = rainOutlook(qs([0, 0, 0, 0.6, 2.5, 0.2, 0, 0, 0]), recorded)!;
  assert.deepEqual({ ...later, quarters: undefined }, { state: 'starts', at: q0 + 3 * Q, until: q0 + 6 * Q, kind: 'rain', intensity: 'heavy', quarters: undefined });
  // Snow as Open-Meteo gives it: centimetres that are 0.7 times the millimetres of water (7 cm = 10 mm).
  const all = rainOutlook(qs([0.2, 0.2, 0.3, 0.3, 0.3, 0.2, 0.2, 0.2, 0.2], [0.14, 0.14, 0.21, 0.21, 0.21, 0.14, 0.14, 0.14, 0.14]), recorded)!;
  assert.ok(all.state === 'now' && all.until === undefined && all.kind === 'snow' && all.intensity === 'light');
  // Sleet, mostly rain: rain.
  assert.equal((rainOutlook(qs([0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4], [0.07, 0.07, 0.07, 0.07, 0.07, 0.07, 0.07, 0.07, 0.07]), recorded) as { kind: string }).kind, 'rain');
  // Juneau on 8 December 2026 at 03:11 UTC, snowing (1 mm of water a quarter, 0.67 cm of snow): snow, as it was.
  const juneau = JSON.parse(readFileSync(fx('open-meteo-forecast-juneau-2026-12-08.json'), 'utf8')) as ForecastAnswer;
  const j = rainOutlook(parseForecast(juneau).quarters, Date.parse('2026-12-08T03:11:00Z'))!;
  assert.ok(j.state === 'now' && j.kind === 'snow' && j.intensity === 'moderate', JSON.stringify({ ...j, quarters: undefined }));
  // A trace (under 0.1 mm) is not rain.
  assert.equal(rainOutlook(qs([0.05, 0.05, 0, 0, 0, 0, 0, 0, 0]), recorded)!.state, 'dry');
  assert.equal(rainOutlook([], recorded), undefined);
});

test('in the evening the day that matters is tomorrow', () => {
  const m = parseForecast(forecast('madrid'));
  assert.equal(dayFor(m, Date.parse('2026-12-07T15:00:00+01:00'))!.day.date, '2026-12-07');
  const evening = dayFor(m, Date.parse('2026-12-07T21:00:00+01:00'))!;
  assert.deepEqual([evening.day.date, evening.tomorrow], ['2026-12-08', true]);
});

/** A fake Open-Meteo: answers the recorded forecast and archive, counts what it was asked, fails when told. */
function fakeHttp(o: { archive?: 'ok' | 'fail' | 'rate' | 'abort' } = {}) {
  const asked: string[] = [];
  const client: HttpClient = {
    async json<T>(url: string) {
      asked.push(new URL(url).host);
      if (url.includes('archive-api')) {
        if (o.archive === 'fail') throw new HttpError('HTTP 500', { status: 500, url });
        if (o.archive === 'abort') throw new DOMException('This operation was aborted', 'AbortError');
        if (o.archive === 'rate') throw new HttpError('HTTP 429', { status: 429, url, retryAt: recorded + 2 * HOUR });
        return { data: archive('madrid') as T, status: 200, fresh: true, headers: new Headers() };
      }
      return { data: forecast('madrid') as T, status: 200, fresh: true, headers: new Headers() };
    },
    async text() {
      throw new Error('not used');
    },
    resting: () => undefined,
  };
  return { client, asked };
}

function sourceCtx(dataDir: string, now = recorded) {
  return {
    options: { units: 'metric', latitude: 0, longitude: 0, placeName: '' },
    location: { latitude: 40.4168, longitude: -3.7038, name: 'Madrid' },
    dataDir,
    cacheDir: dataDir,
    now,
    signal: new AbortController().signal,
    log: () => {},
    intervalMs: 15 * 60_000,
    timeoutMs: 30_000,
    locale: 'en',
  } as never;
}

/** The normals source's context: no options of its own, the forecast's data from its dependency. */
function normalsCtx(dataDir: string, c: ContextData | undefined, now = recorded) {
  return { ...(sourceCtx(dataDir, now) as object), options: {}, sources: { [CONTEXT]: c } } as never;
}

test('the sources: the forecast never asks the archive; the normals ask it once per place, keep it, and give each day its normal', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'weather-context-'));
  try {
    resetArchiveRest();
    const f = fakeHttp();
    http.set(f.client);
    const a = (await context.read!(sourceCtx(dir))) as ContextData;
    // The rain alone (no Today in context on any screen) asks only the forecast.
    assert.deepEqual(f.asked, ['api.open-meteo.com']);
    assert.equal(a.place, 'Madrid');
    assert.deepEqual([a.latitude, a.longitude], [40.4, -3.7]);
    assert.equal(a.days[0]!.normal, undefined);
    // Nothing to compare with before the forecast: nothing asked.
    assert.deepEqual(await normals.read!(normalsCtx(dir, undefined)), {});
    const n = (await normals.read!(normalsCtx(dir, a))) as NormalsData;
    assert.deepEqual(f.asked, ['api.open-meteo.com', 'archive-api.open-meteo.com']);
    assert.deepEqual([n.latitude, n.longitude], [40.4, -3.7]);
    const days = withNormals(a, n).days;
    assert.deepEqual(days[0]!.normal!.max, { mean: 10.5, p10: 7.6, p90: 13.7 });
    assert.ok(days[1]!.normal);
    // Another place's normals are not this one's.
    assert.equal(withNormals({ ...a, latitude: 41.4 }, n).days[0]!.normal, undefined);
    // Again, and after a restart (a new client, nothing in memory): the normals from the data folder.
    await normals.read!(normalsCtx(dir, a, recorded + 15 * 60_000));
    resetArchiveRest();
    const b = fakeHttp();
    http.set(b.client);
    const again = (await normals.read!(normalsCtx(dir, a, recorded + 30 * 60_000))) as NormalsData;
    assert.deepEqual(b.asked, []);
    assert.deepEqual(withNormals(a, again).days[0]!.normal, days[0]!.normal);
    const kept = JSON.parse(readFileSync(join(dir, 'normals-40.4_-3.7.json'), 'utf8'));
    assert.deepEqual(kept.years, [1991, 2020]);
    assert.ok(JSON.stringify(kept).length < 30_000, 'a few kilobytes');
  } finally {
    http.set(undefined);
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the normals: without the archive the card works, and it is not asked again for hours (or as long as it says); a read given up is no failure', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'weather-context-'));
  try {
    resetArchiveRest();
    const f = fakeHttp({ archive: 'fail' });
    http.set(f.client);
    const a = (await context.read!(sourceCtx(dir))) as ContextData;
    assert.equal(a.quarters.length, 10);
    assert.deepEqual(await normals.read!(normalsCtx(dir, a)), { latitude: 40.4, longitude: -3.7 });
    await normals.read!(normalsCtx(dir, a, recorded + ARCHIVE_RETRY_MS - 60_000));
    assert.deepEqual(f.asked.filter((h) => h.startsWith('archive')).length, 1);
    await normals.read!(normalsCtx(dir, a, recorded + ARCHIVE_RETRY_MS + 60_000));
    assert.deepEqual(f.asked.filter((h) => h.startsWith('archive')).length, 2);
    // Rate-limited: back when it says.
    resetArchiveRest();
    const r = fakeHttp({ archive: 'rate' });
    http.set(r.client);
    await normals.read!(normalsCtx(dir, a));
    await normals.read!(normalsCtx(dir, a, recorded + HOUR));
    assert.equal(r.asked.filter((h) => h.startsWith('archive')).length, 1);
    await normals.read!(normalsCtx(dir, a, recorded + 2 * HOUR + 60_000));
    assert.equal(r.asked.filter((h) => h.startsWith('archive')).length, 2);
    // Given up by Kiosko (the widget went away, too slow): asked again at the next read, not six hours later.
    resetArchiveRest();
    const g = fakeHttp({ archive: 'abort' });
    http.set(g.client);
    await normals.read!(normalsCtx(dir, a));
    await normals.read!(normalsCtx(dir, a, recorded + 60_000));
    assert.equal(g.asked.filter((h) => h.startsWith('archive')).length, 2);
  } finally {
    http.set(undefined);
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the source without a place says where to set it', async () => {
  const ctx = { ...(sourceCtx('/nonexistent') as object), location: undefined } as never;
  await assert.rejects(() => context.read!(ctx), /No place|ubicación/);
});
