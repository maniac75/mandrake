// Basic offline tests: options, key extraction and manifest comparison.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import core from '../core.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('normalizeOptions: valores por defecto seguros', () => {
  const o = core._normalizeOptions({ language: 'es-MX', noDebrid: true });
  assert.strictEqual(o.subtitles, true);
  assert.strictEqual(o.subMaker, false);
  assert.strictEqual(o.subSync, false);
  assert.strictEqual(o.stores, false);
  assert.strictEqual(o.tmdbMode, 'instance');
  assert.strictEqual(o.subdlKey, '');
});

test('normalizeOptions: formato de resultados válido o el recomendado', () => {
  assert.strictEqual(core._normalizeOptions({}).resultFormat, 'lightgdrive');
  assert.strictEqual(core._normalizeOptions({ resultFormat: 'tamtaro-appletv' }).resultFormat, 'tamtaro-appletv');
  assert.strictEqual(core._normalizeOptions({ resultFormat: 'constructor' }).resultFormat, 'lightgdrive');
  // The old «Tamtaro predeterminada» option no longer exists: it's ignored.
  assert.strictEqual(core._normalizeOptions({ profileMode: 'tamtaro' }).profileMode, undefined);
});
test('languageProfile: el pase libre es para el idioma propio, no para el inglés', () => {
  assert.strictEqual(core._languageProfile('es-MX', {}).passthrough, 'Latino');
  assert.strictEqual(core._languageProfile('es-ES', {}).passthrough, 'Spanish');
  assert.strictEqual(core._languageProfile('en', {}).passthrough, 'English');
  assert.strictEqual(core._languageProfile('pt-BR', {}).passthrough, 'Portuguese (Brazil)');
  assert.strictEqual(core._languageProfile('es-MX', { audioLanguages: ['English', 'French'] }).passthrough, 'French');
});
test('vigilancia de Tamtaro: detecta opciones que la plantilla dejó de tener', () => {
  const option = (id, values) => ({ id, options: (values || []).map(value => ({ value })) });
  const template = { metadata: { inputs: [option('languages', ['English', 'Latino', 'Spanish', 'Original']), option('subtitles'), option('includeAddon'),
    option('formatterChoice', ['Tamtaro (Default)', 'Tamtaro (Minimalist)', 'Tamtaro (AppleTV)', 'Tamtaro (Nuvio P2P Instant)']),
    { id: 'sorting', subOptions: [option('1080PRemuxBoost', ['default', 'none'])] }, { id: 'sortingP2P', subOptions: [option('1080PRemuxBoost', ['default', 'none'])] },
    { id: 'LanguagePassthrough', subOptions: [option('language', ['Latino', 'Spanish', 'French', 'Portuguese (Brazil)'])] },
    option('coreFilterPriority', ['Merged']), option('deviceExclude', ['4k'])] } };
  assert.deepStrictEqual(core._tamtaroContractProblems(template), []);
  template.metadata.inputs = template.metadata.inputs.filter(input => input.id !== 'sortingP2P');
  template.metadata.inputs.find(input => input.id === 'formatterChoice').options.pop();
  assert.strictEqual(core._tamtaroContractProblems(template).length, 2);
});
test('normalizeOptions: TMDB propio con clave y token', () => {
  const token = 'eyJhbGciOiJIUzI1NiJ9.' + 'a'.repeat(40) + '.sig';
  const o = core._normalizeOptions({ tmdbMode: 'personal', tmdbKey: ' abc123 ', tmdbToken: token });
  assert.strictEqual(o.tmdbKey, 'abc123');
  assert.strictEqual(o.tmdbToken, token);
  assert.strictEqual(core._normalizeOptions({ tmdbMode: 'personal', tmdbToken: 'no-es-token' }).tmdbToken, '');
  assert.strictEqual(core._normalizeOptions({ tmdbMode: 'instance', tmdbKey: 'x', tmdbToken: token }).tmdbToken, '');
});

test('normalizeOptions: claves de subtítulos con formato inválido se descartan', () => {
  assert.strictEqual(core._normalizeOptions({ subdlKey: 'abc def' }).subdlKey, '');
  assert.strictEqual(core._normalizeOptions({ subsourceKey: 'sk_valid-key_123' }).subsourceKey, 'sk_valid-key_123');
});

test('aioKeysFromConfig: conserva servicios, orden y claves', () => {
  const k = core._aioKeysFromConfig({
    tmdbApiKey: 'v3', tvdbApiKey: 'tv',
    services: [
      { id: 'premiumize', enabled: true, credentials: { apiKey: 'pm' } },
      { id: 'torbox', enabled: true, credentials: { apiKey: 'tb' } },
      { id: 'realdebrid', enabled: false, credentials: { apiKey: 'rd' } }
    ]
  });
  assert.deepStrictEqual(k.debrids.map(d => d.service), ['premiumize', 'torbox']);
  assert.strictEqual(k.tvdbKey, 'tv');
});

test('manifestUpdate: detecta versión nueva y cambios de contenido', () => {
  const a = { id: 'x', version: '1.0.0', catalogs: [], resources: ['stream'], types: ['movie'] };
  assert.strictEqual(core._manifestUpdate(a, { ...a }), null);
  assert.deepStrictEqual(core._manifestUpdate(a, { ...a, version: '1.1.0' }), { from: '1.0.0', to: '1.1.0' });
  const c = core._manifestUpdate(a, { ...a, catalogs: [{ type: 'movie', id: 'top' }] });
  assert.ok(c && c.contentOnly);
});

test('i18n: cada entrada tiene español e inglés y el archivo es JavaScript válido', () => {
  const file = fs.readFileSync(path.join(__dirname, '../public/i18n.js'), 'utf8');
  new Function(file);
  const bad = file.split('\n').filter(l => /^[^\s\[\/}]/.test(l) && l.includes('\t') && l.split('\t').length !== 2);
  assert.deepStrictEqual(bad, []);
});

test('versión: package.json y core.js coinciden', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
  assert.strictEqual(pkg.version, core.WIZARD_VERSION);
});

test('el contador de pantallas sólo registra nombres de la lista fija', async () => {
  const lines = [];
  const original = console.log;
  console.log = line => lines.push(String(line));
  try {
    const ok = await core.handleApi('POST', '/api/view', { screen: 'debrid', mode: 'custom', platform: 'nuvio', email: 'x@y.z' }, { country: 'CL' });
    assert.equal(ok.status, 200);
    await core.handleApi('POST', '/api/view', { screen: 'https://example.com/?key=secreto', mode: 'x' }, { country: 'CL' });
    await core.handleApi('POST', '/api/view', null, {});
  } finally { console.log = original; }
  assert.equal(lines.length, 1);
  assert.deepEqual(JSON.parse(lines[0]), { event: 'view', screen: 'debrid', mode: 'custom', platform: 'nuvio', country: 'CL' });
});

test('la prueba de configuración cuenta resultados sin incluir errores ni estadísticas', () => {
  const streams = core._summarizeTestStreams({ streams: [
    { name: 'A', url: 'https://example.com/1' }, { name: 'B', infoHash: 'abc' },
    { name: '[x] Fuente', streamData: { type: 'error' }, externalUrl: 'stremio:///detail' },
    { name: '[❌] Otra', description: 'sin streamData', externalUrl: 'https://github.com/Viren070/AIOStreams' },
    { name: 'Resumen', streamData: { type: 'statistic' }, externalUrl: 'https://github.com/Viren070/AIOStreams' }, { name: 'vacío' }] });
  assert.deepEqual(streams, { count: 2, failed: 2 });
  assert.deepEqual(core._summarizeTestStreams(null), { count: 0, failed: 0 });
  const subs = core._summarizeTestSubtitles({ subtitles: [{ lang: 'spa' }, { lang: 'spa' }, { lang: 'eng' }, { lang: 'https://example.com/?k=1' }] });
  assert.deepEqual(subs, { count: 4, langs: ['spa', 'eng'] });
});

test('failure reason is a short fixed code and never carries error text', () => {
  const reason = core._errorReason;
  const rejected = Object.assign(new Error('Profile of jane@example.com is full'), { service: 'stremio', reason: 'stremio_set_rejected', upstreamCode: 12 });
  assert.strictEqual(reason(rejected), 'stremio:stremio_set_rejected:code_12');
  const http = Object.assign(new Error('user jane@example.com token abc123'), { service: 'nuvio', httpStatus: 500 });
  assert.strictEqual(reason(http), 'nuvio:http_500');
  assert.strictEqual(reason(new Error('Stremio está limitando los intentos')), 'rate_limit');
  assert.strictEqual(reason(new Error('something about jane@example.com')), 'unclassified');
  const sneaky = Object.assign(new Error('x'), { service: 'jane@example.com', reason: 'https://evil', upstreamCode: 'jane@example.com', httpStatus: '500' });
  assert.strictEqual(reason(sneaky), 'unclassified');
});

test('maxSizeGb: only the offered values, otherwise no limit', () => {
  assert.strictEqual(core._normalizeOptions({}).maxSizeGb, 0);
  assert.strictEqual(core._normalizeOptions({ maxSizeGb: '10' }).maxSizeGb, 10);
  assert.strictEqual(core._normalizeOptions({ maxSizeGb: 7 }).maxSizeGb, 0);
  assert.strictEqual(core._normalizeOptions({ maxSizeGb: 'x' }).maxSizeGb, 0);
});

test('applyMaxSize: caps the global and the per-resolution ranges, in bytes', () => {
  const template = () => ({ size: { global: { movies: [0, 100e9], series: [0, 100e9] }, resolution: { '2160p': { movies: [0, 100e9] }, '1080p': { movies: [1e9, 8e9] } } } });
  assert.deepStrictEqual(core._applyMaxSize(template(), 0), template());
  const capped = core._applyMaxSize(template(), 10).size;
  assert.deepStrictEqual(capped.global, { movies: [0, 10e9], series: [0, 10e9] });
  assert.deepStrictEqual(capped.resolution['2160p'].movies, [0, 10e9]);
  assert.deepStrictEqual(capped.resolution['1080p'].movies, [1e9, 8e9]);
  assert.deepStrictEqual(core._applyMaxSize({}, 5).size.global, { movies: [0, 5e9], series: [0, 5e9] });
});

test('no sources: no Debrid, no stream addons, and existing stream addons are kept by default', () => {
  const o = core._normalizeOptions({ startPreset: 'nostreams', debrids: [{ service: 'torbox', key: 'abcdefgh12345678' }], stores: true, standaloneAddons: ['torrentsdb', 'animes'] });
  assert.strictEqual(o.noStreams, true);
  assert.strictEqual(o.noDebrid, true);
  assert.deepStrictEqual(o.debrids, []);
  assert.strictEqual(o.stores, false);
  assert.deepStrictEqual(o.standaloneAddons, []);
  assert.strictEqual(core._normalizeOptions({ startPreset: 'recommended' }).noStreams, false);
  const aio = { transportUrl: 'https://aio.example.com/stremio/U/E/manifest.json', manifest: { id: 'aiostreams.x', name: 'AIOStreams', resources: ['stream'] } };
  const other = { transportUrl: 'https://t.example.com/manifest.json', manifest: { id: 'x.streams', name: 'Some streams', resources: [{ name: 'stream', types: ['movie'] }] } };
  const subs = { transportUrl: 'https://s.example.com/manifest.json', manifest: { id: 'com.subsense.nepiraw', name: 'SubSense', resources: ['subtitles'] } };
  assert.deepStrictEqual([core._addonPlan(aio, o).action, core._addonPlan(aio, o).keep], ['ask', true]);
  assert.strictEqual(core._addonPlan(other, o).keep, true);
  assert.strictEqual(core._addonPlan(subs, { ...o, subtitles: true }).action, 'replace');
  assert.strictEqual(core._addonPlan(aio, core._normalizeOptions({})).action, 'replace');
});

test('no sources: trailers and WatchHub keep their own rule even though they offer streams', () => {
  const o = core._normalizeOptions({ startPreset: 'nostreams', trailers: false, removeWatchHub: true });
  const mk = (id, name) => ({ transportUrl: 'https://x.example.com/' + id + '/manifest.json', manifest: { id, name, resources: ['stream'] } });
  assert.strictEqual(core._addonPlan(mk('org.streailer.trailer', 'Streailer'), o).action, 'remove');
  assert.strictEqual(core._addonPlan(mk('org.streailer.trailer', 'Streailer'), { ...o, trailers: true }).action, 'replace');
  assert.strictEqual(core._addonPlan(mk('com.stremio.watchhub', 'WatchHub'), o).action, 'remove');
  // Nuvio never gets Cinemeta nor Streailer: the plan must not announce them as kept.
  for (const id of ['com.linvo.cinemeta', 'org.streailer.trailer']) {
    assert.strictEqual(core._addonPlan(mk(id, id), { ...o, trailers: true, platform: 'nuvio' }).action, 'remove');
  }
  assert.strictEqual(core._addonPlan(mk('com.linvo.cinemeta', 'Cinemeta'), o).action, 'replace');
  assert.strictEqual(core._addonPlan(mk('stremthru.store.tb', 'Store | TB'), o).keep, true);
});

test('manifestUpdate: the copy rewritten by the Stremio app is not a new version', () => {
  const live = { id: 'x', version: '1.0.0', types: ['movie'],
    resources: ['catalog', { name: 'stream', types: ['movie'], idPrefixes: ['tt'] }, { name: 'meta' }],
    catalogs: [{ type: 'movie', id: 'top', name: 'Top', extra: [{ name: 'skip' }] }, { type: 'movie', id: 'old', extraSupported: ['search'] }],
    behaviorHints: { configurable: true, configureUrl: 'https://example.test/configure', newEpisodeNotifications: true } };
  const stored = { id: 'x', version: '1.0.0', types: ['movie'], idPrefixes: null,
    resources: ['catalog', { name: 'stream', types: ['movie'], idPrefixes: ['tt'] }, { name: 'meta', types: null, idPrefixes: null }],
    catalogs: [{ type: 'movie', id: 'top', name: 'Top', extra: [{ name: 'skip', isRequired: false, options: [], optionsLimit: 1 }] },
      { type: 'movie', id: 'old', name: null, extraSupported: ['search'], extraRequired: [] }],
    behaviorHints: { adult: false, p2p: false, configurable: true, configurationRequired: false, epgProvider: false } };
  assert.strictEqual(core._manifestUpdate(stored, live), null);
  // Real changes are still seen.
  assert.ok(core._manifestUpdate(stored, { ...live, behaviorHints: { configurable: true, p2p: true } }).contentOnly);
  assert.ok(core._manifestUpdate(stored, { ...live, catalogs: live.catalogs.concat({ type: 'series', id: 'new', name: 'New' }) }).contentOnly);
  assert.ok(core._manifestUpdate(stored, { ...live, resources: live.resources.concat('subtitles') }).contentOnly);
});
