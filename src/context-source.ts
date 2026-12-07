/**
 * `weather/context`: the forecast that puts today in context, from Open-Meteo
 * (no key). Every quarter of an hour, the rain of the next two hours by
 * quarters, the next 24 hours (feels like, rain, UV, gusts) and today's and
 * tomorrow's highs and lows; once per place, ever, 30 years of the place's
 * daily highs and lows (1991–2020, Open-Meteo's historical archive), turned
 * into each day's normals and kept in the plugin's data folder: a few
 * kilobytes, asked once because it is a big question.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHttp, defineSource, HttpError, locationOptions, placeOf, PluginError, t, type HttpClient } from '@kiosko/sdk';
import { archiveUrl, forecastUrl, normalOn, normalsOf, NORMALS_FROM, NORMALS_TO, parseForecast, roundPlace, type ArchiveAnswer, type ContextData, type ForecastAnswer, type NormalsTable } from './context.ts';
import { demoContext } from './context-demo.ts';
import { L } from './i18n.ts';
import { AGENT } from './version.ts';

export const CONTEXT = 'weather/context';

/** After the archive fails (or rate-limits), before it is asked again. */
export const ARCHIVE_RETRY_MS = 6 * 3_600_000;

let shared: HttpClient | undefined;
/** One polite client for the plugin (tests replace it). */
export const http = { get: (): HttpClient => (shared ??= createHttp({ agent: AGENT })), set: (h: HttpClient | undefined) => void (shared = h) };

/** When the archive may be asked again, by place: after a failure, not before a while. */
const archiveRest = new Map<string, number>();

interface KeptNormals {
  latitude: number;
  longitude: number;
  years: [number, number];
  table: NormalsTable;
}

const normalsFile = (dir: string, lat: number, lon: number) => join(dir, `normals-${lat.toFixed(1)}_${lon.toFixed(1)}.json`);

function readNormals(file: string): NormalsTable | undefined {
  try {
    const k = JSON.parse(readFileSync(file, 'utf8')) as KeptNormals;
    return k.years?.[0] === NORMALS_FROM && k.years?.[1] === NORMALS_TO && k.table && Object.keys(k.table).length >= 360 ? k.table : undefined;
  } catch {
    return undefined;
  }
}

function writeNormals(file: string, k: KeptNormals): void {
  mkdirSync(join(file, '..'), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(k));
  renameSync(tmp, file);
}

/**
 * The place's normals: from the data folder, or asked once to the archive.
 * Without them (the archive failed, or is resting) the rest still works.
 */
export async function normalsFor(dir: string, lat: number, lon: number, now: number, signal: AbortSignal | undefined, log: (m: string) => void): Promise<NormalsTable | undefined> {
  const file = normalsFile(dir, lat, lon);
  const kept = readNormals(file);
  if (kept) return kept;
  const key = `${lat}|${lon}`;
  if ((archiveRest.get(key) ?? 0) > now) return undefined;
  try {
    // A big answer (some 250 kB), asked once: not kept in the client's memory.
    const { data } = await http.get().json<ArchiveAnswer>(archiveUrl(lat, lon), { ...(signal ? { signal } : {}), noCache: true, maxBytes: 2 * 1024 * 1024 });
    const table = normalsOf(data);
    if (Object.keys(table).length < 360) throw new Error('the archive answered with too few days');
    writeNormals(file, { latitude: lat, longitude: lon, years: [NORMALS_FROM, NORMALS_TO], table });
    return table;
  } catch (err) {
    archiveRest.set(key, err instanceof HttpError && err.retryAt ? Math.max(err.retryAt, now + 60_000) : now + ARCHIVE_RETRY_MS);
    log(`no normals yet: ${err instanceof Error ? err.message : String(err)}`);
    return undefined;
  }
}

/** Forgets the archive's rests (tests). */
export const resetArchiveRest = () => archiveRest.clear();

export const NO_PLACE = L(
  'No place: set your location in Settings, or latitude and longitude in this source',
  'Sin ubicación: pon tu ubicación en Ajustes, o latitud y longitud en esta fuente',
  'Kein Ort: Lege deinen Standort in den Einstellungen fest oder Breiten- und Längengrad in dieser Datenquelle',
  '没有位置：请在“设置”中设置你的位置，或在此数据源中填写纬度和经度',
  '沒有位置：請在「設定」中設定你的位置，或在此資料來源中填入緯度和經度',
);

export const context = defineSource({
  id: 'context',
  name: L('Weather in context', 'El tiempo en contexto', 'Wetter im Zusammenhang', '天气参考', '天氣參考'),
  description: L(
    'Today against the normal for the date (30 years of the place’s weather, asked once), the next 24 hours for what to wear and the UV index, and the rain of the next two hours by quarters, from Open-Meteo (no key).',
    'Hoy frente a lo normal para la fecha (30 años del tiempo del lugar, pedidos una sola vez), las próximas 24 horas para saber qué ponerse y el índice UV, y la lluvia de las próximas dos horas por cuartos de hora, de Open-Meteo (sin clave).',
    'Heute im Vergleich zum Üblichen für das Datum (30 Jahre Wetter des Ortes, einmal abgefragt), die nächsten 24 Stunden für die Kleidung und den UV-Index, und der Regen der nächsten zwei Stunden in Viertelstunden, von Open-Meteo (kein Schlüssel).',
    '今天与常年同期相比（该地 30 年的天气，只请求一次）、未来 24 小时的穿衣建议和紫外线指数，以及未来两小时每 15 分钟的降雨，来自 Open-Meteo（无需密钥）。',
    '今天與常年同期相比（該地 30 年的天氣，只請求一次）、未來 24 小時的穿衣建議和紫外線指數，以及未來兩小時每 15 分鐘的降雨，來自 Open-Meteo（不需金鑰）。',
  ),
  options: t.object({
    units: t.enum(['metric', 'imperial'] as const, {
      label: L('Units', 'Unidades', 'Einheiten', '单位', '單位'),
      labels: { metric: L('Metric (°C)', 'Métricas (°C)', 'Metrisch (°C)', '公制（°C）', '公制（°C）'), imperial: L('Imperial (°F)', 'Imperiales (°F)', 'Imperial (°F)', '英制（°F）', '英制（°F）') },
    }),
    ...locationOptions(),
  }),
  intervalMs: 15 * 60_000,
  // Open-Meteo's quarters change every 15 minutes; more often asks for nothing new.
  minIntervalMs: 5 * 60_000,
  timeoutMs: 30_000,
  async read(ctx): Promise<ContextData> {
    const o = ctx.options;
    const place = placeOf(o, ctx.location);
    if (!place) throw new PluginError(NO_PLACE);
    const { latitude, longitude } = roundPlace(place.latitude, place.longitude);
    const signal = ctx.signal;
    const { data: answer } = await http.get().json<ForecastAnswer>(forecastUrl(latitude, longitude), { signal, maxBytes: 256 * 1024 });
    const parsed = parseForecast(answer);
    const table = await normalsFor(ctx.dataDir, latitude, longitude, ctx.now, signal, ctx.log);
    if (table) for (const d of parsed.days) {
      const normal = normalOn(table, d.date);
      if (normal) d.normal = normal;
    }
    return {
      place: place.name?.trim() || `${latitude.toFixed(1)}, ${longitude.toFixed(1)}`,
      latitude,
      longitude,
      units: o.units,
      ...parsed,
      fetched: ctx.now,
    };
  },
  demo: ({ now, locale }) => demoContext(now, locale),
});
