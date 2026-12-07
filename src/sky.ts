/**
 * What the sun and moon widgets share: the place they are worked out for,
 * their words, short signed lengths ("+1 min 32 s"), and the days they need
 * kept between paints (a day's sun is the same all day).
 */
import { localize, placeOf, type Location, type Localized, type RenderContext } from '@kiosko/sdk';
import { dayStart, moonDay, sunDay, type MoonDay, type SunDay } from './astro.ts';
import { cityFor } from './demo.ts';
import { L, langOf } from './i18n.ts';

export type Ctx = RenderContext<any, any>;

export const W = {
  noPlace: L('Set your place in Settings', 'Pon tu ubicación en Ajustes', 'Lege deinen Ort in den Einstellungen fest', '请在“设置”中设置你的位置', '請在「設定」中設定你的位置'),
  sun: L('Sun', 'Sol', 'Sonne', '太阳', '太陽'),
  moon: L('Moon', 'Luna', 'Mond', '月亮', '月亮'),
  rises: L('Rises', 'Sale', 'Aufgang', '升起', '升起'),
  sets: L('Sets', 'Se pone', 'Untergang', '落下', '落下'),
  sunrise: L('Sunrise', 'Salida', 'Aufgang', '日出', '日出'),
  sunset: L('Sunset', 'Puesta', 'Untergang', '日落', '日落'),
  risesIn: L('Rises in {time}', 'Sale en {time}', 'Aufgang in {time}', '{time}后日出', '{time}後日出'),
  setsIn: L('Sets in {time}', 'Se pone en {time}', 'Untergang in {time}', '{time}后日落', '{time}後日落'),
  golden: L('Golden hour {range}', 'Hora dorada {range}', 'Goldene Stunde {range}', '黄金时刻 {range}', '黃金時刻 {range}'),
  daylight: L('{length} of daylight', '{length} de luz', '{length} Tageslicht', '日照 {length}', '日照 {length}'),
  vsYesterday: L('{delta} vs yesterday', '{delta} que ayer', '{delta} zu gestern', '比昨天 {delta}', '比昨天 {delta}'),
  sinceSolstice: L('{delta} since {date}', '{delta} desde el {date}', '{delta} seit dem {date}', '自 {date} 以来 {delta}', '自 {date} 以來 {delta}'),
  polarNight: L('Polar night', 'Noche polar', 'Polarnacht', '极夜', '極夜'),
  midnightSun: L('Midnight sun', 'Sol de medianoche', 'Mitternachtssonne', '极昼', '極晝'),
  andTomorrow: L('{text} (tomorrow)', '{text} (mañana)', '{text} (morgen)', '{text}（明天）', '{text}（明天）'),
  tomorrowAt: L('{time} tomorrow', 'mañana, {time}', 'morgen {time}', '明天 {time}', '明天 {time}'),
  notToday: L('Not today', 'Hoy no', 'Heute nicht', '今天没有', '今天沒有'),
  lit: L('{pct} lit', '{pct} iluminada', '{pct} beleuchtet', '照亮 {pct}', '照亮 {pct}'),
};

/** The place the widget works for: its own (advanced options) or the user's. */
export const placeFor = (options: Record<string, unknown>, ctx: Pick<Ctx, 'location'>): Location | undefined => placeOf(options as never, ctx.location);

/** The sample place: the forecast's sample city for the language. */
export function demoPlace(locale: string): { latitude: number; longitude: number; placeName: string } {
  const c = cityFor(locale);
  return { latitude: c.latitude, longitude: c.longitude, placeName: localize(c.place, locale) };
}

const UNITS: Record<string, { s: string; min: string; h: string }> = {
  en: { s: '{n} s', min: '{n} min', h: '{n} h' },
  es: { s: '{n} s', min: '{n} min', h: '{n} h' },
  de: { s: '{n} s', min: '{n} Min.', h: '{n} Std.' },
  'zh-Hans': { s: '{n} 秒', min: '{n} 分钟', h: '{n} 小时' },
  'zh-Hant': { s: '{n} 秒', min: '{n} 分鐘', h: '{n} 小時' },
};

/**
 * A change in the length of the day, signed: `+1 min 32 s`, `−18 s`,
 * `−5 h 39 min`. Seconds while under ten minutes: near a solstice the day
 * changes by seconds. No-break spaces, so it never wraps inside.
 */
export function signedLength(ms: number, locale: string): string {
  const u = UNITS[langOf(locale)] ?? UNITS.en!;
  const f = (t: string, n: number | string) => t.replace('{n}', String(n)).replace(/ /g, ' ');
  const sign = ms < 0 ? '−' : '+';
  const s = Math.round(Math.abs(ms) / 1000);
  if (s < 60) return `${sign}${f(u.s, s)}`;
  const min = Math.floor(s / 60);
  if (min < 10) return `${sign}${f(u.min, min)}${s % 60 ? ` ${f(u.s, s % 60)}` : ''}`;
  const total = Math.round(s / 60);
  if (total < 60) return `${sign}${f(u.min, total)}`;
  const h = Math.floor(total / 60);
  return `${sign}${f(u.h, h)}${total % 60 ? ` ${f(u.min, total % 60)}` : ''}`;
}

const days = new Map<string, SunDay | MoonDay>();

/** A day's sun at a place, worked out once (a dozen days are kept). */
export function sunOn(start: number, lat: number, lon: number): SunDay {
  const key = `s|${start}|${lat}|${lon}`;
  let d = days.get(key) as SunDay | undefined;
  if (!d) {
    d = sunDay(start, lat, lon, dayStart(start + 36 * 3_600_000));
    remember(key, d);
  }
  return d;
}

/** The moon's rise and set in a stretch of time at a place, worked out once. */
export function moonOn(start: number, end: number, lat: number, lon: number): MoonDay {
  const key = `m|${start}|${end}|${lat}|${lon}`;
  let d = days.get(key) as MoonDay | undefined;
  if (!d) {
    d = moonDay(start, lat, lon, end);
    remember(key, d);
  }
  return d;
}

function remember(key: string, value: SunDay | MoonDay): void {
  days.set(key, value);
  while (days.size > 12) days.delete(days.keys().next().value!);
}

/** A short date in the screen's language (`21 Jun`, `21. Juni`, `6月21日`), the formatter kept per language. */
const dateFormats = new Map<string, Intl.DateTimeFormat>();
export function shortDate(at: number, locale: string): string {
  let f = dateFormats.get(locale);
  if (!f) dateFormats.set(locale, (f = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })));
  return f.format(at);
}

/** A share as the language writes it (`2%`, `2\u00a0%`), the formatter kept per language. */
const percents = new Map<string, Intl.NumberFormat>();
export function percent(share: number, locale: string): string {
  let f = percents.get(locale);
  if (!f) percents.set(locale, (f = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 })));
  return f.format(share);
}

/** A quiet line in the middle of the box: what is missing. */
export function drawMessage(g: Parameters<Ctx['kit']['drawTracked']>[0], ctx: Ctx, text: Localized): void {
  const { box, kit, theme } = ctx;
  const size = Math.max(10, Math.min(24, box.h / 5));
  const font = { size, family: theme.fonts.sans };
  kit.drawTracked(g, kit.truncate(g, ctx.t(text), box.w, font), box.x + box.w / 2, box.y + box.h / 2 + size * 0.35, { ...font, color: theme.colors.inkFaint, align: 'center' });
}
