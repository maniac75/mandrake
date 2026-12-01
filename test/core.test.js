// Pruebas básicas sin red: opciones, extracción de claves y comparación de manifiestos.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../core.js');

test('normalizeOptions: valores por defecto seguros', () => {
  const o = core._normalizeOptions({ language: 'es-MX', noDebrid: true });
  assert.strictEqual(o.subtitles, true);
  assert.strictEqual(o.subMaker, false);
  assert.strictEqual(o.subSync, false);
  assert.strictEqual(o.stores, false);
  assert.strictEqual(o.tmdbMode, 'instance');
  assert.strictEqual(o.subdlKey, '');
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
