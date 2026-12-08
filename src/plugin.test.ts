import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import plugin from './index.ts';
import { AGENT, VERSION } from './version.ts';

const json = (file: string) => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));

test('one version everywhere: package.json, the manifest and the plugin', () => {
  const pkg = json('package.json');
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.equal(plugin.version, pkg.version);
  assert.equal(json('kiosko-manifest.json').version, pkg.version);
  assert.equal(VERSION, pkg.version);
  assert.equal(AGENT, `kiosko-plugin-weather/${pkg.version}`);
  assert.equal(pkg.kiosko.id, plugin.id);
  assert.equal(pkg.kiosko.sdk, plugin.sdk);
  assert.deepEqual(pkg.kiosko.languages, plugin.languages);
});

test('the sun and the moon are worked out here: no network of their own, no source; the context reads its own source', () => {
  assert.deepEqual(plugin.permissions, { network: ['api.open-meteo.com', 'archive-api.open-meteo.com'] });
  for (const id of ['sun', 'moon']) {
    const w = plugin.widgets?.find((x) => x.id === id);
    assert.ok(w, id);
    assert.ok(w.demo, id);
    assert.equal(w.sources, undefined, id);
    assert.equal(w.fetch, undefined, id);
  }
  // The rain alone never asks the 30 years: only Today in context reads the normals.
  for (const [id, sources] of [['today', ['weather/context', 'weather/normals']], ['rain', ['weather/context']]] as const) {
    const w = plugin.widgets?.find((x) => x.id === id);
    assert.ok(w?.demo, id);
    assert.deepEqual(w.sources, sources, id);
  }
  assert.deepEqual((plugin.sources ?? []).map((s) => s.id), ['current', 'context', 'normals']);
  assert.deepEqual(plugin.sources?.find((s) => s.id === 'normals')?.sources, ['weather/context']);
});

test('every text the person sees is in the five languages', () => {
  const langs = ['en', 'es', 'de', 'zh-Hans', 'zh-Hant'];
  const missing: string[] = [];
  const walk = (v: unknown, path: string) => {
    if (!v || typeof v !== 'object') return;
    const o = v as Record<string, unknown>;
    if ('en' in o && typeof o.en === 'string') {
      for (const l of langs) if (typeof o[l] !== 'string' || !(o[l] as string).trim()) missing.push(`${path}.${l}`);
      return;
    }
    for (const [k, x] of Object.entries(o)) if (typeof x !== 'function') walk(x, `${path}.${k}`);
  };
  walk(plugin, 'plugin');
  assert.deepEqual(missing, []);
});
