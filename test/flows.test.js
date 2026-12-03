// Flujos completos del servidor con Stremio y los servicios simulados (sin red):
// perfiles de Stremio Pro, copia entre perfiles y las acciones de «Revisar y actualizar».
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const core = require('../core.js');

core.configure({ backupKey: crypto.randomBytes(32).toString('base64') });

const mk = (id, url, extra = {}) => ({ transportUrl: url, transportName: 'http',
  manifest: { id, name: id, version: '1', catalogs: [], resources: [], types: [], ...extra } });
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const api = async (path, body) => { const r = await core.handleApi('POST', path, body); return { status: r.status, ...r.body }; };

// Sustituye fetch durante una prueba; lo que no esté simulado responde 500 (nunca sale a la red).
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
    // «Niños» ya tenía un AIOStreams propio (otro id, porque el id incluye su configuración).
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
    // Completa, a un perfil sin permiso de complementos en la app (se intenta igual).
    const ana = { ...src, stremioProfileId: 'ana' };
    let pre = await api('/api/transfer-preview', { source: src, target: ana, sourceFingerprint: fp });
    assert.strictEqual(pre.count, 5);
    let done = await api('/api/transfer-apply', { source: src, target: ana, sourceFingerprint: fp, backupId: pre.backupId, keepTargetUrls: [] });
    assert.strictEqual(done.watchly, 'own');
    assert.ok(s.colls.PK_ana.some(a => a.transportUrl === 'https://watchly.elfhosted.com/T_PK_ana/manifest.json'));
    assert.deepStrictEqual(s.watchlySessions, ['PK_ana']);
    assert.strictEqual(s.colls.K[3].transportUrl, 'https://watchly.elfhosted.com/MASTER/manifest.json', 'el origen no cambia');
    // Parcial: dos elegidos + lo que el perfil ya tenía.
    const kids = { ...src, stremioProfileId: 'kids', stremioPin: '1234' };
    const some = ['https://aio.example.com/stremio/U/E/manifest.json', 'https://aiometadata.elfhosted.com/stremio/M/manifest.json'];
    pre = await api('/api/transfer-preview', { source: src, target: kids, sourceFingerprint: fp, includeUrls: some });
    assert.deepStrictEqual(pre.targetOnly.map(a => a.name), ['kidsonly']);
    assert.deepStrictEqual(pre.replaced, ['AIOStreams'], 'el AIOStreams que tenía el perfil se reemplaza, no se duplica');
    done = await api('/api/transfer-apply', { source: src, target: kids, sourceFingerprint: fp, backupId: pre.backupId, includeUrls: some });
    assert.deepStrictEqual(s.colls.PK_kids.map(a => a.manifest.id).sort(), ['aiometadata', 'aiostreams', 'com.linvo.cinemeta', 'kidsonly']);
    // Parcial sin AIOStreams entre los elegidos (antes fallaba con un error interno).
    const fp2 = (await api('/api/connect', src)).sourceFingerprint;
    pre = await api('/api/transfer-preview', { source: src, target: ana, sourceFingerprint: fp2, includeUrls: ['https://tpb.example.com/manifest.json'] });
    assert.strictEqual(pre.status, 200);
    assert.ok(pre.backupId);
    // El mismo perfil como destino se rechaza.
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
    assert.strictEqual(coll[1].transportUrl, 'https://watchly.elfhosted.com/NEWTOK/manifest.json', 'Watchly queda en el mismo lugar');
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
  // Los complementos protegidos de Stremio (Cinemeta) no cuentan como repetidos.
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
