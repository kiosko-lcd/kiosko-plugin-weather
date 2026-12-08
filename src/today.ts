/**
 * `weather/today`: today in context. Is the high normal for the date (with
 * the band nine years in ten fall in), what to wear for the next twelve hours
 * and, when the sun is strong enough to matter, the UV index.
 */
import { defineWidget, t, type Box, type Graphics, type RenderContext } from '@kiosko/sdk';
import { dayAt, dayFor, deltaIn, normalOn, tempIn, uvBand, uvToday, verdictOf, wearFor, type ContextData, type Normal } from './context.ts';
import { demoContext } from './context-demo.ts';
import { CONTEXT, NORMALS, type NormalsData } from './context-source.ts';
import { C, EXTRA, LAYER, UV_BAND, VERDICT, WINTER_SHORT } from './context-words.ts';
import { fill, L } from './i18n.ts';
import { drawFitted } from './ink.ts';
import { percent } from './sky.ts';

type Ctx = RenderContext<any, any>;

const options = t.object({
  showWear: t.boolean({ default: true, label: L('What to wear', 'Qué ponerse', 'Was anziehen', '穿什么', '穿什麼'), help: L('For the next twelve hours, by how cold it will feel.', 'Para las próximas doce horas, según la sensación térmica.', 'Für die nächsten zwölf Stunden, nach der gefühlten Temperatur.', '根据未来十二小时的体感温度。', '依未來十二小時的體感溫度。') }),
  showUv: t.boolean({ default: true, label: L('UV index', 'Índice UV', 'UV-Index', '紫外线指数', '紫外線指數'), help: L('Only when it reaches 3 today, when protection starts to matter.', 'Solo si hoy llega a 3, cuando empieza a hacer falta protegerse.', 'Nur wenn er heute 3 erreicht, ab da braucht es Schutz.', '仅在今天达到 3 时显示，此时开始需要防护。', '僅在今天達到 3 時顯示，此時開始需要防護。') }),
});
type Opts = typeof options.default;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** A temperature as the person reads it: `14°`. */
const deg = (c: number, units: ContextData['units']) => `${Math.round(tempIn(c, units))}°`.replace('-', '\u2212');

/** The forecast with each day's normals, when the normals source has them for its place. */
export function withNormals(data: ContextData, n: NormalsData | undefined): ContextData {
  if (!n?.table || n.latitude !== data.latitude || n.longitude !== data.longitude) return data;
  const table = n.table;
  return { ...data, days: data.days.map((d) => ({ ...d, ...(normalOn(table, d.date) ? { normal: normalOn(table, d.date) } : {}) })) };
}

/** What the card says, in words, before it is laid out. */
export function todayFacts(data: ContextData, ctx: Pick<Ctx, 't' | 'now' | 'fmt' | 'locale'>, o: Pick<Opts, 'showWear' | 'showUv'>) {
  const u = data.units;
  const which = dayFor(data, ctx.now);
  const day = which?.day;
  let verdict: { text: string; short: string; tone: 'warm' | 'cold' | 'plain' | 'quiet'; usual: string } | undefined;
  if (day?.normal) {
    const n = day.normal.max;
    const v = verdictOf(day.max, n);
    verdict = {
      text: ctx.t(VERDICT[v.verdict]).replace('{n}', `${Math.round(Math.abs(deltaIn(v.diff, u)))}°`),
      short: fill(ctx.t(C.vsUsual), { delta: `${v.diff < 0 ? '\u2212' : '+'}${Math.round(Math.abs(deltaIn(v.diff, u)))}°` }),
      tone: v.verdict === 'very-warm' ? 'warm' : v.verdict === 'very-cold' ? 'cold' : v.verdict === 'normal' ? 'quiet' : 'plain',
      usual: fill(ctx.t(C.usually), { mean: deg(n.mean, u), low: deg(n.p10, u), high: deg(n.p90, u) }),
    };
  }
  const w = o.showWear ? wearFor(data.hours, ctx.now) : undefined;
  const wear = w
    ? {
        layer: ctx.t(LAYER[w.layer]),
        short: ctx.t(w.layer === 'winter' ? WINTER_SHORT : LAYER[w.layer]),
        extras: w.extras.map((e) => ctx.t(EXTRA[e])),
        why: fill(ctx.t(w.pop >= 30 ? C.whyRain : C.why), { min: deg(w.feelsMin, u), max: deg(w.feelsMax, u), pop: percent(w.pop / 100, ctx.locale) }),
      }
    : undefined;
  // The UV of the rest of today: tomorrow's is for tomorrow.
  const uv = o.showUv ? uvToday(data.hours, dayAt(data, ctx.now), ctx.now) : undefined;
  let uvText: { text: string; level: 'strong' | 'very' | 'mild' } | undefined;
  if (uv) {
    const round = (n: number) => String(Math.round(n));
    if (uv.now >= 2.5) {
      const band = ctx.t(UV_BAND[uvBand(uv.now)]);
      uvText = { text: uv.until !== undefined ? fill(ctx.t(C.uvUntil), { n: round(uv.now), band, time: ctx.fmt.time(uv.until) }) : fill(ctx.t(C.uvNow), { n: round(uv.now), band }), level: uv.now >= 7.5 ? 'very' : uv.now >= 5.5 ? 'strong' : 'mild' };
    } else {
      uvText = { text: fill(ctx.t(C.uvLater), { n: round(uv.max), time: ctx.fmt.time(uv.maxAt) }), level: 'mild' };
    }
  }
  const head = day ? fill(ctx.t(which!.tomorrow ? C.tomorrowHighLow : C.highLow), { high: deg(day.max, u), low: deg(day.min, u) }) : '';
  return { day, tomorrow: !!which?.tomorrow, head, verdict, wear, uv: uvText };
}

/** The normal band: nine years in ten between its ends, the average marked, the day's high a dot. */
function drawBand(g: Graphics, ctx: Ctx, b: Box, max: number, n: Normal, tone: string): void {
  const c = ctx.theme.colors;
  const lo = Math.min(n.p10, max) - 1.5;
  const hi = Math.max(n.p90, max) + 1.5;
  const x = (v: number) => b.x + ((v - lo) / (hi - lo)) * b.w;
  const h = clamp(b.h, 4, 12);
  const y = b.y + (b.h - h) / 2;
  const line = Math.max(1, h * 0.15);
  g.save();
  // The scale, thin; the band, outlined and lightly filled (so the dot shows on e-ink too).
  g.fillStyle = c.inkFaint;
  g.fillRect(b.x, y + h / 2 - line / 2, b.w, line);
  g.globalAlpha = 0.35;
  g.fillRect(x(n.p10), y, x(n.p90) - x(n.p10), h);
  g.globalAlpha = 1;
  g.strokeStyle = c.inkDim;
  g.lineWidth = line;
  g.strokeRect(x(n.p10) + line / 2, y + line / 2, x(n.p90) - x(n.p10) - line, h - line);
  g.fillStyle = c.inkDim;
  g.fillRect(x(n.mean) - line, y - h * 0.3, line * 2, h * 1.6);
  const dot = clamp(x(max), b.x + h, b.x + b.w - h);
  g.fillStyle = c.bg;
  g.beginPath();
  g.arc(dot, y + h / 2, h * 1.05, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = tone;
  g.beginPath();
  g.arc(dot, y + h / 2, h * 0.8, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Lines one under the other, each shrunk (then cut) to the width. */
function drawRows(g: Graphics, ctx: Ctx, x: number, y: number, w: number, rows: { text: string; size: number; color: string; bold?: boolean }[]): number {
  const { kit, theme } = ctx;
  let base = y;
  for (const r of rows) {
    const font = { size: r.size, family: r.bold ? theme.fonts.sansBold : theme.fonts.sans };
    font.size = Math.max(9, Math.min(r.size, kit.fitSize(g, r.text, w, font, Math.max(9, r.size * 0.75))));
    base += font.size;
    drawFitted(g, kit, r.text, x, base, w, { ...font, color: r.color });
    base += font.size * 0.4;
  }
  return base;
}

function render(g: Graphics, ctx: Ctx): void {
  const { box, kit, theme } = ctx;
  const c = theme.colors;
  const forecast = ctx.sources[CONTEXT] as ContextData | undefined;
  const data = forecast && withNormals(forecast, ctx.sources[NORMALS] as NormalsData | undefined);
  const o = ctx.options as Opts;
  if (!data || !data.days?.length) {
    const size = Math.max(10, Math.min(24, box.h / 5));
    const font = { size, family: theme.fonts.sans };
    kit.drawTracked(g, kit.truncate(g, ctx.t(C.noData), box.w, font), box.x + box.w / 2, box.y + box.h / 2 + size * 0.35, { ...font, color: c.inkFaint, align: 'center' });
    return;
  }
  const f = todayFacts(data, ctx, o);
  const u = data.units;
  const toneColor = f.verdict?.tone === 'warm' ? c.warn : f.verdict?.tone === 'cold' ? c.info : f.verdict?.tone === 'quiet' ? c.inkDim : c.ink;
  const high = f.day ? deg(f.day.max, u) : '—';
  const uvColor = f.uv?.level === 'very' ? c.alert : f.uv?.level === 'strong' ? c.warn : c.inkDim;
  // Small: the high, how it compares, and the garment.
  if (box.w < 200 || box.h < 110) {
    const big = { size: Math.round(clamp(box.h * 0.48, 12, 64)), family: theme.fonts.sansBold };
    big.size = Math.min(big.size, kit.fitSize(g, high, box.w * 0.45, big, 10));
    drawFitted(g, kit, high, box.x, box.y + box.h * 0.5 + big.size * 0.36, box.w, { ...big, color: toneColor });
    const x = box.x + kit.measureTracked(g, high, big) + 8;
    // The comparison as a signed difference ("+3° vs usual"), the garment in its short form.
    const rows = [
      ...(f.verdict ? [{ text: f.verdict.short, size: Math.round(clamp(box.h * 0.2, 9, 16)), color: toneColor }] : []),
      ...(f.wear ? [{ text: f.wear.short, size: Math.round(clamp(box.h * 0.2, 9, 16)), color: c.ink, bold: true }] : []),
    ];
    const h = rows.reduce((s, r) => s + r.size * 1.4, 0);
    drawRows(g, ctx, x, box.y + (box.h - h) / 2, box.x + box.w - x, rows);
    return;
  }
  const gap = Math.round(clamp(Math.min(box.w, box.h) * 0.05, 6, 24));
  const size = Math.round(clamp(Math.min(box.h * 0.075, box.w * 0.06), 10, box.w >= 500 ? 36 : 28));
  const head = (b: Box) => {
    const hf = { size: Math.round(size * 0.85), family: theme.fonts.sans, color: c.inkDim, smallCaps: true, tracking: 0.6 };
    const rf = { size: Math.round(size * 0.85), family: theme.fonts.sans, color: f.tomorrow ? c.ink : c.inkDim };
    rf.size = Math.max(9, Math.min(rf.size, kit.fitSize(g, f.head, b.w * 0.7, rf, 9)));
    const right = kit.truncate(g, f.head, b.w * 0.7, rf);
    if (right) drawFitted(g, kit, right, b.x + b.w, b.y + rf.size, b.w * 0.7, { ...rf, align: 'right' });
    const room = b.w - (right ? kit.measureTracked(g, right, rf) + hf.size : 0);
    if (room > hf.size * 3) drawFitted(g, kit, data.place, b.x, b.y + hf.size, room, hf);
    return b.y + hf.size * 1.6;
  };
  const bandH = clamp(size * 0.6, 6, 16);
  /** The comparison block's height for a big size: the number, then the band. */
  const blockH = (big: number) => big * 1.15 + (f.verdict && f.day?.normal ? bandH + gap : 0);
  /** The comparison: the high big, the verdict and the usual beside it, the band under them. */
  const normalBlock = (b: Box, big: number) => {
    const font = { size: big, family: theme.fonts.sansBold };
    drawFitted(g, kit, high, b.x, b.y + big, b.w, { ...font, color: toneColor });
    const x = b.x + kit.measureTracked(g, high, font) + gap;
    const rows = f.verdict ? [{ text: f.verdict.text, size: Math.round(clamp(big * 0.3, 10, 40)), color: toneColor, bold: true }, { text: f.verdict.usual, size: Math.round(clamp(big * 0.24, 9, 32)), color: c.inkDim }] : [];
    const rh = rows.reduce((s, r) => s + r.size * 1.4, 0);
    drawRows(g, ctx, x, b.y + Math.max(0, (big * 1.1 - rh) / 2), b.x + b.w - x, rows);
    if (f.verdict && f.day?.normal) drawBand(g, ctx, { x: b.x, y: b.y + big * 1.15 + gap * 0.5, w: b.w, h: bandH }, f.day.max, f.day.normal.max, toneColor);
  };
  const wearRows = (s: number) =>
    f.wear
      ? [
          { text: [f.wear.layer, ...f.wear.extras].join(' · '), size: Math.round(s * 1.15), color: c.ink, bold: true },
          { text: f.wear.why, size: Math.round(s * 0.85), color: c.inkDim },
        ]
      : [];
  const uvRows = (s: number) => (f.uv ? [{ text: f.uv.text, size: s, color: uvColor, bold: f.uv.level !== 'mild' }] : []);
  const heightOf = (rows: { size: number }[]) => rows.reduce((s, r) => s + r.size * 1.4, 0);
  const top = head(box);
  const room = box.y + box.h - top;
  if (box.w >= box.h * 2.2) {
    // Wide: the comparison on the left, what to wear and the UV on the right, both centred.
    const leftW = Math.round(box.w * 0.48);
    const big = Math.round(clamp(Math.min(room * 0.55, leftW * 0.2), 18, 160));
    normalBlock({ x: box.x, y: top + Math.max(0, (room - blockH(big)) / 2), w: leftW, h: blockH(big) }, big);
    const x = box.x + leftW + gap * 2;
    const s2 = Math.round(clamp(Math.min(room * 0.13, (box.x + box.w - x) * 0.04), 10, 40));
    const rows = [...wearRows(s2), ...uvRows(s2)];
    drawRows(g, ctx, x, top + Math.max(0, (room - heightOf(rows)) / 2), box.x + box.w - x, rows);
    return;
  }
  // A card: the comparison, then what to wear and the UV, as many as fit, the whole centred in the room left.
  const big = Math.round(clamp(Math.min(room * 0.3, box.w * 0.22), 18, 150));
  let rows = [...wearRows(size), ...uvRows(size)];
  while (rows.length && blockH(big) + gap + heightOf(rows) > room + 1) rows = rows.slice(0, -1);
  const total = blockH(big) + (rows.length ? gap + heightOf(rows) : 0);
  const y0 = top + Math.max(0, (room - total) / 2);
  normalBlock({ x: box.x, y: y0, w: box.w, h: blockH(big) }, big);
  drawRows(g, ctx, box.x, y0 + blockH(big) + gap, box.w, rows);
}

export const today = defineWidget({
  id: 'today',
  name: L('Today in context', 'Hoy en contexto', 'Heute im Zusammenhang', '今日参考', '今日參考'),
  description: L(
    'Is today normal for the date? The high against 30 years of the place’s weather, what to wear for the next twelve hours, and the UV index when it matters. From Open-Meteo.',
    '¿Es normal para la fecha? La máxima frente a 30 años del tiempo del lugar, qué ponerse para las próximas doce horas y el índice UV cuando importa. De Open-Meteo.',
    'Ist heute normal für das Datum? Die Höchsttemperatur im Vergleich zu 30 Jahren Wetter am Ort, was man die nächsten zwölf Stunden anzieht, und der UV-Index, wenn er zählt. Von Open-Meteo.',
    '今天正常吗？将最高气温与当地 30 年的天气相比，给出未来十二小时的穿衣建议，并在需要时显示紫外线指数。来自 Open-Meteo。',
    '今天正常嗎？將最高氣溫與當地 30 年的天氣相比，給出未來十二小時的穿衣建議，並在需要時顯示紫外線指數。來自 Open-Meteo。',
  ),
  icon: 'thermometer',
  category: 'info',
  tags: ['weather', 'normal', 'climate', 'what to wear', 'uv index', 'tiempo', 'qué ponerse'],
  size: { min: { w: 120, h: 70 }, preferred: { w: 320, h: 240 } },
  options,
  // The normals only for this widget: with the rain widget alone, the 30 years are never asked.
  sources: [CONTEXT, NORMALS],
  redraw: { everyMs: 10 * 60_000 },
  render: (g, ctx) => render(g, ctx),
  demo: ({ now, locale }) => ({ sources: { [CONTEXT]: demoContext(now, locale) } }),
});
