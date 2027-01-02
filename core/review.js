// «Revisar y actualizar» (Review and update), service status, tests and targeted fixes.
import {
  savedManifest,
  ADDON_HEALTH_PRESET, ADDON_HEALTH_STATIC, AIOMETA_BASE, AIO_BACKUP_BASE, AIO_BASE, AIO_PREF_KEYS, HDHUB_ID, HDHUB_SALT, PRESET_URL, RETIRED_ADDONS,
  SUBMAKER_BASE, SUBSENSE_BASE, SUBSYNC_BASE, TAMTARO_URL, TEST_TITLE, WIZARD_VERSION, logError
} from './config.js';
import {
  addonSummary, assertPublicUrl, backupCollection, backupLabel, collectionFingerprint, deepClone, fetchJson,
  fingerprintMatches, getAddonCollection, nuvioUrlKey, pullNuvioCollections, readBackup, resolveStremioAuth,
  setAddonCollection, uniqueNuvioAddons, withBackup
} from './accounts.js';
import { basicAuth, buildAioConfig, friendlyAioError, parseAioManifest, rollbackAioChange } from './aiostreams.js';
import {
  buildStoreAddon, buildSubMakerAddon, buildSubSenseAddon, buildSubSyncAddon, configureAioMetadata, normalizeManifestUrl,
  presetAddon
} from './services.js';
import { isDirectoryAddon, movedAddonUrl } from './directory.js';
import { buildStandaloneAddons, configChangePaths, countedAddons, createWatchlyAddon, isWatchlyAddon, normalizeOptions, replaceableKind } from './plan.js';
import { findAioAddon } from './setup.js';

let HEALTH_CACHE = null;

async function handleHealth() {
  if (HEALTH_CACHE && Date.now() - HEALTH_CACHE.at < 5 * 60 * 1000) return HEALTH_CACHE.value;
  const value = await computeHealth();
  HEALTH_CACHE = { at: Date.now(), value };
  return value;
}

async function computeHealth() {
  const [aioResult, tamResult, metaResult] = await Promise.allSettled([
    fetchJson(AIO_BASE + '/api/v1/status', {}, 20000),
    fetchJson(TAMTARO_URL, {}, 12000),
    fetchJson(AIOMETA_BASE + '/api/config', {}, 12000)
  ]);
  const aio = aioResult.status === 'fulfilled' ? aioResult.value?.data : null;
  let tamtaro = null;
  if (tamResult.status === 'fulfilled') {
    const template = tamResult.value.find(x => x?.metadata?.id === 'tamtaro.complete');
    tamtaro = template?.metadata?.version || null;
  }
  return {
    wizard: WIZARD_VERSION,
    aio: aio ? {
      online: true,
      version: aio.version,
      channel: aio.channel,
      tag: aio.tag,
      buildTime: aio.buildTime,
      // Does the AIOStreams instance have its own TMDB keys? If not, the user's is better.
      tmdb: !!(aio.settings?.metadata?.tmdb?.accessToken || aio.settings?.metadata?.tmdb?.apiKey)
    } : { online: false, backup: await fetchJson(AIO_BACKUP_BASE + '/api/v1/status', {}, 8000).then(r => !!r?.data, () => false) },
    tamtaro,
    // Can this server sign HdHub install links? Without the shared secret the page does not offer HdHub.
    hdhub: !!HDHUB_SALT,
    metadata: metaResult.status === 'fulfilled' ? {
      tmdb: metaResult.value.hasBuiltInTmdb === true,
      tvdb: metaResult.value.hasBuiltInTvdb === true
    } : { tmdb: false, tvdb: false }
  };
}

function addonHost(addon) {
  try { return new URL(normalizeManifestUrl(addon?.transportUrl)).host.toLowerCase(); } catch { return ''; }
}

function isSystemAddon(addon) {
  const url = normalizeManifestUrl(addon?.transportUrl);
  if (!/^https:\/\//i.test(url)) return true;                 // local http, internal protocols
  if (addon?.flags?.protected) return true;                    // Stremio's protected addons
  const host = addonHost(addon);
  return !host || /^(127\.|localhost|0\.0\.0\.0)/.test(host);
}

async function checkInstalledAddon(addon) {
  const id = String(addon?.manifest?.id || '').toLowerCase();
  const host = addonHost(addon);
  const name = addon?.manifest?.name || id || host || 'Complemento';
  const url = normalizeManifestUrl(addon?.transportUrl);
  const retired = RETIRED_ADDONS.find(r => r.match(id, host));
  if (retired) return { url, name, host, status: 'retired', detail: 'Ya no se mantiene; el wizard dejó de ofrecerlo.' };
  // Not checkable from here (see savedManifest): saying «No responde» would be wrong.
  if (isSystemAddon(addon) || savedManifest(url)) return { url, name, host, status: 'system' };
  if (addon?._nuvio && !addon._manifestSkipped) {
    return addon._manifestFailed ? { url, name, host, status: 'down', detail: 'No responde' } : { url, name, host, status: 'ok' };
  }
  try {
    const data = await fetchJson(url, {}, 9000);
    if (data && (data.id || data.manifest?.id)) {
      const live = data.id ? data : data.manifest;
      const update = manifestUpdate(addon?.manifest, live);
      return update ? { url, name, host, status: 'ok', update } : { url, name, host, status: 'ok' };
    }
    return { url, name, host, status: 'down', detail: 'Respuesta inesperada' };
  } catch (error) {
    return { url, name, host, status: 'down', detail: String(error?.message || error).replace(/https?:\/\/\S+/g, '[url]').slice(0, 140) };
  }
}

// Update addons (2026-11-30): Stremio stores a copy of each addon's manifest when
// installing it; if the author adds catalogs or features, they don't appear until reinstalled. The manifest is re-read
// from the SAME address (which already carries the user's keys) and the new copy is saved, with a prior backup.
// The Stremio apps rewrite the stored copy in their own format: behaviorHints becomes five booleans
// (unknown keys dropped, missing ones written as false) and resources gain null fields. Only what
// survives that rewrite is compared; otherwise every addon looks "updated" right after opening the app.
const BEHAVIOR_HINTS = ['adult', 'p2p', 'configurable', 'configurationRequired', 'epgProvider'];
function manifestShape(m) {
  const hints = m?.behaviorHints || {};
  return JSON.stringify({
    resources: (m?.resources || []).map(r => typeof r === 'string' ? r
      : (r?.types || r?.idPrefixes) ? [r?.name, r?.types || [], r?.idPrefixes || []] : r?.name),
    types: m?.types || [], idPrefixes: m?.idPrefixes || [],
    catalogs: (m?.catalogs || []).map(c => [c?.type, c?.id, c?.name || '',
      (Array.isArray(c?.extra) ? c.extra.map(e => e?.name) : c?.extraSupported || [])]),
    behaviorHints: BEHAVIOR_HINTS.filter(key => hints[key] === true)
  });
}

function manifestUpdate(stored, live) {
  if (!stored || !live || String(stored.id || '') !== String(live.id || '')) return null;
  // A manifest that lost all its catalogs is usually a temporary service error (Watchly returns it empty
  // if it couldn't read the history): it isn't offered as a "new version" because it would wipe the home rows.
  if ((stored.catalogs || []).length && !(live.catalogs || []).length) return null;
  const from = String(stored.version || ''), to = String(live.version || '');
  if (from !== to) return { from, to };
  if (manifestShape(stored) !== manifestShape(live)) return { from, to, contentOnly: true };
  return null;
}

async function handleRefreshAddons(body) {
  const auth = await resolveStremioAuth(body);
  if (auth.platform === 'nuvio') throw new Error('Nuvio lee la versión al día de cada complemento por sí solo: no hace falta actualizar.');
  const current = await getAddonCollection(auth);
  if (body.sourceFingerprint && !fingerprintMatches(body.sourceFingerprint, current)) {
    throw new Error('Los complementos cambiaron desde la revisión. Vuelve a revisar antes de actualizar.');
  }
  const wanted = new Set((Array.isArray(body.urls) ? body.urls : []).map(u => normalizeManifestUrl(String(u))));
  const candidates = current.map((addon, index) => ({ addon, index }))
    .filter(x => !isSystemAddon(x.addon) && wanted.has(normalizeManifestUrl(x.addon?.transportUrl))).slice(0, 40);
  if (!candidates.length) throw new Error('Elige al menos un complemento para actualizar');
  const unreachable = [];
  const fresh = await Promise.all(candidates.map(async ({ addon, index }) => {
    try {
      const data = await fetchJson(normalizeManifestUrl(addon.transportUrl), {}, 9000);
      const live = data?.id ? data : data?.manifest;
      if (!live?.id) throw new Error('sin manifiesto');
      const update = manifestUpdate(addon.manifest, live);
      return update ? { index, live, update, name: addon?.manifest?.name || addonHost(addon) } : null;
    } catch { unreachable.push(String(addon?.manifest?.name || addonHost(addon)).slice(0, 60)); return null; }
  }));
  const changes = fresh.filter(Boolean);
  if (!changes.length) return { ok: true, updated: [], unreachable, total: current.length,
    message: unreachable.length ? 'No se encontraron versiones nuevas.' : 'Ya estaban al día.' };
  const backupId = await backupCollection(auth.identity, current, null, null);
  const next = current.map(a => deepClone(a));
  for (const c of changes) next[c.index].manifest = c.live;
  const after = await withBackup(backupId, async () => {
    await setAddonCollection(auth, next);
    const saved = await getAddonCollection(auth);
    const pending = changes.filter(c => {
      const a = saved.find(x => normalizeManifestUrl(x?.transportUrl) === normalizeManifestUrl(current[c.index].transportUrl));
      return !a || manifestUpdate(a.manifest, c.live);
    });
    if (pending.length) throw new Error('Stremio no guardó todas las actualizaciones; tu respaldo quedó guardado.');
    return saved;
  });
  const backup = await readBackup(backupId);
  console.log(JSON.stringify({ event: 'refresh_addons_result', platform: 'stremio', ok: true, updated: changes.length }));
  return { ok: true, updated: changes.map(c => ({ name: c.name, from: c.update.from, to: c.update.to, contentOnly: !!c.update.contentOnly })), unreachable,
    total: after.length, backupId, backupLabel: backupLabel(backup) };
}

// Update AIOStreams to the wizard's latest config while keeping its services and keys.
// The installed URL carries the encrypted password, which AIOStreams doesn't accept for editing: the real one is needed
// (remembered by the browser, from the password manager or typed by the user). The wizard doesn't store it.
function aioKeysFromConfig(config) {
  const services = Array.isArray(config?.services) ? config.services : [];
  const debrids = [];
  let easynews = null;
  for (const svc of services) {
    if (!svc || svc.enabled === false) continue;
    const creds = svc.credentials || {};
    if (svc.id === 'easynews' && creds.username && creds.password) easynews = { service: 'easynews', key: creds.username, password: creds.password };
    else if (svc.id && creds.apiKey) debrids.push({ service: svc.id, key: creds.apiKey });
  }
  let debridioKey = '';
  const visit = v => {
    if (!v || typeof v !== 'object' || debridioKey) return;
    if (Array.isArray(v)) { v.forEach(visit); return; }
    if (['debridio', 'debridio-watchtower'].includes(v.type) && v.options?.debridioApiKey) debridioKey = v.options.debridioApiKey;
    Object.values(v).forEach(visit);
  };
  visit(config?.presets);
  const tmdbKey = String(config?.tmdbApiKey || config?.tmdbAccessToken || '');
  const tvdbKey = String(config?.tvdbApiKey || '');
  return { debrids: easynews ? [...debrids, easynews] : debrids, debridioKey, tmdbKey, tvdbKey };
}

async function handleAioUpdate(body) {
  const auth = await resolveStremioAuth(body);
  const current = await getAddonCollection(auth);
  const installed = findAioAddon(current);
  const parsed = installed && parseAioManifest(installed.transportUrl);
  if (!installed) throw new Error('Esta cuenta no tiene AIOStreams instalado.');
  if (!parsed) throw new Error('Este AIOStreams está en un servidor que el wizard no puede administrar.');
  const uuid = String(body.aioUuid || '').trim();
  const password = String(body.aioPassword || '');
  if (!password || password.length > 200) throw new Error('Falta la contraseña (clave de edición) de AIOStreams.');
  if (uuid && uuid !== parsed.uuid) throw new Error('Ese UUID no corresponde al AIOStreams instalado en esta cuenta.');
  let live;
  try {
    live = (await fetchJson(parsed.base + '/api/v1/user?raw=true', { headers: { Authorization: basicAuth(parsed.uuid, password) } }, 20000))?.data?.userData;
  } catch (error) {
    if (/40[13]|unauthor|password|invalid/i.test(String(error?.message || ''))) throw new Error('AIOStreams rechazó la contraseña. Revísala e inténtalo de nuevo.');
    throw new Error('No se pudo leer tu AIOStreams: ' + friendlyAioError(error));
  }
  if (!live) throw new Error('AIOStreams no entregó su configuración.');
  const keys = aioKeysFromConfig(live);
  // TMDB: the user's keys are kept; if they typed new ones in «Revisar y actualizar», those win.
  const typedKey = String(body.tmdbKey || '').trim();
  const typedToken = String(body.tmdbToken || '').trim();
  if (typedKey && !/^[A-Za-z0-9]{20,64}$/.test(typedKey)) throw new Error('La clave de API de TMDB no tiene el formato esperado (la corta, de 32 caracteres).');
  if (typedToken && !/^eyJ[A-Za-z0-9._-]{20,1000}$/.test(typedToken)) throw new Error('El token de lectura de TMDB no tiene el formato esperado (el largo, que empieza con «eyJ»).');
  const tmdbV3 = typedKey || (typeof live.tmdbApiKey === 'string' ? live.tmdbApiKey.trim() : '');
  const tmdbV4 = typedToken || (typeof live.tmdbAccessToken === 'string' ? live.tmdbAccessToken.trim() : '');
  const prefs = body.prefs && typeof body.prefs === 'object' ? body.prefs : {};
  const optionsBody = {};
  for (const k of AIO_PREF_KEYS) if (k in prefs) optionsBody[k] = prefs[k];
  Object.assign(optionsBody, {
    debrids: keys.debrids, debridioKey: keys.debridioKey,
    noDebrid: !keys.debrids.length,
    tmdbMode: tmdbV3 || tmdbV4 ? 'personal' : 'instance', tmdbKey: tmdbV3, tmdbToken: tmdbV4,
    tvdbMode: keys.tvdbKey ? 'personal' : 'instance', tvdbKey: keys.tvdbKey
  });
  // This flow updates an existing AIOStreams, so the "no sources" starting point never applies here.
  if (optionsBody.startPreset === 'nostreams') optionsBody.startPreset = 'recommended';
  if (optionsBody.noDebrid) optionsBody.startPreset = prefs.startPreset === 'http' ? 'http' : 'recommended';
  const options = normalizeOptions(optionsBody);
  const built = await buildAioConfig(options);
  // Results format: if none was chosen in the wizard, keep the existing one.
  if (!('resultFormat' in prefs) && live.formatter && typeof live.formatter === 'object') built.config.formatter = deepClone(live.formatter);
  // Keeps both TMDB credentials (v4 token and v3 key) and the TVDB one as they were.
  if (tmdbV3) built.config.tmdbApiKey = tmdbV3;
  if (tmdbV4) built.config.tmdbAccessToken = tmdbV4;
  if (typeof live.tvdbApiKey === 'string' && live.tvdbApiKey.trim()) built.config.tvdbApiKey = live.tvdbApiKey;
  const tam = (live.appliedTemplates || []).find(t => t?.id === 'tamtaro.complete');
  const preview = {
    host: new URL(parsed.base).host,
    fromVersion: tam?.version || '', toVersion: built.templateVersion || '',
    services: keys.debrids.map(d => d.service),
    keptKeys: { debridio: !!keys.debridioKey, tmdb: !!(live.tmdbAccessToken || live.tmdbApiKey), tvdb: !!keys.tvdbKey },
    tmdb: { apiKey: !!tmdbV3, token: !!tmdbV4, added: !!(typedKey || typedToken) },
    language: options.language,
    resultFormat: 'resultFormat' in prefs ? options.resultFormat : null,
    changedFields: configChangePaths(live, built.config).slice(0, 30)
  };
  if (body.apply !== true) return { ok: true, applied: false, preview };
  const backupId = await backupCollection(auth.identity, current, { host: preview.host, config: live }, null);
  const rollback = { kind: 'updated', base: parsed.base, uuid: parsed.uuid, token: password, previousConfig: live };
  try {
    await fetchJson(parsed.base + '/api/v1/user', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: basicAuth(parsed.uuid, password) },
      body: JSON.stringify({ config: built.config })
    }, 30000);
    const manifest = await fetchJson(normalizeManifestUrl(installed.transportUrl), {}, 30000);
    if (!manifest?.id) throw new Error('AIOStreams no respondió después de actualizar');
    // Stremio stores a copy of the manifest: refresh it so the changes show up.
    if (auth.platform !== 'nuvio') {
      const next = current.map(a => a === installed ? { ...deepClone(a), manifest } : deepClone(a));
      await setAddonCollection(auth, next);
    }
  } catch (error) {
    let undone = true;
    try { await rollbackAioChange(rollback); } catch (e) { undone = false; logError('Falló rollback AIOStreams:', e.message); }
    throw Object.assign(new Error((undone ? 'No se pudo actualizar AIOStreams; se dejó como estaba. '
      : 'No se pudo actualizar AIOStreams y no se pudo confirmar que volviera a como estaba; su configuración anterior está en tu respaldo. ') + friendlyAioError(error)), { backupId });
  }
  const backup = await readBackup(backupId);
  console.log(JSON.stringify({ event: 'aio_update_result', platform: auth.platform || 'stremio', ok: true, from: preview.fromVersion, to: preview.toVersion }));
  return { ok: true, applied: true, preview, uuid: parsed.uuid, backupId, backupLabel: backupLabel(backup) };
}

async function handleCheckSetup(body) {
  const auth = await resolveStremioAuth(body);
  const addons = await getAddonCollection(auth);
  const list = auth.platform === 'nuvio' ? uniqueNuvioAddons(addons) : addons;
  // Free-plan subrequest limit: on Stremio, check at most 40 addons;
  // on Nuvio the manifests were already read (up to 24) and only a few more are checked.
  const toCheck = auth.platform === 'nuvio' ? list.slice(0, 34) : list.slice(0, 40);
  const results = await Promise.all(toCheck.map(checkInstalledAddon));
  const counts = results.reduce((acc, r) => { acc[r.status] = (acc[r.status] || 0) + 1; return acc; }, {});
  const aio = findAioAddon(addons);
  console.log(JSON.stringify({ event: 'check_setup_result', platform: auth.platform || 'stremio', ok: true, down: counts.down || 0, retired: counts.retired || 0 }));
  const aioParsed = aio && parseAioManifest(aio.transportUrl);
  const watchly = await checkWatchlyAccess(list.find(isWatchlyAddon));
  const metadataAddon = list.find(isAioMetadataAddon);
  return { ok: true, platform: auth.platform || 'stremio', total: list.length, checked: toCheck.length, counts,
    duplicates: auth.platform === 'nuvio' ? [] : findDuplicateAddons(addons), watchly, hasAioMetadata: !!metadataAddon,
    hasAio: !!aio, aioManageable: !!aioParsed, aioUuid: aioParsed ? aioParsed.uuid : '', results,
    updates: auth.platform === 'nuvio' ? 0 : results.filter(r => r.update).length,
    sourceFingerprint: collectionFingerprint(addons) };
}

function isAioMetadataAddon(addon) {
  return /aiometadata/i.test(String(addon?.manifest?.name || '') + ' ' + String(addon?.manifest?.id || '') + ' ' + String(addon?.transportUrl || ''));
}

// Duplicate addons: same manifest id installed more than once (the first is kept).
function findDuplicateAddons(addons) {
  const groups = new Map();
  addons.forEach(a => {
    if (isSystemAddon(a)) return;
    const id = String(a?.manifest?.id || '').trim().toLowerCase();
    if (!id) return;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(a);
  });
  return [...groups.entries()].filter(([, list]) => list.length > 1)
    .map(([id, list]) => ({ id, name: String(list[0]?.manifest?.name || id).slice(0, 60), count: list.length }));
}

// Watchly stores the user's Stremio session; if it expires, its rows return 401 in the app.
async function checkWatchlyAccess(addon) {
  if (!addon) return { installed: false };
  const base = addonBaseUrl(addon);
  const catalog = (addon?.manifest?.catalogs || []).find(c => c?.type && c?.id);
  if (!base) return { installed: true, status: 'unknown' };
  if (!catalog) return { installed: true, status: 'nocatalogs' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const url = base + '/catalog/' + encodeURIComponent(catalog.type) + '/' + encodeURIComponent(catalog.id) + '.json';
    await assertPublicUrl(url);
    const response = await fetch(url, { signal: controller.signal });
    if (response.status === 401 || response.status === 403) return { installed: true, status: 'auth' };
    if (!response.ok) return { installed: true, status: 'down' };
    const data = await response.json().catch(() => null);
    const count = Array.isArray(data?.metas) ? data.metas.length : 0;
    return { installed: true, status: count ? 'ok' : 'empty', count };
  } catch {
    return { installed: true, status: 'down' };
  } finally { clearTimeout(timer); }
}

// Saves a changed collection with a prior backup and checks that it was written.
async function saveCollectionWithBackup(auth, current, next) {
  const nuvioCollections = auth.platform === 'nuvio' ? await pullNuvioCollections(auth) : null;
  const backupId = await backupCollection(auth.identity, current, null, auth.platform === 'nuvio' ? { nuvioCollections } : null);
  const after = await withBackup(backupId, async () => {
    let saved;
    try { await setAddonCollection(auth, next); saved = await getAddonCollection(auth); }
    catch (error) {
      // On Nuvio the save may return an error even though it wrote: the list decides.
      if (auth.platform !== 'nuvio') throw error;
      saved = await getAddonCollection(auth);
    }
    const urls = list => JSON.stringify((auth.platform === 'nuvio' ? uniqueNuvioAddons(list) : list).map(nuvioUrlKey).sort());
    if (urls(saved) !== urls(next)) throw new Error('No se pudo comprobar el cambio; tu respaldo quedó guardado.');
    return saved;
  });
  const backup = await readBackup(backupId);
  return { after, backupId, backupLabel: backupLabel(backup) };
}

// «Revisar y actualizar» (2026-12-02): reconnect Watchly with the current session.
async function handleWatchlyReconnect(body) {
  const options = normalizeOptions(body);
  const auth = await resolveStremioAuth(options);
  const current = await getAddonCollection(auth);
  const index = current.findIndex(isWatchlyAddon);
  if (index < 0) throw new Error('Esta cuenta no tiene Watchly instalado.');
  const fresh = await createWatchlyAddon(options, auth);
  const next = current.slice(); next[index] = fresh;
  const saved = await saveCollectionWithBackup(auth, current, next);
  const check = await checkWatchlyAccess(saved.after.find(isWatchlyAddon));
  console.log(JSON.stringify({ event: 'watchly_reconnect_result', platform: auth.platform || 'stremio', ok: true, status: check.status }));
  return { ok: true, watchly: check, backupId: saved.backupId, backupLabel: saved.backupLabel };
}

// «Revisar y actualizar»: AIOMetadata with a new config (the previous one's password isn't stored),
// in the same place in the list. Doesn't touch AIOStreams or anything else.
async function handleAioMetadataUpdate(body) {
  const options = normalizeOptions(body);
  const auth = await resolveStremioAuth(options);
  const current = await getAddonCollection(auth);
  const index = current.findIndex(isAioMetadataAddon);
  if (index < 0) throw new Error('Esta cuenta no tiene AIOMetadata instalado.');
  const preset = await fetchJson(PRESET_URL);
  const fresh = await configureAioMetadata(preset, options);
  const next = current.slice(); next[index] = fresh;
  const saved = await saveCollectionWithBackup(auth, current, next);
  console.log(JSON.stringify({ event: 'aiometadata_update_result', platform: auth.platform || 'stremio', ok: true,
    tracking: !!(options.simklTokenId && options.simklTrack) || !!(options.malTokenId && options.malTrack) }));
  return { ok: true, backupId: saved.backupId, backupLabel: saved.backupLabel,
    tracking: { simkl: !!(options.simklTokenId && options.simklTrack), mal: !!(options.malTokenId && options.malTrack) } };
}

// Removes duplicate copies (same id) and keeps the first of each.
async function handleRemoveDuplicates(body) {
  const auth = await resolveStremioAuth(body);
  const current = await getAddonCollection(auth);
  if (body.sourceFingerprint && !fingerprintMatches(body.sourceFingerprint, current)) {
    throw new Error('Los complementos cambiaron desde la revisión. Vuelve a revisar antes de quitar.');
  }
  const ids = new Set((Array.isArray(body.ids) ? body.ids : []).map(x => String(x).trim().toLowerCase()));
  if (!ids.size) throw new Error('Elige al menos un complemento repetido');
  const seen = new Set();
  const next = current.filter(a => {
    const id = String(a?.manifest?.id || '').trim().toLowerCase();
    if (!ids.has(id) || isSystemAddon(a)) return true;
    if (seen.has(id)) return false;
    seen.add(id); return true;
  });
  const removed = current.length - next.length;
  if (!removed) return { ok: true, removed: 0, total: current.length };
  const saved = await saveCollectionWithBackup(auth, current, next);
  console.log(JSON.stringify({ event: 'remove_duplicates_result', platform: auth.platform || 'stremio', ok: true, removed }));
  return { ok: true, removed, total: saved.after.length, backupId: saved.backupId, backupLabel: saved.backupLabel };
}

function addonBaseUrl(addon) {
  const url = normalizeManifestUrl(addon?.transportUrl);
  return /^https:\/\//i.test(url) && /\/manifest\.json(?:[?#].*)?$/i.test(url) ? url.replace(/\/manifest\.json(?:[?#].*)?$/i, '') : '';
}

function hasSubtitleResource(addon) {
  return (addon?.manifest?.resources || []).some(r => (typeof r === 'string' ? r : r?.name) === 'subtitles');
}

function summarizeTestStreams(data) {
  const streams = Array.isArray(data?.streams) ? data.streams : [];
  // AIOStreams marks its notices with streamData.type ('error' or 'statistic') and an externalUrl to its repo.
  const kind = s => String(s?.streamData?.type || '').toLowerCase();
  const isError = s => kind(s) === 'error' || /^\[❌\]/.test(String(s?.name || ''));
  const isNotice = s => isError(s) || kind(s) === 'statistic' || /github\.com\/Viren070\/AIOStreams/i.test(String(s?.externalUrl || ''));
  const failed = streams.filter(isError);
  const results = streams.filter(s => !isNotice(s) && (s?.url || s?.infoHash || s?.externalUrl || s?.ytId || s?.nzbUrl));
  return { count: results.length, failed: failed.length };
}

function summarizeTestSubtitles(data) {
  const subs = Array.isArray(data?.subtitles) ? data.subtitles : [];
  const langs = [...new Set(subs.map(x => String(x?.lang || '').trim()).filter(l => /^[\p{L}\p{N} ()_-]{2,24}$/u.test(l)))].slice(0, 8);
  return { count: subs.length, langs };
}

async function timedTest(url, timeoutMs, summarize) {
  const started = Date.now();
  try {
    return { ok: true, ...summarize(await fetchJson(url, {}, timeoutMs)), ms: Date.now() - started };
  } catch (error) {
    const slow = /abort|timeout|timed out/i.test(String(error?.message || error));
    return { ok: false, reason: slow ? 'timeout' : 'error', ms: Date.now() - started };
  }
}

async function handleTestSetup(body) {
  const auth = await resolveStremioAuth(body);
  const addons = await getAddonCollection(auth);
  const list = auth.platform === 'nuvio' ? uniqueNuvioAddons(addons) : addons;
  const aio = findAioAddon(list);
  const subsenseHost = new URL(SUBSENSE_BASE).host;
  const subAddon = list.find(a => addonHost(a) === subsenseHost) || list.find(a => a !== aio && hasSubtitleResource(a));
  const aioBase = aio && addonBaseUrl(aio), subBase = subAddon && addonBaseUrl(subAddon);
  const [streams, subtitles] = await Promise.all([
    aioBase ? timedTest(aioBase + '/stream/movie/' + TEST_TITLE.id + '.json', 25000, summarizeTestStreams) : null,
    subBase ? timedTest(subBase + '/subtitles/movie/' + TEST_TITLE.id + '.json', 20000, summarizeTestSubtitles) : null
  ]);
  console.log(JSON.stringify({ event: 'test_setup_result', platform: auth.platform || 'stremio',
    aio: streams ? (streams.ok ? streams.count : -1) : null, subs: subtitles ? (subtitles.ok ? subtitles.count : -1) : null }));
  return { ok: true, title: TEST_TITLE.name,
    aio: streams ? { found: true, ...streams } : { found: false },
    subtitles: subtitles ? { found: true, name: String(subAddon?.manifest?.name || addonHost(subAddon)).slice(0, 40), ...subtitles } : { found: false } };
}

// Retry what was missing: after applying, re-requests only the services that didn't respond (SubSense with
// the user's keys, SubSync, SubMaker, Watchly and the chosen optional addons) and adds to the
// account those that now respond, with a prior backup. Doesn't touch AIOStreams, AIOMetadata or anything else.
async function handleRetrySkipped(body) {
  const options = normalizeOptions(body);
  options.simulateSkipped = false;
  const auth = await resolveStremioAuth(options);
  const current = await getAddonCollection(auth);
  const preset = await fetchJson(PRESET_URL);
  const idOf = a => String(a?.manifest?.id || '').trim().toLowerCase();
  const hostOf = url => { try { return new URL(url).host.toLowerCase(); } catch { return ''; } };
  // Kept by the install only because their replacement did not answer: they do not count as already there.
  const previous = new Set((Array.isArray(body.keptPreviousUrls) ? body.keptPreviousUrls : []).map(String));
  const isPrevious = a => previous.has(String(a?.transportUrl || '')) && !!replaceableKind(a);
  const settled = current.filter(a => !isPrevious(a));
  const have = new Set(settled.map(idOf).filter(Boolean));
  const hasHost = host => settled.some(a => addonHost(a) === host);
  const next = current.slice();
  const added = [], missing = [];
  const addedUrls = [], newAddons = [];
  const add = addon => {
    const kind = replaceableKind(addon), old = kind ? next.findIndex(a => isPrevious(a) && replaceableKind(a) === kind) : -1;
    if (old >= 0) next[old] = addon; else next.push(addon);
    newAddons.push(addon);
    addedUrls.push(String(addon.transportUrl || '')); added.push(String(addon?.manifest?.name || addonHost(addon)).slice(0, 60)); have.add(idOf(addon));
  };

  if (options.subtitles) {
    const subsenseHost = hostOf(SUBSENSE_BASE);
    const index = next.findIndex(a => addonHost(a) === subsenseHost);
    let basicUrl = '';
    try { basicUrl = normalizeManifestUrl(presetAddon(preset, 'subsense', options.language).transportUrl); } catch {}
    const isBasic = index >= 0 && normalizeManifestUrl(next[index].transportUrl) === basicUrl;
    if (index < 0 || isBasic) {
      try {
        const own = await buildSubSenseAddon(options);
        if (index >= 0) { next[index] = own; addedUrls.push(String(own.transportUrl || '')); added.push('SubSense'); } else add(own);
      } catch (error) { logError('Reintento de SubSense:', error.message); missing.push('SubSense'); }
    }
  }
  if (options.subSync && !hasHost(hostOf(SUBSYNC_BASE))) {
    try { add(await buildSubSyncAddon(options)); } catch (error) { logError('Reintento de SubSync:', error.message); missing.push('SubSync'); }
  }
  if (options.subMaker && !hasHost(hostOf(SUBMAKER_BASE))) {
    try { add(await buildSubMakerAddon(options)); } catch (error) { logError('Reintento de SubMaker:', error.message); missing.push('SubMaker'); }
  }
  if (options.watchly && !current.some(isWatchlyAddon)) {
    try { add(await createWatchlyAddon(options, auth)); } catch (error) { logError('Reintento de Watchly:', error); missing.push('Watchly'); }
  }
  if (options.stores) {
    for (const entry of options.debrids || []) {
      try {
        const store = await buildStoreAddon(preset, entry);
        if (!current.some(a => normalizeManifestUrl(a.transportUrl) === normalizeManifestUrl(store.transportUrl))) add(store);
      } catch (error) { logError('Reintento de Store:', error.message); missing.push('Store (' + entry.service + ')'); }
    }
  }
  // HdHub already there: its server is not asked for another signed link.
  if (have.has(HDHUB_ID.toLowerCase())) options.standaloneAddons = (options.standaloneAddons || []).filter(key => key !== 'hdhub');
  if ((options.standaloneAddons || []).length) {
    const built = await buildStandaloneAddons(preset, options);
    for (const addon of built) {
      const id = idOf(addon);
      if (id ? have.has(id) : current.some(a => normalizeManifestUrl(a.transportUrl) === normalizeManifestUrl(addon.transportUrl))) continue;
      if (auth.platform === 'nuvio' && ['com.linvo.cinemeta', 'org.streailer.trailer'].includes(id)) continue;
      add(addon);
    }
    for (const label of built.skipped || []) missing.push(String(label).replace(/: .*$/, '').slice(0, 60));
  }

  if (!added.length) {
    console.log(JSON.stringify({ event: 'retry_skipped_result', platform: auth.platform || 'stremio', ok: true, added: 0, missing: missing.length }));
    return { ok: true, added: [], missing, addons: addonSummary(current), total: current.length };
  }
  const nuvioCollections = auth.platform === 'nuvio' ? await pullNuvioCollections(auth) : null;
  const backupId = await backupCollection(auth.identity, current, null, auth.platform === 'nuvio' ? { nuvioCollections } : null);
  const after = await withBackup(backupId, async () => {
    let saved;
    try { await setAddonCollection(auth, next); saved = await getAddonCollection(auth); }
    catch (error) {
      // On Nuvio the save may return an error even though it wrote: verify before treating it as failed.
      if (auth.platform !== 'nuvio') throw error;
      saved = await getAddonCollection(auth);
    }
    const savedUrls = new Set(saved.map(a => String(a.transportUrl || '')));
    if (saved.length < current.length || addedUrls.some(url => !savedUrls.has(url))) {
      throw new Error('La cuenta no quedó como se esperaba; tu respaldo quedó guardado y puedes restaurarlo.');
    }
    return saved;
  });
  const backup = await readBackup(backupId);
  console.log(JSON.stringify({ event: 'retry_skipped_result', platform: auth.platform || 'stremio', ok: true, added: added.length, missing: missing.length }));
  return { ok: true, added, countedAddons: countedAddons(newAddons), missing, addons: addonSummary(after), total: after.length, backupId, backupLabel: backupLabel(backup) };
}

// Removes chosen addons (down or retired), with a verified prior backup.
async function handleRemoveAddons(body) {
  const auth = await resolveStremioAuth(body);
  const current = await getAddonCollection(auth);
  if (body.sourceFingerprint && !fingerprintMatches(body.sourceFingerprint, current)) {
    throw new Error('Los complementos cambiaron desde la revisión. Vuelve a revisar antes de quitar.');
  }
  const remove = new Set((Array.isArray(body.removeUrls) ? body.removeUrls : []).map(u => nuvioUrlKey({ transportUrl: String(u) })));
  if (!remove.size) throw new Error('Elige al menos un complemento para quitar');
  const removable = current.filter(a => remove.has(nuvioUrlKey(a)) && !isSystemAddon(a));
  if (!removable.length) throw new Error('Ninguno de los complementos elegidos se puede quitar');
  const keep = current.filter(a => !removable.includes(a));
  const nuvioCollections = auth.platform === 'nuvio' ? await pullNuvioCollections(auth) : null;
  const backupId = await backupCollection(auth.identity, current, null, auth.platform === 'nuvio' ? { nuvioCollections } : null);
  const after = await withBackup(backupId, async () => {
    await setAddonCollection(auth, keep);
    const saved = await getAddonCollection(auth);
    if (saved.some(a => remove.has(nuvioUrlKey(a)))) throw new Error('No se pudieron quitar todos; tu respaldo quedó guardado.');
    return saved;
  });
  const backup = await readBackup(backupId);
  console.log(JSON.stringify({ event: 'remove_addons_result', platform: auth.platform || 'stremio', ok: true, removed: removable.length }));
  return { ok: true, removed: removable.map(a => a?.manifest?.name || addonHost(a)), total: after.length,
    backupId, backupLabel: backupLabel(backup) };
}

// ---- Addon watchdog: checks that every service the wizard installs responds ----
let ADDON_HEALTH_CACHE = null;

function rateLimited(data) {
  const streams = Array.isArray(data?.streams) ? data.streams : [];
  return streams.some(st => /rate[- ]?limit/i.test([st?.name, st?.title, st?.description].join(' ')));
}

// Says what came back instead of a manifest (its fields and any error text), without addresses.
function unexpectedDetail(data) {
  const keys = data && typeof data === 'object' ? Object.keys(data).slice(0, 8).join(',') : typeof data;
  // Some hosts answer a blocked request with a single stream whose title explains why.
  const stream = Array.isArray(data?.streams) ? data.streams[0] : null;
  const streamText = stream ? [stream.name, stream.title, stream.description].filter(Boolean).join(' / ') : '';
  const msg = data && typeof data === 'object' ? (data.error?.message || data.error || data.message || data.detail || streamText || '') : '';
  const text = typeof msg === 'string' ? msg : JSON.stringify(msg);
  return ('Unexpected response [' + keys + ']' + (text ? ': ' + text : '')).replace(/https?:\/\/\S+/g, '[url]').slice(0, 300);
}

async function checkAddonTarget(target) {
  const started = Date.now();
  try {
    const data = await fetchJson(target.url, {}, target.timeout || 12000);
    const ok = target.expect ? !!target.expect(data) : !!(data && (data.id || data.manifest?.id));
    // A public instance may rate-limit Cloudflare's shared addresses (Jackettio does, 2026-12-13):
    // it is answering, and users reach it from their own address, so this is not an outage.
    if (!ok && rateLimited(data)) {
      return { key: target.key, name: target.name, host: new URL(target.url).host, ok: true, ms: Date.now() - started,
        error: null, note: 'rate-limited for the checker, but responding' };
    }
    return { key: target.key, name: target.name, host: new URL(target.url).host, ok, ms: Date.now() - started,
      error: ok ? null : unexpectedDetail(data) };
  } catch (error) {
    return { key: target.key, name: target.name, host: new URL(target.url).host, ok: false, ms: Date.now() - started,
      error: String(error?.message || error).replace(/https?:\/\/\S+/g, '[url]').slice(0, 160) };
  }
}

async function computeAddonHealth() {
  const targets = [...ADDON_HEALTH_STATIC];
  let presetOk = true, presetError = null;
  try {
    const preset = await fetchJson(PRESET_URL, {}, 15000);
    for (const [key, name] of ADDON_HEALTH_PRESET) {
      const addon = preset?.languages?.en?.[key];
      if (addon?.transportUrl) targets.push({ key, name, url: normalizeManifestUrl(addon.transportUrl) });
      else targets.push({ key, name, url: 'https://invalid.invalid/', expect: () => false });
    }
    if (preset?.extras?.kitsu?.transportUrl) targets.push({ key: 'kitsu', name: 'Anime Kitsu', url: normalizeManifestUrl(preset.extras.kitsu.transportUrl) });
  } catch (error) {
    presetOk = false; presetError = String(error?.message || error).slice(0, 160);
  }
  const results = await Promise.all(targets.map(checkAddonTarget));
  // With many requests at once, some may time out waiting their turn: failed ones are retried automatically.
  for (let i = 0; i < results.length; i++) {
    if (!results[i].ok && targets[i].url !== 'https://invalid.invalid/') results[i] = await checkAddonTarget(targets[i]);
  }
  // An addon that moved can still be installed (core/directory.js), so it isn't reported as down.
  await Promise.all(results.map(async (r, i) => {
    if (r.ok) return;
    const moved = await movedAddonUrl(r.key, targets[i].url);
    if (!moved) return;
    const again = await checkAddonTarget({ ...targets[i], url: moved, expect: d => isDirectoryAddon(r.key, d) });
    if (again.ok) results[i] = { ...again, note: 'moved: update the address in the code' };
  }));
  results.unshift({ key: 'bootstrapper-preset', name: 'Bootstrapper preset', host: 'raw.githubusercontent.com', ok: presetOk, ms: null, error: presetError });
  const failing = results.filter(r => !r.ok).map(r => r.key);
  console.log(JSON.stringify({ event: 'addon_health', failing, total: results.length }));
  return { wizard: WIZARD_VERSION, checkedAt: new Date().toISOString(), ok: failing.length === 0, failing, results };
}

async function handleAddonHealth() {
  if (ADDON_HEALTH_CACHE && Date.now() - ADDON_HEALTH_CACHE.at < 10 * 60 * 1000) return ADDON_HEALTH_CACHE.value;
  const value = await computeAddonHealth();
  ADDON_HEALTH_CACHE = { at: Date.now(), value };
  return value;
}

export {
  aioKeysFromConfig, checkAddonTarget, checkInstalledAddon, findDuplicateAddons, computeAddonHealth, handleAddonHealth, handleAioMetadataUpdate, handleAioUpdate,
  handleCheckSetup, handleHealth, handleRefreshAddons, handleRemoveAddons, handleRemoveDuplicates,
  handleRetrySkipped, handleTestSetup, handleWatchlyReconnect, isAioMetadataAddon, manifestUpdate,
  summarizeTestStreams, summarizeTestSubtitles
};
