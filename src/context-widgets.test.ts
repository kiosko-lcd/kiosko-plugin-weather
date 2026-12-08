// The widgets of the weather in context: what they say with Open-Meteo's real
// answers and with their samples, that they stay in their box at every size
// (a Kindle page included), and that the rain keeps quiet when it is dry.
process.env.TZ = 'Europe/Madrid';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { Theme } from '@kiosko/sdk';
import { renderWidget, widgetState } from '@kiosko/sdk/testing';
import { normalOn, normalsOf, parseForecast, type ContextData } from './context.ts';
import { demoContext } from './context-demo.ts';
import { CONTEXT } from './context-source.ts';
import { rain } from './rain.ts';
import { PANEL_FONTS, panelTheme } from './test-helpers.ts';
import { today } from './today.ts';

const fx = (n: string) => new URL(`fixtures/${n}`, import.meta.url);
const recorded = Date.parse('2026-12-07T22:50:00Z');
function real(city: string, archive?: string): ContextData {
  const p = parseForecast(JSON.parse(readFileSync(fx(`open-meteo-forecast-${city}-2026-12-07.json`), 'utf8')));
  if (archive) {
    const table = normalsOf(JSON.parse(gunzipSync(readFileSync(fx(archive))).toString()));
    for (const d of p.days) d.normal = normalOn(table, d.date)!;
  }
  return { place: city[0]!.toUpperCase() + city.slice(1), latitude: 0, longitude: 0, units: 'metric', ...p, fetched: recorded };
}
const madrid = real('madrid', 'open-meteo-archive-madrid-1991-2020.json.gz');
const shanghai = real('shanghai');
const taipei = real('taipei', 'open-meteo-archive-taipei-1991-2020.json.gz');
// A November morning of the sample: 3° above normal, a shower in half an hour, UV 4.
const morning = Date.parse('2026-11-05T11:20:00+01:00');
const sample = demoContext(morning, 'en');
const on = (data: ContextData) => ({ [CONTEXT]: data });

const sizes = [
  { w: 120, h: 70 },
  { w: 160, h: 90 },
  { w: 320, h: 240 },
  { w: 200, h: 400 },
  { w: 480, h: 300 },
  { w: 1920, h: 462 },
  { w: 1920, h: 120 },
  { w: 600, h: 800 },
];

/** Where the widgets paint outside their box, with the system's fonts or with the given theme's. */
function spills(themeOf: (id: string) => string | Theme = (id) => id): string[] {
  const themes = ['midnight', 'paper', 'ink'];
  const cases: [string, ContextData, number][] = [
    ['madrid', madrid, recorded],
    ['shanghai', shanghai, recorded],
    ['taipei', taipei, recorded],
    ['sample', sample, morning],
    ['imperial', { ...sample, units: 'imperial' }, morning],
  ];
  const out: string[] = [];
  let i = 0;
  for (const w of [today, rain])
    for (const [name, data, now] of cases)
      for (const size of sizes) {
        const theme = themes[i++ % themes.length]!;
        const locale = size.w === 160 ? 'zh-Hant' : size.w === 200 ? 'de' : size.w === 120 ? 'zh-Hans' : i % 2 ? 'es' : 'en';
        const r = renderWidget(w, { now, size, theme: themeOf(theme), locale, sources: on(data) });
        if (r.error || r.outside > 0) out.push(`${w.id} ${name} ${size.w}×${size.h} ${theme}: ${r.error ?? `${r.outside} px out`}`);
      }
  return out;
}

test('both widgets stay in their box, at every size and theme, with every case', () => {
  assert.deepEqual(spills(), []);
});

// Text is kept in by its ink, not its advance: some glyphs paint before their start or past their
// width, and round digits a little under the baseline (the times under the rain's bars).
test('and with the panel’s own fonts, the same on every system', { skip: PANEL_FONTS ? false : 'DejaVu not found' }, () => {
  assert.deepEqual(spills(panelTheme), []);
});

test('today: the high against the normal, what to wear, the UV', () => {
  const r = renderWidget(today, { now: morning, size: { w: 320, h: 240 }, sources: on(sample) });
  assert.deepEqual(r.texts, ['High 17° · low 6°', 'Madrid', '17°', '3° warmer than usual', 'Usually 14° (10° to 18°)', 'Coat · umbrella · sunglasses', 'Feels like 6° to 15° · rain 65%', 'UV 4, moderate · until 6:00 PM']);
  // Madrid's real 7 December, in the evening: tomorrow's 12° is normal; tonight asks for the warmest.
  const m = renderWidget(today, { now: recorded, size: { w: 480, h: 300 }, locale: 'es', sources: on(madrid) });
  assert.deepEqual(m.texts, ['Mañana: máx. 12° · mín. 1°', 'Madrid', '12°', 'Normal para la fecha', 'Lo normal: 10° (8° a 14°)', 'Abrigo, gorro y guantes', 'Sensación de \u22122° a 3°']);
  // In the afternoon, today's 14°: warmer than nine years in ten.
  const warm = renderWidget(today, { now: Date.parse('2026-12-07T16:00:00+01:00'), size: { w: 480, h: 300 }, sources: on(madrid) });
  assert.equal(warm.texts[3], 'Unusually warm for the date');
  // Without the normals (Shanghai: not read yet), the rest.
  assert.deepEqual(renderWidget(today, { now: recorded, size: { w: 320, h: 240 }, sources: on(shanghai) }).texts.slice(2), ['11°', 'Coat · umbrella', 'Feels like 7° to 9° · rain 71%']);
  // Imperial: °F, and the difference in °F.
  const f = renderWidget(today, { now: morning, size: { w: 320, h: 240 }, sources: on({ ...sample, units: 'imperial' }) });
  assert.deepEqual(f.texts.slice(0, 5), ['High 63° · low 43°', 'Madrid', '63°', '6° warmer than usual', 'Usually 56° (50° to 64°)']);
  // Small: a signed difference and the garment.
  assert.deepEqual(renderWidget(today, { now: morning, size: { w: 160, h: 90 }, sources: on(sample) }).texts, ['17°', '+3° vs usual', 'Coat']);
  // Switched off.
  assert.deepEqual(renderWidget(today, { now: morning, size: { w: 320, h: 240 }, sources: on(sample), options: { showWear: false, showUv: false } }).texts, ['High 17° · low 6°', 'Madrid', '17°', '3° warmer than usual', 'Usually 14° (10° to 18°)']);
  assert.deepEqual(renderWidget(today, { now: morning, sources: {}, demo: false }).texts, ['No forecast yet']);
});

test('rain: from when to when, until when, or nothing in two hours', () => {
  const r = renderWidget(rain, { now: morning, size: { w: 320, h: 200 }, sources: on(sample) });
  assert.deepEqual(r.texts, ['Next 2 hours', 'Rain', 'from 11:45 AM to 12:30 PM', '11:20 AM', '12:15 PM', '1:15 PM']);
  const s = renderWidget(rain, { now: recorded, size: { w: 1920, h: 462 }, locale: 'es', sources: on(shanghai) });
  assert.deepEqual(s.texts, ['Lluvia', 'hasta eso de las 01:00', '23:50', '00:45', '01:45']);
  const zh = renderWidget(rain, { now: recorded, size: { w: 160, h: 90 }, locale: 'zh-Hans', sources: on(shanghai) });
  assert.deepEqual(zh.texts, ['中雨', '约 01:00 停']);
  assert.deepEqual(renderWidget(rain, { now: recorded, size: { w: 320, h: 200 }, locale: 'de', sources: on(madrid) }).texts.slice(0, 3), ['Nächste 2 Stunden', 'Kein Regen', 'in den nächsten zwei Stunden']);
});

test('rain keeps quiet when dry, and hides then if asked', () => {
  const state = (s: 'idle' | 'visible', data: ContextData, now: number, options = {}) => widgetState(rain, s, { now, sources: on(data), options });
  assert.equal(state('idle', madrid, recorded), true);
  assert.equal(state('idle', shanghai, recorded), false);
  assert.equal(state('visible', madrid, recorded), true);
  assert.equal(state('visible', madrid, recorded, { onlyWhenRaining: true }), false);
  assert.equal(state('visible', shanghai, recorded, { onlyWhenRaining: true }), true);
  assert.equal(state('idle', sample, morning), false);
  assert.equal(state('idle', demoContext(morning, 'en', { dry: true }), morning), true);
});
