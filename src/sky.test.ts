// The sun and moon widgets: what they say at a given moment, that they stay
// in their box at every size (a Kindle page included), and the small words.
process.env.TZ = 'Europe/Madrid';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderWidget } from '@kiosko/sdk/testing';
import { moon, moonFacts } from './moon.ts';
import { signedLength } from './sky.ts';
import { sun, sunFacts } from './sun.ts';

const madrid = { latitude: 40.42, longitude: -3.7, placeName: 'Madrid' };
const sydney = { latitude: -33.87, longitude: 151.21, placeName: 'Sydney' };
const tromso = { latitude: 69.65, longitude: 18.96, placeName: 'Tromsø' };
// Monday 7 December 2026 in Madrid: the sun sets at 17:48.
const evening = Date.parse('2026-12-07T16:55:00+01:00');
const noon = Date.parse('2026-12-07T12:30:00+01:00');
const night = Date.parse('2026-12-07T23:10:00+01:00');
const june = Date.parse('2026-06-21T13:00:00+02:00');
const firstQuarter = Date.parse('2026-12-17T07:00:00+01:00');

const sizes = [
  { w: 120, h: 70 },
  { w: 160, h: 90 },
  { w: 320, h: 240 },
  { w: 200, h: 400 },
  { w: 480, h: 300 },
  { w: 800, h: 480 },
  { w: 1920, h: 462 },
  { w: 1920, h: 120 },
  { w: 600, h: 800 },
];

test('a signed change in the length of the day: seconds near a solstice, hours across a season', () => {
  assert.equal(signedLength(-57_000, 'en'), '\u221257\u00a0s');
  assert.equal(signedLength(92_000, 'es'), '+1\u00a0min\u00a032\u00a0s');
  assert.equal(signedLength(-(5 * 3600 + 40 * 60) * 1000, 'de'), '\u22125\u00a0Std.\u00a040\u00a0Min.');
  assert.equal(signedLength(3_600_000, 'zh-Hans'), '+1\u00a0小时');
  assert.equal(signedLength(12 * 60_000, 'zh-Hant'), '+12\u00a0分鐘');
});

test('both widgets stay in their box at every size, theme and place, day and night, the Arctic included', () => {
  // Every size in every theme, at the places and moments that change the layout; the big ones (slow to check) at fewer moments.
  const themes = ['midnight', 'paper', 'ink'];
  const spills: string[] = [];
  let i = 0;
  for (const w of [sun, moon])
    for (const [where, place] of Object.entries({ madrid, sydney, tromso }))
      for (const now of [evening, noon, night, june])
        for (const size of sizes) {
          if (size.w * size.h > 200_000 && now !== evening && now !== june) continue;
          const theme = themes[i++ % themes.length]!;
          const locale = size.w === 160 ? 'zh-Hant' : size.w === 200 ? 'de' : size.w === 120 ? 'zh-Hans' : 'en';
          const r = renderWidget(w, { now, size, theme, locale, options: place });
          if (r.error || r.outside > 0) spills.push(`${w.id} ${where} ${new Date(now).toISOString()} ${size.w}×${size.h} ${theme}: ${r.error ?? `${r.outside} px out`}`);
        }
  assert.deepEqual(spills, []);
});

test('the sun on a December evening in Madrid: the sunset close, the golden hour, the day against yesterday and June', () => {
  const r = renderWidget(sun, { now: evening, size: { w: 1920, h: 462 }, options: madrid });
  assert.deepEqual(r.texts, ['Sets in 54 min', 'Madrid', '8:24 AM', '5:48 PM', 'Golden hour 5:05–6:06 PM', '9 h 24 of daylight · \u221257\u00a0s vs yesterday', '\u22125\u00a0h\u00a040\u00a0min since Jun 21']);
  const es = renderWidget(sun, { now: evening, size: { w: 320, h: 240 }, locale: 'es', options: madrid });
  assert.deepEqual(es.texts, ['Se pone en 54 min', 'Madrid', '08:24', '17:48', 'Hora dorada 17:05–18:06', '9 h 24 de luz · \u221257\u00a0s que ayer']);
  // Small: what comes next, alone.
  assert.deepEqual(renderWidget(sun, { now: evening, size: { w: 160, h: 90 }, locale: 'de', options: madrid }).texts, ['Untergang in 54 Min.', '17:48']);
  // At night, tomorrow's sunrise, and tomorrow's golden hour said as such.
  const n = renderWidget(sun, { now: night, size: { w: 1920, h: 462 }, options: madrid });
  assert.equal(n.texts[0], 'Rises in 9 h 16');
  assert.match(n.texts[4]!, /^Golden hour 8:0\d–9:0\d AM \(tomorrow\)$/);
});

test('the sun in the Arctic: the polar night and the midnight sun, said in words', () => {
  const dec = renderWidget(sun, { now: noon, size: { w: 480, h: 300 }, options: tromso });
  assert.ok(dec.texts.includes('Polar night'), dec.texts.join(' | '));
  const jun = renderWidget(sun, { now: june, size: { w: 480, h: 300 }, locale: 'es', options: tromso });
  assert.ok(jun.texts.includes('Sol de medianoche'), jun.texts.join(' | '));
  assert.equal(sunFacts(tromso.latitude, tromso.longitude, noon).next, undefined);
});

test('without a place, it says where to set it', () => {
  assert.deepEqual(renderWidget(sun, { now: evening, demo: false }).texts, ['Set your place in Settings']);
  assert.deepEqual(renderWidget(moon, { now: evening, demo: false, locale: 'es' }).texts, ['Pon tu ubicación en Ajustes']);
});

test('the moon two days before the new moon: its name, how much is lit, the next rise and set, the next phases', () => {
  const r = renderWidget(moon, { now: evening, size: { w: 320, h: 240 }, options: madrid });
  // The set at 17:03 is tomorrow's: today's was at 16:21, and a bare 5:03 PM would read as in eight minutes.
  assert.deepEqual(r.texts, ['Waning crescent', '2% lit · New in 2 days', '8:09 AM', '5:03 PM tomorrow', 'Dec 9', 'New', 'Dec 17', 'First qtr', 'Dec 24', 'Full', 'Dec 30', 'Last qtr']);
  // In the morning the moonrise is still to come today.
  const m = renderWidget(moon, { now: Date.parse('2026-12-07T06:00:00+01:00'), size: { w: 320, h: 240 }, locale: 'es', options: madrid, theme: 'ink' });
  assert.deepEqual(m.texts.slice(0, 4), ['Menguante', '3\u00a0% iluminada · Nueva en 2 días', '07:07', '16:21']);
  // Small: the disc and how much is lit.
  assert.deepEqual(renderWidget(moon, { now: evening, size: { w: 160, h: 90 }, options: madrid }).texts, ['2%']);
  // No phases, no rise and set, when switched off.
  const bare = renderWidget(moon, { now: evening, size: { w: 320, h: 240 }, options: { ...madrid, showPhases: false, showRiseSet: false } });
  assert.deepEqual(bare.texts, ['Waning crescent', '2% lit · New in 2 days']);
});

test('the moon is called by a principal phase on its day, before and after its moment', () => {
  // The new moon is on 9 December at 01:52 in Madrid: the whole of the 9th is "New moon", the 8th still a crescent.
  assert.equal(moonFacts(madrid.latitude, madrid.longitude, Date.parse('2026-12-08T23:30:00+01:00')).moon.name, 'waning-crescent');
  assert.equal(moonFacts(madrid.latitude, madrid.longitude, Date.parse('2026-12-09T00:30:00+01:00')).moon.name, 'new');
  assert.equal(moonFacts(madrid.latitude, madrid.longitude, Date.parse('2026-12-09T22:00:00+01:00')).moon.name, 'new');
  assert.equal(moonFacts(madrid.latitude, madrid.longitude, Date.parse('2026-12-10T09:00:00+01:00')).moon.name, 'waxing-crescent');
  const full = renderWidget(moon, { now: Date.parse('2026-12-24T20:00:00+01:00'), size: { w: 320, h: 240 }, locale: 'es', options: madrid });
  assert.deepEqual(full.texts.slice(0, 2), ['Luna llena', '99\u00a0% iluminada · Llena hoy']);
});

test('the moon in the polar night does not rise: said so', () => {
  const r = renderWidget(moon, { now: noon, size: { w: 480, h: 300 }, options: tromso });
  assert.ok(r.texts.includes('Not today'), r.texts.join(' | '));
  assert.equal(moonFacts(tromso.latitude, tromso.longitude, noon).polar, 'down');
});

/** How bright the left and right halves of the small widget's disc are. */
function halves(place: typeof madrid): { left: number; right: number } {
  const r = renderWidget(moon, { now: firstQuarter, size: { w: 160, h: 90 }, options: place });
  const g = r.canvas.getContext('2d');
  const disc = Math.min(90 * 0.86, 160 * 0.45);
  const cx = r.box.x + disc / 2 + 2;
  const cy = r.box.y + 45;
  const sum = (x0: number) => {
    const px = g.getImageData(Math.round(x0), Math.round(cy - disc / 4), Math.round(disc / 4), Math.round(disc / 2)).data;
    let s = 0;
    for (let i = 0; i < px.length; i += 4) s += px[i]! + px[i + 1]! + px[i + 2]!;
    return s;
  };
  return { left: sum(cx - disc / 2 + disc * 0.15), right: sum(cx + disc * 0.1) };
}

test('the first quarter is lit on the right in the north and on the left in the south', () => {
  const north = halves(madrid);
  assert.ok(north.right > north.left * 3, JSON.stringify(north));
  const south = halves(sydney);
  assert.ok(south.left > south.right * 3, JSON.stringify(south));
});

test('the sun is repainted every minute (the countdown and where it is); the moon every quarter of an hour', () => {
  assert.equal(sun.redraw, 'minute');
  assert.deepEqual(moon.redraw, { everyMs: 15 * 60_000 });
});
