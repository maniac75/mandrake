// What the wizard says must match what happened: backups that exist, failures that are told, addons that are not lost.
import test from 'node:test';
import assert from 'node:assert';
import crypto from 'node:crypto';
import core from '../core.js';
import worker from '../worker.js';

core.configure({ backupKey: crypto.randomBytes(32).toString('base64') });

const mk = (id, url, extra = {}) => ({ transportUrl: url, transportName: 'http',
  manifest: { id, name: id, version: '1', catalogs: [], resources: [], types: [], ...extra } });
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const api = async (path, body) => { const r = await core.handleApi('POST', path, body); return { status: r.status, ...r.body }; };
const META = 'https://aiometadata.elfhosted.com';
const CINEMETA = mk('com.linvo.cinemeta', 'https://v3-cinemeta.strem.io/manifest.json');

async function withFetch(handler, run) {
  const original = globalThis.fetch, log = console.log, err = console.error, warn = console.warn;
  console.log = console.error = console.warn = () => {};
  globalThis.fetch = async (url, opt = {}) => {
    const body = opt.body && String(opt.body).startsWith('{') ? JSON.parse(opt.body) : {};
    return (await handler(String(url), body, opt)) || J({ error: 'sin simular: ' + url }, 500);
  };
  try { return await run(); } finally { globalThis.fetch = original; console.log = log; console.error = err; console.warn = warn; }
}

// The services every install asks for. `extra` answers first.
function services(extra) {
  return (u, body, opt) => {
    const given = extra(u, body, opt);
    if (given) return given;
    if (u === 'https://git.tamtaro.de/complete.json') return J([{ metadata: { id: 'tamtaro.complete', version: '9', inputs: [] },
      config: { presets: [{ type: 'torrentio', options: {} }], sortCriteria: { global: [] } } }]);
    if (u === META + '/api/config') return J({ hasBuiltInTmdb: true, hasBuiltInTvdb: true });
    if (u.endsWith('/public/preset.json')) return J({ aioMetadataConfig: { config: { catalogs: [] } }, languages: { en: { cinemeta: CINEMETA } },
      nuvioCollectionsConfig: [{ id: 'a', title: 'Watch Now', folders: [{ id: 'f', title: 'X', sources: [] }] }] });
    if (u.endsWith('/api/config/save')) return J({ success: true, installUrl: META + '/stremio/NEW/manifest.json' });
    if (u === META + '/stremio/NEW/manifest.json') return J({ id: 'aiometadata.new', name: 'AIOMetadata', version: '1', catalogs: [], resources: ['meta'], types: [] });
    if (/\/locales\//.test(u)) return J({});
    if (u.endsWith('/api/v1/user') && opt.method === 'POST') return J({ success: true, data: { uuid: 'UU', encryptedPassword: 'EE' } }, 201);
    if (/\/stremio\/UU\/EE\/manifest\.json$/.test(u)) return J({ id: 'aiostreams.new', name: 'AIOStreams', version: '1', catalogs: [], resources: ['stream'], types: [] });
    if (u.endsWith('/api/v1/user') || u.endsWith('/api/v1/status')) return J({ success: true, data: {} });
    return null;
  };
}

function stremio(addons, extra = () => null) {
  const s = { addons, user: { _id: 'u1', email: 'a@b.c' }, sets: 0, calls: [] };
  s.handler = services((u, body, opt) => {
    s.calls.push((opt.method || 'GET') + ' ' + u);
    const given = extra(u, body, opt, s);
    if (given) return given;
    if (u.endsWith('/api/getUser')) return J({ result: s.user });
    if (u.endsWith('/api/addonCollectionGet')) return J({ result: { addons: s.addons } });
    if (u.endsWith('/api/addonCollectionSet')) { s.sets++; s.addons = body.addons; return J({ result: { success: true } }); }
    return null;
  });
  return s;
}
const S = { platform: 'stremio', authKey: 'K', language: 'en', noDebrid: true,
  trailers: false, subtitles: false, openSubtitles: false, watchly: false };

const jwt = 'h.' + Buffer.from(JSON.stringify({ sub: 'n1', email: 'a@b.c', exp: 4102444800 })).toString('base64url') + '.s';
function nuvio({ collections = J([]), addons = [] , extra = () => null } = {}) {
  const n = { rows: addons.map((a, i) => ({ url: a.transportUrl, name: a.manifest.name, enabled: true, sort_order: i })), pushed: [], calls: [] };
  n.handler = services((u, body, opt) => {
    n.calls.push(u);
    const given = extra(u, body, opt, n);
    if (given) return given;
    if (u.endsWith('/auth/v1/token?grant_type=password')) return J({ access_token: jwt, refresh_token: 'r' });
    if (u.endsWith('/rpc/sync_pull_profiles')) return J([{ profile_index: 1, name: 'Uno' }, { profile_index: 2, name: 'Dos' }]);
    if (u.includes('/rest/v1/addons?')) return J(n.rows);
    if (u.endsWith('/rpc/sync_push_addons')) { n.rows = body.p_addons; return J({ success: true }); }
    if (u.endsWith('/rpc/sync_pull_collections')) return collections.clone();
    if (u.endsWith('/rpc/sync_push_collections')) { n.pushed.push(body.p_collections_json); return J({ success: true }); }
    if (u.endsWith('/rpc/sync_pull_profile_settings_blob')) return J([{ settings_json: null }]);
    if (u.endsWith('/rpc/sync_push_profile_settings_blob')) return J(null);
    const known = addons.find(a => a.transportUrl === u);
    return known ? J(known.manifest) : null;
  });
  return n;
}
const N = { ...S, platform: 'nuvio', authKey: '', email: 'a@b.c', password: 'x', nuvioToken: jwt, profileId: 1 };

async function install(account, options, before = () => {}) {
  const saved = await api('/api/backup', options);
  assert.strictEqual(saved.status, 200, saved.error);
  const plan = await api('/api/analyze', { ...options, preparedBackupId: saved.backupId });
  assert.strictEqual(plan.status, 200, plan.error);
  before();
  return api('/api/configure', { ...options, preparedBackupId: saved.backupId, keepIndices: [] });
}

test('Nuvio collections that could not be backed up are not replaced on install', async () => {
  const n = nuvio({ collections: J({ message: 'down' }, 500) });
  await withFetch(n.handler, async () => {
    const done = await install(n, N);
    assert.strictEqual(done.status, 200, done.error);
    assert.deepStrictEqual(n.pushed, []);
    assert.strictEqual(done.collections.applied, false);
    assert.match(done.collections.error, /respaldo/);
  });
});

test('a Nuvio profile without collections still gets them: nothing saved is not a failed read', async () => {
  for (const empty of [J([]), J(null), J({}), J([{ collections_json: null }]), J({ collections_json: null })]) {
    const n = nuvio({ collections: empty });
    await withFetch(n.handler, async () => {
      const done = await install(n, N);
      assert.strictEqual(done.status, 200, done.error);
      assert.strictEqual(done.collections.applied, true, done.collections.error);
      assert.strictEqual(n.pushed.length, 1);
    });
  }
});

test('copying to another Nuvio profile leaves its collections alone when they could not be backed up', async () => {
  const aio = mk('aiostreams', 'https://aio.example.com/stremio/U/E/manifest.json');
  const n = nuvio({ addons: [aio], extra: (u, body) => u.endsWith('/rpc/sync_pull_collections')
    ? (body.p_profile_id === 2 ? J({ message: 'down' }, 500) : J([{ id: 'mine' }])) : null });
  await withFetch(n.handler, async () => {
    const r = await api('/api/nuvio-apply-profiles', { ...N, targetProfiles: [2] });
    assert.strictEqual(r.results[0].ok, true, r.results[0].error);
    assert.deepStrictEqual(n.pushed, []);
    assert.strictEqual(r.results[0].collectionsSkipped, true);
  });
});

test('copying Stremio to Nuvio leaves the collections alone when they could not be backed up', async () => {
  const aio = mk('aiostreams', 'https://aio.example.com/stremio/U/E/manifest.json', { name: 'AIOStreams' });
  const s = stremio([aio]), n = nuvio({ collections: J({ message: 'down' }, 500), addons: [aio] });
  await withFetch((u, b, o) => u.includes('strem') && /\/api\/(getUser|addonCollection)/.test(u) ? s.handler(u, b, o) : n.handler(u, b, o), async () => {
    const fp = (await api('/api/connect', S)).sourceFingerprint;
    const pre = await api('/api/transfer-preview', { source: S, target: N, sourceFingerprint: fp });
    assert.strictEqual(pre.status, 200, pre.error);
    const r = await api('/api/transfer-apply', { source: S, target: N, sourceFingerprint: fp, backupId: pre.backupId, includeCollections: true });
    assert.strictEqual(r.status, 200, r.error);
    assert.deepStrictEqual(n.pushed, []);
    assert.strictEqual(r.collections.applied, false);
  });
});

test('every action that fails after saving a backup hands that backup over', async () => {
  const old = mk('tpb', 'https://tpb.example.com/manifest.json');
  const twin = mk('tpb', 'https://tpb2.example.com/manifest.json');
  const reject = u => u.endsWith('/api/addonCollectionSet') ? J({ error: { message: 'no' } })
    : u === old.transportUrl ? J({ ...old.manifest, version: '2' }) : null;
  const ignored = u => u.endsWith('/api/addonCollectionSet') ? J({ result: { success: true } })
    : u === old.transportUrl ? J({ ...old.manifest, version: '2' }) : null;
  for (const extra of [reject, ignored]) {
    const actions = [
      ['/api/refresh-addons', { urls: [old.transportUrl] }],
      ['/api/remove-addons', { removeUrls: [old.transportUrl] }],
      ['/api/remove-duplicates', { ids: ['tpb'] }]
    ];
    if (extra === reject) actions.push(['/api/restore-json', { addons: [CINEMETA] }]);
    for (const [path, body] of actions) {
      const s = stremio([CINEMETA, old, twin], extra);
      await withFetch(s.handler, async () => {
        const r = await api(path, { ...S, ...body });
        assert.strictEqual(r.status, 400, path + ' should fail');
        assert.match(String(r.backupId), /^b2\./, path + ' gives the backup');
        const back = await api('/api/connect', { ...S, storedBackups: [r.backupId] });
        assert.strictEqual(back.backups.length, 1, path + ': the backup can be restored');
      });
    }
  }
});

test('an error without a backup does not mention one', async () => {
  const r = await withFetch(() => null, () => api('/api/restore', { ...S }));
  assert.strictEqual(r.status, 400);
  assert.ok(!('backupId' in r));
});

// An optional addon the user has and ticked again, whose server is down right now.
const PEER = mk('com.keopps.peerflix', 'https://addon.peerflix.mov/old/manifest.json', { name: 'Peerflix', resources: ['stream'] });
const PEER_OPTIONS = { ...S, noDebrid: false, debrids: [{ service: 'torbox', key: 'tb-key-123' }], stores: false, standaloneAddons: ['peerflix'] };

test('an addon whose replacement does not answer is kept, and the retry swaps it', async () => {
  let up = false;
  const s = stremio([CINEMETA, PEER], u => u.startsWith('https://addon.peerflix.mov/') ? (up ? J({ ...PEER.manifest, version: '2' }) : J({ error: 'down' }, 503)) : null);
  await withFetch(s.handler, async () => {
    const done = await install(s, PEER_OPTIONS);
    assert.strictEqual(done.status, 200, done.error);
    assert.ok(s.addons.some(a => a.transportUrl === PEER.transportUrl), 'the working one stays');
    assert.deepStrictEqual(done.keptPrevious, [{ name: 'Peerflix', url: PEER.transportUrl }]);
    up = true;
    const total = s.addons.length;
    const again = await api('/api/retry-skipped', { ...PEER_OPTIONS, keptPreviousUrls: [PEER.transportUrl] });
    assert.strictEqual(again.status, 200, again.error);
    assert.deepStrictEqual(again.added, ['Peerflix']);
    assert.strictEqual(s.addons.length, total, 'swapped in place, not duplicated');
    assert.ok(!s.addons.some(a => a.transportUrl === PEER.transportUrl));
  });
});

test('an addon whose replacement answers is replaced, and one that was unticked is still removed', async () => {
  const s = stremio([CINEMETA, PEER], u => u.startsWith('https://addon.peerflix.mov/') ? J({ ...PEER.manifest, version: '2' }) : null);
  await withFetch(s.handler, async () => {
    const done = await install(s, PEER_OPTIONS);
    assert.deepStrictEqual(done.keptPrevious, []);
    assert.strictEqual(s.addons.filter(a => a.manifest.id === PEER.manifest.id).length, 1);
    assert.ok(!s.addons.some(a => a.transportUrl === PEER.transportUrl));
    const without = await install(s, { ...PEER_OPTIONS, standaloneAddons: [] });
    assert.strictEqual(without.status, 200, without.error);
    assert.ok(!s.addons.some(a => a.manifest.id === PEER.manifest.id));
  });
});

test('restoring says what did not come back', async () => {
  let down = false;
  const n = nuvio({ collections: J([{ id: 'mine' }]), extra: u => down && u.endsWith('/rpc/sync_push_collections') ? J({ message: 'down' }, 500) : null });
  await withFetch(n.handler, async () => {
    const saved = await api('/api/backup', N);
    const fine = await api('/api/restore', { ...N, backupId: saved.backupId });
    assert.deepStrictEqual(fine.notRestored, []);
    down = true;
    const partial = await api('/api/restore', { ...N, backupId: saved.backupId });
    assert.strictEqual(partial.status, 200, partial.error);
    assert.deepStrictEqual(partial.notRestored, ['collections']);
  });
  const unread = nuvio({ collections: J({ message: 'down' }, 500) });
  await withFetch(unread.handler, async () => {
    const saved = await api('/api/backup', N);
    assert.deepStrictEqual((await api('/api/restore', { ...N, backupId: saved.backupId })).notRestored, ['collections']);
  });
});

test('a failed AIOStreams update only says it was left as it was when that is true', async () => {
  const live = { services: [], sortCriteria: { global: [] }, presets: [], marker: 'before' };
  const run = undoWorks => {
    let puts = 0;
    const s = stremio([mk('aiostreams', 'https://aiostreams.fortheweak.cloud/stremio/U/E/manifest.json', { name: 'AIOStreams' })], (u, body, opt) => {
      if (!u.startsWith('https://aiostreams.fortheweak.cloud/')) return null;
      if (opt.method === 'PUT') return ++puts === 1 || undoWorks ? J({ success: true }) : J({ error: 'down' }, 503);
      if (u.includes('/api/v1/user')) return J({ data: { userData: live } });
      return J({ error: 'down' }, 503);
    });
    return withFetch(s.handler, () => api('/api/aio-update', { ...S, aioPassword: 'pw', apply: true }));
  };
  assert.match((await run(true)).error, /se dejó como estaba/);
  const bad = await run(false);
  assert.doesNotMatch(bad.error, /se dejó como estaba/);
  assert.match(bad.error, /no se pudo confirmar/i);
  assert.match(String(bad.backupId), /^b2\./);
});

test('refreshing addons: servers that do not answer are named, not called up to date', async () => {
  const a = mk('a', 'https://a.example.com/manifest.json'), b = mk('b', 'https://b.example.com/manifest.json');
  const s = stremio([a, b], u => u === a.transportUrl ? J(a.manifest) : null);
  await withFetch(s.handler, async () => {
    const r = await api('/api/refresh-addons', { ...S, urls: [a.transportUrl, b.transportUrl] });
    assert.deepStrictEqual(r.unreachable, ['b']);
    assert.notStrictEqual(r.message, 'Ya estaban al día.');
    const fine = await api('/api/refresh-addons', { ...S, urls: [a.transportUrl] });
    assert.deepStrictEqual([fine.unreachable, fine.message], [[], 'Ya estaban al día.']);
  });
});

test('Nuvio: reconnecting Watchly fails out loud when the profile did not change', async () => {
  const W = 'https://watchly.elfhosted.com/';
  const old = mk('com.bimal.watchly', W + 'OLD/manifest.json', { catalogs: [{ type: 'movie', id: 'w' }] });
  const n = nuvio({ addons: [old], extra: u => u.endsWith('/rpc/sync_push_addons') ? J({ message: 'down' }, 500)
    : u === W + 'tokens/' ? J({ manifestUrl: W + 'NEW/manifest.json' })
    : u === W + 'NEW/manifest.json' ? J(old.manifest) : u.includes('/catalog/') ? J({ metas: [{ id: 'tt1' }] }) : null });
  await withFetch(n.handler, async () => {
    const r = await api('/api/watchly-reconnect', { ...N, nuvioToken: '', watchly: true });
    assert.strictEqual(r.status, 400);
    assert.match(r.error, /No se pudo comprobar el cambio/);
    assert.match(String(r.backupId), /^b2\./);
  });
});

test('home order: it is not changed when the backup could not save the previous one', async () => {
  const weights = { board: [2, 1], search: [], streams: [] };
  const s = stremio([CINEMETA], (u, body, opt, me) => {
    if (u.endsWith('/api/premiumPrefs/saveCatalogWeights')) { me.saved = body.catalogWeights; me.user.premiumPrefs.catalogWeights = me.saved; return J({ result: { success: true } }); }
    return null;
  });
  s.user = { _id: 'u1', email: 'a@b.c', premium_expire: '2099-01-01T00:00:00Z', premiumPrefs: { catalogWeights: weights } };
  await withFetch(s.handler, async () => {
    // The sign-in reads the user once; the order is read on the next call, which fails.
    let n = 0;
    const handler = globalThis.fetch;
    globalThis.fetch = (url, opt) => String(url).endsWith('/api/getUser') && ++n === 2 ? Promise.resolve(J({ error: 'x' }, 500)) : handler(url, opt);
    const unread = await api('/api/backup', S);
    globalThis.fetch = handler;
    assert.strictEqual(unread.status, 200, unread.error);
    const refused = await api('/api/home-order', { ...S, op: 'reset', backupId: unread.backupId });
    assert.strictEqual(refused.status, 400);
    assert.match(refused.error, /orden/);
    assert.strictEqual(s.saved, undefined);
    const good = await api('/api/backup', S);
    const done = await api('/api/home-order', { ...S, op: 'reset', backupId: good.backupId });
    assert.strictEqual(done.changed, true, done.error);
    assert.strictEqual(done.before.saved, true);
  });
});

test('restoring a backup made without a home order takes away the one saved later', async () => {
  const none = { board: [], search: [], streams: [] };
  const s = stremio([CINEMETA], (u, body, opt, me) => {
    if (!u.endsWith('/api/premiumPrefs/saveCatalogWeights')) return null;
    me.saves = (me.saves || 0) + 1;
    if (me.refuse) return J({ error: { message: 'no' } });
    me.user.premiumPrefs = { catalogWeights: body.catalogWeights };
    return J({ result: { success: true } });
  });
  await withFetch(s.handler, async () => {
    const { backupId } = await api('/api/backup', S);
    // Nothing was ordered since: nothing to save (free accounts cannot) and nothing to warn about.
    const idle = await api('/api/restore', { ...S, backupId });
    assert.deepStrictEqual([idle.homeOrderRestored, idle.notRestored, s.saves], [false, [], undefined]);
    s.user.premiumPrefs = { catalogWeights: { board: [2, 1], search: [], streams: [] } };
    const done = await api('/api/restore', { ...S, backupId });
    assert.deepStrictEqual(s.user.premiumPrefs.catalogWeights, none);
    assert.deepStrictEqual([done.homeOrderRestored, done.notRestored], [true, []]);
    s.user.premiumPrefs = { catalogWeights: { board: [2, 1], search: [], streams: [] } };
    s.refuse = true;
    assert.deepStrictEqual((await api('/api/restore', { ...S, backupId })).notRestored, ['homeOrder']);
  });
});

test('the new AIOStreams is not deleted while the account may still point to it', async () => {
  const run = async restoreWorks => {
    let sets = 0;
    const s = stremio([CINEMETA], (u, body) => {
      if (!u.endsWith('/api/addonCollectionSet')) return null;
      sets++;
      // The first write is lost halfway (it does not match); the second one is the restoration.
      if (sets === 1) { s.addons = body.addons.slice(0, 1).concat(body.addons); return J({ result: { success: true } }); }
      return restoreWorks ? null : J({ error: 'down' }, 503);
    });
    let done;
    await withFetch(s.handler, async () => { done = await install(s, S); });
    assert.strictEqual(done.status, 400);
    return { done, deleted: s.calls.some(c => c.startsWith('DELETE ')) };
  };
  assert.strictEqual((await run(true)).deleted, true);
  const stuck = await run(false);
  assert.strictEqual(stuck.deleted, false);
  assert.match(stuck.done.error, /No se pudo confirmar la restauración/);
});

test('organizing and resetting say so when the previous list could not be put back', async () => {
  for (const path of ['/api/organize', '/api/factory-reset']) {
    const s = stremio([CINEMETA, PEER], u => u.endsWith('/api/addonCollectionSet') ? J({ error: { message: 'no' } }) : null);
    await withFetch(s.handler, async () => {
      const saved = await api('/api/backup', S);
      const r = await api(path, { ...S, preparedBackupId: saved.backupId, order: [1, 0] });
      assert.strictEqual(r.status, 400);
      if (path === '/api/organize') assert.match(r.error, /No se pudo confirmar la restauración/);
    });
  }
});

test('plain http goes to https on the public addresses, and local use is untouched', async () => {
  const env = { ASSETS: { fetch: async () => new Response('page') } };
  const ask = (url, init) => worker.fetch(new Request(url, init), env, {});
  for (const host of ['mandrake.maniac75.com', 'maniac75.com', 'wizard.mandrake-setup.workers.dev']) {
    const r = await ask('http://' + host + '/guide?x=1');
    assert.strictEqual(r.status, 301);
    assert.strictEqual(r.headers.get('Location'), 'https://' + host + '/guide?x=1');
  }
  assert.strictEqual((await ask('http://mandrake.maniac75.com/api/connect', { method: 'POST', body: '{}' })).status, 308);
  assert.strictEqual((await ask('https://mandrake.maniac75.com/')).status, 200);
  assert.strictEqual((await ask('http://localhost:8787/')).status, 200);
});

// What the Worker sends to the install counter, from a whole install through the real routes.
async function viaWorker(run) {
  const sent = [], pending = [];
  const env = { BACKUP_KEY: crypto.randomBytes(32).toString('base64'), INSTALL_COUNTER: { idFromName: n => n,
    get: () => ({ fetch: async (_, opt) => { sent.push(JSON.parse(opt.body)); return Response.json({}); } }) } };
  const call = async (path, body) => {
    const res = await worker.fetch(new Request('https://mandrake.maniac75.com' + path, { method: 'POST', body: JSON.stringify(body) }), env,
      { waitUntil: p => pending.push(p) });
    return { status: res.status, ...(await res.json()) };
  };
  await run(call);
  await Promise.all(pending);
  return sent;
}

test('the counter gets the add-ons the wizard installed as fixed names, never the ones kept or any address', async () => {
  const own = mk('com.someone.private', 'https://private.example.com/SECRET/manifest.json');
  const s = stremio([own]);
  let sent;
  await withFetch(s.handler, async () => {
    sent = await viaWorker(async call => {
      const saved = await call('/api/backup', S);
      assert.strictEqual(saved.status, 200, saved.error);
      const plan = await call('/api/analyze', { ...S, preparedBackupId: saved.backupId });
      assert.strictEqual(plan.status, 200, plan.error);
      const done = await call('/api/configure', { ...S, preparedBackupId: saved.backupId, keepIndices: [1] });
      assert.strictEqual(done.status, 200, done.error);
    });
  });
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].ok, true);
  assert.deepStrictEqual([...sent[0].addons].sort(), ['aiometadata', 'aiostreams', 'cinemeta']);
  assert.ok(!/SECRET|private|http/.test(JSON.stringify(sent)));
});

test('an optional source added by the automatic retry is counted without adding an install', async () => {
  const s = stremio([CINEMETA], u => u.startsWith('https://addon.peerflix.mov/') ? J(PEER.manifest) : null);
  let sent;
  await withFetch(s.handler, async () => {
    sent = await viaWorker(async call => {
      const r = await call('/api/retry-skipped', PEER_OPTIONS);
      assert.strictEqual(r.status, 200, r.error);
      assert.strictEqual(r.added.length, 1);
    });
  });
  assert.deepStrictEqual(sent, [{ install: false, addons: ['peerflix'] }]);
});

test('leaving for Subtitle Sync is counted; other screens are not', async () => {
  const sent = await viaWorker(async call => {
    await withFetch(() => null, async () => {
      await call('/api/view', { screen: 'subtitlesync', platform: 'stremio' });
      await call('/api/view', { screen: 'done', platform: 'stremio' });
    });
  });
  assert.deepStrictEqual(sent, [{ install: false, link: 'subtitlesync' }]);
});
