/**
 * `weather/moon`: the moon at your place. Its phase drawn as it looks (lit
 * from the other side in the southern hemisphere), its name and how much is
 * lit, when it next rises and sets, and the dates of the next new, first
 * quarter, full and last quarter. Worked out here, with no network.
 */
import { defineWidget, locationOptions, t, type Box, type Graphics } from '@kiosko/sdk';
import type { Moon } from '@loksly/weather-astro';
import { dayStart, DAY, HOUR, moonPhaseAt, nextPhases, type PhaseKind } from './astro.ts';
import { fill, L } from './i18n.ts';
import { moonHeadline, moonName } from './labels.ts';
import { demoPlace, drawMessage, moonOn, percent, placeFor, shortDate, W, type Ctx } from './sky.ts';

const options = t.object({
  showRiseSet: t.boolean({
    default: true,
    label: L('Moonrise and moonset', 'Salida y puesta de la luna', 'Mondaufgang und -untergang', '月出和月落', '月出和月落'),
    help: L('The next of each, at your place.', 'La próxima de cada una, en tu lugar.', 'Jeweils der nächste, an deinem Ort.', '你所在地的下一次月出和月落。', '你所在地的下一次月出和月落。'),
  }),
  showPhases: t.boolean({
    default: true,
    label: L('Next phases', 'Próximas fases', 'Nächste Phasen', '接下来的月相', '接下來的月相'),
    help: L('New moon, first quarter, full moon and last quarter, with their dates.', 'Luna nueva, cuarto creciente, luna llena y cuarto menguante, con sus fechas.', 'Neumond, erstes Viertel, Vollmond und letztes Viertel, mit ihren Daten.', '新月、上弦月、满月和下弦月及其日期。', '新月、上弦月、滿月和下弦月及其日期。'),
  }),
  ...locationOptions(),
});
type Opts = typeof options.default;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const SHORT: Record<PhaseKind, ReturnType<typeof L>> = {
  new: L('New', 'Nueva', 'Neumond', '新月', '新月'),
  'first-quarter': L('First qtr', 'C. creciente', 'Erstes V.', '上弦', '上弦'),
  full: L('Full', 'Llena', 'Vollmond', '满月', '滿月'),
  'last-quarter': L('Last qtr', 'C. menguante', 'Letztes V.', '下弦', '下弦'),
};

/** How a principal phase looks, for its little picture. */
const LOOK: Record<PhaseKind, Pick<Moon, 'illumination' | 'waxing'>> = {
  new: { illumination: 0, waxing: true },
  'first-quarter': { illumination: 0.5, waxing: true },
  full: { illumination: 1, waxing: true },
  'last-quarter': { illumination: 0.5, waxing: false },
};

let phasesKept: { key: string; list: { kind: PhaseKind; at: number }[] } | undefined;

/** The moon now and what comes: its phase, the next rise and set, the next four phases. */
export function moonFacts(lat: number, lon: number, now: number) {
  const p = moonPhaseAt(now);
  // From midnight, so a phase earlier today names the day; refreshed every hour.
  const from = dayStart(now);
  const key = `${from}|${Math.floor(now / HOUR)}`;
  if (phasesKept?.key !== key) phasesKept = { key, list: nextPhases(from, 5) };
  const today = phasesKept.list.find((x) => x.at < dayStart(now, 1));
  const phases = phasesKept.list.filter((x) => x.at > now).slice(0, 4);
  const days = (kind: PhaseKind) => {
    const at = phasesKept!.list.find((x) => x.kind === kind && x.at >= from)?.at;
    return at === undefined ? 99 : Math.max(0, Math.round((dayStart(at) - from) / DAY));
  };
  // On the day of a principal phase the moon is called by it ("Full moon"), as calendars do; in between, a crescent or a gibbous moon.
  const moon: Moon = { ...p, name: today?.kind ?? p.name, daysToFull: days('full'), daysToNew: days('new') };
  // Today and tomorrow, so the next of each is there even late in the day.
  const sky = moonOn(dayStart(now), dayStart(now, 2), lat, lon);
  const rise = sky.events.find((e) => e.up && e.at > now)?.at;
  const set = sky.events.find((e) => !e.up && e.at > now)?.at;
  return { moon, phases, rise, set, polar: sky.polar };
}
export type MoonFacts = ReturnType<typeof moonFacts>;

/** Whether the theme is light (paper, a Kindle): its background is. */
const lightTheme = (bg: string) => {
  const n = parseInt(bg.replace('#', '').slice(0, 6), 16);
  return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) >= 128;
};

/**
 * The disc as it looks from the place: in the southern hemisphere the lit
 * side is the other one. On a dark theme the lit part is painted; on a light
 * one, as in printed calendars, the dark part is (a full moon is an empty
 * circle, a new moon a full one).
 */
function drawDisc(ctx: Ctx, g: Graphics, look: Pick<Moon, 'illumination' | 'waxing'>, cx: number, cy: number, size: number, south: boolean, color = ctx.theme.colors.ink): void {
  // The kit rings the disc on its edge (half the ring outside): kept inside `size`.
  const s = size - Math.max(2, size * 0.03);
  const waxing = south ? !look.waxing : look.waxing;
  const light = lightTheme(ctx.theme.colors.bg);
  // The dark part of a moon is the lit part of its opposite: the same edge, from the other side.
  const shape = light ? { illumination: 1 - look.illumination, waxing: !waxing } : { illumination: look.illumination, waxing };
  ctx.kit.drawMoonPhase(g, shape as Moon, cx, cy, s, color);
  // The kit's ring is white, for dark themes; on light ones the disc needs one of the theme's.
  g.save();
  g.strokeStyle = light ? color : ctx.theme.colors.inkFaint;
  g.lineWidth = Math.max(1, s * (light ? 0.008 : 0.012));
  g.beginPath();
  g.arc(cx, cy, s / 2, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

/**
 * Rise and set, in the order they come: "▼ 09:12  ▲ 19:20". A bare time is
 * the next one; "tomorrow" only when it is a day or more away (the moon rises
 * some 50 minutes later every day: tomorrow's rise can come later than now).
 */
function riseSetText(f: MoonFacts, ctx: Ctx): { up: boolean; text: string }[] {
  const at = (x: number) => (x - ctx.now >= DAY ? fill(ctx.t(W.tomorrowAt), { time: ctx.fmt.time(x) }) : ctx.fmt.time(x));
  const out = [
    ...(f.rise !== undefined ? [{ up: true, when: f.rise, text: at(f.rise) }] : []),
    ...(f.set !== undefined ? [{ up: false, when: f.set, text: at(f.set) }] : []),
  ];
  return out.sort((a, b) => a.when - b.when).map(({ up, text }) => ({ up, text }));
}

/** A small triangle, up or down, `s` wide, sitting on the baseline. */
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

/** The words beside the disc: name, how much is lit and the next milestone, rise and set. */
function drawWords(g: Graphics, ctx: Ctx, b: Box, f: MoonFacts, o: Opts, align: 'left' | 'center'): void {
  const { kit, theme } = ctx;
  const c = theme.colors;
  const name = ctx.t(moonName(f.moon));
  const lit = fill(ctx.t(W.lit), { pct: percent(f.moon.illumination, ctx.locale) });
  const sub = `${lit} · ${moonHeadline(f.moon, ctx)}`;
  const rs = o.showRiseSet ? riseSetText(f, ctx) : [];
  const rows = 2 + (rs.length || (o.showRiseSet && f.polar ? 1 : 0) ? 1 : 0);
  const big = Math.round(clamp(b.h / (rows * 1.5), 10, 54));
  const small = Math.round(clamp(big * 0.62, 9, 30));
  const total = big * 1.25 + small * 1.45 * (rows - 1);
  let base = b.y + Math.max(0, (b.h - total) / 2) + big;
  const x = align === 'center' ? b.x + b.w / 2 : b.x;
  const nf = { size: big, family: theme.fonts.sansBold };
  nf.size = Math.max(10, Math.min(big, kit.fitSize(g, name, b.w, nf, 10)));
  kit.drawTracked(g, kit.truncate(g, name, b.w, nf), x, base, { ...nf, color: c.ink, align });
  base += small * 1.45 + (big - nf.size) * 0.2;
  const sf = { size: small, family: theme.fonts.sans };
  sf.size = Math.max(9, Math.min(small, kit.fitSize(g, sub, b.w, sf, 9)));
  kit.drawTracked(g, kit.truncate(g, sub, b.w, sf), x, base, { ...sf, color: c.inkDim, align });
  if (rows < 3) return;
  base += small * 1.45;
  if (!rs.length) {
    kit.drawTracked(g, ctx.t(W.notToday), x, base, { size: small, family: theme.fonts.sans, color: c.inkFaint, align });
    return;
  }
  // Each time after its triangle; the whole row shrinks to fit.
  const rf = { size: small, family: theme.fonts.sansBold };
  const width = () => rs.reduce((w, r) => w + rf.size * 0.62 * 1.3 + kit.measureTracked(g, r.text, rf), 0) + (rs.length - 1) * rf.size * 0.9;
  while (rf.size > 9 && width() > b.w) rf.size--;
  let rx = align === 'center' ? b.x + (b.w - width()) / 2 : b.x;
  for (const r of rs) {
    const s = rf.size * 0.62;
    triangle(g, rx, base, s, r.up, r.up ? c.ink : c.inkDim);
    rx += s * 1.3;
    const text = kit.truncate(g, r.text, b.x + b.w - rx, rf);
    kit.drawTracked(g, text, rx, base, { ...rf, color: c.ink });
    rx += kit.measureTracked(g, text, rf) + rf.size * 0.9;
  }
}

/** The next phases in `cols` columns (and as many rows as needed): a little disc, the date, and the name when there is room. */
function drawPhases(g: Graphics, ctx: Ctx, b: Box, f: MoonFacts, south: boolean, cols = f.phases.length): void {
  const { kit, theme } = ctx;
  const list = f.phases.slice(0, 4);
  if (!list.length) return;
  const rows = Math.ceil(list.length / cols);
  const cw = b.w / cols;
  const rh = b.h / rows;
  const date = Math.round(clamp(Math.min(rh * 0.2, cw * 0.17), 9, 26));
  const named = rh >= date * 5.2;
  const disc = Math.max(8, Math.min(cw * 0.5, rh - date * (named ? 3 : 1.8)));
  list.forEach((p, i) => {
    const cx = b.x + cw * ((i % cols) + 0.5);
    const top = b.y + rh * Math.floor(i / cols) + Math.max(0, (rh - disc - date * (named ? 2.9 : 1.6)) / 2);
    drawDisc(ctx, g, LOOK[p.kind], cx, top + disc / 2, disc, south, theme.colors.inkDim);
    let base = top + disc + date * 1.35;
    const df = { size: date, family: theme.fonts.sansBold };
    kit.drawTracked(g, kit.truncate(g, shortDate(p.at, ctx.locale), cw - 4, df), cx, base, { ...df, color: theme.colors.ink, align: 'center' });
    if (named) {
      base += date * 1.25;
      const nf = { size: Math.max(9, Math.round(date * 0.8)), family: theme.fonts.sans };
      kit.drawTracked(g, kit.truncate(g, ctx.t(SHORT[p.kind]), cw - 4, nf), cx, base, { ...nf, color: theme.colors.inkDim, align: 'center' });
    }
  });
}

function render(g: Graphics, ctx: Ctx): void {
  const o = ctx.options as Opts;
  const place = placeFor(o, ctx);
  if (!place) return drawMessage(g, ctx, W.noPlace);
  const f = moonFacts(place.latitude, place.longitude, ctx.now);
  const south = place.latitude < 0;
  const box = ctx.box;
  const { kit, theme } = ctx;
  // Small: the disc and how much is lit.
  if (box.w < 180 || box.h < 100) {
    const disc = Math.min(box.h * 0.86, box.w * 0.45);
    drawDisc(ctx, g, f.moon, box.x + disc / 2 + 2, box.y + box.h / 2, disc, south);
    const text = percent(f.moon.illumination, ctx.locale);
    const font = { size: Math.round(Math.min(box.h * 0.5, 64)), family: theme.fonts.sansBold };
    font.size = Math.min(font.size, kit.fitSize(g, text, box.w - disc - 10, font, 9));
    kit.drawTracked(g, text, box.x + box.w, box.y + box.h / 2 + font.size * 0.36, { ...font, color: theme.colors.ink, align: 'right' });
    return;
  }
  const gap = Math.round(clamp(Math.min(box.w, box.h) * 0.06, 6, 28));
  const phases = o.showPhases && f.phases.length > 0;
  if (box.w >= box.h * 2.2) {
    // Wide: disc, words, then the phases.
    const disc = Math.min(box.h * 0.86, box.w * 0.22);
    drawDisc(ctx, g, f.moon, box.x + disc / 2, box.y + box.h / 2, disc, south);
    const x = box.x + disc + gap * 1.5;
    const phasesW = phases ? Math.min(box.w * 0.42, Math.max(box.h * 1.6, 200)) : 0;
    const wordsW = box.x + box.w - x - (phasesW ? phasesW + gap : 0);
    drawWords(g, ctx, { x, y: box.y, w: wordsW, h: box.h }, f, o, 'left');
    if (phasesW) drawPhases(g, ctx, { x: box.x + box.w - phasesW, y: box.y + box.h * 0.08, w: phasesW, h: box.h * 0.84 }, f, south);
    return;
  }
  if (box.h >= box.w * 1.3) {
    // Tall: the disc on top, the words under it, the phases two by two.
    const disc = Math.min(box.w * 0.62, box.h * 0.3);
    drawDisc(ctx, g, f.moon, box.x + box.w / 2, box.y + gap + disc / 2, disc, south);
    const wordsY = box.y + gap * 2 + disc;
    const wordsH = Math.min(box.h * 0.26, box.h - (wordsY - box.y));
    drawWords(g, ctx, { x: box.x, y: wordsY, w: box.w, h: wordsH }, f, o, 'center');
    if (phases) drawPhases(g, ctx, { x: box.x, y: wordsY + wordsH + gap, w: box.w, h: box.y + box.h - wordsY - wordsH - gap }, f, south, 2);
    return;
  }
  // A card: disc and words on top, the phases in a row below.
  const phasesH = phases ? Math.round(box.h * 0.36) : 0;
  const topH = box.h - phasesH - (phasesH ? gap : 0);
  const disc = Math.min(topH * 0.9, box.w * 0.36);
  drawDisc(ctx, g, f.moon, box.x + disc / 2, box.y + topH / 2, disc, south);
  const x = box.x + disc + gap;
  drawWords(g, ctx, { x, y: box.y, w: box.x + box.w - x, h: topH }, f, o, 'left');
  if (phasesH) drawPhases(g, ctx, { x: box.x, y: box.y + box.h - phasesH, w: box.w, h: phasesH }, f, south);
}

export const moon = defineWidget({
  id: 'moon',
  name: L('Moon', 'Luna', 'Mond', '月亮', '月亮'),
  description: L(
    'The moon at your place: its phase as it looks, how much is lit, when it next rises and sets, and the dates of the next new, first quarter, full and last quarter. Worked out on this computer, no internet.',
    'La luna en tu lugar: su fase tal como se ve, cuánto está iluminada, cuándo sale y se pone, y las fechas de la próxima luna nueva, cuarto creciente, luna llena y cuarto menguante. Calculado en este equipo, sin internet.',
    'Der Mond an deinem Ort: seine Phase, wie sie aussieht, wie viel beleuchtet ist, wann er als Nächstes auf- und untergeht, und die Daten von Neumond, erstem Viertel, Vollmond und letztem Viertel. Auf diesem Rechner berechnet, ohne Internet.',
    '你所在地的月亮：所见的月相、照亮比例、下一次月出和月落时间，以及接下来新月、上弦月、满月和下弦月的日期。在本机计算，无需联网。',
    '你所在地的月亮：所見的月相、照亮比例、下一次月出和月落時間，以及接下來新月、上弦月、滿月和下弦月的日期。在本機計算，無需連網。',
  ),
  icon: 'moon',
  category: 'info',
  tags: ['moon', 'moon phase', 'moonrise', 'full moon', 'luna', 'fase lunar'],
  size: { min: { w: 120, h: 70 }, preferred: { w: 320, h: 240 } },
  options,
  redraw: { everyMs: 15 * 60_000 },
  render: (g, ctx) => render(g, ctx),
  demo: ({ locale }) => ({ options: demoPlace(locale) }),
});
