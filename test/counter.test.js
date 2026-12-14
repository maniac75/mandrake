import test from 'node:test';
import assert from 'node:assert';
import { InstallCounter } from '../core/install-counter.js';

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
