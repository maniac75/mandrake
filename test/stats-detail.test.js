import test from 'node:test';
import assert from 'node:assert';
import worker from '../worker.js';

function fakeKV(entries) {
  const data = new Map(Object.entries(entries));
  return {
    get: async (k, type) => { const v = data.get(k); return v == null ? null : type === 'json' ? JSON.parse(v) : v; },
    list: async ({ prefix }) => ({ keys: [...data.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true })
  };
}

test('public stats: joins saved days and daily records, by app and country, without failed installs', async () => {
  const env = { STATS: fakeKV({
    installs: '262',
    'installs-past:2026-12-18': JSON.stringify({ ok: 23, failed: 2, stremio: 17, nuvio: 6, countries: { GB: 7, US: 6, '??': 10 } }),
    'installs-past:2026-12-19': JSON.stringify({ ok: 17, failed: 0, stremio: 16, nuvio: 1, countries: { BR: 6, GB: 3, '??': 8 } }),
    'installs-day:2026-12-19': JSON.stringify({ ok: 2, failed: 1, stremio: 1, nuvio: 1, countries: { CL: 1, GB: 1 } }),
    'addon-watchdog': '{}'
  }) };
  const res = await worker.fetch(new Request('https://mandrake.maniac75.com/api/stats/detail'), env, { waitUntil() {} });
  assert.strictEqual(res.status, 200);
  const d = await res.json();
  assert.strictEqual(d.installs, 401);
  assert.deepStrictEqual(d.days, [{ day: '2026-12-18', installs: 23 }, { day: '2026-12-19', installs: 19 }]);
  assert.deepStrictEqual(d.apps, { stremio: 34, nuvio: 8 });
  assert.deepStrictEqual(d.countries, [['GB', 11], ['US', 6], ['BR', 6], ['CL', 1]].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
  assert.ok(!JSON.stringify(d).includes('failed'));
});
