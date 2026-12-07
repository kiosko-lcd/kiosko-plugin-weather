/**
 * The sun and the moon over a place, computed here, with no network: when
 * they rise and set, the golden hours, the sun's height through the day,
 * how long the day is and how much it has grown or shrunk since the last
 * solstice, and the moon's next phases.
 *
 * The sun: NOAA's solar calculator equations (Jean Meeus, "Astronomical
 * Algorithms"; https://gml.noaa.gov/grad/solcalc/), as in
 * kiosko-plugin-world. `@loksly/weather-astro` has sunrise and sunset with a
 * shorter series, in the computer's time zone only, and no elevation: the
 * golden hours and the arc need it.
 *
 * The moon: the Astronomical Almanac's low-precision series (a few tenths of
 * a degree), enough for its rise and set to a few minutes and its phases to
 * half an hour.
 *
 * Events are found by sampling a day and refining each crossing by
 * bisection, which works the same at the equator and in the Arctic, where a
 * day may have no sunrise at all. Times are epoch ms; angles are degrees.
 */
const RAD = Math.PI / 180;
const sin = (d: number) => Math.sin(d * RAD);
const cos = (d: number) => Math.cos(d * RAD);
const norm360 = (d: number) => ((d % 360) + 360) % 360;
/** −180 … 180. */
const wrap180 = (d: number) => norm360(d + 180) - 180;

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

const julianDay = (at: number): number => at / DAY + 2_440_587.5;
const centuries = (at: number) => (julianDay(at) - 2_451_545) / 36_525;

/** Where the sun is: declination, the longitude it is overhead at, and its ecliptic longitude. */
export function sunAt(at: number): { declination: number; subLon: number; eclipticLon: number } {
  const T = centuries(at);
  const L0 = norm360(280.46646 + T * (36000.76983 + T * 0.0003032));
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) + sin(2 * M) * (0.019993 - 0.000101 * T) + sin(3 * M) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * sin(omega);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * cos(omega);
  const declination = Math.asin(sin(eps) * sin(lambda)) / RAD;
  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eqTime = (4 / RAD) * (y * sin(2 * L0) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L0) - 0.5 * y * y * sin(4 * L0) - 1.25 * e * e * sin(2 * M));
  const utcMin = (((at % DAY) + DAY) % DAY) / MINUTE;
  return { declination, subLon: wrap180((720 - utcMin - eqTime) / 4), eclipticLon: norm360(lambda) };
}

/** Greenwich mean sidereal time. */
function gmst(at: number): number {
  const jd = julianDay(at);
  const T = (jd - 2_451_545) / 36_525;
  return norm360(280.46061837 + 360.98564736629 * (jd - 2_451_545) + 0.000387933 * T * T - (T * T * T) / 38_710_000);
}

/** Where the moon is (seen from the Earth's centre) and how far through its month. */
export function moonAt(at: number): { declination: number; subLon: number; eclipticLon: number; illumination: number; waxing: boolean } {
  const T = centuries(at);
  const lam = norm360(
    218.32 + 481267.881 * T + 6.29 * sin(134.9 + 477198.85 * T) - 1.27 * sin(259.2 - 413335.38 * T) + 0.66 * sin(235.7 + 890534.23 * T) +
      0.21 * sin(269.9 + 954397.7 * T) - 0.19 * sin(357.5 + 35999.05 * T) - 0.11 * sin(186.6 + 966404.05 * T),
  );
  const beta = 5.13 * sin(93.3 + 483202.03 * T) + 0.28 * sin(228.2 + 960400.87 * T) - 0.28 * sin(318.3 + 6003.18 * T) - 0.17 * sin(217.6 - 407332.2 * T);
  const eps = 23.439 - 0.0130042 * T;
  const ra = norm360(Math.atan2(sin(lam) * cos(eps) - Math.tan(beta * RAD) * sin(eps), cos(lam)) / RAD);
  const declination = Math.asin(sin(beta) * cos(eps) + cos(beta) * sin(eps) * sin(lam)) / RAD;
  const dl = norm360(lam - sunAt(at).eclipticLon);
  const elongation = Math.acos(Math.max(-1, Math.min(1, cos(beta) * cos(dl)))) / RAD;
  return { declination, subLon: wrap180(ra - gmst(at)), eclipticLon: lam, illumination: (1 - cos(elongation)) / 2, waxing: dl < 180 };
}

/** Height over the horizon of a body overhead at (`declination`, `subLon`), seen from (`lat`, `lon`), without refraction. */
function heightOf(declination: number, subLon: number, lat: number, lon: number): number {
  const v = sin(lat) * sin(declination) + cos(lat) * cos(declination) * cos(lon - subLon);
  return Math.asin(Math.max(-1, Math.min(1, v))) / RAD;
}

/** The sun's height over the horizon (geometric: refraction is in the thresholds below). */
export function sunElevation(at: number, lat: number, lon: number): number {
  const s = sunAt(at);
  return heightOf(s.declination, s.subLon, lat, lon);
}

/** The moon's height over the horizon, from the Earth's centre. */
export function moonElevation(at: number, lat: number, lon: number): number {
  const m = moonAt(at);
  return heightOf(m.declination, m.subLon, lat, lon);
}

/** Sunrise and sunset: the top of the disc on the horizon, with refraction (−0.833°). */
export const SUN_HORIZON = -0.833;
/** The moon's, from the Earth's centre: its parallax lifts it, refraction and its radius lower it (Meeus, ch. 15). */
export const MOON_HORIZON = 0.125;
/** Golden hour: the sun low and warm, from 6° above the horizon to 4° below (as photographers' ephemerides take it). */
export const GOLDEN_TOP = 6;
export const GOLDEN_BOTTOM = -4;

export interface Crossing {
  at: number;
  /** Going up through the level (a rise), or down (a set). */
  up: boolean;
}

/**
 * When `f` crosses `level` between `from` and `to`: sampled every `step`,
 * each crossing refined by bisection to a few seconds.
 */
export function crossings(f: (at: number) => number, level: number, from: number, to: number, step = 10 * MINUTE): Crossing[] {
  const out: Crossing[] = [];
  let a = from;
  let fa = f(a) - level;
  while (a < to) {
    const b = Math.min(to, a + step);
    const fb = f(b) - level;
    if ((fa < 0 && fb >= 0) || (fa >= 0 && fb < 0)) {
      let lo = a;
      let hi = b;
      let flo = fa;
      for (let i = 0; i < 20 && hi - lo > 2000; i++) {
        const mid = (lo + hi) / 2;
        const fm = f(mid) - level;
        if ((flo < 0) === (fm < 0)) {
          lo = mid;
          flo = fm;
        } else hi = mid;
      }
      out.push({ at: Math.round((lo + hi) / 2), up: fa < 0 });
    }
    a = b;
    fa = fb;
  }
  return out;
}

/** A stretch of time: [from, to]. */
export type Span = [number, number];

export interface SunDay {
  /** The day's start (local midnight) and end. */
  start: number;
  end: number;
  rise?: number;
  set?: number;
  /** When the sun is highest, and how high. */
  noon: number;
  noonElevation: number;
  /** The sun up all day (polar day) or not at all (polar night). */
  polar?: 'day' | 'night';
  /** Morning and evening golden hours, as far as they fall in the day. */
  golden: Span[];
  /** How long the sun is up. */
  lengthMs: number;
}

/** The time `f` spends above `level` in [from, to], from its crossings. */
function timeAbove(f: (at: number) => number, level: number, from: number, to: number, cs: Crossing[]): number {
  let total = 0;
  let since = f(from) >= level ? from : undefined;
  for (const c of cs) {
    if (c.up) since = c.at;
    else if (since !== undefined) {
      total += c.at - since;
      since = undefined;
    }
  }
  if (since !== undefined) total += to - since;
  return total;
}

/** The sun on the day that starts at `start` (a local midnight; the day ends 24 h later, or at `end`). */
export function sunDay(start: number, lat: number, lon: number, end = start + DAY): SunDay {
  const f = (at: number) => sunElevation(at, lat, lon);
  const horizon = crossings(f, SUN_HORIZON, start, end);
  const rise = horizon.find((c) => c.up)?.at;
  const set = horizon.find((c) => !c.up && (rise === undefined || c.at > rise))?.at ?? horizon.find((c) => !c.up)?.at;
  // Highest point: the best of a coarse sampling, refined by halving the step.
  let noon = start;
  let best = -Infinity;
  for (let t = start; t <= end; t += 20 * MINUTE) {
    const e = f(t);
    if (e > best) [best, noon] = [e, t];
  }
  for (let step = 10 * MINUTE; step > 15_000; step /= 2) {
    for (const t of [noon - step, noon + step]) {
      const e = f(t);
      if (e > best) [best, noon] = [e, t];
    }
  }
  const lengthMs = timeAbove(f, SUN_HORIZON, start, end, horizon);
  const polar = horizon.length ? undefined : f(start) >= SUN_HORIZON ? 'day' : 'night';
  // Golden hours: the sun between the two levels, morning and evening.
  const marks = [...crossings(f, GOLDEN_TOP, start, end), ...crossings(f, GOLDEN_BOTTOM, start, end)].sort((a, b) => a.at - b.at);
  const golden: Span[] = [];
  const inGold = (t: number) => {
    const e = f(t);
    return e >= GOLDEN_BOTTOM && e <= GOLDEN_TOP;
  };
  let open = inGold(start) ? start : undefined;
  for (const m of marks) {
    const after = inGold(m.at + 1000);
    if (after && open === undefined) open = m.at;
    else if (!after && open !== undefined) {
      if (m.at - open > MINUTE) golden.push([open, m.at]);
      open = undefined;
    }
  }
  if (open !== undefined && end - open > MINUTE) golden.push([open, end]);
  return { start, end, ...(rise !== undefined ? { rise } : {}), ...(set !== undefined ? { set } : {}), noon, noonElevation: best, ...(polar ? { polar } : {}), golden, lengthMs };
}

export interface MoonDay {
  /** The first rise and set in the stretch. */
  rise?: number;
  set?: number;
  /** Every rise and set in it, in order. */
  events: Crossing[];
  /** Not up at all in it, or up all the time (far north and south). */
  polar?: 'up' | 'down';
}

/** The moon's rises and sets from `start` to `end` (a day by default). */
export function moonDay(start: number, lat: number, lon: number, end = start + DAY): MoonDay {
  const f = (at: number) => moonElevation(at, lat, lon);
  const events = crossings(f, MOON_HORIZON, start, end, 15 * MINUTE);
  const rise = events.find((c) => c.up)?.at;
  const set = events.find((c) => !c.up)?.at;
  if (!events.length) return { events, polar: f(start) >= MOON_HORIZON ? 'up' : 'down' };
  return { ...(rise !== undefined ? { rise } : {}), ...(set !== undefined ? { set } : {}), events };
}

/** The eight usual phase names, from new moon. */
export const PHASE_NAMES = ['new', 'waxing-crescent', 'first-quarter', 'waxing-gibbous', 'full', 'waning-gibbous', 'last-quarter', 'waning-crescent'] as const;

/** The mean length of the moon's cycle, new moon to new moon (synodic month), in days. */
export const SYNODIC_DAYS = 29.530589;

/**
 * The moon's phase now: 0 (new) … 0.5 (full) … 1, its lit fraction, and the
 * name of the stretch it is in: a crescent or a gibbous moon, waxing or
 * waning. The four principal phases are moments (see `nextPhases`); a widget
 * names the day after the one that falls on it.
 */
export function moonPhaseAt(at: number): { phase: number; illumination: number; waxing: boolean; name: (typeof PHASE_NAMES)[number] } {
  const m = moonAt(at);
  const phase = norm360(m.eclipticLon - sunAt(at).eclipticLon) / 360;
  return { phase, illumination: m.illumination, waxing: m.waxing, name: PHASE_NAMES[Math.min(3, Math.floor(phase * 4)) * 2 + 1]! };
}

export const PHASES = ['new', 'first-quarter', 'full', 'last-quarter'] as const;
export type PhaseKind = (typeof PHASES)[number];

/** The moon's angle from the sun along the ecliptic, 0 (new) … 360. */
const elongationAt = (at: number) => norm360(moonAt(at).eclipticLon - sunAt(at).eclipticLon);

/** The next `count` principal phases (new, first quarter, full, last quarter) after `from`. */
export function nextPhases(from: number, count = 4): { kind: PhaseKind; at: number }[] {
  const out: { kind: PhaseKind; at: number }[] = [];
  const step = 6 * HOUR;
  // A quarter of a cycle per phase, and a cycle to spare.
  const until = from + (count / 4 + 1) * SYNODIC_DAYS * DAY;
  for (let a = from; out.length < count && a < until; a += step) {
    const b = a + step;
    const ea = elongationAt(a);
    const eb = elongationAt(b);
    PHASES.forEach((kind, i) => {
      const target = i * 90;
      const da = wrap180(ea - target);
      const db = wrap180(eb - target);
      if (da < 0 && db >= 0 && db - da < 90) {
        let lo = a;
        let hi = b;
        for (let k = 0; k < 24 && hi - lo > 10_000; k++) {
          const mid = (lo + hi) / 2;
          if (wrap180(elongationAt(mid) - target) < 0) lo = mid;
          else hi = mid;
        }
        out.push({ kind, at: Math.round((lo + hi) / 2) });
      }
    });
  }
  return out.sort((x, y) => x.at - y.at).slice(0, count);
}

/** The last solstice before `at`: June's (the sun at 90° of ecliptic longitude) or December's (270°). */
export function lastSolstice(at: number): { kind: 'june' | 'december'; at: number } {
  const lon = (t: number) => sunAt(t).eclipticLon;
  let best: { kind: 'june' | 'december'; at: number } | undefined;
  for (const [kind, target] of [['june', 90], ['december', 270]] as const) {
    // The sun moves about a degree a day: go back by days to the crossing, then halve.
    const back = norm360(lon(at) - target) / 0.9856 * DAY;
    let lo = at - back - 3 * DAY;
    let hi = at - back + 3 * DAY;
    for (let k = 0; k < 40 && hi - lo > 30_000; k++) {
      const mid = (lo + hi) / 2;
      if (wrap180(lon(mid) - target) < 0) lo = mid;
      else hi = mid;
    }
    const t = Math.round((lo + hi) / 2);
    if (t <= at && (!best || t > best.at)) best = { kind, at: t };
  }
  return best!;
}

/** Local midnight (the computer's time zone, Kiosko's) of the day of `at`, and `days` after. */
export function dayStart(at: number, days = 0): number {
  const d = new Date(at);
  d.setHours(0, 0, 0, 0);
  if (days) d.setDate(d.getDate() + days);
  return d.getTime();
}
