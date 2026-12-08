/**
 * `weather/context`: the forecast that puts today in context, from Open-Meteo
 * (no key). Every quarter of an hour, the rain of the next two hours by
 * quarters, the next 24 hours (feels like, rain, UV, gusts) and today's and
 * tomorrow's highs and lows.
 *
 * `weather/normals`: once per place, ever, 30 years of the place's daily
 * highs and lows (1991–2020, Open-Meteo's historical archive), turned into
 * each day's normals and kept in the plugin's data folder: a few kilobytes,
 * asked once because it is a big question. A source of its own, so it runs
 * only while a widget compares with the normals (Today in context), not for
 * the rain alone; the place is the one `weather/context` reads.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHttp, defineSource, HttpError, locationOptions, placeOf, PluginError, t, type HttpClient } from '@kiosko/sdk';
import { archiveUrl, forecastUrl, normalsOf, NORMALS_FROM, NORMALS_TO, parseForecast, roundPlace, type ArchiveAnswer, type ContextData, type ForecastAnswer, type NormalsTable } from './context.ts';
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
/** The normals read from the data folder, by file: not read again each time the forecast changes. */
const known = new Map<string, NormalsTable>();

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
  const kept = known.get(file) ?? readNormals(file);
  if (kept) {
    known.set(file, kept);
    return kept;
  }
  const key = `${lat}|${lon}`;
  if ((archiveRest.get(key) ?? 0) > now) return undefined;
  try {
    // A big answer (some 250 kB), asked once: not kept in the client's memory.
    const { data } = await http.get().json<ArchiveAnswer>(archiveUrl(lat, lon), { ...(signal ? { signal } : {}), noCache: true, maxBytes: 2 * 1024 * 1024 });
    const table = normalsOf(data);
    if (Object.keys(table).length < 360) throw new Error('the archive answered with too few days');
    writeNormals(file, { latitude: lat, longitude: lon, years: [NORMALS_FROM, NORMALS_TO], table });
    known.set(file, table);
    return table;
  } catch (err) {
    // Given up by Kiosko (the widget went away, the read took too long): not the archive's failure, nothing to wait for.
    if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) return undefined;
    archiveRest.set(key, err instanceof HttpError && err.retryAt ? Math.max(err.retryAt, now + 60_000) : now + ARCHIVE_RETRY_MS);
    log(`no normals yet: ${err instanceof Error ? err.message : String(err)}`);
    return undefined;
  }
}

/** Forgets the archive's rests and the normals read (tests). */
export const resetArchiveRest = () => {
  archiveRest.clear();
  known.clear();
};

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
    'Today’s highs and lows, the next 24 hours for what to wear and the UV index, and the rain of the next two hours by quarters, from Open-Meteo (no key). Its place is also the one of the normals.',
    'Las máximas y mínimas de hoy, las próximas 24 horas para saber qué ponerse y el índice UV, y la lluvia de las próximas dos horas por cuartos de hora, de Open-Meteo (sin clave). Su lugar es también el de lo normal.',
    'Die Höchst- und Tiefstwerte von heute, die nächsten 24 Stunden für die Kleidung und den UV-Index, und der Regen der nächsten zwei Stunden in Viertelstunden, von Open-Meteo (kein Schlüssel). Sein Ort gilt auch für die Normalwerte.',
    '今天的最高和最低气温、未来 24 小时的穿衣建议和紫外线指数，以及未来两小时每 15 分钟的降雨，来自 Open-Meteo（无需密钥）。常年值也使用这里的位置。',
    '今天的最高和最低氣溫、未來 24 小時的穿衣建議和紫外線指數，以及未來兩小時每 15 分鐘的降雨，來自 Open-Meteo（不需金鑰）。常年值也使用這裡的位置。',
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

export const NORMALS = 'weather/normals';

/** The normals of the place `weather/context` reads; no table while the archive hasn't answered (or rests after a failure). */
export interface NormalsData {
  latitude?: number;
  longitude?: number;
  table?: NormalsTable;
}

export const normals = defineSource({
  id: 'normals',
  name: L('Normals for the date', 'Lo normal para la fecha', 'Normalwerte für das Datum', '常年同期值', '常年同期值'),
  description: L(
    'The place’s usual highs and lows for each date, from 30 years of its weather (1991–2020, Open-Meteo’s archive), asked once per place and kept. Only while a widget compares with them (Today in context). The place is the one set in Weather in context.',
    'Las máximas y mínimas habituales del lugar para cada fecha, de 30 años de su tiempo (1991–2020, archivo de Open-Meteo), pedidos una vez por lugar y guardados. Solo mientras un widget compara con ellas (Hoy en contexto). El lugar es el de El tiempo en contexto.',
    'Die üblichen Höchst- und Tiefstwerte des Ortes für jedes Datum, aus 30 Jahren seines Wetters (1991–2020, Archiv von Open-Meteo), einmal pro Ort abgefragt und gespeichert. Nur solange ein Widget damit vergleicht (Heute im Zusammenhang). Der Ort ist der von Wetter im Zusammenhang.',
    '当地每个日期常见的最高和最低气温，取自其 30 年的天气（1991–2020，Open-Meteo 历史档案），每个地点只请求一次并保存。仅在有小组件与之比较时（今日参考）。位置与“天气参考”相同。',
    '當地每個日期常見的最高和最低氣溫，取自其 30 年的天氣（1991–2020，Open-Meteo 歷史檔案），每個地點只請求一次並保存。僅在有小工具與之比較時（今日參考）。位置與「天氣參考」相同。',
  ),
  // The place comes from the forecast's data: read again whenever it changes.
  sources: [CONTEXT],
  intervalMs: 6 * 3_600_000,
  timeoutMs: 60_000,
  async read(ctx): Promise<NormalsData> {
    const c = ctx.sources?.[CONTEXT] as ContextData | undefined;
    // No forecast yet (or a Kiosko before 0.2.17, which doesn't pass it): nothing to compare with.
    if (!c || typeof c.latitude !== 'number' || typeof c.longitude !== 'number') return {};
    const { latitude, longitude } = c;
    const table = await normalsFor(ctx.dataDir, latitude, longitude, ctx.now, ctx.signal, ctx.log);
    return { latitude, longitude, ...(table ? { table } : {}) };
  },
  // The samples of Weather in context carry their own normals.
  demo: () => ({}),
});
