import test from 'node:test';
import assert from 'node:assert';
import { InstallCounter, chileDay, DAY_PREFIX } from '../core/install-counter.js';

// Fake Durable Object state: storage, plus blockConcurrencyWhile that runs one callback at a time.
function fakeState() {
  const data = new Map();
  let chain = Promise.resolve();
  return {
    storage: { get: async k => data.get(k), put: async (k, v) => { data.set(k, v); } },
    blockConcurrencyWhile(fn) { const run = chain.then(fn); chain = run.catch(() => {}); return run; }
  };
}
function fakeKV(initial) {
  const data = new Map(initial == null ? [] : [['installs', String(initial)]]);
  return { get: async k => { await new Promise(r => setTimeout(r, 1)); return data.get(k) ?? null; },
    put: async (k, v) => { await new Promise(r => setTimeout(r, 1)); data.set(k, v); }, data };
}

test('install counter: 20 installs at once add 20, starting from what KV had counted', async () => {
  const kv = fakeKV(126);
  const counter = new InstallCounter(fakeState(), { STATS: kv });
  const post = () => counter.fetch(new Request('https://counter/add', { method: 'POST' }));
  const replies = await Promise.all(Array.from({ length: 20 }, post));
  const totals = (await Promise.all(replies.map(r => r.json()))).map(d => d.installs).sort((a, b) => a - b);
  assert.deepStrictEqual(totals, Array.from({ length: 20 }, (_, i) => 127 + i));
  assert.strictEqual(kv.data.get('installs'), '146');
  assert.strictEqual((await counter.fetch(new Request('https://counter/add'))).status, 405);
});

test('install counter: an empty KV starts at 1', async () => {
  const counter = new InstallCounter(fakeState(), { STATS: fakeKV(null) });
  assert.strictEqual(await counter.add(), 1);
});

test('install counter: keeps a daily record by platform and country, and failed installs apart', async () => {
  const kv = fakeKV(10);
  const counter = new InstallCounter(fakeState(), { STATS: kv });
  const post = info => counter.fetch(new Request('https://counter/add', { method: 'POST', body: JSON.stringify(info) }));
  await Promise.all([
    post({ ok: true, platform: 'stremio', country: 'CL' }),
    post({ ok: true, platform: 'nuvio', country: 'GB' }),
    post({ ok: true, platform: 'stremio', country: 'CL' }),
    post({ ok: false, platform: 'stremio', country: 'US' }),
    post({ ok: true, platform: 'stremio', country: 'not-a-code' })
  ]);
  assert.strictEqual(kv.data.get('installs'), '14');   // the failed one is not counted
  const day = JSON.parse(kv.data.get(DAY_PREFIX + chileDay()));
  assert.deepStrictEqual(day, { ok: 4, failed: 1, stremio: 3, nuvio: 1, countries: { CL: 2, GB: 1, '??': 1 } });
  assert.match(chileDay(new Date('2026-12-20T02:00:00Z')), /^2026-12-19$/);   // 23:00 in Chile
});

test('install counter: counts each add-on once per install, and later additions or outgoing links without adding an install', async () => {
  const kv = fakeKV(10);
  const counter = new InstallCounter(fakeState(), { STATS: kv });
  const post = info => counter.fetch(new Request('https://counter/add', { method: 'POST', body: JSON.stringify(info) }));
  await post({ ok: true, platform: 'stremio', country: 'CL', addons: ['aiostreams', 'hdhub', 'hdhub'] });
  await post({ ok: true, platform: 'nuvio', country: 'CL', addons: ['aiostreams'] });
  await post({ ok: false, platform: 'nuvio', country: 'CL', addons: ['fenixflix'] });
  await post({ install: false, addons: ['hdhub', 'https://example.com/?key=secret', '__proto__', 7] });
  await post({ install: false, link: 'subtitlesync' });
  await post({ install: false, link: 'https://example.com/' });
  const day = JSON.parse(kv.data.get(DAY_PREFIX + chileDay()));
  assert.deepStrictEqual(day, { ok: 2, failed: 1, stremio: 1, nuvio: 1, countries: { CL: 2 },
    addons: { aiostreams: 2, hdhub: 2 }, links: { subtitlesync: 1 } });
  assert.strictEqual(kv.data.get('installs'), '12');
});
