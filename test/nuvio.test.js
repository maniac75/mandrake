// Nuvio app settings and «Fijar colecciones arriba» (2026-12-09), offline.
import test from 'node:test';
import assert from 'node:assert';
import { mergeNuvioSettings, pullNuvioSettings, pushNuvioSettings, buildNuvioCollections } from '../core/accounts.js';
import { normalizeOptions, nuvioSettingsPatch } from '../core/plan.js';

const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

async function withFetch(handler, run) {
  const original = globalThis.fetch, err = console.error;
  console.error = () => {};
  globalThis.fetch = async (url, opt = {}) => (await handler(String(url), opt.body ? JSON.parse(opt.body) : {})) || J({ error: 'sin simular' }, 500);
  try { return await run(); } finally { globalThis.fetch = original; console.error = err; }
}

test('nuvio: opciones por defecto', () => {
  const o = normalizeOptions({ language: 'es-MX', noDebrid: true });
  assert.strictEqual(o.nuvioSettings, true);
  assert.strictEqual(o.nuvioInstantDebrid, true);
  assert.strictEqual(o.nuvioPinCollections, false);
  assert.strictEqual(normalizeOptions({ nuvioSettings: false }).nuvioSettings, false);
});

test('nuvio: ajustes recomendados, con y sin Debrid instantáneo', () => {
  const tb = nuvioSettingsPatch(normalizeOptions({ language: 'es-MX', debrids: [{ service: 'torbox', key: 'tb-key' }, { service: 'realdebrid', key: 'rd' }] }));
  assert.deepStrictEqual(tb.instantDebrid, ['torbox']);
  assert.deepStrictEqual(tb.tv.debrid_settings.preferred_resolver_provider_id, { type: 'string', value: 'torbox' });
  assert.deepStrictEqual(tb.mobile.debrid_settings.torbox_api_key, { type: 'string', value: 'tb-key' });
  assert.strictEqual(tb.tv.layout_settings.follow_addons_order.value, true);
  assert.strictEqual(tb.mobile.tmdb_settings, undefined, 'without an own TMDB key the phone TMDB data is left untouched');

  const rd = nuvioSettingsPatch(normalizeOptions({ debrids: [{ service: 'realdebrid', key: 'rd' }], tmdbKey: 'abc', tmdbMode: 'personal' }));
  assert.deepStrictEqual(rd.instantDebrid, []);
  assert.strictEqual(rd.tv.debrid_settings, undefined);
  assert.deepStrictEqual(rd.mobile.tmdb_settings.tmdb_api_key, { type: 'string', value: 'abc' });

  const off = nuvioSettingsPatch(normalizeOptions({ debrids: [{ service: 'torbox', key: 'k' }], nuvioInstantDebrid: false }));
  assert.strictEqual(off.tv.debrid_settings, undefined);
  assert.strictEqual(nuvioSettingsPatch(normalizeOptions({ nuvioSettings: false })), null);
});

test('nuvio: la combinación conserva los ajustes que el wizard no toca', () => {
  const current = {
    tv: { version: 1, features: { player_settings: { autoplay: { type: 'boolean', value: false } },
      tmdb_settings: { tmdb_language: { type: 'string', value: 'es' }, tmdb_enabled: { type: 'boolean', value: false } } } },
    mobile: {}
  };
  const merged = mergeNuvioSettings(current, nuvioSettingsPatch(normalizeOptions({ debrids: [{ service: 'premiumize', key: 'pm' }] })));
  assert.deepStrictEqual(merged.tv.features.player_settings, current.tv.features.player_settings);
  assert.strictEqual(merged.tv.features.tmdb_settings.tmdb_language.value, 'es');
  assert.strictEqual(merged.tv.features.tmdb_settings.tmdb_enabled.value, true);
  assert.strictEqual(merged.tv.version, 1);
  assert.strictEqual(merged.mobile.version, 3, 'an empty block gets the known version');
  assert.strictEqual(merged.mobile.features.debrid_settings.premiumize_api_key.value, 'pm');
  assert.strictEqual(current.tv.features.tmdb_settings.tmdb_enabled.value, false, 'does not modify the original');
});

test('nuvio: leer y guardar ajustes por plataforma; si una lectura falla no se cambia nada', async () => {
  const store = { tv: { version: 1, features: { a: { b: { type: 'boolean', value: true } } } }, mobile: null };
  const pushes = [];
  const auth = { authKey: 'tok', profileId: 2 };
  await withFetch((u, body) => {
    if (u.endsWith('/rpc/sync_pull_profile_settings_blob')) {
      assert.strictEqual(body.p_profile_id, 2);
      return J([{ profile_id: 2, settings_json: store[body.p_platform] }]);
    }
    if (u.endsWith('/rpc/sync_push_profile_settings_blob')) { pushes.push(body); return J(null); }
  }, async () => {
    const pulled = await pullNuvioSettings(auth);
    assert.deepStrictEqual(pulled, { tv: store.tv, mobile: {} });
    const platforms = await pushNuvioSettings(auth, { tv: pulled.tv, mobile: { version: 3, features: {} } });
    assert.deepStrictEqual(platforms, ['tv', 'mobile']);
    assert.strictEqual(pushes[0].p_platform, 'tv');
    assert.deepStrictEqual(pushes[0].p_settings_json, store.tv);
  });
  await withFetch(u => u.endsWith('/rpc/sync_pull_profile_settings_blob') ? J({ message: 'no' }, 500) : null, async () => {
    assert.strictEqual(await pullNuvioSettings(auth), null);
  });
});

test('nuvio: «Fijar colecciones arriba» marca todas las colecciones', async () => {
  const preset = { nuvioCollectionsConfig: [
    { id: 'a', title: 'Watch Now', pinToTop: false, folders: [{ id: 'f', title: 'X', sources: [] }] },
    { id: 'b', title: 'Genres', pinToTop: false, folders: [] }] };
  await withFetch(() => J({}), async () => {
    const pinned = await buildNuvioCollections({ language: 'en', nuvioPinCollections: true }, preset);
    assert.deepStrictEqual(pinned.map(c => c.pinToTop), [true, true]);
    const normal = await buildNuvioCollections({ language: 'en' }, preset);
    assert.deepStrictEqual(normal.map(c => c.pinToTop), [false, false]);
  });
});

test('nuvio: with every collection unticked none is installed; untouched, the preset list is used', async () => {
  const preset = { nuvioCollectionsConfig: [
    { id: 'a', title: 'Watch Now', folders: [{ id: 'f', title: 'X', sources: [] }] },
    { id: 'b', title: 'Genres', folders: [] }] };
  const ids = async layout => (await buildNuvioCollections(normalizeOptions({ language: 'en', noDebrid: true, nuvioCollectionLayout: layout }), preset)).map(c => c.id);
  await withFetch(() => J({}), async () => {
    assert.deepStrictEqual(await ids([]), []);
    assert.deepStrictEqual(await ids([{ id: 'a', folders: ['f'] }]), ['a']);
    assert.deepStrictEqual(await ids(null), ['a', 'b']);
  });
});
