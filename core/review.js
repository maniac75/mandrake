// «Revisar y actualizar», estado de servicios, pruebas y arreglos puntuales.
import {
  ADDON_HEALTH_PRESET, ADDON_HEALTH_STATIC, AIOMETA_BASE, AIO_BASE, AIO_PREF_KEYS, PRESET_URL, RETIRED_ADDONS,
  SUBMAKER_BASE, SUBSENSE_BASE, SUBSYNC_BASE, TAMTARO_URL, TEST_TITLE, WIZARD_VERSION, logError
} from './config.js';
import {
  assertPublicUrl, backupCollection, backupLabel, collectionFingerprint, deepClone, fetchJson,
  fingerprintMatches, getAddonCollection, nuvioUrlKey, pullNuvioCollections, readBackup, resolveStremioAuth,
  setAddonCollection, uniqueNuvioAddons
} from './accounts.js';
import { basicAuth, buildAioConfig, friendlyAioError, parseAioManifest, rollbackAioChange } from './aiostreams.js';
import {
  buildStoreAddon, buildSubMakerAddon, buildSubSenseAddon, buildSubSyncAddon, configureAioMetadata, normalizeManifestUrl,
  presetAddon
} from './services.js';
import { buildStandaloneAddons, configChangePaths, createWatchlyAddon, isWatchlyAddon, normalizeOptions } from './plan.js';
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
    fetchJson(AIO_BASE + '/api/v1/status', {}, 12000),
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
      // ¿La instancia de AIOStreams trae claves TMDB propias? Si no, conviene la del usuario.
      tmdb: !!(aio.settings?.metadata?.tmdb?.accessToken || aio.settings?.metadata?.tmdb?.apiKey)
    } : { online: false },
    tamtaro,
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
  if (!/^https:\/\//i.test(url)) return true;                 // http local, protocolos internos
  if (addon?.flags?.protected) return true;                    // complementos protegidos de Stremio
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
  if (isSystemAddon(addon)) return { url, name, host, status: 'system' };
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

// Actualizar complementos (30-nov-2026): Stremio guarda una copia del manifiesto de cada complemento al
// instalarlo; si el autor agrega catálogos o funciones, no aparecen hasta reinstalar. Se relee el manifiesto
// desde la MISMA dirección (que ya trae las claves del usuario) y se guarda la copia nueva, con respaldo previo.
function manifestShape(m) {
  return JSON.stringify({
    resources: m?.resources || [], types: m?.types || [], idPrefixes: m?.idPrefixes || [],
    catalogs: (m?.catalogs || []).map(c => [c?.type, c?.id, c?.name, (c?.extra || []).map(e => e?.name)]),
    behaviorHints: m?.behaviorHints || {}
  });
}

function manifestUpdate(stored, live) {
  if (!stored || !live || String(stored.id || '') !== String(live.id || '')) return null;
  // Un manifiesto que perdió todos sus catálogos suele ser un error temporal del servicio (Watchly lo entrega vacío
  // si no pudo leer el historial): no se ofrece como «versión nueva» porque borraría las filas del inicio.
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
  const fresh = await Promise.all(candidates.map(async ({ addon, index }) => {
    try {
      const data = await fetchJson(normalizeManifestUrl(addon.transportUrl), {}, 9000);
      const live = data?.id ? data : data?.manifest;
      const update = manifestUpdate(addon.manifest, live);
      return update ? { index, live, update, name: addon?.manifest?.name || addonHost(addon) } : null;
    } catch { return null; }
  }));
  const changes = fresh.filter(Boolean);
  if (!changes.length) return { ok: true, updated: [], total: current.length, message: 'Ya estaban al día.' };
  const backupId = await backupCollection(auth.identity, current, null, null);
  const next = current.map(a => deepClone(a));
  for (const c of changes) next[c.index].manifest = c.live;
  await setAddonCollection(auth, next);
  const after = await getAddonCollection(auth);
  const pending = changes.filter(c => {
    const a = after.find(x => normalizeManifestUrl(x?.transportUrl) === normalizeManifestUrl(current[c.index].transportUrl));
    return !a || manifestUpdate(a.manifest, c.live);
  });
  if (pending.length) throw new Error('Stremio no guardó todas las actualizaciones; tu respaldo quedó guardado.');
  const backup = await readBackup(backupId);
  console.log(JSON.stringify({ event: 'refresh_addons_result', platform: 'stremio', ok: true, updated: changes.length }));
  return { ok: true, updated: changes.map(c => ({ name: c.name, from: c.update.from, to: c.update.to, contentOnly: !!c.update.contentOnly })),
    total: after.length, backupId, backupLabel: backupLabel(backup) };
}

// Actualizar AIOStreams a la configuración más reciente del wizard conservando sus servicios y claves.
// La URL instalada trae la contraseña cifrada, que AIOStreams no acepta para editar: hace falta la real
// (recordada en el navegador, del gestor de contraseñas o escrita por el usuario). El wizard no la guarda.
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
  // TMDB: se conservan las del usuario; si escribió nuevas en «Revisar y actualizar», esas mandan.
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
  if (optionsBody.noDebrid) optionsBody.startPreset = prefs.startPreset === 'http' ? 'http' : 'recommended';
  const options = normalizeOptions(optionsBody);
  const built = await buildAioConfig(options);
  // Formato de resultados: si no viene uno elegido en el wizard, se conserva el que ya tenía.
  if (!('resultFormat' in prefs) && live.formatter && typeof live.formatter === 'object') built.config.formatter = deepClone(live.formatter);
  // Conserva las dos credenciales de TMDB (token v4 y clave v3) y la de TVDB tal como estaban.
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
    // Stremio guarda una copia del manifiesto: se refresca para que se vean los cambios.
    if (auth.platform !== 'nuvio') {
      const next = current.map(a => a === installed ? { ...deepClone(a), manifest } : deepClone(a));
      await setAddonCollection(auth, next);
    }
  } catch (error) {
    try { await rollbackAioChange(rollback); } catch (e) { logError('Falló rollback AIOStreams:', e.message); }
    throw new Error('No se pudo actualizar AIOStreams; se dejó como estaba. ' + friendlyAioError(error));
  }
  const backup = await readBackup(backupId);
  console.log(JSON.stringify({ event: 'aio_update_result', platform: auth.platform || 'stremio', ok: true, from: preview.fromVersion, to: preview.toVersion }));
  return { ok: true, applied: true, preview, uuid: parsed.uuid, backupId, backupLabel: backupLabel(backup) };
}

async function handleCheckSetup(body) {
  const auth = await resolveStremioAuth(body);
  const addons = await getAddonCollection(auth);
  const list = auth.platform === 'nuvio' ? uniqueNuvioAddons(addons) : addons;
  // Límite de subsolicitudes del plan gratuito: en Stremio revisa como máximo 40 complementos;
  // en Nuvio los manifiestos ya se leyeron (hasta 24) y sólo se revisan unos pocos más.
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

// Complementos repetidos: mismo id de manifiesto instalado más de una vez (se conserva el primero).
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

// Watchly guarda la sesión de Stremio del usuario; si vence, sus filas responden 401 en la app.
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

// Guarda una colección cambiada con respaldo previo y comprueba que quedó escrita.
async function saveCollectionWithBackup(auth, current, next) {
  const nuvioCollections = auth.platform === 'nuvio' ? await pullNuvioCollections(auth) : null;
  const backupId = await backupCollection(auth.identity, current, null, auth.platform === 'nuvio' ? { nuvioCollections } : null);
  let after;
  try { await setAddonCollection(auth, next); after = await getAddonCollection(auth); }
  catch (error) {
    if (auth.platform !== 'nuvio') throw error;
    after = await getAddonCollection(auth);
  }
  const backup = await readBackup(backupId);
  return { after, backupId, backupLabel: backupLabel(backup) };
}

// «Revisar y actualizar» (02-dic-2026): reconectar Watchly con la sesión actual.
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

// «Revisar y actualizar»: AIOMetadata con una configuración nueva (la contraseña de la anterior no se guarda),
// en el mismo lugar de la lista. No toca AIOStreams ni el resto.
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
  const ok = saved.after.some(a => normalizeManifestUrl(a.transportUrl) === normalizeManifestUrl(fresh.transportUrl));
  if (!ok) throw new Error('No se pudo comprobar el cambio; tu respaldo quedó guardado.');
  console.log(JSON.stringify({ event: 'aiometadata_update_result', platform: auth.platform || 'stremio', ok: true,
    tracking: !!(options.simklTokenId && options.simklTrack) || !!(options.malTokenId && options.malTrack) }));
  return { ok: true, backupId: saved.backupId, backupLabel: saved.backupLabel,
    tracking: { simkl: !!(options.simklTokenId && options.simklTrack), mal: !!(options.malTokenId && options.malTrack) } };
}

// Quita las copias repetidas (mismo id) y conserva la primera de cada una.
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
  // AIOStreams marca sus avisos con streamData.type ('error' o 'statistic') y un externalUrl a su repositorio.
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

// Reintentar lo que faltó: tras aplicar, vuelve a pedir sólo los servicios que no respondieron (SubSense con
// las claves del usuario, SubSync, SubMaker, Watchly y los complementos opcionales elegidos) y agrega a la
// cuenta los que ahora sí responden, con respaldo previo. No toca AIOStreams, AIOMetadata ni el resto.
async function handleRetrySkipped(body) {
  const options = normalizeOptions(body);
  options.simulateSkipped = false;
  const auth = await resolveStremioAuth(options);
  const current = await getAddonCollection(auth);
  const preset = await fetchJson(PRESET_URL);
  const idOf = a => String(a?.manifest?.id || '').trim().toLowerCase();
  const hostOf = url => { try { return new URL(url).host.toLowerCase(); } catch { return ''; } };
  const have = new Set(current.map(idOf).filter(Boolean));
  const hasHost = host => current.some(a => addonHost(a) === host);
  const next = current.slice();
  const added = [], missing = [];
  const addedUrls = [];
  const add = addon => { next.push(addon); addedUrls.push(String(addon.transportUrl || '')); added.push(String(addon?.manifest?.name || addonHost(addon)).slice(0, 60)); have.add(idOf(addon)); };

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
    return { ok: true, added: [], missing, total: current.length };
  }
  const nuvioCollections = auth.platform === 'nuvio' ? await pullNuvioCollections(auth) : null;
  const backupId = await backupCollection(auth.identity, current, null, auth.platform === 'nuvio' ? { nuvioCollections } : null);
  let after;
  try { await setAddonCollection(auth, next); after = await getAddonCollection(auth); }
  catch (error) {
    // En Nuvio el guardado puede responder con error aunque haya escrito: se comprueba antes de darlo por fallido.
    if (auth.platform !== 'nuvio') throw error;
    after = await getAddonCollection(auth);
  }
  const afterUrls = new Set(after.map(a => String(a.transportUrl || '')));
  if (after.length < current.length || addedUrls.some(url => !afterUrls.has(url))) {
    throw new Error('La cuenta no quedó como se esperaba; tu respaldo quedó guardado y puedes restaurarlo.');
  }
  const backup = await readBackup(backupId);
  console.log(JSON.stringify({ event: 'retry_skipped_result', platform: auth.platform || 'stremio', ok: true, added: added.length, missing: missing.length }));
  return { ok: true, added, missing, total: after.length, backupId, backupLabel: backupLabel(backup) };
}

// Quita complementos elegidos (caídos o retirados), con respaldo previo verificado.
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
  await setAddonCollection(auth, keep);
  const after = await getAddonCollection(auth);
  const stillThere = after.filter(a => remove.has(nuvioUrlKey(a)));
  if (stillThere.length) throw new Error('No se pudieron quitar todos; tu respaldo quedó guardado.');
  const backup = await readBackup(backupId);
  console.log(JSON.stringify({ event: 'remove_addons_result', platform: auth.platform || 'stremio', ok: true, removed: removable.length }));
  return { ok: true, removed: removable.map(a => a?.manifest?.name || addonHost(a)), total: after.length,
    backupId, backupLabel: backupLabel(backup) };
}

// ---- Vigilante de complementos: revisa que cada servicio que el wizard instala responda ----
let ADDON_HEALTH_CACHE = null;

async function checkAddonTarget(target) {
  const started = Date.now();
  try {
    const data = await fetchJson(target.url, {}, 12000);
    const ok = target.expect ? !!target.expect(data) : !!(data && (data.id || data.manifest?.id));
    return { key: target.key, name: target.name, host: new URL(target.url).host, ok, ms: Date.now() - started,
      error: ok ? null : 'Unexpected response' };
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
  // Con muchas consultas a la vez, alguna puede agotar su tiempo esperando turno: las que fallan se repiten solas.
  for (let i = 0; i < results.length; i++) {
    if (!results[i].ok && targets[i].url !== 'https://invalid.invalid/') results[i] = await checkAddonTarget(targets[i]);
  }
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
  aioKeysFromConfig, findDuplicateAddons, handleAddonHealth, handleAioMetadataUpdate, handleAioUpdate,
  handleCheckSetup, handleHealth, handleRefreshAddons, handleRemoveAddons, handleRemoveDuplicates,
  handleRetrySkipped, handleTestSetup, handleWatchlyReconnect, isAioMetadataAddon, manifestUpdate,
  summarizeTestStreams, summarizeTestSubtitles
};
