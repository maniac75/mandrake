// Copying watched history between Nuvio profiles, offline with a simulated account.
import test from 'node:test';
import assert from 'node:assert';
import core from '../core.js';

const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const TOKEN = b64({ alg: 'none' }) + '.' + b64({ sub: 'u1', email: 'a@b.cl', exp: 4102444800 }) + '.x';
const movie = (id, at = 1000000) => ({ content_id: id, content_type: 'movie', title: id, season: null, episode: null, watched_at: at });
const ep = (id, s, e, at = 1000000) => ({ content_id: id, content_type: 'series', title: id, season: s, episode: e, watched_at: at });
const same = (a, k) => a.content_id === k.content_id && (a.season ?? null) === (k.season ?? null) && (a.episode ?? null) === (k.episode ?? null);

async function nuvio(store, run, hooks = {}) {
  const calls = [], original = globalThis.fetch, err = console.error, log = console.log;
  console.error = console.log = () => {};
  globalThis.fetch = async (url, opt = {}) => {
    const fn = String(url).split('/').pop().split('?')[0], b = opt.body ? JSON.parse(opt.body) : {};
    calls.push({ fn, b });
    if (hooks[fn]) { const r = hooks[fn](b, calls); if (r) return r; }
    if (fn === 'sync_pull_profiles') return J(Object.keys(store).map(i => ({ profile_index: Number(i), name: 'P' + i })));
    if (fn === 'sync_pull_watched_items') return J(store[b.p_profile_id].slice((b.p_page - 1) * b.p_page_size, b.p_page * b.p_page_size));
    if (fn === 'sync_push_watched_items') { store[b.p_profile_id].push(...b.p_items); return J(null); }
    if (fn === 'sync_delete_watched_items') { store[b.p_profile_id] = store[b.p_profile_id].filter(r => !b.p_keys.some(k => same(r, k))); return J(null); }
    return J({ error: 'sin simular' }, 500);
  };
  const api = async (path, extra) => core.handleApi('POST', '/api/nuvio-watched-' + path,
    { platform: 'nuvio', email: 'a@b.cl', password: 'x', nuvioToken: TOKEN, sourceProfile: 1, targetProfile: 2, ...extra });
  try { return await run(api, calls); } finally { globalThis.fetch = original; console.error = err; console.log = log; }
}

test('visto: la vista previa solo lee y cuenta lo que falta', () => {
  const store = { 1: [movie('tt1'), movie('tt2'), ep('tt3', 1, 1)], 2: [movie('tt1', 5)] };
  return nuvio(store, async (api, calls) => {
    const { status, body } = await api('preview');
    assert.strictEqual(status, 200);
    assert.deepStrictEqual([body.source, body.target, body.movies, body.episodes], [3, 1, 1, 1]);
    assert.ok(calls.every(c => c.fn.startsWith('sync_pull_')));
  });
});

test('visto: copia solo lo que falta, con su fecha, y no toca el origen ni lo que ya estaba', () => {
  const store = { 1: [movie('tt1', 9000000), ep('tt3', 0, 1, 777)], 2: [movie('tt1', 5), movie('own', 6)] };
  const source = structuredClone(store[1]);
  return nuvio(store, async (api, calls) => {
    assert.deepStrictEqual((await api('copy')).body, { ok: true, sent: 1, remaining: 0 });
    assert.deepStrictEqual(store[1], source);
    assert.deepStrictEqual(store[2], [movie('tt1', 5), movie('own', 6), ep('tt3', 0, 1, 777)]);
    assert.strictEqual((await api('copy')).body.sent, 0, 'a second copy adds nothing');
    assert.strictEqual(calls.filter(c => c.fn === 'sync_push_watched_items').length, 1);
  });
});

test('visto: historial largo, por partes y con pocas llamadas por solicitud', () => {
  const store = { 1: Array.from({ length: 9500 }, (_, i) => ep('tt9', 1, i + 1)), 2: [] };
  return nuvio(store, async (api, calls) => {
    let rounds = 0, r;
    do { const from = calls.length; r = (await api('copy')).body; rounds++; assert.ok(calls.length - from < 45); } while (r.remaining);
    assert.strictEqual(rounds, 3);
    assert.strictEqual(store[2].length, 9500);
    assert.strictEqual((await api('preview')).body.missing.length, 0);
  });
});

test('visto: deshacer quita solo lo agregado y respeta lo que la persona vio después', () => {
  const store = { 1: [movie('tt1'), movie('tt2'), ep('tt3', 1, 1)], 2: [movie('own')] };
  return nuvio(store, async api => {
    const items = (await api('preview')).body.missing;
    await api('copy');
    store[2].find(r => r.content_id === 'tt2').watched_at = 99000000;
    const { body } = await api('undo', { items });
    assert.deepStrictEqual(body, { ok: true, removed: 2, remaining: 0, kept: 1 });
    assert.deepStrictEqual(store[2].map(r => r.content_id), ['own', 'tt2']);
  });
});

test('visto: deshacer no arriesga los episodios propios de una serie marcada completa', () => {
  const whole = { ...ep('tt5', null, null) };
  const store = { 1: [whole], 2: [ep('tt5', 1, 1, 3)] };
  return nuvio(store, async (api, calls) => {
    const items = (await api('preview')).body.missing;
    await api('copy');
    assert.deepStrictEqual((await api('undo', { items })).body, { ok: true, removed: 0, remaining: 0, kept: 1 });
    assert.ok(!calls.some(c => c.fn === 'sync_delete_watched_items'));
  });
});

test('visto: ante una lectura dudosa o un perfil inválido no escribe nada', async () => {
  const fresh = () => ({ 1: [movie('tt1')], 2: [] });
  const wrote = calls => calls.some(c => /push_watched|delete_watched/.test(c.fn));
  await nuvio(fresh(), async (api, calls) => { assert.strictEqual((await api('copy')).status, 400); assert.ok(!wrote(calls)); },
    { sync_pull_watched_items: b => b.p_profile_id === 2 ? J({ message: 'x' }) : null });
  // A server that ignores the page number must not loop nor copy.
  const full = Array.from({ length: 900 }, (_, i) => movie('m' + i));
  await nuvio(fresh(), async (api, calls) => { assert.strictEqual((await api('copy')).status, 400); assert.ok(!wrote(calls)); },
    { sync_pull_watched_items: () => J(full) });
  await nuvio(fresh(), async (api, calls) => {
    for (const extra of [{ targetProfile: 1 }, { targetProfile: 7 }, { sourceProfile: 7 }, { platform: 'stremio' }]) assert.strictEqual((await api('copy', extra)).status, 400);
    assert.strictEqual((await api('undo', { items: [] })).status, 400);
    assert.ok(!wrote(calls));
  });
});

test('visto: los nombres agrupan una serie solo cuando su nombre es seguro', () => {
  const t = (row, title) => ({ ...row, title });
  const store = { 1: [t(movie('tt1', 10), 'Peli'), movie('tt2', 5),
    t(ep('tt3', 1, 1, 9), 'Serie A'), t(ep('tt3', 1, 2, 8), 'Serie A'),
    t(ep('tt4', 1, 1, 7), 'Piloto'), t(ep('tt4', 1, 2, 6), 'Otro'),
    t(ep('tt5', 1, 1, 4), 'Comienzo'), t(ep('tt5', null, null, 3), 'Serie B')], 2: [] };
  return nuvio(store, async api => {
    const { body } = await api('preview');
    assert.deepStrictEqual(body.titles, [
      { title: 'Peli', season: null, episode: null }, { title: 'tt2', season: null, episode: null },
      { title: 'Serie A', episodes: 2 }, { title: 'Piloto', season: 1, episode: 1 }, { title: 'Otro', season: 1, episode: 2 },
      { title: 'Serie B', episodes: 1 }]);
    assert.strictEqual(body.moreTitles, 0);
    store[1] = Array.from({ length: 350 }, (_, i) => movie('m' + i));
    const long = (await api('preview')).body;
    assert.deepStrictEqual([long.titles.length, long.moreTitles, long.missing.length], [300, 50, 350]);
  });
});
