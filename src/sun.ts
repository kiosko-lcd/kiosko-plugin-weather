/**
 * `weather/sun`: the sun's day at your place. The arc of its height from
 * midnight to midnight, the golden hours on it in amber and where the sun
 * is now; sunrise and sunset big; how long until the next one; and how long
 * the day is, against yesterday and against the last solstice. Worked out
 * here, with no network.
 */
import { defineWidget, locationOptions, t, type Box, type Graphics } from '@kiosko/sdk';
import { dayStart, GOLDEN_BOTTOM, GOLDEN_TOP, lastSolstice, SUN_HORIZON, sunElevation, type Span, type SunDay } from './astro.ts';
import { fill, L } from './i18n.ts';
import { demoPlace, drawMessage, placeFor, shortDate, signedLength, sunOn, W, type Ctx } from './sky.ts';

const options = t.object({
  showGolden: t.boolean({
    default: true,
    label: L('Golden hours', 'Horas doradas', 'Goldene Stunden', '黄金时刻', '黃金時刻'),
    help: L(
      'The sun low and warm, from 6° above the horizon to 4° below: on the arc in amber, and the next one in a line.',
      'El sol bajo y cálido, de 6° sobre el horizonte a 4° por debajo: en el arco en ámbar, y la próxima en una línea.',
      'Die Sonne tief und warm, von 6° über bis 4° unter dem Horizont: auf dem Bogen in Bernstein, die nächste in einer Zeile.',
      '太阳低垂、光线温暖的时段（地平线以上 6° 到以下 4°）：在弧线上以琥珀色标出，并在一行中显示下一次。',
      '太陽低垂、光線溫暖的時段（地平線以上 6° 到以下 4°）：在弧線上以琥珀色標出，並在一行中顯示下一次。',
    ),
  }),
  showDaylight: t.boolean({
    default: true,
    label: L('Length of the day', 'Duración del día', 'Tageslänge', '白昼长度', '白晝長度'),
    help: L(
      'How long the sun is up, and the light gained or lost since yesterday and since the last solstice.',
      'Cuánto está el sol arriba, y la luz ganada o perdida desde ayer y desde el último solsticio.',
      'Wie lange die Sonne oben ist, und das Licht, das seit gestern und seit der letzten Sonnenwende hinzugekommen oder verloren gegangen ist.',
      '太阳在天上的时长，以及与昨天和上一个至日相比增加或减少的日照。',
      '太陽在天上的時長，以及與昨天和上一個至日相比增加或減少的日照。',
    ),
  }),
  ...locationOptions(),
});
type Opts = typeof options.default;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Everything the widget says about the day, worked out from the place and the time. */
export function sunFacts(lat: number, lon: number, now: number) {
  const start = dayStart(now);
  const today = sunOn(start, lat, lon);
  const tomorrow = sunOn(dayStart(now, 1), lat, lon);
  const yesterday = sunOn(dayStart(now, -1), lat, lon);
  const solstice = lastSolstice(now);
  const solsticeStart = dayStart(solstice.at);
  const solsticeDay = solsticeStart === start ? undefined : sunOn(solsticeStart, lat, lon);
  // The next sunrise or sunset, today's or tomorrow's.
  const events = [
    ...(today.rise !== undefined ? [{ at: today.rise, up: true }] : []),
    ...(today.set !== undefined ? [{ at: today.set, up: false }] : []),
    ...(tomorrow.rise !== undefined ? [{ at: tomorrow.rise, up: true }] : []),
    ...(tomorrow.set !== undefined ? [{ at: tomorrow.set, up: false }] : []),
  ].sort((a, b) => a.at - b.at);
  const next = events.find((e) => e.at > now);
  const golden: Span | undefined = [...today.golden, ...tomorrow.golden].find(([, to]) => to > now);
  return { today, tomorrow, yesterday, solstice, solsticeDay, next, golden };
}
export type SunFacts = ReturnType<typeof sunFacts>;

/** The lines under the times: the next golden hour, the length of the day, against yesterday and the solstice. */
export function sunLines(f: SunFacts, ctx: Ctx, o: Pick<Opts, 'showGolden' | 'showDaylight'>): string[] {
  const out: string[] = [];
  if (o.showGolden && f.golden) {
    const [a, b] = f.golden;
    const tomorrow = a >= dayStart(ctx.now, 1);
    const text = fill(ctx.t(W.golden), { range: ctx.fmt.range(a, b) });
    out.push(tomorrow ? fill(ctx.t(W.andTomorrow), { text }) : text);
  }
  // In the polar night or the midnight sun the big words say it all; on the days around it, the day is counted.
  if (o.showDaylight && !(f.today.polar && f.today.polar === f.yesterday.polar)) {
    const length = fill(ctx.t(W.daylight), { length: ctx.fmt.duration(f.today.lengthMs, { round: 'nearest' }) });
    const delta = f.today.lengthMs - f.yesterday.lengthMs;
    out.push(Math.abs(delta) >= 500 ? `${length} · ${fill(ctx.t(W.vsYesterday), { delta: signedLength(delta, ctx.locale) })}` : length);
    if (f.solsticeDay) out.push(fill(ctx.t(W.sinceSolstice), { delta: signedLength(f.today.lengthMs - f.solsticeDay.lengthMs, ctx.locale), date: shortDate(f.solstice.at, ctx.locale) }));
  }
  return out;
}

/**
 * The arc: the sun's height from midnight to midnight, the horizon, the
 * part above it shaded, the golden hours in amber, and the sun now.
 */
export function drawArc(g: Graphics, ctx: Ctx, b: Box, day: SunDay, lat: number, lon: number, golden: boolean): void {
  const c = ctx.theme.colors;
  const line = clamp(b.h * 0.025, 1.5, 4);
  const dot = clamp(b.h * 0.07, 3, 14);
  const pad = dot + line;
  const top = Math.max(15, day.noonElevation);
  const bottom = top * 0.5;
  const horizonY = b.y + pad + (b.h - 2 * pad) * (top / (top + bottom));
  const yOf = (e: number) => (e >= 0 ? horizonY - (e / top) * (horizonY - b.y - pad) : Math.min(b.y + b.h - pad, horizonY + (-e / bottom) * (b.y + b.h - pad - horizonY)));
  const span = day.end - day.start;
  const xOf = (at: number) => b.x + pad + ((at - day.start) / span) * (b.w - 2 * pad);
  const n = Math.round(clamp(b.w / 3, 48, 240));
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const at = day.start + (span * i) / n;
    return { at, e: sunElevation(at, lat, lon) };
  });
  g.save();
  // The day: shaded between the curve and the horizon.
  g.beginPath();
  g.moveTo(xOf(pts[0]!.at), horizonY);
  for (const p of pts) g.lineTo(xOf(p.at), Math.min(horizonY, yOf(p.e)));
  g.lineTo(xOf(pts.at(-1)!.at), horizonY);
  g.closePath();
  g.globalAlpha = 0.16;
  g.fillStyle = c.accent;
  g.fill();
  g.globalAlpha = 1;
  // The horizon.
  g.fillStyle = c.inkFaint;
  g.fillRect(b.x + pad, Math.round(horizonY), b.w - 2 * pad, 1);
  // The curve: faint below the horizon, plain above, amber in the golden hours.
  const colorOf = (e: number) => (golden && e >= GOLDEN_BOTTOM && e <= GOLDEN_TOP ? c.warn : e >= SUN_HORIZON ? c.inkDim : c.inkFaint);
  g.lineWidth = line;
  g.lineCap = 'round';
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1]!;
    const q = pts[i]!;
    const color = colorOf((p.e + q.e) / 2);
    g.strokeStyle = color;
    g.lineWidth = color === c.warn ? line * 1.6 : line;
    g.beginPath();
    g.moveTo(xOf(p.at), yOf(p.e));
    g.lineTo(xOf(q.at), yOf(q.e));
    g.stroke();
  }
  // The sun now: amber while up, a hollow ring while down.
  const now = Math.max(day.start, Math.min(day.end, ctx.now));
  const e = sunElevation(now, lat, lon);
  const x = xOf(now);
  const y = yOf(e);
  g.beginPath();
  g.arc(x, y, dot, 0, Math.PI * 2);
  g.fillStyle = c.bg;
  g.fill();
  g.lineWidth = Math.max(1.5, dot * 0.3);
  if (e >= SUN_HORIZON) {
    g.fillStyle = c.warn;
    g.fill();
  } else {
    g.strokeStyle = c.inkDim;
    g.stroke();
  }
  g.restore();
}

/** A small triangle, up (sunrise) or down (sunset), its box `s` wide, on the baseline. */
function triangle(g: Graphics, x: number, base: number, s: number, up: boolean, color: string): void {
  g.save();
  g.fillStyle = color;
  g.beginPath();
  if (up) {
    g.moveTo(x, base);
    g.lineTo(x + s, base);
    g.lineTo(x + s / 2, base - s * 0.8);
  } else {
    g.moveTo(x, base - s * 0.8);
    g.lineTo(x + s, base - s * 0.8);
    g.lineTo(x + s / 2, base);
  }
  g.closePath();
  g.fill();
  g.restore();
}

/** Sunrise on the left and sunset on the right, big, each after its triangle; or "Polar night". */
function drawTimes(g: Graphics, ctx: Ctx, b: Box, day: SunDay): void {
  const { kit, theme } = ctx;
  const c = theme.colors;
  if (day.polar) {
    const font = { size: Math.round(b.h * 0.8), family: theme.fonts.sansBold };
    const text = ctx.t(day.polar === 'night' ? W.polarNight : W.midnightSun);
    font.size = Math.min(font.size, kit.fitSize(g, text, b.w, font, 9));
    kit.drawTracked(g, text, b.x, b.y + b.h / 2 + font.size * 0.36, { ...font, color: day.polar === 'night' ? c.inkDim : c.warn });
    return;
  }
  const rise = day.rise !== undefined ? ctx.fmt.time(day.rise) : '—';
  const set = day.set !== undefined ? ctx.fmt.time(day.set) : '—';
  const font = { size: Math.round(b.h * 0.86), family: theme.fonts.sansBold };
  // Both halves at the size of the wider one, each with its triangle.
  const half = b.w / 2 - b.h * 0.3;
  const tri = (size: number) => size * 0.62;
  for (const text of [rise, set]) {
    while (font.size > 9 && kit.measureTracked(g, text, font) + tri(font.size) * 1.35 > half) font.size--;
  }
  const s = tri(font.size);
  const base = b.y + b.h / 2 + font.size * 0.36;
  triangle(g, b.x, base, s, true, c.warn);
  kit.drawTracked(g, rise, b.x + s * 1.35, base, { ...font, color: c.ink });
  const sw = kit.measureTracked(g, set, font);
  triangle(g, b.x + b.w - sw - s * 1.35, base, s, false, c.inkDim);
  kit.drawTracked(g, set, b.x + b.w, base, { ...font, color: c.ink, align: 'right' });
}

/** Lines of small text from `y`, as many as fit above `bottom`; each shrinks a little before it is cut. */
/** The lines as rows for a width: one that does not fit, even a little smaller, splits at its "·". */
function rowsFor(g: Graphics, ctx: Ctx, lines: string[], w: number, size: number): string[] {
  const font = { size: Math.max(9, size * 0.8), family: ctx.theme.fonts.sans };
  return lines.flatMap((text) => (ctx.kit.measureTracked(g, text, font) <= w ? [text] : text.split(' · ')));
}

function drawLines(g: Graphics, ctx: Ctx, x: number, y: number, w: number, bottom: number, rows: string[], size: number): void {
  const { kit, theme } = ctx;
  let base = y + size;
  for (const text of rows) {
    if (base > bottom + 0.5) break;
    const font = { size, family: theme.fonts.sans };
    font.size = Math.max(9, Math.min(size, kit.fitSize(g, text, w, font, Math.max(9, size * 0.8))));
    kit.drawTracked(g, kit.truncate(g, text, w, font), x, base, { ...font, color: theme.colors.inkDim });
    base += size * 1.4;
  }
}

/** The place's name (small caps) on the left, and how long to the next sunrise or sunset on the right. */
function drawHead(g: Graphics, ctx: Ctx, b: Box, name: string, f: SunFacts): void {
  const { kit, theme } = ctx;
  const size = Math.round(b.h * 0.8);
  const right = f.next ? fill(ctx.t(f.next.up ? W.risesIn : W.setsIn), { time: ctx.fmt.duration(f.next.at - ctx.now, { round: 'up' }) }) : '';
  const rf = { size, family: theme.fonts.sansBold, color: f.next && f.next.at - ctx.now < 3_600_000 ? theme.colors.warn : theme.colors.inkDim };
  rf.size = Math.max(9, Math.min(size, kit.fitSize(g, right, b.w * 0.62, rf, 9)));
  const rw = right ? kit.measureTracked(g, right, rf) : 0;
  const y = b.y + size;
  if (right) kit.drawTracked(g, right, b.x + b.w, y, { ...rf, align: 'right' });
  const lf = { size, family: theme.fonts.sans, color: theme.colors.inkDim, smallCaps: true, tracking: 0.6 };
  const room = b.w - rw - size;
  if (name && room > size * 3) kit.drawTracked(g, kit.truncate(g, name, room, lf), b.x, y, lf);
}

function render(g: Graphics, ctx: Ctx): void {
  const o = ctx.options as Opts;
  const place = placeFor(o, ctx);
  if (!place) return drawMessage(g, ctx, W.noPlace);
  const { latitude: lat, longitude: lon } = place;
  const f = sunFacts(lat, lon, ctx.now);
  const box = ctx.box;
  const name = place.name?.trim() || ctx.t(W.sun);
  // Small: the next sunrise or sunset alone, big.
  if (box.w < 200 || box.h < 110) {
    const headH = clamp(box.h * 0.2, 10, 20);
    drawHead(g, ctx, { x: box.x, y: box.y, w: box.w, h: headH }, '', f);
    const day = f.today;
    if (day.polar || !f.next) return drawTimes(g, ctx, { x: box.x, y: box.y + headH + 4, w: box.w, h: box.h - headH - 4 }, day);
    const { kit, theme } = ctx;
    const text = ctx.fmt.time(f.next.at);
    const bh = box.h - headH - 4;
    const font = { size: Math.round(bh * 0.7), family: theme.fonts.sansBold };
    const s = (n: number) => n * 0.62;
    while (font.size > 9 && kit.measureTracked(g, text, font) + s(font.size) * 1.35 > box.w) font.size--;
    const base = box.y + headH + 4 + bh / 2 + font.size * 0.36;
    const tw = kit.measureTracked(g, text, font) + s(font.size) * 1.35;
    const x0 = box.x + (box.w - tw) / 2;
    triangle(g, x0, base, s(font.size), f.next.up, f.next.up ? theme.colors.warn : theme.colors.inkDim);
    kit.drawTracked(g, text, x0 + s(font.size) * 1.35, base, { ...font, color: theme.colors.ink });
    return;
  }
  const lines = sunLines(f, ctx, o);
  const headH = Math.round(clamp(box.h * 0.1, 11, 26));
  const lineSize = Math.round(clamp(Math.min(box.h * 0.075, box.w * 0.07), 10, 26));
  if (box.w >= box.h * 2.2) {
    // Wide: the arc on the left, the words on the right.
    const arcW = Math.round(box.w * 0.46);
    const gap = Math.round(clamp(box.h * 0.08, 8, 32));
    drawArc(g, ctx, { x: box.x, y: box.y, w: arcW, h: box.h }, f.today, lat, lon, o.showGolden);
    const x = box.x + arcW + gap;
    const w = box.w - arcW - gap;
    drawHead(g, ctx, { x, y: box.y, w, h: headH }, name, f);
    const bigH = Math.round(clamp(box.h * 0.3, 18, 120));
    const bigY = box.y + headH + Math.round(box.h * 0.06);
    drawTimes(g, ctx, { x, y: bigY, w, h: bigH }, f.today);
    drawLines(g, ctx, x, bigY + bigH + lineSize * 0.6, w, box.y + box.h, rowsFor(g, ctx, lines, w, lineSize), lineSize);
    return;
  }
  // A card: the arc on top, the times under it, then the lines that fit.
  drawHead(g, ctx, { x: box.x, y: box.y, w: box.w, h: headH }, name, f);
  const bigH = Math.round(clamp(box.h * 0.17, 16, 80));
  const rows = rowsFor(g, ctx, lines, box.w, lineSize);
  const linesH = Math.min(rows.length, Math.max(0, Math.floor((box.h * 0.4 - bigH) / (lineSize * 1.4)))) * lineSize * 1.4;
  const arcH = box.h - headH - bigH - linesH - lineSize * 0.8;
  const arcY = box.y + headH + 2;
  if (arcH >= 30) drawArc(g, ctx, { x: box.x, y: arcY, w: box.w, h: arcH }, f.today, lat, lon, o.showGolden);
  const bigY = arcY + Math.max(0, arcH) + 2;
  drawTimes(g, ctx, { x: box.x, y: bigY, w: box.w, h: bigH }, f.today);
  drawLines(g, ctx, box.x, bigY + bigH + lineSize * 0.3, box.w, box.y + box.h, rows, lineSize);
}

export const sun = defineWidget({
  id: 'sun',
  name: L('Sun', 'Sol', 'Sonne', '太阳', '太陽'),
  description: L(
    'The sun’s day at your place: its arc from midnight to midnight with the golden hours and where it is now, sunrise and sunset big, how long until the next one, and the length of the day against yesterday and the last solstice. Worked out on this computer, no internet.',
    'El día del sol en tu lugar: su arco de medianoche a medianoche con las horas doradas y dónde está ahora, la salida y la puesta en grande, cuánto falta para la próxima, y la duración del día frente a ayer y al último solsticio. Calculado en este equipo, sin internet.',
    'Der Tag der Sonne an deinem Ort: ihr Bogen von Mitternacht zu Mitternacht mit den goldenen Stunden und wo sie gerade steht, Auf- und Untergang groß, wie lange bis zum nächsten, und die Tageslänge im Vergleich zu gestern und zur letzten Sonnenwende. Auf diesem Rechner berechnet, ohne Internet.',
    '你所在地的太阳：从午夜到午夜的太阳弧线，标出黄金时刻和此刻位置；大字显示日出和日落、距离下一次的时间，以及与昨天和上一个至日相比的白昼长度。在本机计算，无需联网。',
    '你所在地的太陽：從午夜到午夜的太陽弧線，標出黃金時刻和此刻位置；大字顯示日出和日落、距離下一次的時間，以及與昨天和上一個至日相比的白晝長度。在本機計算，無需連網。',
  ),
  icon: 'sunrise',
  category: 'info',
  tags: ['sun', 'sunrise', 'sunset', 'golden hour', 'daylight', 'solstice', 'sol', 'amanecer'],
  size: { min: { w: 120, h: 70 }, preferred: { w: 320, h: 240 } },
  options,
  redraw: 'minute',
  render: (g, ctx) => render(g, ctx),
  demo: ({ locale }) => ({ options: demoPlace(locale) }),
});
