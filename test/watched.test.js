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

// ---- From Stremio ----
import zlib from 'node:zlib';
import { watchedEpisodes } from '../core/watched.js';

const videos = n => Array.from({ length: n }, (_, i) => ({ id: 'tt2934286:1:' + (i + 1), season: 1, episode: i + 1 }));
const field = (anchor, length, bits, total) => {
  const bytes = new Uint8Array(Math.ceil(total / 8));
  bits.forEach(i => { bytes[i >> 3] |= 1 << (i & 7); });
  return anchor + ':' + length + ':' + zlib.deflateSync(bytes).toString('base64');
};
const eps = list => list && list.map(v => v.season + 'x' + v.episode);

test('visto de Stremio: lee el ejemplo oficial de stremio-core', async () => {
  assert.deepStrictEqual(eps(await watchedEpisodes('tt2934286:1:5:5:eJyTZwAAAEAAIA==', videos(16))), ['1x1', '1x2', '1x3', '1x4', '1x5']);
});

test('visto de Stremio: ordena como Stremio (especiales al final) y se ajusta si la lista de episodios cambió', async () => {
  const list = [{ id: 's:0:1', season: 0, episode: 1 }, { id: 's:2:1', season: 2, episode: 1 }, { id: 's:1:2', season: 1, number: 2 }, { id: 's:1:1', season: 1, episode: 1 }];
  assert.deepStrictEqual(eps(await watchedEpisodes(field('s:2:1', 3, [0, 2, 3], 4), list)), ['1x1', '2x1', '0x1']);
  // The mark was saved when the list had one more episode in front: the anchor moves it back in place.
  assert.deepStrictEqual(eps(await watchedEpisodes(field('tt2934286:1:3', 4, [1, 3], 9), videos(8))), ['1x1', '1x3']);
});

test('visto de Stremio: si no reconoce la marca, no inventa episodios', async () => {
  assert.strictEqual(await watchedEpisodes(field('otra:1:1', 1, [0], 8), videos(8)), null);
  assert.strictEqual(await watchedEpisodes('tt2934286:1:1:1:no-es-base64-válido', videos(8)), null);
  assert.strictEqual(await watchedEpisodes('roto', videos(8)), null);
});

async function stremio(library, store, run) {
  const calls = [], original = globalThis.fetch, err = console.error, log = console.log;
  console.error = console.log = () => {};
  globalThis.fetch = async (url, opt = {}) => {
    const u = String(url), fn = u.split('/').pop().split('?')[0], b = opt.body ? JSON.parse(opt.body) : {};
    calls.push({ fn, b, u });
    if (fn === 'getUser') return J({ result: { _id: 'su1', email: 's@b.cl' } });
    if (fn === 'datastoreGet') return J({ result: library });
    if (u.includes('cinemeta')) return fn === 'tt0000003.json' ? J({ meta: { videos: videos(8).map(v => ({ ...v, id: v.id.replace('tt2934286', 'tt0000003') })) } }) : J({ err: 'x' }, 404);
    if (fn === 'sync_pull_profiles') return J(Object.keys(store).map(i => ({ profile_index: Number(i), name: 'P' + i })));
    if (fn === 'sync_pull_watched_items') return J(store[b.p_profile_id].slice((b.p_page - 1) * b.p_page_size, b.p_page * b.p_page_size));
    if (fn === 'sync_push_watched_items') { store[b.p_profile_id].push(...b.p_items); return J(null); }
    if (fn === 'sync_delete_watched_items') { store[b.p_profile_id] = store[b.p_profile_id].filter(r => !b.p_keys.some(k => same(r, k))); return J(null); }
    return J({ error: 'sin simular' }, 500);
  };
  const api = (path, body) => core.handleApi('POST', '/api/' + path, body);
  try { return await run(api, calls); } finally { globalThis.fetch = original; console.error = err; console.log = log; }
}

const LIBRARY = [
  { _id: 'tt0000001', type: 'movie', name: 'Vista', state: { timesWatched: 1, lastWatched: '2026-01-02T00:00:00.000Z' } },
  { _id: 'tt0000002', type: 'movie', name: 'Sin ver', state: { timesWatched: 0, timeOffset: 500 } },
  { _id: 'tt0000004', type: 'movie', name: 'Marcada', removed: true, state: { flaggedWatched: 1 }, _mtime: '2026-01-03T00:00:00.000Z' },
  { _id: 'tt0000003', type: 'series', name: 'Serie', state: { watched: field('tt0000003:1:2', 2, [0, 1], 8), lastWatched: '2026-02-01T00:00:00.000Z' } },
  { _id: 'tt0000009', type: 'series', name: 'Sin lista', state: { watched: field('tt0000009:1:1', 1, [0], 8) } },
  { _id: 'kitsu:1', type: 'series', name: 'Anime', state: { watched: 'kitsu:1:1:1:x', timesWatched: 2 } }
];
const NUVIO = { platform: 'nuvio', email: 'a@b.cl', password: 'x', nuvioToken: TOKEN, profileId: 2 };

test('visto de Stremio: lee la biblioteca, pasa solo lo que falta, lo verifica y se puede deshacer', () => {
  const store = { 1: [], 2: [movie('tt0000001', 5), movie('propia', 6)] };
  return stremio(LIBRARY, store, async (api, calls) => {
    const lib = (await api('stremio-watched-read', { source: { platform: 'stremio', authKey: 'k' } })).body;
    assert.deepStrictEqual(lib.movies.map(m => m[0]), ['tt0000001', 'tt0000004']);
    assert.deepStrictEqual([lib.series.map(s => s[0]), lib.skipped], [['tt0000003', 'tt0000009'], 1]);
    const read = (await api('stremio-watched-episodes', { series: lib.series })).body;
    assert.deepStrictEqual(read.unread, ['Sin lista']);
    const at = Date.parse('2026-02-01T00:00:00.000Z');
    assert.deepStrictEqual(read.rows, [['tt0000003', 'series', 'Serie', 1, 1, at - 1000], ['tt0000003', 'series', 'Serie', 1, 2, at]]);
    assert.ok(!calls.some(c => /push|delete|datastorePut/.test(c.fn)));

    const items = lib.movies.concat(read.rows), body = { target: NUVIO, items };
    const pre = (await api('stremio-watched-preview', body)).body;
    assert.deepStrictEqual([pre.movies, pre.episodes, pre.target], [1, 2, 2]);
    assert.deepStrictEqual((await api('stremio-watched-copy', body)).body, { ok: true, sent: 3, remaining: 0 });
    assert.deepStrictEqual(store[1], []);
    assert.strictEqual(store[2].find(r => r.content_id === 'tt0000001').watched_at, 5);
    assert.deepStrictEqual(store[2].filter(r => r.content_id === 'tt0000003').map(r => [r.content_type, r.title, r.season, r.episode]),
      [['series', 'Serie', 1, 1], ['series', 'Serie', 1, 2]]);
    assert.strictEqual((await api('stremio-watched-preview', body)).body.missing.length, 0);

    const undo = (await api('nuvio-watched-undo', { ...NUVIO, targetProfile: 2, items: pre.missing })).body;
    assert.strictEqual(undo.removed, 3);
    assert.deepStrictEqual(store[2].map(r => r.content_id), ['tt0000001', 'propia']);
  });
});

test('visto de Stremio: rechaza listas vacías, identificadores raros y una cuenta de Nuvio como origen', () => {
  const store = { 1: [], 2: [] };
  return stremio(LIBRARY, store, async (api, calls) => {
    assert.strictEqual((await api('stremio-watched-read', { source: { platform: 'nuvio', email: 'a@b.cl', password: 'x' } })).status, 400);
    assert.strictEqual((await api('stremio-watched-copy', { target: NUVIO, items: [] })).status, 400);
    assert.strictEqual((await api('stremio-watched-copy', { target: NUVIO, items: [['../x', 'movie', 't', null, null, 1], ['tt0000001', 'series', 't', 1, null, 1]] })).status, 400);
    assert.strictEqual((await api('stremio-watched-episodes', { series: Array(21).fill(['tt0000003', 'a', 'b', 1]) })).status, 400);
    assert.ok(!calls.some(c => /push|delete/.test(c.fn)));
    assert.deepStrictEqual(store[2], []);
  });
});
