// Full server flows with Stremio and mocked services (offline):
// Stremio Pro profiles, copying between profiles and the «Revisar y actualizar» actions.
import test from 'node:test';
import assert from 'node:assert';
import crypto from 'node:crypto';
import core from '../core.js';

core.configure({ backupKey: crypto.randomBytes(32).toString('base64') });

const mk = (id, url, extra = {}) => ({ transportUrl: url, transportName: 'http',
  manifest: { id, name: id, version: '1', catalogs: [], resources: [], types: [], ...extra } });
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const api = async (path, body) => { const r = await core.handleApi('POST', path, body); return { status: r.status, ...r.body }; };

// Replaces fetch during a test; anything not mocked returns 500 (never hits the network).
async function withFetch(handler, run) {
  const original = globalThis.fetch, log = console.log, err = console.error;
  console.log = () => {}; console.error = () => {};
  globalThis.fetch = async (url, opt = {}) => {
    const body = opt.body && String(opt.body).startsWith('{') ? JSON.parse(opt.body) : {};
    return (await handler(String(url), body, opt)) || J({ error: 'sin simular: ' + url }, 500);
  };
  try { return await run(); } finally { globalThis.fetch = original; console.log = log; console.error = err; }
}

function stremioWithProfiles() {
  const colls = {
    K: [mk('com.linvo.cinemeta', 'https://v3-cinemeta.strem.io/manifest.json'),
      mk('aiostreams', 'https://aio.example.com/stremio/U/E/manifest.json', { resources: ['stream'] }),
      mk('aiometadata', 'https://aiometadata.elfhosted.com/stremio/M/manifest.json'),
      mk('com.bimal.watchly', 'https://watchly.elfhosted.com/MASTER/manifest.json', { catalogs: [{ type: 'movie', id: 'w' }] }),
      mk('tpb', 'https://tpb.example.com/manifest.json')],
    // «Niños» already had its own AIOStreams (different id, because the id includes its config).
    PK_kids: [mk('com.linvo.cinemeta', 'https://v3-cinemeta.strem.io/manifest.json'), mk('kidsonly', 'https://kids.example.com/manifest.json'),
      mk('aiostreams.old', 'https://aio.example.com/stremio/OLD/E/manifest.json', { name: 'AIOStreams' })],
    PK_ana: [mk('com.linvo.cinemeta', 'https://v3-cinemeta.strem.io/manifest.json')]
  };
  const watchlySessions = [];
  const handler = (u, body) => {
    if (u.endsWith('/api/getUser')) return J({ result: { _id: 'u1', email: 'a@b.c', premiumPrefs: { userProfiles: [
      { _id: 'kids', name: 'Niños', hasPin: true }, { _id: 'ana', name: 'Ana', canManageAddons: false }] } } });
    if (u.endsWith('/api/premiumPrefs/authenticateProfile')) {
      if (body.profileId === 'kids' && body.pin !== '1234') return J({ error: { message: 'Invalid pin' } });
      return J({ result: { authKey: 'PK_' + body.profileId } });
    }
    if (u.endsWith('/api/addonCollectionGet')) return J({ result: { addons: colls[body.authKey] || [] } });
    if (u.endsWith('/api/addonCollectionSet')) { colls[body.authKey] = body.addons; return J({ result: { success: true } }); }
    if (u.startsWith('https://watchly.elfhosted.com/tokens/')) {
      watchlySessions.push(body.authKey);
      return J({ manifestUrl: 'https://watchly.elfhosted.com/T_' + body.authKey + '/manifest.json' });
    }
    if (/watchly\.elfhosted\.com\/T_.*manifest/.test(u)) return J({ id: 'com.bimal.watchly', name: 'Watchly', catalogs: [{ type: 'movie', id: 'w' }] });
    const known = Object.values(colls).flat().find(a => a.transportUrl === u);
    return known ? J(known.manifest) : null;
  };
  return { colls, watchlySessions, handler };
}

test('perfiles: se listan, el PIN se valida y cada perfil tiene su propia lista', async () => {
  const s = stremioWithProfiles();
  await withFetch(s.handler, async () => {
    const main = await api('/api/connect', { platform: 'stremio', authKey: 'K' });
    assert.deepStrictEqual(main.stremioProfiles.map(p => [p.id, p.isMaster, p.hasPin, p.canManageAddons]),
      [['u1', true, false, true], ['kids', false, true, true], ['ana', false, false, false]]);
    assert.strictEqual(main.stremioProfileId, 'u1');
    const bad = await api('/api/connect', { platform: 'stremio', authKey: 'K', stremioProfileId: 'kids', stremioPin: '0000' });
    assert.match(bad.error, /PIN/);
    const kids = await api('/api/connect', { platform: 'stremio', authKey: 'K', stremioProfileId: 'kids', stremioPin: '1234' });
    assert.deepStrictEqual(kids.addons.map(a => a.id), ['com.linvo.cinemeta', 'kidsonly', 'aiostreams.old']);
  });
});

test('perfiles: copia completa con Watchly propio, copia parcial y copia sin AIOStreams', async () => {
  const s = stremioWithProfiles();
  await withFetch(s.handler, async () => {
    const src = { platform: 'stremio', authKey: 'K' };
    const fp = (await api('/api/connect', src)).sourceFingerprint;
    // Full copy, to a profile without addon permission in the app (attempted anyway).
    const ana = { ...src, stremioProfileId: 'ana' };
    let pre = await api('/api/transfer-preview', { source: src, target: ana, sourceFingerprint: fp });
    assert.strictEqual(pre.count, 5);
    let done = await api('/api/transfer-apply', { source: src, target: ana, sourceFingerprint: fp, backupId: pre.backupId, keepTargetUrls: [] });
    assert.strictEqual(done.watchly, 'own');
    assert.ok(s.colls.PK_ana.some(a => a.transportUrl === 'https://watchly.elfhosted.com/T_PK_ana/manifest.json'));
    assert.deepStrictEqual(s.watchlySessions, ['PK_ana']);
    assert.strictEqual(s.colls.K[3].transportUrl, 'https://watchly.elfhosted.com/MASTER/manifest.json', 'the source does not change');
    // Partial: two chosen + what the profile already had.
    const kids = { ...src, stremioProfileId: 'kids', stremioPin: '1234' };
    const some = ['https://aio.example.com/stremio/U/E/manifest.json', 'https://aiometadata.elfhosted.com/stremio/M/manifest.json'];
    pre = await api('/api/transfer-preview', { source: src, target: kids, sourceFingerprint: fp, includeUrls: some });
    assert.deepStrictEqual(pre.targetOnly.map(a => a.name), ['kidsonly']);
    assert.deepStrictEqual(pre.replaced, ['AIOStreams'], 'the profile\'s existing AIOStreams is replaced, not duplicated');
    done = await api('/api/transfer-apply', { source: src, target: kids, sourceFingerprint: fp, backupId: pre.backupId, includeUrls: some });
    assert.deepStrictEqual(s.colls.PK_kids.map(a => a.manifest.id).sort(), ['aiometadata', 'aiostreams', 'com.linvo.cinemeta', 'kidsonly']);
    // Partial without AIOStreams among the chosen (used to fail with an internal error).
    const fp2 = (await api('/api/connect', src)).sourceFingerprint;
    pre = await api('/api/transfer-preview', { source: src, target: ana, sourceFingerprint: fp2, includeUrls: ['https://tpb.example.com/manifest.json'] });
    assert.strictEqual(pre.status, 200);
    assert.ok(pre.backupId);
    // The same profile as target is rejected.
    const same = await api('/api/transfer-preview', { source: src, target: src, sourceFingerprint: fp2 });
    assert.match(same.error, /perfil distinto/);
  });
});

test('revisar: reconectar Watchly y quitar repetidos, con respaldo, y la comprobación posterior', async () => {
  let coll = [mk('com.linvo.cinemeta', 'https://v3-cinemeta.strem.io/manifest.json'),
    mk('com.bimal.watchly', 'https://watchly.elfhosted.com/OLDTOK/manifest.json', { catalogs: [{ type: 'movie', id: 'w.rec' }] }),
    mk('aiometadata', 'https://aiometadata.elfhosted.com/stremio/OLD/manifest.json'),
    mk('tpb', 'https://tpb.example.com/a/manifest.json'), mk('tpb', 'https://tpb.example.com/b/manifest.json')];
  let watchlyPayload = null;
  const handler = (u, body) => {
    if (u.endsWith('/api/getUser')) return J({ result: { _id: 'u1', email: 'a@b.c' } });
    if (u.endsWith('/api/addonCollectionGet')) return J({ result: { addons: coll } });
    if (u.endsWith('/api/addonCollectionSet')) { coll = body.addons; return J({ result: { success: true } }); }
    if (u.startsWith('https://watchly.elfhosted.com/tokens/')) { watchlyPayload = body; return J({ manifestUrl: 'https://watchly.elfhosted.com/NEWTOK/manifest.json' }); }
    if (u === 'https://watchly.elfhosted.com/NEWTOK/manifest.json') return J({ id: 'com.bimal.watchly', name: 'Watchly', catalogs: [{ type: 'movie', id: 'w.rec' }] });
    if (u.includes('/NEWTOK/catalog/')) return J({ metas: [{ id: 'tt1' }] });
    if (u.startsWith('https://aiometadata.elfhosted.com/api/config/save')) return J({ success: true, installUrl: 'https://aiometadata.elfhosted.com/stremio/NEW/manifest.json' });
    if (u === 'https://aiometadata.elfhosted.com/stremio/NEW/manifest.json') return J({ id: 'aiometadata', name: 'AIOMetadata', catalogs: [] });
    return null;
  };
  await withFetch(handler, async () => {
    const auth = { authKey: 'K' };
    const tmdbKey = 'abcdef0123456789abcdef0123456789';
    const w = await api('/api/watchly-reconnect', { ...auth, language: 'es-MX', watchly: true, tmdbMode: 'personal', tmdbKey });
    assert.strictEqual(w.watchly.status, 'ok');
    assert.strictEqual(watchlyPayload.tmdb_api_key, tmdbKey);
    assert.strictEqual(coll[1].transportUrl, 'https://watchly.elfhosted.com/NEWTOK/manifest.json', 'Watchly stays in the same place');
    const d = await api('/api/remove-duplicates', { ...auth, ids: ['tpb'] });
    assert.strictEqual(d.removed, 1);
    assert.deepStrictEqual(coll.filter(a => a.manifest.id === 'tpb').map(a => a.transportUrl), ['https://tpb.example.com/a/manifest.json']);
    const check = await api('/api/check-setup', auth);
    assert.deepStrictEqual([check.watchly.status, check.duplicates.length, check.hasAioMetadata], ['ok', 0, true]);
  });
});

test('utilidades: vencimiento del Debrid y complementos repetidos', () => {
  assert.strictEqual(core.debridExpiry('torbox', { data: { premium_expires_at: '2028-11-30T00:00:00Z' } }), '2028-11-30T00:00:00.000Z');
  assert.strictEqual(core.debridExpiry('premiumize', { premium_until: 1900000000 }), new Date(1900000000000).toISOString());
  assert.strictEqual(core.debridExpiry('alldebrid', { data: { user: { premiumUntil: 0 } } }), null);
  assert.strictEqual(core.debridExpiry('offcloud', {}), null);
  // Stremio's protected addons (Cinemeta) don't count as duplicates.
  const cinemeta = { ...mk('com.linvo.cinemeta', 'https://v3-cinemeta.strem.io/manifest.json'), flags: { protected: true } };
  const dups = core.findDuplicateAddons([cinemeta, { ...cinemeta }, mk('x', 'https://a/manifest.json'), mk('x', 'https://b/manifest.json')]);
  assert.deepStrictEqual(dups.map(d => [d.id, d.count]), [['x', 2]]);
});

test('complementos sueltos: una clave que el wizard ya no ofrece se ignora sin salir a la red', async () => {
  await withFetch(() => { throw new Error('no debería pedir nada'); }, async () => {
    const out = await core.buildStandaloneAddons({ languages: {} }, { standaloneAddons: ['torrentio', 'pelis', 'mediafusion'], debrids: [], language: 'es-MX' });
    assert.deepStrictEqual([...out], []);
    assert.deepStrictEqual(out.skipped, []);
  });
});

test('Castellanobrid is built like Latinobrid; Jackettio is no longer installed and an existing one is offered for removal', async () => {
  const asked = [];
  await withFetch(url => {
    asked.push(url);
    const id = url.includes('castellanobrid') ? 'community.castellanobrid' : 'community.latinobrid';
    return J({ id, name: id, version: '1.0.0', resources: ['stream'], types: ['movie'] });
  }, async () => {
    const out = await core.buildStandaloneAddons({ languages: {} }, {
      standaloneAddons: ['castellanobrid', 'latinobrid', 'jackettio'], debrids: [{ service: 'torbox', key: 'tb-key' }], cachedOnly: true, language: 'es-ES' });
    assert.deepStrictEqual(out.map(a => a.manifest.id).sort(), ['community.castellanobrid', 'community.latinobrid']);
    const castellano = out.find(a => a.manifest.id === 'community.castellanobrid').transportUrl;
    const m = castellano.match(/^https:\/\/castellanobrid\.stremx\.net\/([^/]+)\/manifest\.json$/);
    assert.ok(m, castellano);
    assert.deepStrictEqual(JSON.parse(Buffer.from(m[1], 'base64').toString()), { service: 'torbox', apiKey: 'tb-key', uncached: false, extraCatalogs: false });
    assert.ok(!asked.some(u => u.includes('jackettio')));
  });
  // Without TorBox, Premiumize or Offcloud it is skipped with a clear reason.
  await withFetch(() => { throw new Error('no debería pedir nada'); }, async () => {
    const out = await core.buildStandaloneAddons({ languages: {} }, { standaloneAddons: ['castellanobrid'], debrids: [{ service: 'realdebrid', key: 'x' }], language: 'es-ES' });
    assert.deepStrictEqual(out.skipped, ['Castellanobrid (requiere TorBox, Premiumize u Offcloud)']);
  });
  const jack = core._addonPlan({ transportUrl: 'https://jackettio.elfhosted.com/abc/manifest.json', manifest: { id: 'jackettio.elfhosted.com', name: 'Jackettio' } }, { standaloneAddons: ['jackettio'] });
  assert.strictEqual(jack.action, 'remove');
});

test('an addon that moved is found in the public directory, and only when it is safe', async () => {
  const OLD = 'eb33844c60da-animeflv-stremio-addon.baby-beamup.club';
  const DIR = 'https://stremio-addons.net/api/v0/addons/';
  const ANIMES = 'com.animeflv.stremio.addon', LATINO = 'community.latinobrid';
  const run = async ({ key = 'animes', id = ANIMES, listedId = id, servedId = id, manifestUrl, oldWorks = false, directory = 200 }) => {
    const asked = [];
    const out = await withFetch(url => {
      asked.push(url);
      const host = new URL(url).hostname;
      if (url.startsWith(DIR)) return J({ uuid: url.slice(DIR.length), manifestUrl, manifest: { id: listedId } }, directory);
      if (host === OLD || host === 'latinobrid.stremx.net') return oldWorks ? J({ id, name: 'Old' }) : J({ error: 'gone' }, 404);
      return J({ id: servedId, name: 'New' });
    }, () => core.buildStandaloneAddons({ languages: {} }, {
      standaloneAddons: [key], debrids: [{ service: 'torbox', key: 'tb-key' }], cachedOnly: true, language: 'es-MX' }));
    return { urls: out.map(a => a.transportUrl), skipped: out.skipped, asked };
  };
  const good = 'https://animes.example.com/manifest.json';

  // Our address works: the directory is never asked.
  let r = await run({ manifestUrl: good, oldWorks: true });
  assert.strictEqual(new URL(r.urls[0]).hostname, OLD);
  assert.ok(!r.asked.some(u => u.startsWith(DIR)));
  // It moved: installed from the new one, with the same settings.
  r = await run({ manifestUrl: good });
  assert.deepStrictEqual(r.urls, ['https://animes.example.com/onAirCatalogs=animeav1/manifest.json']);
  assert.deepStrictEqual(r.skipped, []);
  // Anything odd is skipped, as before.
  for (const bad of [
    { manifestUrl: good, listedId: 'other' }, { manifestUrl: good, servedId: 'other' }, { manifestUrl: good, directory: 500 },
    { manifestUrl: 'http://animes.example.com/manifest.json' }, { manifestUrl: 'https://u:p@animes.example.com/manifest.json' },
    { manifestUrl: 'https://animes.example.com/x/manifest.json' }, { manifestUrl: 'https://' + OLD + '/manifest.json' }, { manifestUrl: undefined }
  ]) {
    r = await run(bad);
    assert.deepStrictEqual([r.urls, r.skipped], [[], [OLD]], JSON.stringify(bad));
  }
  // With a Debrid key in the URL, only inside the author's own domain.
  const latino = { key: 'latinobrid', id: LATINO };
  r = await run({ ...latino, manifestUrl: 'https://latino2.stremx.net/manifest.json' });
  assert.ok(r.urls[0].startsWith('https://latino2.stremx.net/ey'), r.urls[0]);
  for (const host of ['evil.example.com', 'evilstremx.net', 'stremx.net.evil.com']) {
    r = await run({ ...latino, manifestUrl: 'https://' + host + '/manifest.json' });
    assert.deepStrictEqual(r.urls, []);
    assert.ok(!r.asked.some(u => new URL(u).hostname === host), host);
  }
});

test('addon health: one that moved counts as working, with a note', async () => {
  const health = await withFetch(url => {
    if (url.startsWith('https://stremio-addons.net/')) return J({ uuid: url.split('/').pop(), manifestUrl: 'https://animes.example.com/manifest.json', manifest: { id: 'com.animeflv.stremio.addon' } });
    if (url.startsWith('https://animes.example.com/')) return J({ id: 'com.animeflv.stremio.addon', name: 'AnimES' });
  }, () => core.computeAddonHealth());
  const animes = health.results.find(x => x.key === 'animes');
  assert.deepStrictEqual([animes.ok, animes.host], [true, 'animes.example.com']);
  assert.match(animes.note, /moved/);
  assert.ok(!health.failing.includes('animes') && health.failing.includes('latinobrid'));
});

test('no sources: the plan keeps the stream addons and does not add an AIOStreams', async () => {
  const s = stremioWithProfiles();
  // The metadata instance is asked for its settings before the plan is built.
  const handler = (u, body) => u.endsWith('/api/config') ? J({ hasBuiltInTmdb: true, hasBuiltInTvdb: true }) : s.handler(u, body);
  await withFetch(handler, async () => {
    const plan = await api('/api/analyze', { platform: 'stremio', authKey: 'K', language: 'es-MX', startPreset: 'nostreams' });
    assert.strictEqual(plan.status, 200, plan.error);
    const aio = plan.plans.find(p => p.id === 'aiostreams');
    assert.deepStrictEqual([aio.action, aio.keep], ['ask', true]);
    assert.ok(!plan.additions.some(a => a.name === 'AIOStreams'));
    const normal = await api('/api/analyze', { platform: 'stremio', authKey: 'K', language: 'es-MX', noDebrid: true });
    assert.strictEqual(normal.plans.find(p => p.id === 'aiostreams').action, 'replace');
  });
});

test('no sources: installing keeps the old AIOStreams and creates none', async () => {
  const s = stremioWithProfiles();
  const calls = [];
  const handler = (u, body) => {
    calls.push(u);
    if (u.endsWith('/api/config')) return J({ hasBuiltInTmdb: true, hasBuiltInTvdb: true });
    if (u.endsWith('/public/preset.json')) return J({ aioMetadataConfig: { config: { catalogs: [] } },
      languages: { en: { cinemeta: mk('com.linvo.cinemeta', 'https://v3-cinemeta.strem.io/manifest.json') } } });
    if (u.endsWith('/api/config/save')) return J({ success: true, installUrl: 'https://aiometadata.elfhosted.com/stremio/NEW/manifest.json' });
    if (u === 'https://aiometadata.elfhosted.com/stremio/NEW/manifest.json') return J({ id: 'aiometadata.new', name: 'AIOMetadata', version: '1', catalogs: [], resources: ['meta'], types: [] });
    if (/bootstrapper.*locales|\/locales\//.test(u)) return J({});
    return s.handler(u, body);
  };
  await withFetch(handler, async () => {
    const base = { platform: 'stremio', authKey: 'K', language: 'es-MX', startPreset: 'nostreams',
      trailers: false, subtitles: false, openSubtitles: false, watchly: false };
    const backup = await api('/api/backup', base);
    assert.strictEqual(backup.status, 200, backup.error);
    const plan = await api('/api/analyze', { ...base, preparedBackupId: backup.backupId });
    assert.strictEqual(plan.status, 200, plan.error);
    assert.strictEqual(plan.aioPreview, null);
    const keep = plan.plans.filter(p => p.keep).map(p => p.index - 1);
    const done = await api('/api/configure', { ...base, preparedBackupId: backup.backupId, keepIndices: keep });
    assert.strictEqual(done.status, 200, done.error);
    assert.strictEqual(done.aio, null);
    const urls = s.colls.K.map(a => a.transportUrl);
    assert.ok(urls.includes('https://aio.example.com/stremio/U/E/manifest.json'));
    assert.strictEqual(urls.filter(u => /aiostreams|aio\./.test(u)).length, 1);
  });
  if (process.env.SHOW_CALLS) console.error(calls.join('\n'));
});

test('community lists: added last only when the group is ticked, never for Kids', async () => {
  const saved = [];
  const handler = (u, body) => {
    if (u.endsWith('/public/preset.json')) return J({ aioMetadataConfig: { config: {}, catalogs: {
      standard: [{ id: 'tmdb.trending', type: 'movie', name: 'Trending', enabled: true, source: 'tmdb' }],
      kids: [{ id: 'tmdb.kids', type: 'movie', name: 'Kids', enabled: true, source: 'tmdb' }] } } });
    if (u.endsWith('/api/config/save')) { saved.push(body.config.catalogs); return J({ success: true, installUrl: 'https://aiometadata.elfhosted.com/stremio/N/manifest.json' }); }
    if (u.endsWith('/stremio/N/manifest.json')) return J({ id: 'aiometadata.n', name: 'AIOMetadata', version: '1', catalogs: [], resources: ['meta'], types: [] });
    if (u.includes('/locales/')) return J({});
    return null;
  };
  await withFetch(handler, async () => {
    const preset = await (await fetch('https://x/public/preset.json')).json();
    for (const body of [{ catalogGroups: { community: true } }, { catalogGroups: { community: false } }, {}, { kids: true, catalogGroups: { community: true } }]) {
      await core._configureAioMetadata(preset, core._normalizeOptions({ language: 'es-MX', ...body }));
    }
  });
  const ids = saved.map(list => list.map(c => c.id));
  assert.deepStrictEqual(ids[0], ['tmdb.trending', 'tmdb.list.8635033.movies', 'tmdb.list.8667886.series', 'tmdb.list.8701359', 'tmdb.list.8713827.movies']);
  assert.deepStrictEqual(saved[0][1].metadata.listId, '8635033');
  assert.deepStrictEqual(ids[1], ['tmdb.trending']);
  assert.deepStrictEqual(ids[2], ['tmdb.trending']);
  assert.deepStrictEqual(ids[3], ['tmdb.kids']);
});

test('catalog order: groups follow the chosen order, each keeps its inner order, and no order leaves the preset as is', async () => {
  const saved = [];
  const cat = (id, source = 'tmdb') => ({ id, type: 'movie', name: id, enabled: true, source });
  const standard = [cat('tmdb.trending'), cat('netflix', 'streaming'), cat('fp.netflix', 'flixpatrol'), cat('disney', 'streaming'),
    cat('tmdb.genre.28'), cat('tmdb.genre.35'), cat('tmdb.best_80s')];
  const handler = (u, body) => {
    if (u.endsWith('/api/config/save')) { saved.push(body.config.catalogs.map(c => c.id)); return J({ success: true, installUrl: 'https://aiometadata.elfhosted.com/stremio/N/manifest.json' }); }
    if (u.endsWith('/stremio/N/manifest.json')) return J({ id: 'aiometadata.n', name: 'AIOMetadata', version: '1', catalogs: [], resources: ['meta'], types: [] });
    if (u.includes('/locales/')) return J({});
    return null;
  };
  const preset = { aioMetadataConfig: { config: {}, catalogs: { standard } } };
  await withFetch(handler, async () => {
    await core._configureAioMetadata(preset, core._normalizeOptions({ language: 'es-MX' }));
    await core._configureAioMetadata(preset, core._normalizeOptions({ language: 'es-MX', catalogGroups: { community: true },
      catalogOrder: ['community', 'genres', 'bogus', 'genres', 'streaming'] }));
    await core._configureAioMetadata(preset, core._normalizeOptions({ language: 'es-MX', traktTokenId: 'trakt-test-01', catalogOrder: ['decades'] }));
  });
  assert.deepStrictEqual(saved[0], standard.map(c => c.id));
  assert.deepStrictEqual(saved[1], ['tmdb.list.8635033.movies', 'tmdb.list.8667886.series', 'tmdb.list.8701359', 'tmdb.list.8713827.movies',
    'tmdb.genre.28', 'tmdb.genre.35', 'netflix', 'disney', 'tmdb.trending', 'fp.netflix', 'tmdb.best_80s']);
  assert.deepStrictEqual(core._normalizeOptions({ catalogOrder: ['community', 'genres', 'bogus', 'genres'] }).catalogOrder, ['community', 'genres']);
  assert.strictEqual(core._normalizeOptions({}).catalogOrder, null);
  // Base order: tracker rows come right after Trending, whatever the group order.
  assert.strictEqual(saved[2][0], 'tmdb.best_80s');
  assert.ok(saved[2][saved[2].indexOf('tmdb.trending') + 1].startsWith('trakt.'));
});

test('catalog order: the personal lists (Trakt, Simkl, MAL) move like any other group when the order names them', async () => {
  const saved = [];
  const cat = (id, source = 'tmdb') => ({ id, type: 'movie', name: id, enabled: true, source });
  const preset = { aioMetadataConfig: { config: {}, catalogs: { standard: [cat('tmdb.trending'), cat('tmdb.genre.28'), cat('mal.top', 'mal')] } } };
  const handler = (u, body) => {
    if (u.endsWith('/api/config/save')) { saved.push(body.config.catalogs.map(c => c.id)); return J({ success: true, installUrl: 'https://aiometadata.elfhosted.com/stremio/N/manifest.json' }); }
    if (u.endsWith('/stremio/N/manifest.json')) return J({ id: 'aiometadata.n', name: 'AIOMetadata', version: '1', catalogs: [], resources: ['meta'], types: [] });
    if (u.includes('/locales/')) return J({});
    return null;
  };
  const tokens = { language: 'es-MX', traktTokenId: 'trakt-test-01', simklTokenId: 'simkl-test-01', malTokenId: 'mal-test-0001' };
  await withFetch(handler, async () => {
    await core._configureAioMetadata(preset, core._normalizeOptions({ ...tokens, catalogOrder: ['trending', 'tracker', 'genres', 'anime'] }));
    await core._configureAioMetadata(preset, core._normalizeOptions({ ...tokens, catalogOrder: ['genres'] }));
  });
  const personal = id => /^(trakt|simkl)\.|^mal\.userlist\./.test(id);
  assert.ok(saved[0].filter(personal).length >= 2, 'the personal rows are there');
  assert.strictEqual(saved[0][0], 'tmdb.trending');
  assert.ok(saved[0].slice(1, 1 + saved[0].filter(personal).length).every(personal), 'personal rows right after Trending');
  assert.deepStrictEqual(saved[0].filter(id => !personal(id)), ['tmdb.trending', 'tmdb.genre.28', 'mal.top']);
  // Without «tracker» in the order they go right after Trending (base order).
  const at = saved[1].indexOf('tmdb.trending') + 1;
  assert.ok(saved[1].slice(at, at + saved[1].filter(personal).length).every(personal));
  assert.strictEqual(saved[1][0], 'tmdb.genre.28');
  assert.deepStrictEqual(core._normalizeOptions({ catalogOrder: ['tracker', 'bogus', 'genres'] }).catalogOrder, ['tracker', 'genres']);
});

test('home order: without extra Watchly rows the saved order is cleared, with an undo that restores it', async () => {
  let weights = { board: [3, -1, [2, 'Mine']], search: [2, 1], streams: [1] };
  const saves = [];
  const handler = (u, body) => {
    if (u.endsWith('/api/getUser')) return J({ result: { _id: 'u1', email: 'a@b.c', premiumPrefs: { catalogWeights: weights } } });
    if (u.endsWith('/api/addonCollectionGet')) return J({ result: { addons: [] } });
    if (u.endsWith('/api/premiumPrefs/saveCatalogWeights')) { saves.push(body); weights = body.catalogWeights; return J({ result: { success: true } }); }
    return null;
  };
  await withFetch(handler, async () => {
    const status = await api('/api/home-order', { authKey: 'K' });
    assert.deepStrictEqual([status.differs, status.rows, status.hidden, status.renamed], [true, 3, 1, 1]);
    const reset = await api('/api/home-order', { authKey: 'K', op: 'reset' });
    assert.strictEqual(reset.changed, true);
    assert.strictEqual(reset.method, 'cleared');
    // Only the home rows change; search and streams keep the user's order.
    assert.deepStrictEqual(weights, { board: [], search: [2, 1], streams: [1] });
    assert.strictEqual(saves[0].type, 'SaveCatalogWeights');
    // Nothing saved and no premium flag: the notice stays quiet.
    assert.strictEqual((await api('/api/home-order', { authKey: 'K' })).differs, false);
    assert.strictEqual((await api('/api/home-order', { authKey: 'K', op: 'reset' })).changed, false);
    // That backup has no addons: the addon restore refuses it instead of emptying the account.
    const wrong = await api('/api/restore', { authKey: 'K', backupId: reset.undoId });
    assert.notStrictEqual(wrong.status, 200);
    assert.match(wrong.error, /orden del inicio/);
    const undo = await api('/api/home-order', { authKey: 'K', op: 'undo', undoId: reset.undoId });
    assert.strictEqual(undo.rows, 3);
    assert.deepStrictEqual(weights.board, [3, -1, [2, 'Mine']]);
  });
  assert.strictEqual((await api('/api/home-order', { platform: 'nuvio' })).supported, false);
});

test('home order: with Watchly, Top Picks go first, other addons follow and the other Watchly rows are switched off', async () => {
  const cat = (id, extra) => ({ type: 'movie', id, name: id, ...(extra ? { extra } : {}) });
  const addons = [
    mk('cine', 'https://v3-cinemeta.strem.io/manifest.json', { resources: ['catalog', 'meta'],
      catalogs: [cat('last', [{ name: 'lastVideosIds', isRequired: true }]), cat('top')] }),
    mk('com.bimal.watchly', 'https://watchly.example.com/X/manifest.json', { resources: ['catalog'],
      catalogs: [cat('watchly.theme.1'), cat('watchly.rec'), cat('watchly.item.1')] }),
    mk('meta', 'https://m.example.com/manifest.json', { resources: [{ name: 'catalog' }],
      catalogs: [cat('a'), cat('b', [{ name: 'genre', isRequired: true }]), cat('c', [{ name: 'genre' }])] }),
    mk('streams', 'https://s.example.com/manifest.json', { resources: ['stream'], catalogs: [cat('ignored')] })
  ];
  // Natural ids: 1 cine.top, 2 watchly.theme.1, 3 watchly.rec, 4 watchly.item.1, 5 meta.a, 6 meta.c
  assert.strictEqual(core._naturalBoardCount(addons), 6);
  assert.deepStrictEqual(core._wizardBoard(addons), { board: [3, 1, 5, 6, -2, -4], off: 2,
    first: ['watchly.rec (movie)', 'top (movie)', 'a (movie)', 'c (movie)'] });
  assert.deepStrictEqual(core._wizardBoard(addons.filter(a => a.manifest.id !== 'com.bimal.watchly')), { board: [], off: 0 });
  let weights = { board: [], search: [1], streams: [] }, premium = true, reject = false;
  const handler = (u, body) => {
    if (u.endsWith('/api/getUser')) return J({ result: { _id: 'u1', email: 'a@b.c',
      ...(premium ? { premium_expire: new Date(Date.now() + 86400000).toISOString() } : {}), premiumPrefs: { catalogWeights: weights } } });
    if (u.endsWith('/api/addonCollectionGet')) return J({ result: { addons } });
    if (u.endsWith('/api/premiumPrefs/saveCatalogWeights')) {
      if (reject) return J({ error: { message: 'Premium required' } });
      weights = body.catalogWeights; return J({ result: { success: true } });
    }
    return null;
  };
  await withFetch(handler, async () => {
    // A paid account with nothing saved still differs from the wizard's order.
    const status = await api('/api/home-order', { authKey: 'K' });
    assert.deepStrictEqual([status.differs, status.saved, status.off], [true, false, 2]);
    premium = false;
    assert.strictEqual((await api('/api/home-order', { authKey: 'K' })).differs, false);
    premium = true;
    const reset = await api('/api/home-order', { authKey: 'K', op: 'reset' });
    assert.deepStrictEqual([reset.method, reset.off], ['ordered', 2]);
    assert.deepStrictEqual(weights, { board: [3, 1, 5, 6, -2, -4], search: [1], streams: [] });
    assert.strictEqual((await api('/api/home-order', { authKey: 'K' })).differs, false);
    weights = { board: [2, 1], search: [], streams: [] }; reject = true;
    const failed = await api('/api/home-order', { authKey: 'K', op: 'reset' });
    assert.ok(failed.status >= 400);
    assert.deepStrictEqual(weights.board, [2, 1]);
  });
});

test('keep catalogs: the rows of the installed AIOMetadata are rebuilt in the same order and names', () => {
  const installed = mk('aiometadata', 'https://aiometadata.example.com/stremio/M/manifest.json', { catalogs: [
    { id: 'streaming.nfx', type: 'series', name: 'Mi Netflix', extra: [{ name: 'genre' }, { name: 'skip' }] },
    { id: 'tmdb.trending', type: 'movie', name: 'Tendencias', extra: [{ name: 'skip' }] },
    { id: 'streaming.sta_movie', type: 'movie', name: 'Starz', extra: [] },
    { id: 'tmdb.top', type: 'movie', name: 'Solo Discover', extra: [{ name: 'genre', isRequired: true }] },
    { id: 'mdblist.999', type: 'movie', name: 'Mi lista a mano', extra: [] },
    { id: 'search.movie', type: 'movie', name: 'Movies Search', extra: [{ name: 'search', isRequired: true }] },
    { id: 'calendar-videos', type: 'series', name: 'Calendar videos', extra: [{ name: 'calendarVideosIds', isRequired: true }] }
  ] });
  const kept = core._keptCatalogsFrom(installed);
  assert.deepStrictEqual(kept.map(k => k.id), ['streaming.nfx', 'tmdb.trending', 'streaming.sta_movie', 'tmdb.top', 'mdblist.999']);
  const pool = [
    { id: 'tmdb.trending', type: 'movie', name: 'Trending Movies', source: 'tmdb', enabled: true, showInHome: true },
    { id: 'tmdb.trending', type: 'series', name: 'Trending Shows', source: 'tmdb', enabled: true, showInHome: true },
    { id: 'streaming.nfx', type: 'series', name: 'Netflix Shows', source: 'streaming', enabled: true, showInHome: true },
    { id: 'streaming.sta', type: 'movie', name: 'Starz Movies', source: 'streaming', enabled: false, showInHome: false },
    { id: 'tmdb.top', type: 'movie', name: 'Top', source: 'tmdb', enabled: false, showInHome: false },
    { id: 'trakt.watchlist', type: 'all', name: 'Trakt Watchlist', source: 'trakt', enabled: true, showInHome: true }
  ];
  const { catalogs, missing } = core._applyKeptCatalogs(pool, kept);
  assert.deepStrictEqual(missing, ['Mi lista a mano']);
  assert.deepStrictEqual(catalogs.map(c => [c.id, c.type, c.name, c.enabled, c.showInHome]), [
    ['trakt.watchlist', 'all', 'Trakt Watchlist', true, true],   // personal list connected in this run
    ['streaming.nfx', 'series', 'Mi Netflix', true, true],
    ['tmdb.trending', 'movie', 'Tendencias', true, true],
    ['streaming.sta', 'movie', 'Starz', true, true],
    ['tmdb.top', 'movie', 'Solo Discover', true, false],
    ['tmdb.trending', 'series', 'Trending Shows', false, true]
  ]);
});

test('home order travels with the addon backup: saved before the change, put back on restore', async () => {
  const weights = { board: [2, 1, -3], search: [], streams: [] };
  let saved = weights; const savedCalls = [];
  const original = global.fetch;
  global.fetch = async (url, init) => {
    const u = String(url), body = init?.body ? JSON.parse(init.body) : {};
    const json = data => new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.endsWith('/api/getUser')) return json({ result: { _id: 'u1', email: 'a@b.c', premium_expire: '2099-01-01T00:00:00Z', premiumPrefs: { catalogWeights: saved } } });
    if (u.endsWith('/api/premiumPrefs/saveCatalogWeights')) { saved = body.catalogWeights; savedCalls.push(saved); return json({ result: { success: true } }); }
    return original(url, init);
  };
  try {
    const auth = { platform: 'stremio', authKey: 'k' };
    assert.deepStrictEqual(await core._homeOrderForBackup(auth), { catalogWeights: weights });
    assert.strictEqual(await core._homeOrderForBackup({ platform: 'nuvio' }), null);
    saved = { board: [1, 2, 3], search: [], streams: [] };               // the wizard reordered the home
    assert.strictEqual(await core._restoreHomeOrder(auth, weights), true);
    assert.deepStrictEqual(saved, weights);
    assert.strictEqual(await core._restoreHomeOrder(auth, null), null);  // old backups carry no order
    assert.strictEqual(savedCalls.length, 1);
  } finally { global.fetch = original; }
});

test('watchdog: only outages longer than 15 minutes are announced, one message each', async () => {
  const kv = new Map(), store = { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } };
  const posts = [], edits = [];
  let rounds = [];
  const check = async () => ({ results: rounds.shift() });
  const MIN = 60000;
  let now = Date.parse('2026-12-13T00:00:00Z');
  const post = async t => { posts.push(t); return String(posts.length); };
  const edit = async (id, t) => { edits.push([id, t]); };
  const tick = (mins = 5) => { const p = core._runWatchdog({ check, wait: async () => {}, store, post, edit, now }); now += mins * MIN; return p; };
  const up = { key: 'a', name: 'Jackettio', ok: true }, down = { ...up, ok: false };
  const b = { key: 'b', name: 'AnimES', ok: true }, bDown = { ...b, ok: false };

  rounds = [[up, b]];                          // all fine: nothing said
  assert.deepStrictEqual((await tick()).messages, []);
  let r = await tick(); assert.strictEqual(r.skipped, true);   // checked 5 minutes ago: skipped
  now += 5 * MIN;
  rounds = [[down, b], [up, b]];               // a blip that recovers 3 minutes later: nothing kept
  r = await tick(); assert.deepStrictEqual(r.down, []);
  now += 10 * MIN;
  // A 5-minute outage: confirmed down, back on the next tick. Nothing is ever posted.
  rounds = [[down, b], [down, b]]; r = await tick();
  assert.deepStrictEqual(r.wentDown, ['a']); assert.deepStrictEqual(r.messages, []);
  rounds = [[up, b]]; r = await tick();
  assert.deepStrictEqual(r.cameBack, ['a']); assert.deepStrictEqual(r.messages, []);
  assert.strictEqual(posts.length, 0);
  now += 10 * MIN;
  // A long outage: silent at 0, 5 and 10 minutes, announced at 15, then edited when it is back.
  rounds = [[down, b], [down, b]]; r = await tick(); assert.deepStrictEqual(r.messages, []);
  rounds = [[down, b]]; r = await tick(); assert.deepStrictEqual(r.messages, []);
  rounds = [[down, bDown], [down, bDown]]; r = await tick(); assert.deepStrictEqual(r.messages, []);  // AnimES starts failing
  rounds = [[down, bDown]]; r = await tick();
  assert.deepStrictEqual(r.announced, ['a']); assert.match(posts.at(-1), /Not responding right now:\*\* Jackettio/);
  rounds = [[down, bDown]]; r = await tick(); assert.deepStrictEqual(r.messages, []);   // no repeat
  rounds = [[up, bDown]]; r = await tick();    // Jackettio back after 25 min, while AnimES reaches 15 min
  assert.deepStrictEqual(r.cameBack, ['a']); assert.deepStrictEqual(r.announced, ['b']);
  assert.strictEqual(edits.at(-1)[0], '1'); assert.match(edits.at(-1)[1], /Jackettio is back\.\*\* It was down for about 25 min \(<t:\d+:t>–<t:\d+:t>\)/);
  rounds = [[up, b]]; r = await tick(3 * 60);
  assert.match(edits.at(-1)[1], /AnimES is back\.\*\* It was down for about 20 min/);
  assert.strictEqual(posts.length, 2); assert.strictEqual(edits.length, 2);

  // An outage announced by the older version (no "announced" field) still gets its back update.
  kv.set('addon-watchdog', JSON.stringify({ down: { a: { name: 'Jackettio', since: now - 30 * MIN, msg: '1' } }, checkedAt: new Date(now).toISOString() }));
  rounds = [[up, b]]; r = await tick(); assert.deepStrictEqual(r.cameBack, ['a']); assert.strictEqual(edits.length, 3);
  // An older saved notice (only the name, no message): the back notice is a new message.
  kv.set('addon-watchdog', JSON.stringify({ down: { a: 'Jackettio' }, checkedAt: new Date(now).toISOString() }));
  rounds = [[up, b]]; r = await tick();
  assert.deepStrictEqual(r.cameBack, ['a']); assert.strictEqual(posts.length, 3); assert.match(posts.at(-1), /Jackettio is back\.\*\*$/);
});

test('addon health: a rate-limit answer counts as responding; other odd answers say what came back', async () => {
  const original = global.fetch;
  let body;
  global.fetch = async () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  try {
    const target = { key: 'jackettio', name: 'Jackettio', url: 'https://jackettio.elfhosted.com/x/manifest.json' };
    body = { streams: [{ name: '[🐢] Jackettio', title: 'Jackettio public rate-limit exceeded 🐢' }] };
    let r = await core._checkAddonTarget(target);
    assert.strictEqual(r.ok, true); assert.match(r.note, /rate-limited/);
    body = { streams: [{ name: 'Something else', title: 'Maintenance at https://x.example/page' }] };
    r = await core._checkAddonTarget(target);
    assert.strictEqual(r.ok, false); assert.match(r.error, /Unexpected response \[streams\]: Something else \/ Maintenance at \[url\]/);
    body = { id: 'jackettio.elfhosted.com' };
    r = await core._checkAddonTarget(target);
    assert.strictEqual(r.ok, true); assert.strictEqual(r.error, null);
  } finally { global.fetch = original; }
});

test('watchdog: an addon saved as unstable without a message (AnimES) stays silent, then posts when stable', async () => {
  const kv = new Map(), store = { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } };
  const posts = [], edits = [];
  const H = 3600000;
  let now = Date.parse('2026-12-15T20:00:00Z'), ok = false;
  // Marked by hand on 2026-12-15: its "unstable" notice was posted from a person's account, so it has no id.
  kv.set('addon-watchdog', JSON.stringify({ down: {}, unstable: { animes: { name: 'AnimES', since: Date.parse('2026-12-14T20:40:00Z'), lastFail: now, msg: null } },
    checkedAt: new Date(now - 20 * 60000).toISOString() }));
  const check = async () => ({ results: [{ key: 'animes', name: 'AnimES', ok }] });
  const run = () => core._runWatchdog({ check, wait: async () => {}, store, now,
    post: async t => { posts.push(t); return '9'; }, edit: async (id, t) => { edits.push([id, t]); } });
  for (let i = 0; i < 6; i++) { const r = await run(); assert.deepStrictEqual(r.messages, []); now += 20 * 60000; }
  assert.deepStrictEqual(await core._unstableAddons(store), ['animes']);
  ok = true; now += 47 * H; await run();
  assert.strictEqual(posts.length, 0);
  now += 2 * H; const r = await run();
  assert.deepStrictEqual(r.stableAgain, ['animes']);
  assert.strictEqual(posts.length, 1); assert.ok(posts[0].includes('AnimES looks stable again'));
  assert.strictEqual(edits.length, 0);
});

test('watchdog: three announced outages in a day mark an addon unstable, then stable after 48 quiet hours', async () => {
  const kv = new Map(), store = { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } };
  const posts = [], edits = [];
  const MIN = 60000;
  let now = Date.parse('2026-12-15T00:00:00Z'), ok = true;
  const check = async () => ({ results: [{ key: 'x', name: 'Peerflix', ok }, { key: 'y', name: 'Cometa', ok: true }] });
  const tick = () => core._runWatchdog({ check, wait: async () => {}, store, now,
    post: async t => { posts.push(t); return String(posts.length); }, edit: async (id, t) => { edits.push([id, t]); } });
  const outage = async () => {   // down for 20 minutes (announced at 15), then back
    ok = false; for (let m = 0; m <= 20; m += 5) { await tick(); now += 5 * MIN; }
    ok = true; await tick(); now += 60 * MIN;
  };
  await outage(); await outage();
  assert.strictEqual(posts.filter(p => p.includes('Not responding')).length, 2);
  assert.strictEqual(edits.filter(([, t]) => t.includes('is back')).length, 2);
  await outage();   // the third: one "unstable" notice instead of a down notice, and no "back"
  assert.strictEqual(posts.filter(p => p.includes('Not responding')).length, 2);
  assert.strictEqual(posts.filter(p => p.includes('Peerflix is unstable')).length, 1);
  assert.strictEqual(edits.filter(([, t]) => t.includes('is back')).length, 2);
  assert.deepStrictEqual(await core._unstableAddons(store), ['x']);
  const said = posts.length + edits.length;
  await outage(); await outage();   // further outages: silent
  assert.strictEqual(posts.length + edits.length, said);
  now += 46 * 60 * MIN; await tick();   // about 47 hours since the last failure: not yet
  assert.deepStrictEqual(await core._unstableAddons(store), ['x']);
  now += 90 * MIN; const r = await tick();
  assert.deepStrictEqual(r.stableAgain, ['x']);
  const unstableId = String(posts.findIndex(p => p.includes('Peerflix is unstable')) + 1);
  assert.ok(edits.some(([id, t]) => id === unstableId && t.includes('Peerflix looks stable again')));
  assert.deepStrictEqual(await core._unstableAddons(store), []);
});

test('a collection with an addon missing its manifest id is never written to Stremio', async () => {
  let wrote = false;
  await withFetch(async url => {
    if (url.includes('addonCollectionSet')) { wrote = true; return J({ result: { success: true } }); }
  }, async () => {
    const good = mk('com.linvo.cinemeta', 'https://v3-cinemeta.strem.io/manifest.json');
    const bad = { transportUrl: 'https://store.example.com/abc/manifest.json', transportName: 'http',
      manifest: { error: { message: 'Couldn\'t connect' } } };
    await assert.rejects(core._setAddonCollection({ platform: 'stremio', authKey: 'K' }, [good, bad]), error => {
      assert.match(error.message, /manifiesto válido/);
      assert.strictEqual(error.reason, 'invalid_manifest');
      // Logged detail: position and field names only; an unknown host is never logged.
      assert.deepStrictEqual(error.logDetail, { index: 1, total: 2, fields: ['error'], host: 'other' });
      return true;
    });
    assert.equal(wrote, false);
    await core._setAddonCollection({ platform: 'stremio', authKey: 'K' }, [good]);
    assert.equal(wrote, true);
  });
});

test('StremThru Store answering 200 with an error body (EasyDebrid) is refused, not installed', async () => {
  const data = Buffer.from(JSON.stringify({ store_name: '', store_token: '' })).toString('base64');
  const preset = { extras: { stremthrustore: { transportUrl: 'https://stremthru.example.com/stremio/store/' + data + '/manifest.json' } } };
  await withFetch(async url => {
    if (url.startsWith('https://stremthru.example.com/')) return J({ error: { type: 'upstream_error', message: 'Couldn\'t validate the key' } });
  }, async () => {
    await assert.rejects(core._buildStoreAddon(preset, { service: 'easydebrid', key: 'x' }), /validate the key/);
  });
});

test('an addon answering a rate-limit stream instead of its manifest (Jackettio) uses the preset copy or is skipped', async () => {
  const limited = { streams: [{ name: 'Rate limit', title: 'Too many requests from this address' }] };
  await withFetch(async url => { if (url.startsWith('https://jackettio.example.com/')) return J(limited); }, async () => {
    const preset = { transportUrl: 'https://jackettio.example.com/base/manifest.json',
      manifest: { id: 'jackettio.elfhosted.com', name: 'Jackettio', version: '1.7.0', resources: ['stream'], types: ['movie'] } };
    const got = await core._manifestAddon(preset, 'https://jackettio.example.com/configured/manifest.json');
    assert.strictEqual(got.transportUrl, 'https://jackettio.example.com/configured/manifest.json');
    assert.strictEqual(got.manifest.id, 'jackettio.elfhosted.com');
    await assert.rejects(core._manifestAddon({ transportUrl: 'https://jackettio.example.com/x/manifest.json' }), /manifiesto válido/);
  });
});

test('Stremio answering a page instead of data: clear message, and the counter keeps only service, status and code', async () => {
  const lines = [];
  await withFetch(u => u.endsWith('/api/login')
    ? new Response('<html>Attention required</html>', { status: 403, headers: { 'content-type': 'text/html' } }) : null, async () => {
    const log = console.log; console.log = line => lines.push(String(line));
    try {
      const r = await api('/api/connect', { email: 'jane@example.com', password: 'secret' });
      assert.notStrictEqual(r.status, 200);
      assert.match(r.error, /^Stremio no está respondiendo bien en este momento\. Espera unos minutos y vuelve a intentar\.$/);
    } finally { console.log = log; }
  });
  const step = lines.map(l => { try { return JSON.parse(l); } catch { return null; } }).find(e => e?.event === 'step' && e.step === 'connect');
  assert.ok(step, 'connect step was counted');
  assert.strictEqual(step.reason, 'stremio:http_403:non_json');
  assert.ok(!JSON.stringify(step).includes('jane'));
});

// A Quick install without Debrid, with each AIOStreams server answering as told.
async function installWith({ main, backup }) {
  const MAIN = 'https://aiostreamsfortheweebsstable.midnightignite.me', BACKUP = 'https://aiostreams.fortheweak.cloud';
  const s = stremioWithProfiles(), calls = [];
  const template = [{ metadata: { id: 'tamtaro.complete', version: '9', inputs: [] }, config: { presets: [{ type: 'torrentio', options: {} }], sortCriteria: { global: [] } } }];
  const server = (base, answer, u, opt) => {
    if (!u.startsWith(base)) return null;
    calls.push((opt.method || 'GET') + ' ' + (base === MAIN ? 'main' : 'backup') + ' ' + new URL(u).pathname);
    const given = answer(u, opt);
    if (given) return given;
    if (u.endsWith('/api/v1/user') && opt.method === 'POST') return J({ success: true, data: { uuid: 'UU', encryptedPassword: 'EE' } }, 201);
    if (u.endsWith('/manifest.json')) return J({ id: 'aiostreams.new', name: 'AIOStreams', version: '1', catalogs: [], resources: ['stream'], types: [] });
    return J({ success: true, data: {} });
  };
  const handler = (u, body, opt) => {
    if (u === 'https://git.tamtaro.de/complete.json') return J(template);
    if (u.endsWith('/api/config')) return J({ hasBuiltInTmdb: true, hasBuiltInTvdb: true });
    if (u.endsWith('/public/preset.json')) return J({ aioMetadataConfig: { config: { catalogs: [] } },
      languages: { en: { cinemeta: mk('com.linvo.cinemeta', 'https://v3-cinemeta.strem.io/manifest.json') } } });
    if (u.endsWith('/api/config/save')) return J({ success: true, installUrl: 'https://aiometadata.elfhosted.com/stremio/NEW/manifest.json' });
    if (u === 'https://aiometadata.elfhosted.com/stremio/NEW/manifest.json') return J({ id: 'aiometadata.new', name: 'AIOMetadata', version: '1', catalogs: [], resources: ['meta'], types: [] });
    if (/\/locales\//.test(u)) return J({});
    return server(MAIN, main, u, opt) || server(BACKUP, backup, u, opt) || s.handler(u, body);
  };
  let done;
  const before = JSON.stringify(s.colls.K);
  await withFetch(handler, async () => {
    const base = { platform: 'stremio', authKey: 'K', language: 'en', noDebrid: true,
      trailers: false, subtitles: false, openSubtitles: false, watchly: false };
    const saved = await api('/api/backup', base);
    assert.strictEqual(saved.status, 200, saved.error);
    const plan = await api('/api/analyze', { ...base, preparedBackupId: saved.backupId });
    assert.strictEqual(plan.status, 200, plan.error);
    calls.length = 0;
    done = await api('/api/configure', { ...base, preparedBackupId: saved.backupId, keepIndices: [] });
  });
  return { done, calls, urls: s.colls.K.map(a => a.transportUrl), untouched: JSON.stringify(s.colls.K) === before };
}
const up = () => null;
const page = status => () => new Response('<html>down</html>', { status });

test('AIOStreams: with the main server up, the backup one is never contacted', async () => {
  const r = await installWith({ main: up, backup: up });
  assert.strictEqual(r.done.status, 200, r.done.error);
  assert.strictEqual(r.done.aio.backupServer, false);
  assert.ok(r.urls.includes('https://aiostreamsfortheweebsstable.midnightignite.me/stremio/UU/EE/manifest.json'));
  assert.ok(!r.calls.some(c => c.includes(' backup ')));
});

test('AIOStreams: main server down (error page, no connection or 5xx) creates it on the backup one', async () => {
  for (const main of [page(521), () => { throw new TypeError('fetch failed'); }, () => J({ error: 'x' }, 503)]) {
    const r = await installWith({ main, backup: up });
    assert.strictEqual(r.done.status, 200, r.done.error);
    assert.strictEqual(r.done.aio.backupServer, true);
    assert.strictEqual(r.done.aio.recovery.manifestUrl, 'https://aiostreams.fortheweak.cloud/stremio/UU/EE/manifest.json');
    assert.ok(r.urls.includes(r.done.aio.recovery.manifestUrl));
  }
});

test('AIOStreams: created on the main server but not answering is deleted there before using the backup', async () => {
  const r = await installWith({ main: u => u.endsWith('/manifest.json') ? page(502)() : null, backup: up });
  assert.strictEqual(r.done.status, 200, r.done.error);
  assert.strictEqual(r.done.aio.backupServer, true);
  const order = ['DELETE main /api/v1/user', 'POST backup /api/v1/user'].map(c => r.calls.indexOf(c));
  assert.ok(order[0] >= 0 && order[0] < order[1], r.calls.join('\n'));
});

test('AIOStreams: a rejected configuration (wrong key) does not go to the backup server', async () => {
  const r = await installWith({ main: (u, o) => o.method === 'POST' ? J({ error: { message: 'Invalid TMDB key: 401' } }, 400) : null, backup: up });
  assert.notStrictEqual(r.done.status, 200);
  assert.match(r.done.error, /clave de TMDB/);
  assert.ok(!r.calls.some(c => c.includes(' backup ')));
  assert.ok(r.untouched);
});

test('AIOStreams: with both servers down the account is left as it was, with a clear message', async () => {
  const r = await installWith({ main: page(521), backup: page(521) });
  assert.notStrictEqual(r.done.status, 200);
  assert.match(r.done.error, /servidores de AIOStreams no responden/);
  assert.ok(r.untouched);
});

test('health: with the main AIOStreams server down it says whether the backup one answers', async () => {
  const health = async backup => {
    // A fresh copy of the module: the result is cached for five minutes.
    const { handleHealth } = await import('../core/review.js?backup=' + backup);
    return withFetch(u => {
      if (u.startsWith('https://aiostreams.fortheweak.cloud/')) return backup ? J({ data: { version: '2' } }) : page(521)();
      if (u.endsWith('/api/v1/status')) return page(521)();
      return J([]);
    }, handleHealth);
  };
  assert.deepStrictEqual((await health(true)).aio, { online: false, backup: true });
  assert.deepStrictEqual((await health(false)).aio, { online: false, backup: false });
});

// HdHub: the install link carries a token signed with the shared salt, in the format its author gave.
test('HdHub: firma el enlace, respeta opciones y conserva el HdHub propio del usuario', async () => {
  const crypto = await import('node:crypto');
  const SALT = 'test-salt-not-the-real-one';
  core.configure({ hdhubSalt: SALT });
  try {
    const seen = [];
    const out = await withFetch(url => { seen.push(url); return J({ id: 'com.stremio.HdHub', name: 'HdHub' }); },
      () => core.buildStandaloneAddons({ languages: {} }, { standaloneAddons: ['hdhub'], language: 'es-MX', no4k: true,
        debrids: [{ service: 'torbox', key: '12345678-1234-1234-1234-123456789abc' }] }));
    assert.strictEqual(out.length, 1);
    const m = out[0].transportUrl.match(/^https:\/\/hdhub\.thevolecitor\.qzz\.io\/([A-Za-z0-9_-]+)\/manifest\.json$/);
    assert.ok(m, 'enlace con configuración en base64 para URL');
    const config = JSON.parse(Buffer.from(m[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    assert.strictEqual(config.torbox, '12345678-1234-1234-1234-123456789abc');
    assert.strictEqual(config.qualities, '1080p,720p,480p');
    assert.strictEqual(config.content, 'latin');
    assert.strictEqual(config.catalogs, '');
    const t = config.mandrake_token.match(/^mdk_(\d{13})\.([a-z0-9]{4,48})\.([0-9a-f]{32})$/);
    assert.ok(t, 'formato mdk_<ts>.<nonce>.<sig>');
    assert.ok(Math.abs(Date.now() - Number(t[1])) < 60000);
    assert.strictEqual(t[3], crypto.createHmac('sha256', SALT).update(t[1] + '.' + t[2]).digest('hex').slice(0, 32));
    assert.ok(!JSON.stringify(config).includes(SALT), 'la sal nunca viaja en el enlace');

    // No TorBox and English: no key, no extra content.
    const plain = await withFetch(() => J({ id: 'com.stremio.HdHub', name: 'HdHub' }),
      () => core.buildStandaloneAddons({ languages: {} }, { standaloneAddons: ['hdhub'], language: 'en', debrids: [{ service: 'realdebrid', key: 'x' }] }));
    const plainConfig = JSON.parse(Buffer.from(plain[0].transportUrl.split('/')[3].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    assert.strictEqual(plainConfig.torbox, 'unset');
    assert.ok(!('content' in plainConfig));

    // The server rejects it: HdHub is left out, the rest goes on.
    const down = await withFetch(() => J({ error: 'no' }, 503),
      () => core.buildStandaloneAddons({ languages: {} }, { standaloneAddons: ['hdhub'], language: 'en', debrids: [] }));
    assert.strictEqual(down.length, 0);
    assert.deepStrictEqual(down.skipped, ['HdHub']);

    // The user's own HdHub (no wizard token) is kept; the wizard's own is replaced.
    const own = { transportUrl: 'https://hdhub.thevolecitor.qzz.io/' + Buffer.from(JSON.stringify({ torbox: 'unset', donation_key: 'abc' })).toString('base64').replace(/=+$/, '') + '/manifest.json', manifest: { id: 'com.stremio.HdHub', name: 'HdHub' } };
    assert.match(core._addonPlan(own, { standaloneAddons: ['hdhub'] }).reason, /tu propio HdHub/);
    assert.match(core._addonPlan(out[0], { standaloneAddons: ['hdhub'] }).reason, /seleccionado/);
    assert.strictEqual(core._addonPlan(own, { standaloneAddons: [] }).action, 'ask');
    // It is carried over untouched, and HdHub's server is not asked for another link, so an outage cannot lose it.
    const kept = await withFetch(() => { throw new Error('no debería pedir nada'); },
      () => core._buildStandaloneFor({ languages: {} }, { standaloneAddons: ['hdhub'], language: 'en', debrids: [] }, [own]));
    assert.deepStrictEqual(kept.map(a => a.transportUrl), [own.transportUrl]);
    assert.deepStrictEqual(kept.skipped, []);
    // The wizard's own is built again (fresh signature).
    const renewed = await withFetch(() => J({ id: 'com.stremio.HdHub', name: 'HdHub' }),
      () => core._buildStandaloneFor({ languages: {} }, { standaloneAddons: ['hdhub'], language: 'en', debrids: [] }, [out[0]]));
    assert.strictEqual(renewed.length, 1);
    assert.notStrictEqual(renewed[0].transportUrl, out[0].transportUrl);
    // The page is told it can offer HdHub only while the server holds the secret.
    const { handleHealth: withSalt } = await import('../core/review.js?hdhub=1');
    assert.strictEqual((await withFetch(() => J([]), withSalt)).hdhub, true);
  } finally { core.configure({ hdhubSalt: '' }); }
  const { handleHealth: withoutSalt } = await import('../core/review.js?hdhub=0');
  assert.strictEqual((await withFetch(() => J([]), withoutSalt)).hdhub, false);

  // Without the salt on the server, HdHub is skipped and nothing is asked of its server.
  const none = await withFetch(() => { throw new Error('no debería pedir nada'); },
    () => core.buildStandaloneAddons({ languages: {} }, { standaloneAddons: ['hdhub'], language: 'en', debrids: [] }));
  assert.deepStrictEqual(none.skipped, ['HdHub']);
});

// FenixFlix: streams only, no home rows; a supporter's own link is never replaced.
test('FenixFlix: instala solo enlaces, respeta «sin 4K» y conserva el acceso propio', async () => {
  const BASE = 'https://fenixflix.fenixhub.online/';
  const manifest = { id: 'com.fenixflix', name: 'FenixFlix' }, seen = [];
  const options = { standaloneAddons: ['fenixflix'], language: 'pt-BR', debrids: [] };
  const build = (extra, current = []) => withFetch(url => { seen.push(String(url)); return J(manifest); },
    () => core._buildStandaloneFor({ languages: {} }, { ...options, ...extra }, current));
  const [all] = await build({});
  // Its server refuses Cloudflare: the saved copy is used and nothing is asked.
  assert.deepStrictEqual(seen, []);
  assert.deepStrictEqual([all.manifest.id, all.manifest.resources, all.manifest.catalogs], ['com.fenixflix', ['stream'], []]);
  const { checkInstalledAddon } = await import('../core/review.js');
  assert.strictEqual((await withFetch(() => { throw new Error('asked'); }, () => checkInstalledAddon(all))).status, 'system');
  assert.strictEqual(all.transportUrl, BASE + 'qualities=4k,1080p,720p,sd%7Caudio=dublado,legendado%7Ccatalogs=none/manifest.json');
  const [no4k] = await build({ no4k: true });
  assert.strictEqual(no4k.transportUrl, BASE + 'qualities=1080p,720p,sd%7Caudio=dublado,legendado%7Ccatalogs=none%7Cfallback=0/manifest.json');
  assert.match(core._addonPlan(all, options).reason, /seleccionado/);
  seen.length = 0;
  const own = { transportUrl: BASE + 'tok_example/manifest.json', manifest };
  assert.match(core._addonPlan(own, options).reason, /tu propio FenixFlix/);
  assert.deepStrictEqual([...await build({}, [own])], [own]);
  assert.deepStrictEqual(seen, []);
  assert.deepStrictEqual(core._normalizeOptions({ debrids: [], noDebrid: true, standaloneAddons: ['fenixflix'] }).standaloneAddons, ['fenixflix']);
});
