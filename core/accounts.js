// Networking, Stremio and Nuvio accounts (session, profiles, addon lists and collections) and encrypted backups.
import crypto from 'node:crypto';
import {
  savedManifest,
  BACKUP_KEY, BACKUP_RETENTION_DAYS, BOOTSTRAPPER_LOCALE_URL, NUVIO_API, NUVIO_PUBLIC_KEY, PRESET_URL,
  RESOLVE_HOST, STREMIO_API, logError
} from './config.js';
import { normalizeManifestUrl } from './services.js';

function isPrivateAddress(ip) {
  const v = String(ip || '').toLowerCase();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v)) {
    const [a, b] = v.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  if (v.includes(':')) {
    if (v.startsWith('::ffff:')) return isPrivateAddress(v.slice(7));
    return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
  }
  return true;
}

async function assertPublicUrl(url) {
  const parsed = new URL(url);
  if (!/^https?:$/.test(parsed.protocol)) throw new Error('Protocolo no permitido');
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || /\.(local|lan|home|internal|localhost)$/.test(host)) {
    throw new Error('No se permiten direcciones locales: ' + host);
  }
  const isLiteral = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':');
  const addresses = isLiteral ? [host] : (RESOLVE_HOST ? await RESOLVE_HOST(host) : []);
  if (addresses.some(isPrivateAddress)) {
    throw new Error('No se permiten direcciones locales o privadas: ' + host);
  }
}

// Which service answered, as a fixed label: never the host itself (it can be a user's own server).
function upstreamService(url) {
  const host = (() => { try { return new URL(url).host; } catch { return ''; } })();
  if (/(^|\.)strem\.io$/.test(host)) return 'stremio';
  if (/(^|\.)nuvio\.tv$/.test(host)) return 'nuvio';
  if (/aiostreams|midnight/i.test(host)) return 'aiostreams';
  if (/aiometadata/i.test(host)) return 'aiometadata';
  if (/elfhosted\.com$/.test(host)) return 'elfhosted';
  return 'other';
}

async function fetchJson(url, options, timeoutMs) {
  await assertPublicUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || 20000);
  try {
    const response = await fetch(url, { ...(options || {}), signal: controller.signal });
    const raw = await response.text();
    let body;
    try { body = raw ? JSON.parse(raw) : {}; }
    catch {
      // Stremio or Nuvio answering with a page instead of data is usually an outage or a block on their side.
      const service = upstreamService(url);
      const error = new Error(service === 'stremio' || service === 'nuvio'
        ? (service === 'stremio' ? 'Stremio' : 'Nuvio') + ' no está respondiendo bien en este momento. Espera unos minutos y vuelve a intentar.'
        : 'Respuesta no JSON desde ' + new URL(url).host);
      // For the anonymous failure reason (core.js errorReason): only the status and which service answered.
      error.httpStatus = response.status;
      error.service = service;
      error.reason = 'non_json';
      throw error;
    }
    if (!response.ok) {
      const detail = body?.detail || body?.error?.message || body?.message || body?.msg || body?.error_description || body?.error || ('HTTP ' + response.status);
      const error = new Error(String(detail));
      // For the anonymous failure reason (core.js errorReason): only the status and which service answered.
      error.httpStatus = response.status;
      error.service = upstreamService(url);
      throw error;
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function deepMerge(target, source) {
  const out = deepClone(target || {});
  for (const [key, value] of Object.entries(source || {})) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      out[key] = deepMerge(out[key] || {}, value);
    } else {
      out[key] = deepClone(value);
    }
  }
  return out;
}

function randomSecret(bytes) {
  return crypto.randomBytes(bytes || 24).toString('base64url');
}

function hashText(value) {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex').slice(0, 12);
}

async function stremioPost(endpoint, payload) {
  return await fetchJson(STREMIO_API + '/' + endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }, 20000);
}

async function stremioLogin(email, password) {
  let data;
  try {
    data = await stremioPost('login', { authKey: null, email, password });
  } catch (error) {
    if (/rate limit|HTTP 429|too many/i.test(String(error?.message || error))) {
      throw new Error('Stremio está limitando los intentos de inicio de sesión. Espera unos minutos y vuelve a intentar.');
    }
    throw error;
  }
  const authKey = data?.result?.authKey || data?.authKey;
  if (!authKey) {
    const detail = String(data?.error?.message || data?.error || '');
    if (/password|user not found|invalid|wrong|credential/i.test(detail)) {
      throw new Error('Correo o contraseña de Stremio incorrectos. Revisa que sean los de tu cuenta Stremio (no los de Nuvio ni TorBox).');
    }
    if (/rate limit/i.test(detail)) throw new Error('Stremio está limitando los intentos de inicio de sesión. Espera unos minutos y vuelve a intentar.');
    throw new Error('No se pudo iniciar sesión en Stremio');
  }
  return authKey;
}

async function stremioUser(authKey) {
  // With type GetUser (like Stremio Web and AIOManager) the response includes the account email.
  const data = await stremioPost('getUser', { type: 'GetUser', authKey });
  if (data?.error) throw new Error(data.error.message || 'No se pudo identificar la cuenta de Stremio');
  const user = data?.result?.user || data?.result || data?.user;
  if (!user?._id) throw new Error('Stremio no devolvió un identificador de cuenta válido');
  return user;
}

// Stremio Pro profiles (2026-12-02). Each profile has its own addon list; Stremio issues an
// AuthKey per profile (with a PIN if the profile has one). Same method as Watchly v1.18.
function stremioProfiles(user) {
  const prefs = user?.premiumPrefs || {};
  let raw = prefs.userProfiles || [];
  if (raw && !Array.isArray(raw) && typeof raw === 'object') raw = Object.entries(raw).map(([id, p]) => ({ _id: id, ...(p || {}) }));
  const masterId = String(user?.parent_id || user?._id || '');
  const out = [], seen = new Set();
  for (const p of Array.isArray(raw) ? raw : []) {
    const id = String(p?._id || p?.id || p?.profileId || '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name: String(p?.name || 'Perfil').slice(0, 40), hasPin: !!p?.hasPin,
      canManageAddons: p?.canManageAddons !== false, isMaster: !!p?.isMaster || id === masterId });
  }
  if (masterId && !seen.has(masterId)) out.unshift({ id: masterId, name: 'Principal', hasPin: false, canManageAddons: true, isMaster: true });
  return out;
}

async function stremioProfileKey(authKey, profileId, pin) {
  const data = await stremioPost('premiumPrefs/authenticateProfile', { type: 'AuthenticateProfile', authKey, profileId, ...(pin ? { pin: String(pin) } : {}) });
  if (data?.error) {
    const m = String(data.error.message || data.error || '');
    throw new Error(/pin/i.test(m) ? 'El PIN de ese perfil no es correcto.' : 'Stremio no dio acceso a ese perfil: ' + m.slice(0, 120));
  }
  const r = data?.result ?? data;
  const key = typeof r === 'string' ? r : (r?.authKey || r?.user?.authKey || '');
  if (!key) throw new Error('Stremio no entregó acceso a ese perfil. Revisa el PIN o que el perfil pueda tener complementos.');
  return String(key);
}

async function nuvioRequest(endpoint, options) {
  return fetchJson(NUVIO_API + endpoint, {
    ...options,
    headers: { apikey: NUVIO_PUBLIC_KEY, 'Content-Type': 'application/json', ...(options?.headers || {}) }
  }, 20000);
}

function reusableNuvioSession(token, email) {
  try {
    const value = String(token || '');
    if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(value) || value.length > 4096) return null;
    const payload = JSON.parse(Buffer.from(value.split('.')[1], 'base64url').toString('utf8'));
    if (!payload.sub || String(payload.email || '').toLowerCase() !== email.toLowerCase()) return null;
    if (Number(payload.exp || 0) < Date.now() / 1000 + 120) return null;
    return { access_token: value, refresh_token: '', expires_at: Number(payload.exp) };
  } catch { return null; }
}

async function resolveStremioAuth(body) {
  if (body?.platform === 'nuvio') {
    const email = String(body.email || '').trim(), password = String(body.password || '');
    if (!email || !password) throw new Error('Ingresa el correo y la contraseña de tu cuenta Nuvio');
    // Reuse the Nuvio session from the previous connection if still valid and for the same email:
    // all wizard users go out through the same Cloudflare IPs and Nuvio rate-limits logins.
    let login = reusableNuvioSession(body.nuvioToken, email);
    if (!login) try {
      login = await nuvioRequest('/auth/v1/token?grant_type=password', {
        method: 'POST', body: JSON.stringify({ email, password })
      });
    } catch (error) {
      const m = String(error?.message || error);
      if (/HTTP 400|invalid.*(credential|grant)|invalid login/i.test(m)) {
        throw new Error('Correo o contraseña de Nuvio incorrectos. Revisa que sean los de tu cuenta Nuvio (no los de Stremio ni TorBox).');
      }
      if (/email not confirmed/i.test(m)) throw new Error('Tu correo de Nuvio aún no está confirmado. Revisa tu bandeja de entrada y confirma la cuenta.');
      if (/HTTP 429|rate limit/i.test(m)) throw new Error('Nuvio está limitando los intentos de inicio de sesión. Espera unos minutos y vuelve a intentar.');
      throw error;
    }
    const authKey = String(login?.access_token || '');
    if (!authKey) throw new Error('Nuvio no devolvió una sesión válida');
    let profiles = await nuvioRequest('/rest/v1/rpc/sync_pull_profiles', {
      method: 'POST', headers: { Authorization: 'Bearer ' + authKey }, body: '{}'
    });
    profiles = Array.isArray(profiles) ? profiles.filter(p => Number.isFinite(Number(p?.profile_index))) : [];
    // New accounts don't sync profiles yet: Nuvio uses profile 1 by default (same as the Bootstrapper).
    if (!profiles.length) profiles = [{ profile_index: 1, name: 'Principal' }];
    const requested = Number(body.profileId || profiles[0].profile_index);
    const profile = profiles.find(item => Number(item.profile_index) === requested);
    if (!profile) throw new Error('Selecciona un perfil existente de Nuvio');
    const payload = JSON.parse(Buffer.from(authKey.split('.')[1], 'base64url').toString('utf8'));
    if (!payload.sub) throw new Error('Nuvio no devolvió una cuenta válida');
    const profileName = String(profile.name || profile.profile_name || '');
    return { platform: 'nuvio', authKey, profileId: requested, profiles,
      identity: 'nuvio:user:' + payload.sub + ':profile:' + requested,
      // Only for Watchly (optional); never returned to the browser.
      nuvioSession: { refreshToken: String(login.refresh_token || ''), expiresAt: Number(login.expires_at || 0), profileName },
      legacyIdentities: [], mode: 'login' };
  }
  const pasted = String(body?.authKey || '').replaceAll('"', '').trim();
  const email = String(body?.email || '').trim();
  const password = String(body?.password || '');
  const authKey = pasted || (email && password ? await stremioLogin(email, password) : '');
  if (!authKey) throw new Error('Ingresa email y contraseña o pega una AuthKey de Stremio');
  const user = await stremioUser(authKey);
  const aliases = ['auth:' + hashText(authKey)];
  if (user.email || (!pasted && email)) aliases.push('email:' + String(user.email || email).toLowerCase());
  const profiles = stremioProfiles(user);
  const wanted = String(body?.stremioProfileId || '');
  const profile = wanted ? profiles.find(p => p.id === wanted) : null;
  if (wanted && !profile) throw new Error('Ese perfil de Stremio ya no existe. Vuelve a conectar la cuenta.');
  if (profile && !profile.isMaster) {
    // canManageAddons is the profile's permission inside the app; the account owner can still try to change it (if Stremio rejects it, we report it).
    const profileKey = await stremioProfileKey(authKey, profile.id, body?.stremioPin);
    return {
      authKey: profileKey, masterAuthKey: authKey,
      stremioUserId: String(user._id), accountEmail: String(user.email || email || ''),
      traktConnected: traktActive(user),
      identity: 'user:' + String(user._id) + ':profile:' + profile.id,
      legacyIdentities: [], mode: pasted ? 'authkey' : 'login',
      stremioProfiles: profiles, stremioProfileId: profile.id
    };
  }
  return {
    authKey,
    stremioUserId: String(user._id),
    accountEmail: String(user.email || email || ''),
    traktConnected: traktActive(user),
    identity: 'user:' + String(user._id),
    legacyIdentities: aliases,
    mode: pasted ? 'authkey' : 'login',
    stremioProfiles: profiles, stremioProfileId: (profiles.find(p => p.isMaster) || {}).id || '',
  };
}

// Same as Stremio Web (isTraktAuthenticated): there is a Trakt token and it hasn't expired.
function traktActive(user) {
  const trakt = user?.trakt;
  return !!trakt && (Date.now() / 1000) < (Number(trakt.created_at) + Number(trakt.expires_in));
}

// Stremio Web opens this address to authorize Trakt Scrobbling on the account (useTraktAuth.ts).
function traktAuthUrl(userId) {
  return 'https://www.strem.io/trakt/auth/' + encodeURIComponent(userId);
}

async function handleTraktStatus(body) {
  const auth = await resolveStremioAuth(body);
  if (auth.platform === 'nuvio') throw new Error('Trakt en Nuvio se conecta dentro de la app');
  return { connected: auth.traktConnected, authUrl: traktAuthUrl(auth.stremioUserId) };
}

function accountOwnsBackup(auth, backup) {
  return [auth.identity, ...(auth.legacyIdentities || [])]
    .some(identity => backup.accountHash === hashText(identity));
}

// Backups live in the user's browser; here we only validate the ones it sends.
async function accountBackups(auth, tokens) {
  const list = Array.isArray(tokens) ? tokens.slice(0, 12) : [];
  const out = [];
  for (const token of list) {
    try {
      const backup = await readBackup(token);
      if (!accountOwnsBackup(auth, backup)) continue;
      out.push({ id: token, label: backupLabel(backup), createdAt: backup.createdAt,
        count: Array.isArray(backup.addons) ? backup.addons.length : 0, aioProtected: !!backup.aioSnapshot });
    } catch {}
  }
  return out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

async function getAddonCollection(auth, options = {}) {
  const authKey = auth.authKey;
  if (auth.platform === 'nuvio') {
    const rows = await nuvioRequest('/rest/v1/addons?select=*&profile_id=eq.' + auth.profileId + '&order=sort_order', {
      headers: { Authorization: 'Bearer ' + authKey }
    });
    if (!Array.isArray(rows)) throw new Error('Nuvio no devolvió los complementos del perfil');
    // Each manifest is a subrequest; the free plan allows 50 per invocation.
    // At most 24 are read; the rest use the name stored in Nuvio.
    const MAX_MANIFESTS = 24;
    return Promise.all(rows.map(async (row, index) => {
      const url = String(row.transportUrl || row.url || '');
      let manifest, manifestFailed = false, manifestSkipped = false;
      // options.manifests === false: only the stored rows (a cheap check after a change).
      if (index < MAX_MANIFESTS && options.manifests !== false) {
        try { manifest = savedManifest(url) || await fetchJson(url, {}, 9000); }
        catch { manifestFailed = true; }
      } else manifestSkipped = true;
      if (!manifest) manifest = { id: 'nuvio.existing.' + hashText(url || index), name: row.name || 'Complemento Nuvio', catalogs: [] };
      return { transportUrl: url, transportName: 'http', manifest, _nuvio: true, _manifestFailed: manifestFailed,
        _manifestSkipped: manifestSkipped, enabled: row.enabled !== false, sort_order: row.sort_order ?? index };
    }));
  }
  const data = await stremioPost('addonCollectionGet', {
    type: 'AddonCollectionGet',
    authKey,
    update: true
  });
  if (data?.error) {
    throw new Error(data.error.message || data.error.code || 'AuthKey de Stremio inválida');
  }
  const addons = data?.result?.addons ?? data?.addons;
  if (!Array.isArray(addons)) {
    throw new Error('Stremio no devolvió una colección válida de complementos');
  }
  return addons;
}

function isArgentinaTvAddon(addon) {
  const id = String(addon?.manifest?.id || '').toLowerCase();
  const name = String(addon?.manifest?.name || '').toLowerCase();
  return id === 'community.argentinatv' || /^argentina\s*tv(?:\b|$)/.test(name);
}

function nuvioUrlKey(addon) {
  const raw = normalizeManifestUrl(addon?.transportUrl).trim().replace(/\/+$/, '');
  try {
    const url = new URL(raw);
    url.hash = '';
    return url.toString().replace(/\/+$/, '');
  } catch { return raw; }
}

function uniqueNuvioAddons(addons) {
  const seen = new Set();
  let argentinaTvIncluded = false;
  return addons.filter(addon => {
    const key = nuvioUrlKey(addon);
    if (!key || seen.has(key) || (argentinaTvIncluded && isArgentinaTvAddon(addon))) return false;
    seen.add(key);
    if (isArgentinaTvAddon(addon)) argentinaTvIncluded = true;
    return true;
  });
}

// Translations available in the Bootstrapper (src/locales): es, pt, fr, it, de, nl and en.
function bootstrapperLocale(language) {
  const base = String(language || 'en').split('-')[0];
  return ['es', 'pt', 'fr', 'it', 'de', 'nl'].includes(base) ? base : 'en';
}

async function nuvioRpc(auth, fn, body) {
  return nuvioRequest('/rest/v1/rpc/' + fn, {
    method: 'POST', headers: { Authorization: 'Bearer ' + auth.authKey }, body: JSON.stringify(body || {})
  });
}

// Returns the profile's current collections (or null if they couldn't be read).
async function pullNuvioCollections(auth) {
  try {
    const data = await nuvioRpc(auth, 'sync_pull_collections', { p_profile_id: auth.profileId });
    return normalizeNuvioCollections(data);
  } catch (error) {
    logError('No se pudieron leer las colecciones de Nuvio:', error);
    return null;
  }
}

// [] = the profile has none yet; null = the answer was not understood (never treat that as "has none").
function normalizeNuvioCollections(data) {
  let value = data;
  if (value === null || value === undefined) return [];
  if (Array.isArray(value) && value.length === 1 && value[0] && typeof value[0] === 'object' && !Array.isArray(value[0]) &&
      ('collections_json' in value[0] || 'p_collections_json' in value[0])) value = value[0];
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const key = ['collections_json', 'p_collections_json', 'collections'].find(k => k in value);
    if (key ? value[key] === null : !Object.keys(value).length) return [];
    value = ['collections_json', 'p_collections_json', 'collections'].map(k => value[k]).find(v => v !== undefined && v !== null) ?? value;
  }
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { return null; } }
  return Array.isArray(value) ? value : null;
}

async function pushNuvioCollections(auth, collections) {
  const data = await nuvioRpc(auth, 'sync_push_collections', { p_profile_id: auth.profileId, p_collections_json: collections });
  if (data?.success === false || data?.result?.success === false) throw new Error('Nuvio rechazó las colecciones');
  return data;
}

// Nuvio app settings per profile (2026-12-09). Nuvio stores one settings block per profile and per
// platform (tv and mobile): { version, features: { group: { setting: { type, value } } } }.
const NUVIO_SETTINGS_PLATFORMS = ['tv', 'mobile'];
const NUVIO_SETTINGS_FALLBACK_VERSION = { tv: 1, mobile: 3 };

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function normalizeNuvioSettingsRow(data) {
  const row = Array.isArray(data) ? data[0] : data;
  let value = isPlainObject(row) && 'settings_json' in row ? row.settings_json : (isPlainObject(row) && 'p_settings_json' in row ? row.p_settings_json : null);
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { value = null; } }
  return isPlainObject(value) ? value : {};
}

// Returns { tv, mobile } with the profile's current settings, or null if either couldn't be read
// (in that case nothing is changed, so settings that weren't backed up aren't overwritten).
async function pullNuvioSettings(auth) {
  try {
    const out = {};
    for (const platform of NUVIO_SETTINGS_PLATFORMS) {
      out[platform] = normalizeNuvioSettingsRow(await nuvioRpc(auth, 'sync_pull_profile_settings_blob', { p_profile_id: auth.profileId, p_platform: platform }));
    }
    return out;
  } catch (error) {
    logError('No se pudieron leer los ajustes de Nuvio:', error);
    return null;
  }
}

async function pushNuvioSettings(auth, settings) {
  const pushed = [];
  for (const platform of NUVIO_SETTINGS_PLATFORMS) {
    if (!isPlainObject(settings?.[platform])) continue;
    const data = await nuvioRpc(auth, 'sync_push_profile_settings_blob', { p_profile_id: auth.profileId, p_platform: platform, p_settings_json: settings[platform] });
    if (data?.success === false || data?.result?.success === false) throw new Error('Nuvio rechazó los ajustes de ' + platform);
    pushed.push(platform);
  }
  return pushed;
}

function mergeSettingsObject(base, patch) {
  const out = isPlainObject(base) ? deepClone(base) : {};
  for (const [key, value] of Object.entries(patch || {})) {
    out[key] = isPlainObject(value) && !('type' in value && 'value' in value) ? mergeSettingsObject(out[key], value) : deepClone(value);
  }
  return out;
}

// Merges the current settings with the wizard's: only changes the listed settings and keeps the rest.
function mergeNuvioSettings(current, patch) {
  const out = {};
  for (const platform of NUVIO_SETTINGS_PLATFORMS) {
    const base = isPlainObject(current?.[platform]) ? current[platform] : {};
    const add = patch?.[platform];
    if (!isPlainObject(add) || !Object.keys(add).length) continue;
    const merged = deepClone(base);
    merged.version = base.version ?? NUVIO_SETTINGS_FALLBACK_VERSION[platform];
    merged.features = mergeSettingsObject(base.features, add);
    out[platform] = merged;
  }
  return out;
}

function collectionKey(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

// Translates titles with the Bootstrapper's strings (same logic as its translateCollections).
function translateNuvioCollections(collections, messages) {
  const suffix = messages.nuvio_collection_suffix || 'Collection';
  return collections.map(collection => {
    const slug = collectionKey(collection.title);
    const out = deepClone(collection);
    if (messages['nuvio_collection_' + slug]) out.title = messages['nuvio_collection_' + slug];
    out.folders = (out.folders || []).map(folder => {
      const title = messages['nuvio_collection_' + slug + '_' + collectionKey(folder.title)];
      if (!title) return folder;
      return { ...folder, title, sources: (folder.sources || []).map(src => ({ ...src, title: title + ' ' + suffix })) };
    });
    return out;
  });
}

async function buildNuvioCollections(options, preset) {
  if (options.kids) return [];
  const data = preset || await fetchJson(PRESET_URL, {}, 20000);
  let list = deepClone(data.nuvioCollectionsConfig || []);
  if (options.tmdbMode === 'personal' && options.tmdbKey && data.nuvioFranchisesCollectionConfig) {
    list.push(deepClone(data.nuvioFranchisesCollectionConfig));
  }
  list = applyCollectionLayout(list, options.nuvioCollectionLayout);
  if (options.nuvioPinCollections) list = list.map(collection => ({ ...collection, pinToTop: true }));
  let messages = {};
  try { messages = await fetchJson(BOOTSTRAPPER_LOCALE_URL + bootstrapperLocale(options.language) + '.json', {}, 12000) || {}; } catch {}
  return translateNuvioCollections(list, messages);
}

// Order and selection chosen by the user: [{ id, folders: [folderId…] }]. null = untouched, the preset's is used; [] = none.
function applyCollectionLayout(list, layout) {
  if (!Array.isArray(layout)) return list;
  const byId = new Map(list.map(c => [String(c.id), c]));
  const out = [];
  for (const item of layout) {
    const collection = byId.get(String(item?.id || ''));
    if (!collection) continue;
    const wanted = new Set((Array.isArray(item.folders) ? item.folders : []).map(String));
    const folders = (collection.folders || []).filter(f => wanted.has(String(f.id)));
    if (folders.length) out.push({ ...collection, folders });
  }
  return out;
}

function normalizeCollectionLayout(value) {
  if (!Array.isArray(value)) return null;
  return value.slice(0, 12).map(item => ({
    id: String(item?.id || '').slice(0, 80),
    folders: (Array.isArray(item?.folders) ? item.folders : []).slice(0, 120).map(f => String(f).slice(0, 80))
  })).filter(item => item.id);
}

// List of available (translated) collections for the user to pick and order.
async function handleNuvioCollectionsCatalog(body) {
  const data = await fetchJson(PRESET_URL, {}, 20000);
  const list = deepClone(data.nuvioCollectionsConfig || []);
  const franchises = data.nuvioFranchisesCollectionConfig ? deepClone(data.nuvioFranchisesCollectionConfig) : null;
  if (franchises) list.push(franchises);
  let messages = {};
  try { messages = await fetchJson(BOOTSTRAPPER_LOCALE_URL + bootstrapperLocale(String(body?.language || 'es-MX')) + '.json', {}, 12000) || {}; } catch {}
  return { collections: translateNuvioCollections(list, messages).map(c => ({
    id: String(c.id), title: String(c.title || ''), requiresTmdb: !!franchises && String(c.id) === String(franchises.id),
    folders: (c.folders || []).map(f => ({ id: String(f.id), title: String(f.title || '') }))
  })) };
}

const KNOWN_ADDON_HOSTS = /(^|\.)(elfhosted\.com|strem\.io|stremio\.com|13377001\.xyz|midnightignite\.me|nepiraw\.com|dexter21767\.com|strem\.fun|stremthru\.[a-z]+|torrentsdb\.com|subsource\.net|subdl\.com|opensubtitles\.org)$/i;

function hostOf(url) {
  try { return new URL(url).host; } catch { return 'sin dirección'; }
}

async function setAddonCollection(auth, addons) {
  const authKey = auth.authKey;
  if (auth.platform === 'nuvio') {
    const payload = uniqueNuvioAddons(addons).map((addon, index) => ({
      url: addon.transportUrl, name: addon.manifest?.name || 'Complemento',
      enabled: addon.enabled !== false, sort_order: index
    })).filter(item => !!item.url);
    const data = await nuvioRequest('/rest/v1/rpc/sync_push_addons', {
      method: 'POST', headers: { Authorization: 'Bearer ' + authKey },
      body: JSON.stringify({ p_profile_id: auth.profileId, p_addons: payload })
    });
    if (data?.success === false) throw Object.assign(new Error('Nuvio rechazó los complementos'), { service: 'nuvio', reason: 'nuvio_set_rejected' });
    return data;
  }
  // Stremio's apps refuse the whole collection when one manifest lacks a required field
  // ("result.addons[N].manifest: missing field `id`"), showing only the default addons. The API
  // accepts it anyway, so check here and never write a collection that would break the account.
  const broken = addons.findIndex(a => !a?.transportUrl || typeof a?.manifest?.id !== 'string' || !a.manifest.id ||
    typeof a.manifest.name !== 'string');
  if (broken >= 0) {
    const error = new Error('Un complemento no entregó un manifiesto válido (' + (addons[broken]?.manifest?.name || hostOf(addons[broken]?.transportUrl)) +
      '). No se cambió nada en Stremio; quítalo o inténtalo más tarde.');
    error.service = 'stremio';
    error.reason = 'invalid_manifest';
    // Anonymous detail for the logs: position, which top-level fields the manifest had (names only) and
    // the host only when it is a known public addon service (never paths, which carry keys).
    const bad = addons[broken] || {};
    const host = hostOf(bad.transportUrl);
    error.logDetail = { index: broken, total: addons.length,
      fields: Object.keys(bad.manifest && typeof bad.manifest === 'object' ? bad.manifest : {}).filter(k => /^[A-Za-z_]{1,24}$/.test(k)).slice(0, 12),
      host: KNOWN_ADDON_HOSTS.test(host) ? host : 'other' };
    error.badUrl = bad.transportUrl || '';
    throw error;
  }
  const data = await stremioPost('addonCollectionSet', {
    type: 'AddonCollectionSet',
    authKey,
    addons
  });
  if (data?.error) {
    // Stremio caps the stored collection (about 64 KB): too many catalogs at once are rejected whole.
    const tooBig = /descriptor size/i.test(String(data.error.message || ''));
    const error = new Error(tooBig
      ? 'son demasiados catálogos para Stremio. Desmarca algunos grupos en «Catálogos de inicio» y vuelve a aplicar'
      : (data.error.message || data.error.code || 'Stremio rechazó la colección'));
    error.service = 'stremio';
    error.reason = 'stremio_set_rejected';
    error.upstreamCode = data.error.code;
    throw error;
  }
  if (data?.result?.success === false || data?.success === false) {
    const detail = data?.result?.error || data?.error || 'Stremio rechazó la colección';
    const error = new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
    error.service = 'stremio';
    error.reason = 'stremio_set_rejected';
    throw error;
  }
  return data;
}

function backupKey() {
  if (!BACKUP_KEY) throw new Error('El servidor no tiene configurada la clave de respaldos');
  return BACKUP_KEY;
}

async function gzipBytes(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  return Buffer.from(await new Response(stream).arrayBuffer());
}

async function gunzipBytes(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return Buffer.from(await new Response(stream).arrayBuffer());
}

// Format: "b2." + base64url(iv[12] | tag[16] | AES-256-GCM(gzip(JSON)))
async function encryptBackup(payload) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', backupKey(), iv);
  const plain = await gzipBytes(Buffer.from(JSON.stringify(payload), 'utf8'));
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  return 'b2.' + Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

async function decryptBackup(token) {
  const raw = String(token || '');
  if (!raw.startsWith('b2.')) throw new Error('Respaldo no válido o de una versión anterior. Crea uno nuevo.');
  const bytes = Buffer.from(raw.slice(3), 'base64url');
  if (bytes.length < 29) throw new Error('Respaldo no válido');
  const decipher = crypto.createDecipheriv('aes-256-gcm', backupKey(), bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  let plain;
  try { plain = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]); }
  catch { throw new Error('El respaldo fue alterado o no pertenece a este servidor'); }
  return JSON.parse((await gunzipBytes(plain)).toString('utf8'));
}

// Collection fingerprint: only URLs, state and order. It excludes manifest contents,
// which Stremio may refresh between two reads, causing false "the collection changed" errors.
function collectionFingerprint(addons) {
  const list = Array.isArray(addons) ? addons : [];
  const content = list.map((addon, index) => ({
    url: normalizeManifestUrl(addon?.transportUrl),
    enabled: addon?._nuvio ? addon.enabled !== false : !(addon?.flags?.disabled),
    order: addon?._nuvio ? (addon.sort_order ?? index) : index
  }));
  return 'v2:' + crypto.createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

function legacyFingerprint(addons) {
  const list = Array.isArray(addons) ? addons : [];
  const content = list.length && list.every(addon => addon._nuvio)
    ? list.map(addon => ({ url: addon.transportUrl, enabled: addon.enabled, order: addon.sort_order }))
    : list;
  return crypto.createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

// Accepts new fingerprints and those from backups created before the change.
function fingerprintMatches(stored, addons) {
  if (!stored) return false;
  return stored === collectionFingerprint(addons) || stored === legacyFingerprint(addons);
}

async function backupCollection(identity, addons, aioSnapshot, extra) {
  const createdAt = new Date().toISOString();
  return await encryptBackup({
    ...(extra || {}),
    id: hashText(identity) + '-' + createdAt.replace(/[:.]/g, '-'),
    createdAt,
    accountHash: hashText(identity),
    fingerprint: collectionFingerprint(addons),
    addons,
    aioSnapshot: aioSnapshot || null
  });
}

// Runs a change made after saving a backup. If it fails, the error carries the backup so the browser can keep it:
// backups live only there, and the message tells the user it was saved.
async function withBackup(backupId, change) {
  try { return await change(); }
  catch (error) { error.backupId = backupId; throw error; }
}

// Puts the previous list back after a failed change. Returns '' or the warning to add to the error.
async function putBack(auth, previous) {
  try { await setAddonCollection(auth, previous); return ''; }
  catch (error) {
    logError('Falló la restauración automática:', error.message);
    return ' No se pudo confirmar la restauración automática; comprueba el perfil antes de reintentar.';
  }
}

async function readBackup(token) {
  if (!token) throw new Error('Falta el respaldo');
  const backup = await decryptBackup(token);
  const age = Date.now() - Date.parse(backup.createdAt);
  if (!(age >= -300000 && age <= BACKUP_RETENTION_DAYS * 86400000)) {
    throw new Error('Este respaldo venció (los respaldos duran ' + BACKUP_RETENTION_DAYS + ' días). Crea uno nuevo.');
  }
  return backup;
}

function backupLabel(backup) {
  return String(backup?.createdAt || '').replace('T', ' ').slice(0, 16) + ' UTC';
}

function addonSummary(addons) {
  return addons.map((a, index) => ({
    index: index + 1,
    name: a?.manifest?.name || 'Sin nombre',
    id: a?.manifest?.id || '',
    url: a?.transportUrl || '',
    catalogs: (a?.manifest?.catalogs || []).map(c => ({
      id: String(c.id || ''), type: String(c.type || ''), name: String(c.name || c.id || '')
    }))
  }));
}

export {
  accountBackups, accountOwnsBackup, addonSummary, assertPublicUrl, backupCollection, backupLabel,
  bootstrapperLocale, buildNuvioCollections, collectionFingerprint, deepClone, deepMerge, fetchJson,
  fingerprintMatches, getAddonCollection, handleNuvioCollectionsCatalog, handleTraktStatus, hashText,
  isArgentinaTvAddon, mergeNuvioSettings, normalizeCollectionLayout, nuvioRpc, nuvioUrlKey, pullNuvioCollections, pullNuvioSettings, pushNuvioCollections, pushNuvioSettings,
  randomSecret, readBackup, resolveStremioAuth, setAddonCollection, stremioPost, stremioUser, uniqueNuvioAddons, putBack, withBackup
};
