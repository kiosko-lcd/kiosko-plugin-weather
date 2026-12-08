/**
 * The pictures of the weather in context and of the sun and moon widgets in
 * docs/ (the README and the store), painted by Kiosko's own compositor with
 * the widgets' samples and sample places (Madrid, Shanghai, Taipei, as the
 * forecast's): a card per widget, a 1920×462 bar, a small tile, a Kindle page
 * in the e-ink theme, and the polar night. docs/forecast.png is not painted
 * here.
 *
 * Each picture is painted in its place's time zone (the widgets say times in
 * the computer's), so the script runs itself once per zone:
 *
 *   node --conditions=source scripts/screenshots.ts [folder]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Registry, composePage, normalize, type Page } from '@kiosko/core';
import { themeById } from '@kiosko/sdk';
import core from '@kiosko/plugin-core';
import plugin from '../src/index.ts';
import { demoPlace } from '../src/sky.ts';

type Shot = { file: string; type: string; w: number; h: number; locale: string; theme: string; tz: string; at: string; options?: Record<string, unknown> };
const shots: Shot[] = [
  // A December afternoon in Madrid: the sun about to set, in its golden hour.
  { file: 'sun.png', type: 'weather/sun', w: 320, h: 240, locale: 'en', theme: 'midnight', tz: 'Europe/Madrid', at: '2026-12-07T16:55:00' },
  { file: 'sun-bar.png', type: 'weather/sun', w: 1920, h: 462, locale: 'es', theme: 'midnight', tz: 'Europe/Madrid', at: '2026-12-07T16:55:00' },
  { file: 'sun-small.png', type: 'weather/sun', w: 160, h: 90, locale: 'de', theme: 'graphite', tz: 'Europe/Madrid', at: '2026-12-08T07:41:00' },
  { file: 'sun-kindle.png', type: 'weather/sun', w: 600, h: 800, locale: 'en', theme: 'ink', tz: 'Europe/Madrid', at: '2026-12-07T11:20:00' },
  { file: 'sun-zh.png', type: 'weather/sun', w: 480, h: 300, locale: 'zh-Hans', theme: 'midnight', tz: 'Asia/Shanghai', at: '2026-12-07T14:30:00' },
  { file: 'sun-polar-night.png', type: 'weather/sun', w: 480, h: 300, locale: 'en', theme: 'midnight', tz: 'Europe/Oslo', at: '2026-12-07T12:00:00', options: { latitude: 69.65, longitude: 18.96, placeName: 'Tromsø' } },
  // The weather in context, with its sample: a mild morning, 3° above normal, a shower in half an hour.
  { file: 'today.png', type: 'weather/today', w: 320, h: 240, locale: 'en', theme: 'midnight', tz: 'Europe/Madrid', at: '2026-12-07T11:20:00', options: {} },
  { file: 'today-bar.png', type: 'weather/today', w: 1920, h: 462, locale: 'es', theme: 'midnight', tz: 'Europe/Madrid', at: '2026-12-07T11:20:00', options: {} },
  { file: 'today-kindle.png', type: 'weather/today', w: 600, h: 800, locale: 'de', theme: 'ink', tz: 'Europe/Madrid', at: '2026-12-07T11:20:00', options: {} },
  { file: 'today-small.png', type: 'weather/today', w: 160, h: 90, locale: 'zh-Hant', theme: 'midnight', tz: 'Asia/Taipei', at: '2026-12-07T11:20:00', options: {} },
  { file: 'rain.png', type: 'weather/rain', w: 320, h: 200, locale: 'en', theme: 'midnight', tz: 'Europe/Madrid', at: '2026-12-07T11:20:00', options: {} },
  { file: 'rain-bar.png', type: 'weather/rain', w: 1920, h: 462, locale: 'de', theme: 'midnight', tz: 'Europe/Madrid', at: '2026-12-07T11:20:00', options: {} },
  { file: 'rain-small.png', type: 'weather/rain', w: 160, h: 90, locale: 'zh-Hans', theme: 'midnight', tz: 'Asia/Shanghai', at: '2026-12-07T11:20:00', options: {} },
  // A waxing gibbous moon a few days before the full moon.
  { file: 'moon.png', type: 'weather/moon', w: 320, h: 240, locale: 'en', theme: 'midnight', tz: 'Europe/Madrid', at: '2026-12-20T19:30:00' },
  { file: 'moon-bar.png', type: 'weather/moon', w: 1920, h: 462, locale: 'de', theme: 'midnight', tz: 'Europe/Madrid', at: '2026-12-20T19:30:00' },
  { file: 'moon-small.png', type: 'weather/moon', w: 160, h: 90, locale: 'es', theme: 'midnight', tz: 'Europe/Madrid', at: '2026-12-20T19:30:00' },
  { file: 'moon-kindle.png', type: 'weather/moon', w: 600, h: 800, locale: 'zh-Hant', theme: 'ink', tz: 'Asia/Taipei', at: '2026-12-20T20:00:00' },
];

const outDir = process.argv[2] ? process.argv[2].replace(/\/?$/, '/') : fileURLToPath(new URL('../docs/', import.meta.url));
const zone = process.env.KIOSKO_SHOTS_TZ;
if (!zone) {
  // Once per time zone, each run with its own.
  for (const tz of new Set(shots.map((s) => s.tz))) {
    execFileSync(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), outDir], { stdio: 'inherit', env: { ...process.env, TZ: tz, KIOSKO_SHOTS_TZ: tz } });
  }
} else {
  const registry = new Registry();
  registry.add(core);
  registry.add(plugin);
  mkdirSync(outDir, { recursive: true });
  for (const s of shots.filter((x) => x.tz === zone)) {
    const cfg = normalize({ locale: s.locale, theme: s.theme });
    const theme = themeById(s.theme);
    const page: Page = {
      id: 'p',
      name: 'p',
      grid: { cols: 1, rows: 1, gap: 0, padding: 0 },
      gravity: 'none',
      background: { color: theme.colors.bg },
      tiles: [{ id: 't', x: 0, y: 0, w: 1, h: 1, widgets: [{ id: 'w', type: s.type, options: s.options ?? demoPlace(s.locale) }], rotateMs: 0, chrome: 'auto' }],
    };
    const r = composePage({
      cfg,
      screen: { width: s.w, height: s.h, pixelShift: { enabled: false, amplitude: 0, periodMs: 1 } },
      page,
      theme,
      registry,
      now: Date.parse(s.at),
      working: true,
      dataOf: () => undefined,
      sourcesOf: () => ({}),
      preview: true,
      demo: true,
      noShift: true,
    });
    writeFileSync(outDir + s.file, r.canvas.toBuffer('image/png'));
    console.log(outDir + s.file);
  }
}
