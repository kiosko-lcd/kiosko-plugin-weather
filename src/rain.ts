/**
 * `weather/rain`: rain in the next two hours, quarter by quarter. Says
 * whether it will rain, from when and until when, and how hard, over eight
 * little bars; quiet (idle) when it will not, and hidden then if asked.
 */
import { defineWidget, t, type Box, type Graphics, type RenderContext } from '@kiosko/sdk';
import { rainOutlook, WET_MM, type ContextData, type RainOutlook } from './context.ts';
import { demoContext } from './context-demo.ts';
import { CONTEXT } from './context-source.ts';
import { C, NO_RAIN, RAIN } from './context-words.ts';
import { fill, L } from './i18n.ts';
import { drawFitted, inkBelow } from './ink.ts';

type Ctx = RenderContext<any, any>;

const options = t.object({
  onlyWhenRaining: t.boolean({
    default: false,
    label: L('Only when it will rain', 'Solo si va a llover', 'Nur wenn es regnet', '仅在将要下雨时显示', '僅在將要下雨時顯示'),
    help: L('Hidden while the next two hours are dry: the tile goes to the other widgets.', 'Oculto mientras las próximas dos horas estén secas: la tesela pasa a los demás widgets.', 'Ausgeblendet, solange die nächsten zwei Stunden trocken sind: die Kachel gehört dann den anderen Widgets.', '未来两小时无雨时隐藏，格子留给其他小组件。', '未來兩小時無雨時隱藏，格子留給其他小工具。'),
  }),
});
type Opts = typeof options.default;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const outlookOf = (ctx: { sources: Record<string, unknown>; now: number }): RainOutlook | undefined => {
  const data = ctx.sources[CONTEXT] as ContextData | undefined;
  return data?.quarters ? rainOutlook(data.quarters, ctx.now) : undefined;
};

/** The outlook in two lines: what (big) and when. */
export function rainWords(r: RainOutlook, ctx: Pick<Ctx, 't' | 'fmt'>): { what: string; when: string } {
  if (r.state === 'dry') return { what: ctx.t(NO_RAIN), when: ctx.t(C.inTwoHours) };
  const what = ctx.t(RAIN[r.kind][r.intensity]);
  if (r.state === 'starts') return { what, when: r.until !== undefined ? fill(ctx.t(C.fromTo), { from: ctx.fmt.time(r.at), to: ctx.fmt.time(r.until) }) : fill(ctx.t(C.from), { time: ctx.fmt.time(r.at) }) };
  return { what, when: r.until !== undefined ? fill(ctx.t(C.until), { time: ctx.fmt.time(r.until) }) : ctx.t(C.allTwoHours) };
}

/** Eight bars, one per quarter, as high as the rain (square root: a drizzle still shows), and three times under them. */
function drawBars(g: Graphics, ctx: Ctx, b: Box, r: RainOutlook): void {
  const { kit, theme } = ctx;
  const c = theme.colors;
  const n = 8;
  const label = Math.round(clamp(b.h * 0.16, 9, 20));
  const labels = b.h >= label * 3.2;
  const area = { x: b.x, y: b.y, w: b.w, h: b.h - (labels ? label * 1.5 : 0) };
  const slot = area.w / n;
  const bw = Math.max(2, slot * 0.7);
  g.save();
  r.quarters.slice(0, n).forEach((q, i) => {
    const x = area.x + i * slot + (slot - bw) / 2;
    const mmh = q.mm * 4;
    if (q.mm >= WET_MM) {
      const h = Math.max(3, Math.min(1, Math.sqrt(mmh / 10)) * area.h);
      g.fillStyle = mmh >= 7.6 ? c.warn : c.info;
      g.fillRect(x, area.y + area.h - h, bw, h);
    } else {
      g.fillStyle = c.inkFaint;
      g.fillRect(x, area.y + area.h - 2, bw, 2);
    }
  });
  g.restore();
  if (!labels) return;
  const font = { size: label, family: theme.fonts.sans, color: c.inkDim };
  const at = (i: number) => r.quarters[i]?.at;
  const first = at(0);
  const mid = at(4);
  const last = at(n - 1);
  const texts = [first !== undefined ? ctx.fmt.time(Math.max(first, ctx.now)) : '', mid !== undefined ? ctx.fmt.time(mid) : '', last !== undefined ? ctx.fmt.time(last + 15 * 60_000) : ''];
  // On the box's bottom edge: lifted by how far the digits reach under the baseline.
  const base = b.y + b.h - inkBelow(g, texts.join(''), font);
  if (texts[0]) drawFitted(g, kit, texts[0], area.x, base, area.w / 3, font);
  if (texts[1]) kit.drawTracked(g, texts[1], area.x + area.w / 2, base, { ...font, align: 'center' });
  if (texts[2]) drawFitted(g, kit, texts[2], area.x + area.w, base, area.w / 3, { ...font, align: 'right' });
}

function render(g: Graphics, ctx: Ctx): void {
  const { box, kit, theme } = ctx;
  const c = theme.colors;
  const r = outlookOf(ctx);
  if (!r) {
    const size = Math.max(10, Math.min(24, box.h / 5));
    const font = { size, family: theme.fonts.sans };
    kit.drawTracked(g, kit.truncate(g, ctx.t(C.noData), box.w, font), box.x + box.w / 2, box.y + box.h / 2 + size * 0.35, { ...font, color: c.inkFaint, align: 'center' });
    return;
  }
  const words = rainWords(r, ctx);
  const dry = r.state === 'dry';
  const color = dry ? c.inkDim : r.intensity === 'heavy' ? c.warn : c.ink;
  const lines = (b: Box, bigSize: number, align: 'left' | 'center' = 'left') => {
    const big = { size: bigSize, family: theme.fonts.sansBold };
    big.size = Math.max(10, Math.min(bigSize, kit.fitSize(g, words.what, b.w, big, 10)));
    const small = { size: Math.round(clamp(bigSize * 0.55, 9, 30)), family: theme.fonts.sans };
    small.size = Math.max(9, Math.min(small.size, kit.fitSize(g, words.when, b.w, small, 9)));
    const total = big.size * 1.15 + small.size * 1.4;
    const x = align === 'center' ? b.x + b.w / 2 : b.x;
    let y = b.y + Math.max(0, (b.h - total) / 2) + big.size;
    const put = (text: string, f: typeof big & { color: string }) => (align === 'left' ? drawFitted(g, kit, text, x, y, b.w, f) : kit.drawTracked(g, kit.truncate(g, text, b.w, f), x, y, { ...f, align }));
    put(words.what, { ...big, color });
    y += small.size * 1.4;
    put(words.when, { ...small, color: c.inkDim });
  };
  if (box.w < 200 || box.h < 100) return lines(box, Math.round(clamp(box.h * 0.32, 11, 40)));
  const gap = Math.round(clamp(Math.min(box.w, box.h) * 0.05, 6, 24));
  if (box.w >= box.h * 2.2) {
    // Wide: the words on the left, the bars on the right.
    const wordsW = Math.round(box.w * 0.42);
    lines({ x: box.x, y: box.y, w: wordsW, h: box.h }, Math.round(clamp(box.h * 0.26, 12, 96)));
    drawBars(g, ctx, { x: box.x + wordsW + gap * 2, y: box.y + box.h * 0.12, w: box.w - wordsW - gap * 2, h: box.h * 0.76 }, r);
    return;
  }
  // A card: the head, the words, the bars.
  const hf = { size: Math.round(clamp(box.h * 0.075, 10, 24)), family: theme.fonts.sans, color: c.inkDim, smallCaps: true, tracking: 0.6 };
  drawFitted(g, kit, ctx.t(C.nextTwoHours), box.x, box.y + hf.size, box.w, hf);
  const top = box.y + hf.size * 1.6;
  const wordsH = Math.round((box.y + box.h - top) * 0.45);
  lines({ x: box.x, y: top, w: box.w, h: wordsH }, Math.round(clamp(Math.min(wordsH * 0.48, box.w * 0.11), 12, 80)));
  drawBars(g, ctx, { x: box.x, y: top + wordsH + gap * 0.5, w: box.w, h: box.y + box.h - top - wordsH - gap * 0.5 }, r);
}

export const rain = defineWidget({
  id: 'rain',
  name: L('Rain in the next two hours', 'Lluvia en las próximas dos horas', 'Regen in den nächsten zwei Stunden', '未来两小时降雨', '未來兩小時降雨'),
  description: L(
    'Whether it will rain in the next two hours, from when and until when, and how hard, quarter by quarter. Quiet when it will not. From Open-Meteo.',
    'Si va a llover en las próximas dos horas, desde cuándo y hasta cuándo, y cuánto, cuarto de hora a cuarto de hora. Callado si no va a llover. De Open-Meteo.',
    'Ob es in den nächsten zwei Stunden regnet, ab wann und bis wann, und wie stark, Viertelstunde für Viertelstunde. Still, wenn nicht. Von Open-Meteo.',
    '未来两小时是否下雨、何时开始和结束、雨势大小，每 15 分钟一格。不下雨时保持安静。来自 Open-Meteo。',
    '未來兩小時是否下雨、何時開始和結束、雨勢大小，每 15 分鐘一格。不下雨時保持安靜。來自 Open-Meteo。',
  ),
  icon: 'umbrella',
  category: 'info',
  tags: ['rain', 'nowcast', 'umbrella', 'lluvia', 'paraguas'],
  size: { min: { w: 120, h: 60 }, preferred: { w: 320, h: 200 } },
  options,
  sources: [CONTEXT],
  redraw: { everyMs: 5 * 60_000 },
  idle: (ctx) => {
    const r = outlookOf(ctx);
    return !r || r.state === 'dry';
  },
  visible: (ctx) => {
    if (!(ctx.options as Opts).onlyWhenRaining) return true;
    const r = outlookOf(ctx);
    return !!r && r.state !== 'dry';
  },
  render: (g, ctx) => render(g, ctx),
  demo: ({ now, locale }) => ({ sources: { [CONTEXT]: demoContext(now, locale) } }),
});
