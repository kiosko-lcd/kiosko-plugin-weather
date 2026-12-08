// The sun and moon worked out here, against the US Naval Observatory's
// answers for the same places and days (src/fixtures/usno-*.json, recorded
// from aa.usno.navy.mil/api: public domain).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY, GOLDEN_BOTTOM, GOLDEN_TOP, HOUR, lastSolstice, moonDay, moonPhaseAt, nextPhases, sunDay, sunElevation, type PhaseKind } from './astro.ts';

type Usno = {
  geometry: { coordinates: [number, number] };
  properties: { data: { year: number; month: number; day: number; tz: number; curphase: string; fracillum: string; sundata: { phen: string; time: string | null }[]; moondata: { phen: string; time: string | null }[] } };
};
const usno = (name: string): Usno => JSON.parse(readFileSync(new URL(`fixtures/usno-${name}.json`, import.meta.url), 'utf8'));

/** The day of a USNO answer: its local midnight, as an instant, and its events as instants. */
function day(name: string) {
  const u = usno(name);
  const d = u.properties.data;
  const [lon, lat] = u.geometry.coordinates;
  const start = Date.UTC(d.year, d.month - 1, d.day) - d.tz * HOUR;
  const at = (hhmm: string) => start + Number(hhmm.slice(0, 2)) * HOUR + Number(hhmm.slice(3)) * 60_000;
  const find = (list: { phen: string; time: string | null }[], phen: string) => {
    const e = list.find((x) => x.phen === phen);
    return e?.time ? at(e.time) : undefined;
  };
  return { d, lat, lon, start, sun: { rise: find(d.sundata, 'Rise'), set: find(d.sundata, 'Set') }, moon: { rise: find(d.moondata, 'Rise'), set: find(d.moondata, 'Set') } };
}

const minutes = (a: number | undefined, b: number | undefined) => (a === undefined || b === undefined ? Infinity : Math.abs(a - b) / 60_000);
const hhmm = (t: number | undefined, tz: number) => (t === undefined ? '—' : new Date(t + tz * HOUR).toISOString().slice(11, 16));

test('sunrise and sunset within two minutes of the Naval Observatory, north and south, summer and winter', () => {
  for (const name of ['madrid-2026-12-07', 'madrid-2026-06-21', 'shanghai-2026-12-07', 'sydney-2026-12-07']) {
    const x = day(name);
    const s = sunDay(x.start, x.lat, x.lon);
    assert.ok(minutes(s.rise, x.sun.rise) <= 2, `${name} rise ${hhmm(s.rise, x.d.tz)} vs ${hhmm(x.sun.rise, x.d.tz)}`);
    assert.ok(minutes(s.set, x.sun.set) <= 2, `${name} set ${hhmm(s.set, x.d.tz)} vs ${hhmm(x.sun.set, x.d.tz)}`);
    assert.equal(s.polar, undefined);
    // The length of the day is the time between them.
    assert.ok(Math.abs(s.lengthMs - (s.set! - s.rise!)) < 60_000, name);
  }
  // Madrid, the shortest days of the year: 9 h 24.
  const m = day('madrid-2026-12-07');
  assert.equal(Math.round(sunDay(m.start, m.lat, m.lon).lengthMs / 60_000), 9 * 60 + 24);
});

test('in the Arctic: the midnight sun in June, the polar night in December', () => {
  const june = day('tromso-2026-06-21');
  assert.equal(june.d.sundata[0]!.phen, 'Object continuously above the Horizon');
  const sj = sunDay(june.start, june.lat, june.lon);
  assert.equal(sj.polar, 'day');
  assert.equal(sj.rise, undefined);
  assert.equal(sj.lengthMs, DAY);
  const dec = day('tromso-2026-12-07');
  assert.equal(dec.d.sundata[0]!.phen, 'Object continuously below the Horizon');
  const sd = sunDay(dec.start, dec.lat, dec.lon);
  assert.equal(sd.polar, 'night');
  assert.equal(sd.lengthMs, 0);
  assert.ok(sd.noonElevation < 0);
});

test('the golden hours: the sun between 6° above and 4° below the horizon, around sunrise and sunset', () => {
  const x = day('madrid-2026-12-07');
  const s = sunDay(x.start, x.lat, x.lon);
  assert.equal(s.golden.length, 2);
  const [morning, evening] = s.golden as [[number, number], [number, number]];
  assert.ok(morning[0] < s.rise! && s.rise! < morning[1]);
  assert.ok(evening[0] < s.set! && s.set! < evening[1]);
  for (const [t, level] of [[morning[0], GOLDEN_BOTTOM], [morning[1], GOLDEN_TOP], [evening[0], GOLDEN_TOP], [evening[1], GOLDEN_BOTTOM]] as const) {
    assert.ok(Math.abs(sunElevation(t, x.lat, x.lon) - level) < 0.05, `${hhmm(t, 1)}: ${sunElevation(t, x.lat, x.lon)}`);
  }
  // In June the sun climbs fast: the golden hour is shorter than in December.
  const j = day('madrid-2026-06-21');
  const sj = sunDay(j.start, j.lat, j.lon);
  assert.ok(sj.golden[0]![1] - sj.golden[0]![0] < morning[1] - morning[0]);
});

test('moonrise and moonset within three minutes of the Naval Observatory; none in the polar night', () => {
  for (const name of ['madrid-2026-12-07', 'madrid-2026-06-21', 'shanghai-2026-12-07', 'sydney-2026-12-07', 'tromso-2026-06-21']) {
    const x = day(name);
    const m = moonDay(x.start, x.lat, x.lon);
    assert.ok(minutes(m.rise, x.moon.rise) <= 3, `${name} moonrise ${hhmm(m.rise, x.d.tz)} vs ${hhmm(x.moon.rise, x.d.tz)}`);
    assert.ok(minutes(m.set, x.moon.set) <= 3, `${name} moonset ${hhmm(m.set, x.d.tz)} vs ${hhmm(x.moon.set, x.d.tz)}`);
  }
  const dec = day('tromso-2026-12-07');
  assert.equal(dec.d.moondata[0]!.phen, 'Object continuously below the Horizon');
  const m = moonDay(dec.start, dec.lat, dec.lon);
  assert.equal(m.polar, 'down');
  assert.deepEqual(m.events, []);
});

test('the next eight principal phases within half an hour of the Naval Observatory', () => {
  const u = JSON.parse(readFileSync(new URL('fixtures/usno-phases-2026-12-07.json', import.meta.url), 'utf8')) as { phasedata: { year: number; month: number; day: number; time: string; phase: string }[] };
  const kinds: Record<string, PhaseKind> = { 'New Moon': 'new', 'First Quarter': 'first-quarter', 'Full Moon': 'full', 'Last Quarter': 'last-quarter' };
  const ours = nextPhases(Date.UTC(2026, 11, 7), 8);
  assert.equal(ours.length, 8);
  u.phasedata.forEach((p, i) => {
    const at = Date.UTC(p.year, p.month - 1, p.day, Number(p.time.slice(0, 2)), Number(p.time.slice(3)));
    assert.equal(ours[i]!.kind, kinds[p.phase]);
    assert.ok(minutes(ours[i]!.at, at) <= 30, `${p.phase} ${new Date(ours[i]!.at).toISOString()} vs ${p.year}-${p.month}-${p.day} ${p.time}`);
  });
});

test('the phase now: how much is lit and its name, as the Naval Observatory says', () => {
  for (const name of ['madrid-2026-12-07', 'shanghai-2026-12-07', 'sydney-2026-12-07']) {
    const x = day(name);
    // USNO gives the lit fraction at noon, local time.
    const p = moonPhaseAt(x.start + 12 * HOUR);
    assert.ok(Math.abs(p.illumination * 100 - Number.parseInt(x.d.fracillum)) <= 1.5, `${name}: ${p.illumination}`);
    assert.equal(p.name, 'waning-crescent', name);
    assert.equal(p.waxing, false);
  }
  // Twelve hours before the first quarter (June 21, 21:55 UT), 45 % lit: still a crescent, as the Observatory says.
  const j = day('madrid-2026-06-21');
  const p = moonPhaseAt(j.start + 12 * HOUR);
  assert.equal(j.d.curphase, 'Waxing Crescent');
  assert.equal(p.name, 'waxing-crescent');
  assert.ok(Math.abs(p.illumination * 100 - 45) <= 1.5);
  assert.equal(p.waxing, true);
  // Two days later, a gibbous moon.
  assert.equal(moonPhaseAt(j.start + 60 * HOUR).name, 'waxing-gibbous');
});

test('the last solstice, within five minutes of the Naval Observatory', () => {
  const u = JSON.parse(readFileSync(new URL('fixtures/usno-seasons-2026.json', import.meta.url), 'utf8')) as { data: { year: number; month: number; day: number; time: string; phenom: string }[] };
  const [june, december] = u.data.filter((x) => x.phenom === 'Solstice').map((x) => Date.UTC(x.year, x.month - 1, x.day, Number(x.time.slice(0, 2)), Number(x.time.slice(3)))) as [number, number];
  const a = lastSolstice(Date.UTC(2026, 11, 7));
  assert.equal(a.kind, 'june');
  assert.ok(minutes(a.at, june) <= 5, new Date(a.at).toISOString());
  const b = lastSolstice(Date.UTC(2027, 0, 15));
  assert.equal(b.kind, 'december');
  assert.ok(minutes(b.at, december) <= 5, new Date(b.at).toISOString());
  // On the day itself, an hour after: that one.
  assert.equal(lastSolstice(december + HOUR).kind, 'december');
  assert.equal(lastSolstice(december - HOUR).kind, 'june');
});
