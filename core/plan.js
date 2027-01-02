// Optional addons, Watchly, final addon list, form options and change plan.
import {
  AIO_AUDIO_LANGUAGES, CATALOG_GROUPS, CLASSIC_DEBRIDS, CONTENT_LANGUAGES, FENIXFLIX_BASE, FENIXFLIX_ID, FREE_STANDALONE_ADDONS, HDHUB_ID, MANAGED_IDS, MAX_SIZE_CHOICES,
  POSTERSPLUS_STYLES, PRESET_URL, RESULT_FORMATS, SUBTITLE_CODES, WATCHLY_BASE, WATCHLY_LOCALES, logError
} from './config.js';
import { deepClone, fetchJson, isArgentinaTvAddon, normalizeCollectionLayout } from './accounts.js';
import { createAioForPlan } from './aiostreams.js';
import { isDirectoryAddon, movedAddonUrl } from './directory.js';
import {
  buildHdHubAddon, buildStoreAddon, buildSubMakerAddon, buildSubSenseAddon, buildSubSyncAddon, configureAioMetadata, isWizardHdHub,
  customAddonFromUrl, decodeTransportData, encodeTransportData, manifestAddon, normalizeManifestUrl,
  presetAddon, keptCatalogsFrom } from './services.js';

// Addons the user set up on the addon's own page with personal access (HdHub: their verification or
// donation key; FenixFlix: their supporter token). Returns the option key, or null.
function ownAccessKey(addon) {
  const id = addon?.manifest?.id;
  if (id === HDHUB_ID && !isWizardHdHub(addon)) return 'hdhub';
  if (id === FENIXFLIX_ID && /\/tok_[^/]*\//.test(String(addon.transportUrl || ''))) return 'fenixflix';
  return null;
}

// Standalone addons for an account. Those with the user's own access are carried over as they are,
// and their server is not asked for another.
async function buildStandaloneFor(preset, options, currentAddons) {
  const selected = options.standaloneAddons || [];
  const own = new Map();
  for (const addon of currentAddons) {
    const key = ownAccessKey(addon);
    if (key && selected.includes(key) && !own.has(key)) own.set(key, addon);
  }
  if (!own.size) return buildStandaloneAddons(preset, options);
  const out = await buildStandaloneAddons(preset, { ...options, standaloneAddons: selected.filter(key => !own.has(key)) });
  for (const addon of own.values()) out.push(deepClone(addon));
  return out;
}

async function buildStandaloneAddons(preset, options) {
  const selected = new Set(options.standaloneAddons || []);
  const out = [];
  const skipped = [];
  if (options.simulateSkipped) { const none = []; none.skipped = [...selected]; return none; }
  // A down or retired optional addon must not block the whole setup.
  const optional = async (addon, url, key) => {
    try { return await manifestAddon(addon, url); }
    catch (firstError) {
      // A second attempt: many failures are a transient timeout.
      try { return await manifestAddon(addon, url); } catch {}
      // Still failing: it may have moved. The public directory knows its current address.
      const moved = key ? await movedAddonUrl(key, url) : null;
      if (moved) {
        try {
          const found = await manifestAddon({ transportUrl: moved }, moved);
          if (isDirectoryAddon(key, found.manifest)) return found;
        } catch {}
      }
      const error = firstError;
      let host = 'complemento';
      try { host = new URL(url || addon.transportUrl).hostname; } catch {}
      skipped.push(host);
      logError('Complemento opcional omitido:', host, error);
      return null;
    }
  };
  const classic = options.debrids.filter(d => CLASSIC_DEBRIDS.has(d.service));

  if (selected.has('torrentsdb')) {
    try {
      const base = presetAddon(preset, 'torrentsdb', options.language);
      const decoded = decodeTransportData(base.transportUrl);
      const data = {
        ...decoded.data,
        sort: options.debrids.length ? 'qualitysize' : decoded.data.sort
      };
      for (const entry of options.debrids) data[entry.service] = entry.key;
      // No rows of its own (2026-12-02): its TorBox cloud catalogs return error 500 and StremThru's "Store"
      // catalogs already show the Debrid cloud. Sources don't change.
      if (options.debrids.length) data.debridoptions = [...new Set([...(decoded.data.debridoptions || []), 'nocatalog'])];
      // TorrentsDB takes the size cap in megabytes (MiB).
      if (options.maxSizeGb) data.sizefilter = options.maxSizeGb * 1024;
      if (options.no4k) {
        data.qualityfilter = [
          ...(decoded.data.qualityfilter || []),
          '4k','brremux','hdrall','dolbyvisionwithhdr','dolbyvision'
        ];
      }
      out.push(await optional(base, encodeTransportData(decoded, data)));
    } catch (error) {
      skipped.push('torrentsdb' + ': ' + String(error?.message || error).slice(0, 120));
      logError('Complemento omitido:', 'torrentsdb', error);
    }
  }

  // HdHub: direct web sources. Its author accepts the links this server signs (see hdhubUrl).
  if (selected.has('hdhub')) {
    // Its server has short outages: one more try before leaving it out.
    let built = null, failure = null;
    for (let attempt = 0; attempt < 2 && !built; attempt++) {
      try { built = await buildHdHubAddon(options); } catch (error) { failure = error; }
    }
    if (built) out.push(built);
    else { skipped.push('HdHub'); logError('Complemento omitido:', 'hdhub', failure); }
  }

  if (selected.has('cometa')) {
    try {
      const base = presetAddon(preset, 'comet', options.language);
      const decoded = decodeTransportData(base.transportUrl);
      const data = {
        ...decoded.data,
        debridServices: classic.map(d => ({ service: d.service, apiKey: d.key })),
        cachedOnly: options.cachedOnly,
        enableTorrent: classic.length === 0,
        maxResultsPerResolution: 10,
        // Comet takes the cap in bytes (GiB), 0 for none.
        maxSize: options.maxSizeGb ? options.maxSizeGb * 1024 * 1024 * 1024 : 0,
        languages: {
          ...(decoded.data.languages || {}),
          required: ['es'],
          preferred: ['es']
        }
      };
      const url =
        'https://cometa.stremx.net/' +
        Buffer.from(JSON.stringify(data)).toString('base64') +
        '/manifest.json';
      out.push(await optional(base, url));
    } catch (error) {
      skipped.push('cometa' + ': ' + String(error?.message || error).slice(0, 120));
      logError('Complemento omitido:', 'cometa', error);
    }
  }

  // Latinobrid and Castellanobrid (stremx, same author and config): Latin American Spanish or
  // Spanish from Spain, with TorBox, Premiumize or Offcloud.
  for (const [key, name] of [['latinobrid', 'Latinobrid'], ['castellanobrid', 'Castellanobrid']]) {
    if (!selected.has(key)) continue;
    try {
      const lbDebrid = options.debrids.find(d => ['torbox', 'premiumize', 'offcloud'].includes(d.service));
      if (lbDebrid) {
        const config = { service: lbDebrid.service, apiKey: lbDebrid.key, uncached: !options.cachedOnly, extraCatalogs: false };
        const url = 'https://' + key + '.stremx.net/' + Buffer.from(JSON.stringify(config)).toString('base64') + '/manifest.json';
        out.push(await optional({ transportUrl: url }, url, key));
      } else {
        skipped.push(name + ' (requiere TorBox, Premiumize u Offcloud)');
      }
    } catch (error) {
      skipped.push(key + ': ' + String(error?.message || error).slice(0, 120));
      logError('Complemento omitido:', key, error);
    }
  }

  if (selected.has('peerflix')) {
    try {
      const supportedPeerflix = new Set([
        'torbox','alldebrid','realdebrid','premiumize','debridlink','offcloud'
      ]);
      const peerDebrid = options.debrids.find(d => supportedPeerflix.has(d.service));
      if (!peerDebrid) throw new Error('Peerflix necesita un Debrid compatible');
      const parts = [
        'language=es',
        'qualityfilter=threed,vhs,screener',
        'limitpq=4',
        'sort=language,quality,size',
        'debridoptions=' + (options.cachedOnly ? 'nodownloadlinks,' : '') + 'nocatalog',
        peerDebrid.service + '=' + peerDebrid.key
      ];
      const url = 'https://addon.peerflix.mov/' + parts.join('%7C') + '/manifest.json';
      out.push(await optional({ transportUrl: url }, url));
    } catch (error) {
      skipped.push('peerflix' + ': ' + String(error?.message || error).slice(0, 120));
      logError('Complemento omitido:', 'peerflix', error);
    }
  }

  if (selected.has('animes')) {
    try {
      const url = 'https://eb33844c60da-animeflv-stremio-addon.baby-beamup.club/onAirCatalogs=animeav1/manifest.json';
      out.push(await optional({ transportUrl: url }, url, 'animes'));
    } catch (error) {
      skipped.push('animes' + ': ' + String(error?.message || error).slice(0, 120));
      logError('Complemento omitido:', 'animes', error);
    }
  }

  // FenixFlix: streams only, without its own home rows.
  if (selected.has('fenixflix')) {
    const config = ['qualities=' + (options.no4k ? '' : '4k,') + '1080p,720p,sd', 'audio=dublado,legendado', 'catalogs=none'];
    // By default it falls back to other qualities when there is no match: not when 4K is unwanted.
    if (options.no4k) config.push('fallback=0');
    const url = FENIXFLIX_BASE + '/' + config.join('%7C') + '/manifest.json';
    out.push(await optional({ transportUrl: url }, url));
  }

  if (selected.has('linkanol')) {
    try {
      const linkDebrid =
        options.debrids.find(d => d.service === 'torbox') ||
        options.debrids.find(d => d.service === 'alldebrid');
      if (!linkDebrid) {
        throw new Error('Linkañol automático requiere TorBox o AllDebrid');
      }
      const body = {
        host: '8bcec99c5d97-spanish-links-addon.baby-beamup.club'
      };
      body[linkDebrid.service + '_token'] = linkDebrid.key;
      const built = await fetchJson(
        'https://8bcec99c5d97-spanish-links-addon.baby-beamup.club/build-install-url',
        {
          method:'POST',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify(body)
        },
        30000
      );
      if (!built?.url) throw new Error('Linkañol no devolvió una URL de instalación');
      const url = String(built.url).replace(/^stremio:\/\//i, 'https://');
      out.push(await optional({ transportUrl: url }, url));
    } catch (error) {
      skipped.push('linkanol' + ': ' + String(error?.message || error).slice(0, 120));
      logError('Complemento omitido:', 'linkanol', error);
    }
  }

  const result = out.filter(Boolean);
  result.skipped = skipped;
  return result;
}

// Optional sources the wizard can install, and how to recognise each one.
function optionalAddon(addon) {
  const id = String(addon?.manifest?.id || ''), low = String(addon?.manifest?.name || '').toLowerCase();
  const found = [
    ['torrentsdb', id === 'com.torrentsdb.addon', 'TorrentsDB'],
    ['peerflix', id === 'com.keopps.peerflix', 'Peerflix'],
    ['cometa', id === 'stremio.cometa.fast' || low.startsWith('cometa'), 'Cometa'],
    ['animes', id === 'com.animeflv.stremio.addon' || low === 'animes', 'AnimES'],
    ['linkanol', id === 'org.spanish.links' || low.includes('linkañol') || low.includes('linkanol'), 'Linkañol'],
    ['latinobrid', id === 'community.latinobrid', 'Latinobrid'],
    ['castellanobrid', id === 'community.castellanobrid', 'Castellanobrid'],
    ['hdhub', id === HDHUB_ID, 'HdHub'],
    ['fenixflix', id === FENIXFLIX_ID, 'FenixFlix']
  ].find(([, match]) => match);
  return found ? { key: found[0], name: found[2] } : null;
}

function isStoreAddon(addon) {
  const id = String(addon?.manifest?.id || ''), low = String(addon?.manifest?.name || '').toLowerCase();
  return low.startsWith('store |') || (id.includes('stremthru') && low.includes('store'));
}

// What an installed addon is for the wizard, to pair it with its replacement (ids and links change with the settings).
// Only the ones the install can go on without: the rest are always installed again.
function replaceableKind(addon) {
  const id = addon?.manifest?.id;
  if (id === 'community.subsync' || id === 'com.stremio.submaker') return id;
  if (isStoreAddon(addon)) {
    try { return 'store:' + decodeTransportData(addon.transportUrl).data.store_name; } catch { return null; }
  }
  return optionalAddon(addon)?.key || null;
}

// The plan was to replace this addon, but its replacement could not be built (its server did not answer):
// the working one must stay. A Store of a Debrid that is no longer chosen does not count.
function replacementMissing(addon, desired, options) {
  if (addonPlan(addon, options).action !== 'replace') return false;
  const kind = replaceableKind(addon);
  if (!kind || desired.some(other => replaceableKind(other) === kind)) return false;
  return !kind.startsWith('store:') || options.debrids.some(d => 'store:' + d.service === kind);
}

// Fixed names for the anonymous add-on counter. An addon the user added by its link is only 'custom':
// its name and address are never counted.
const COUNTED_IDS = {
  'com.linvo.cinemeta': 'cinemeta', 'org.streailer.trailer': 'streailer', 'com.subsense.nepiraw': 'subsense',
  'community.opensubtitlesv3.pro': 'opensubtitlespro', 'community.subsync': 'subsync', 'com.stremio.submaker': 'submaker',
  'community.anime.kitsu': 'kitsu'
};
function countedAddons(addons) {
  return [...new Set(addons.map(addon => {
    const id = String(addon?.manifest?.id || '');
    if (Object.hasOwn(COUNTED_IDS, id)) return COUNTED_IDS[id];
    if (isWatchlyAddon(addon)) return 'watchly';
    if (isStoreAddon(addon)) return 'store';
    const name = String(addon?.manifest?.name || '') + ' ' + String(addon?.transportUrl || '');
    if (/aiometadata/i.test(name)) return 'aiometadata';
    if (/aiostreams/i.test(name)) return 'aiostreams';
    return optionalAddon(addon)?.key || 'custom';
  }))];
}

function isManagedAddon(addon) {
  const id = addon?.manifest?.id || '';
  const name = String(addon?.manifest?.name || '').toLowerCase();
  const url = String(addon?.transportUrl || '').toLowerCase();
  if (MANAGED_IDS.has(id) || isArgentinaTvAddon(addon)) return true;
  if (name.startsWith('aiostreams') || url.includes('aiostreams')) return true;
  if (name.startsWith('aiometadata') || url.includes('aiometadata')) return true;
  if (isStoreAddon(addon)) return true;
  return false;
}

// True for AIOStreams and for any addon whose manifest offers streams.
function providesStreams(addon) {
  const name = String(addon?.manifest?.name || '').toLowerCase();
  const url = String(addon?.transportUrl || '').toLowerCase();
  if (name.startsWith('aiostreams') || url.includes('aiostreams')) return true;
  return (addon?.manifest?.resources || []).some(r => (typeof r === 'string' ? r : r?.name) === 'stream');
}

// Stremio's own WatchHub has shipped under both ids.
function isWatchHubId(id) {
  return id === 'org.stremio.watchhub' || id === 'com.stremio.watchhub';
}

// Nuvio has its own metadata and trailers: these two are never installed there.
const NOT_IN_NUVIO = ['com.linvo.cinemeta', 'org.streailer.trailer'];

function addonPlan(addon, options) {
  const id = String(addon?.manifest?.id || '');
  const name = String(addon?.manifest?.name || '');
  const low = name.toLowerCase();
  const url = String(addon?.transportUrl || '').toLowerCase();

  // "No sources": video addons (AIOStreams, Stores, anything else with streams) are offered to keep, ticked.
  // Addons with their own rule below (trailers, subtitles, WatchHub) still follow the form.
  const keepStream = options.noStreams && providesStreams(addon)
    ? { action: 'ask', keep: true, reason: 'Modo sin fuentes: el wizard no toca tus complementos de video. Tú decides si conservarlo.' } : null;
  // ElfHosted switches off its public Jackettio on 1 Jan 2027: the wizard no longer offers it.
  if (id === 'jackettio.elfhosted.com') {
    return keepStream || { action: 'remove', reason: 'ElfHosted lo apaga el 1 de enero de 2027 y deja de dar resultados.' };
  }
  if (low.startsWith('aiostreams') || url.includes('aiostreams')) {
    if (keepStream) return keepStream;
    return { action: 'replace', reason: 'Se instalará otro AIOStreams en el servidor recomendado; el anterior no se modificará y su URL está en el respaldo.' };
  }
  if (low.startsWith('aiometadata') || url.includes('aiometadata')) {
    return { action: 'replace', reason: 'Se configurará AIOMetadata; si su clave TMDB compartida falla, se conservará la instalación actual.' };
  }
  if (options.platform === 'nuvio' && NOT_IN_NUVIO.includes(id)) {
    return { action: 'remove', reason: 'Nuvio no lo usa: la app ya trae esa función.' };
  }
  if (id === 'com.linvo.cinemeta') {
    return { action: 'replace', reason: 'Se conserva Cinemeta en la versión base del wizard.' };
  }
  if (id === 'org.streailer.trailer') {
    return options.trailers
      ? { action: 'replace', reason: 'Se reinstala con el idioma elegido.' }
      : { action: 'remove', reason: 'Streailer está desactivado en el formulario.' };
  }
  if (id === 'com.subsense.nepiraw') {
    return options.subtitles
      ? { action: 'replace', reason: 'Se reinstala con el idioma elegido.' }
      : { action: 'remove', reason: 'SubSense está desactivado en el formulario.' };
  }
  if (id === 'com.stremio.submaker') {
    return options.subMaker
      ? { action: 'replace', reason: 'Se reinstala con los idiomas elegidos.' }
      : { action: 'ask', reason: 'Complemento ajeno al wizard: tú decides si conservarlo.' };
  }
  if (id === 'community.subsync') {
    return options.subSync
      ? { action: 'replace', reason: 'Se reinstala con los idiomas elegidos.' }
      : { action: 'remove', reason: 'SubSync está desactivado en el formulario.' };
  }
  if (id === 'community.opensubtitlesv3.pro') {
    return options.openSubtitles
      ? { action: 'replace', reason: 'Se reinstala con la configuración elegida.' }
      : { action: 'remove', reason: 'OpenSubtitles PRO está desactivado.' };
  }
  if (id === 'community.anime.kitsu') {
    return options.anime
      ? { action: 'replace', reason: 'Anime Kitsu seguirá instalado.' }
      : { action: 'remove', reason: 'Anime está desactivado.' };
  }
  if (isArgentinaTvAddon(addon)) {
    return { action: 'remove', reason: 'Argentina TV fue retirado.' };
  }
  if (isStoreAddon(addon)) {
    if (keepStream) return keepStream;
    return options.stores
      ? { action: 'replace', reason: 'Se recrea según los Debrid seleccionados.' }
      : { action: 'remove', reason: 'Stores están desactivados.' };
  }

  // Set up by the user with their own access: ticking it here keeps theirs instead of swapping it.
  const ownKey = ownAccessKey(addon);
  if (ownKey && (options.standaloneAddons || []).includes(ownKey)) {
    return { action: 'replace', reason: 'Ya tienes tu propio ' + (ownKey === 'hdhub' ? 'HdHub' : 'FenixFlix') + ': se conserva tal como está.' };
  }
  const optional = optionalAddon(addon);
  if (optional && (options.standaloneAddons || []).includes(optional.key)) {
    return {
      action: 'replace',
      reason: optional.name + ' está seleccionado y se actualizará con la configuración del wizard.'
    };
  }

  if (isWatchlyAddon(addon)) {
    return options.watchly
      ? { action: 'replace', reason: 'Watchly se vuelve a conectar con tu cuenta y el idioma elegido.' }
      : { action: 'ask', reason: 'Complemento ajeno al wizard: tú decides si conservarlo.' };
  }
  if (isWatchHubId(id)) {
    return options.removeWatchHub
      ? { action: 'remove', reason: 'WatchHub está marcado para eliminar.' }
      : { action: 'ask', keep: true, reason: 'WatchHub: se conserva porque no marcaste «Quitar WatchHub».' };
  }
  if (keepStream) return keepStream;
  // Stremio's own local-files addon (desktop): kept unless the user unticks it.
  if (id === 'org.stremio.local' || url.includes('127.0.0.1:11470')) {
    return { action: 'ask', keep: true, reason: 'Archivos locales de Stremio: se conserva salvo que lo desmarques.' };
  }
  return { action: 'ask', reason: 'Complemento ajeno al wizard: tú decides si conservarlo.' };
}

// Creates (or updates) this user's Watchly account and returns its addon.
// Stremio: Watchly reads the library with the AuthKey. Nuvio: with the Nuvio session of the chosen profile.
async function createWatchlyAddon(options, auth) {
  const payload = {
    language: WATCHLY_LOCALES[options.language] || 'en-US',
    popularity: 'balanced',
    sorting_order: 'default'
  };
  // User's own TMDB key (v3): without it Watchly uses the server's shared key and its rows may come out empty.
  if (options.tmdbMode === 'personal' && options.tmdbKey && !options.tmdbKey.startsWith('eyJ')) payload.tmdb_api_key = options.tmdbKey;
  if (auth?.platform === 'nuvio') {
    if (!auth.nuvioSession?.refreshToken) throw new Error('Nuvio no entregó una sesión renovable para Watchly');
    Object.assign(payload, {
      watch_history_source: 'nuvio',
      nuvio_access_token: auth.authKey,
      nuvio_refresh_token: auth.nuvioSession.refreshToken,
      nuvio_expires_at: auth.nuvioSession.expiresAt || null,
      nuvio_profile_id: auth.profileId || 1,
      nuvio_profile_name: auth.nuvioSession.profileName || null
    });
  } else {
    if (!auth?.authKey) throw new Error('Falta la sesión de Stremio para Watchly');
    Object.assign(payload, { watch_history_source: 'stremio', authKey: auth.authKey });
  }
  const data = await fetchJson(WATCHLY_BASE + '/tokens/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }, 30000);
  const url = String(data?.manifestUrl || '');
  if (!/^https:\/\/[^/]+\/.+\/manifest\.json$/i.test(url)) throw new Error('Watchly no devolvió una URL de instalación');
  let manifest = await fetchJson(url, {}, 25000);
  if (!manifest?.id) throw new Error('El manifiesto de Watchly no es válido');
  // Right after setup, Watchly may take a few seconds to build its rows: wait and request once more.
  if (!(manifest.catalogs || []).length) {
    await new Promise(r => setTimeout(r, 5000));
    const again = await fetchJson(url, {}, 25000).catch(() => null);
    if (again?.id && (again.catalogs || []).length) manifest = again;
  }
  return { transportUrl: url, transportName: 'http', manifest };
}

function isWatchlyAddon(addon) {
  const id = String(addon?.manifest?.id || '').toLowerCase();
  const url = String(addon?.transportUrl || '').toLowerCase();
  return id.includes('watchly') || /\/\/watchly[.-]/.test(url);
}

async function buildDesiredAddons(options, currentAddons, auth) {
  const preset = await fetchJson(PRESET_URL);
  const custom = [];
  const stores = [];

  for (const url of options.customAddons) {
    custom.push(await customAddonFromUrl(url));
  }

  const storeSkipped = [];
  if (options.stores) {
    for (const entry of options.debrids) {
      try { stores.push(await buildStoreAddon(preset, entry)); }
      catch (error) { logError('Store omitido:', error.message); storeSkipped.push('Store (' + entry.service + ')'); }
    }
  }

  const staticDesired = [presetAddon(preset, 'cinemeta', options.language)];
  if (options.trailers) staticDesired.push(presetAddon(preset, 'streailer', options.language));
  let subsenseFallback = '';
  const earlySkipped = [];
  if (options.subtitles) {
    // SubSense is sometimes slow: try twice before falling back to the preset one (which lacks the user's keys).
    let own = null, lastError = null;
    for (let attempt = 0; attempt < 2 && !own && !options.simulateSkipped; attempt++) {
      try { own = await buildSubSenseAddon(options); } catch (error) { lastError = error; }
    }
    if (own) staticDesired.push(own);
    else {
      logError('SubSense propio omitido, se usa el del preset:', lastError?.message);
      staticDesired.push(presetAddon(preset, 'subsense', options.language));
      subsenseFallback = options.subdlKey || options.subsourceKey
        ? 'SubSense con tus claves de SubDL/SubSource (quedó la versión básica, sin ellas)'
        : 'SubSense con inglés de respaldo (quedó la versión básica)';
    }
  }
  if (options.openSubtitles) staticDesired.push(presetAddon(preset, 'opensubtitlespro', options.language));
  if (options.subSync) {
    try { staticDesired.push(await buildSubSyncAddon(options)); }
    catch (error) { logError('SubSync omitido:', error.message); earlySkipped.push('SubSync'); }
  }
  if (options.subMaker) {
    try { staticDesired.push(await buildSubMakerAddon(options)); }
    catch (error) { logError('SubMaker omitido:', error.message); earlySkipped.push('SubMaker'); }
  }
  if (options.anime && preset.extras?.kitsu) {
    // The preset carries a snapshot of Kitsu's manifest; installing the live one avoids a
    // "new version" notice on the very next review. The snapshot stays as the fallback.
    const kitsu = deepClone(preset.extras.kitsu);
    try {
      const live = await fetchJson(kitsu.transportUrl, {}, 8000);
      if (live?.id === kitsu.manifest?.id && Array.isArray(live.catalogs)) kitsu.manifest = live;
    } catch (error) { logError('Kitsu: manifest en vivo no disponible:', error.message); }
    staticDesired.push(kitsu);
  }

  const standalone = await buildStandaloneFor(preset, options, currentAddons);
  let metadata, metadataReused = false;
  if (options.keepCatalogs) {
    const installed = currentAddons.find(a => /aiometadata/i.test(String(a?.manifest?.name || '') + ' ' + String(a?.transportUrl || '')));
    if (installed) options.keptCatalogs = keptCatalogsFrom(installed);
  }
  try {
    metadata = await configureAioMetadata(preset, options);
  } catch (error) {
    const old = currentAddons.find(a => /aiometadata/i.test(String(a?.manifest?.name || '') + ' ' + String(a?.transportUrl || '')));
    if (!old || options.tmdbMode !== 'instance' || !/TMDB API Key\/Access Token.*401|401.*Unauthorized/i.test(error.message)) {
      throw new Error('AIOMetadata no pudo configurarse: ' + error.message + '. Si falla la clave compartida, usa una clave TMDB propia.');
    }
    metadata = deepClone(old);
    metadataReused = true;
    console.warn('AIOMetadata conservado: la instancia rechazó su clave TMDB compartida.');
  }
  // Watchly is optional: if its server fails, everything else is installed and the user is told.
  let watchly = null, watchlyReused = false;
  const skipped = [...(standalone.skipped || [])];
  if (subsenseFallback) skipped.push(subsenseFallback);
  skipped.push(...earlySkipped, ...storeSkipped);
  if (options.watchly) {
    try { watchly = await createWatchlyAddon(options, auth); }
    catch (error) {
      logError('Watchly omitido:', error);
      // If Watchly was already installed, keep the previous one instead of losing it.
      const old = currentAddons.find(isWatchlyAddon);
      if (old) { watchly = deepClone(old); watchlyReused = true; }
      else skipped.push('Watchly');
    }
  }
  const aio = options.noStreams ? null : await createAioForPlan(options, currentAddons);
  // Order recommended by the guides: Watchly rows before AIOMetadata catalogs.
  const desired = [
    ...(options.trailers ? [staticDesired[1]] : []),
    staticDesired[0],
    ...(watchly ? [watchly] : []),
    metadata,
    ...(aio ? [aio.addon] : []),
    ...staticDesired.slice(options.trailers ? 2 : 1),
    ...standalone,
    ...stores,
    ...custom
  ];

  const seen = new Set();
  const unique = desired.filter(addon => {
    const key = String(addon?.manifest?.id || addon?.transportUrl || '').trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const platformAddons = options.platform === 'nuvio'
    ? unique.filter(addon => !NOT_IN_NUVIO.includes(addon?.manifest?.id))
    : unique;
  return { desired: platformAddons, aio, metadataReused, keptCatalogs: options.keptCatalogs ? options.keptCatalogs.length - (options.keptMissing || []).length : null,
    keptMissing: options.keptMissing || [], skippedAddons: skipped, watchlyInstalled: !!watchly && !watchlyReused, watchlyReused };
}

// Ordered list of valid languages (no duplicates, max 8). Empty = use the main language's defaults.
function languageList(value, allowed) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(String).filter(name => allowed.has(name)))].slice(0, 8);
}

// Recommended Nuvio app settings (2026-12-09). Only the settings the wizard changes are listed;
// mergeNuvioSettings keeps everything else the user already had.
const NUVIO_INSTANT_DEBRID = ['torbox', 'premiumize'];
function nuvioSettingsPatch(options) {
  if (!options.nuvioSettings) return null;
  const on = () => ({ type: 'boolean', value: true });
  const text = value => ({ type: 'string', value: String(value) });
  const tmdbFlags = names => Object.fromEntries(names.map(name => [name, on()]));
  const tv = {
    // Respects the addon order the wizard builds and uses AIOMetadata for detail pages.
    layout_settings: { follow_addons_order: on(), prefer_external_meta_addon_detail: on() },
    tmdb_settings: tmdbFlags(['tmdb_enabled', 'tmdb_modern_home_enabled', 'tmdb_enrich_continue_watching', 'tmdb_use_artwork',
      'tmdb_use_basic_info', 'tmdb_use_details', 'tmdb_use_release_dates', 'tmdb_use_credits', 'tmdb_use_productions',
      'tmdb_use_networks', 'tmdb_use_episodes', 'tmdb_use_trailers', 'tmdb_use_more_like_this', 'tmdb_use_collections'])
  };
  const mobile = {};
  // On phones, Nuvio needs the user's own TMDB key for this data.
  if (options.tmdbKey) {
    mobile.tmdb_settings = { tmdb_api_key: text(options.tmdbKey), ...tmdbFlags(['tmdb_enabled', 'tmdb_use_artwork', 'tmdb_use_basic_info',
      'tmdb_use_details', 'tmdb_use_credits', 'tmdb_use_trailers']) };
  }
  // "Instant Debrid": Nuvio also resolves videos directly with TorBox or Premiumize.
  const instant = options.nuvioInstantDebrid ? (options.debrids || []).filter(d => NUVIO_INSTANT_DEBRID.includes(d.service) && d.key) : [];
  if (instant.length) {
    const debrid = { debrid_enabled: on(), preferred_resolver_provider_id: text(instant[0].service) };
    for (const d of instant) debrid[d.service + '_api_key'] = text(d.key);
    tv.debrid_settings = debrid;
    mobile.debrid_settings = deepClone(debrid);
  }
  return { tv, mobile, instantDebrid: instant.map(d => d.service) };
}

function normalizeOptions(body) {
  // "No sources" starting point: only catalogs, metadata and subtitles; the user's stream addons stay as they are.
  const noStreams = body.startPreset === 'nostreams';
  const noDebrid = body.noDebrid === true || noStreams;
  const supported = new Set(['torbox', 'realdebrid', 'premiumize', 'alldebrid', 'debridlink', 'easydebrid', 'offcloud', 'debrider']);
  const rawDebrids = !noDebrid && Array.isArray(body.debrids) ? body.debrids
    .map(x => ({
      service: String(x.service || '').trim(),
      key: String(x.key || '').trim()
    }))
    .filter(x => supported.has(x.service) && x.key) : [];
  const debrids = [];
  const seenServices = new Set();
  for (const entry of rawDebrids) {
    if (seenServices.has(entry.service)) continue;
    seenServices.add(entry.service);
    debrids.push(entry);
  }

  // Easynews (Usenet) is separate: username and password, and it adds to a torrent Debrid.
  const easynewsRow = !noDebrid && Array.isArray(body.debrids)
    ? body.debrids.find(x => String(x?.service || '') === 'easynews') : null;
  const easynews = easynewsRow && String(easynewsRow.key || '').trim() && String(easynewsRow.password || '')
    ? { username: String(easynewsRow.key).trim().slice(0, 200), password: String(easynewsRow.password).slice(0, 200) } : null;

  const custom = Array.isArray(body.customAddons) ? body.customAddons :
    String(body.customAddons || '').split(/\r?\n/);

  return {
    email: String(body.email || '').trim(),
    password: String(body.password || ''),
    authKey: String(body.authKey || '').replaceAll('"', '').trim(),
    // Chosen Stremio Pro profile (2026-12-05): without this, analyze and apply acted on the
    // main profile and the chosen profile's backup didn't match.
    stremioProfileId: String(body.stremioProfileId || ''),
    stremioPin: String(body.stremioPin || ''),
    platform: body.platform === 'nuvio' ? 'nuvio' : 'stremio',
    profileId: Number(body.profileId || 1),
    noDebrid,
    noStreams,
    language: CONTENT_LANGUAGES.includes(body.language) ? body.language : 'es-MX',
    audioLanguages: languageList(body.audioLanguages, AIO_AUDIO_LANGUAGES),
    subtitleLanguages: languageList(body.subtitleLanguages, new Set(Object.keys(SUBTITLE_CODES))),
    watchly: body.watchly === true,
    catalogGroups: body.catalogGroups && typeof body.catalogGroups === 'object'
      ? Object.fromEntries(CATALOG_GROUPS.filter(g => g in body.catalogGroups).map(g => [g, body.catalogGroups[g] === true]))
      : null,
    // «Keep the catalogs and order I already have» (rebuilt from the installed AIOMetadata).
    keepCatalogs: body.keepCatalogs === true,
    // Order of the home-row groups chosen by the user (null = the preset order, untouched).
    catalogOrder: Array.isArray(body.catalogOrder) && body.catalogOrder.length
      ? [...new Set(body.catalogOrder.map(String).filter(g => g === 'tracker' || CATALOG_GROUPS.includes(g)))]
      : null,
    // "HTTP only": free mode without P2P torrents (doesn't expose the IP to other users).
    httpOnly: body.startPreset === 'http' && body.noDebrid === true,
    resultFormat: Object.prototype.hasOwnProperty.call(RESULT_FORMATS, body.resultFormat) ? body.resultFormat : 'lightgdrive',
    debrids,
    easynews,
    debridioKey: noDebrid ? '' : String(body.debridioKey || '').trim(),
    tmdbMode: body.tmdbMode === 'personal' ? 'personal' : (body.tmdbMode === 'instance' ? 'instance' : (body.tmdbKey ? 'personal' : 'instance')),
    tvdbMode: body.tvdbMode === 'personal' ? 'personal' : (body.tvdbMode === 'instance' ? 'instance' : (body.tvdbKey ? 'personal' : 'instance')),
    rpdbMode: ['personal', 'postersplus', 'custom', 'none'].includes(body.rpdbMode) ? body.rpdbMode
      : (body.rpdbKey ? 'personal' : 'none'),
    posterPattern: body.rpdbMode === 'custom' ? String(body.posterPattern || '').trim().slice(0, 2000) : '',
    postersPlusStyle: POSTERSPLUS_STYLES.has(String(body.postersPlusStyle)) ? String(body.postersPlusStyle) : 'bar_sash',
    tmdbKey: body.tmdbMode === 'instance' ? '' : String(body.tmdbKey || '').trim(),
    tmdbToken: body.tmdbMode === 'instance' ? '' : (/^eyJ[A-Za-z0-9._-]{20,1000}$/.test(String(body.tmdbToken || '').trim()) ? String(body.tmdbToken).trim() : ''),
    tvdbKey: body.tvdbMode === 'instance' ? '' : String(body.tvdbKey || '').trim(),
    rpdbKey: body.rpdbMode === 'personal' || (!body.rpdbMode && body.rpdbKey) ? String(body.rpdbKey || '').trim() : '',
    mdblistKey: String(body.mdblistKey || '').trim().slice(0, 128),
    geminiKey: String(body.geminiKey || '').trim().slice(0, 128),
    traktTokenId: /^[A-Za-z0-9_-]{8,128}$/.test(String(body.traktTokenId || '').trim()) ? String(body.traktTokenId).trim() : '',
    traktUpNext: body.traktUpNext !== false,
    simklTokenId: /^[A-Za-z0-9_-]{8,128}$/.test(String(body.simklTokenId || '').trim()) ? String(body.simklTokenId).trim() : '',
    simklWatching: body.simklWatching !== false, simklPlan: body.simklPlan !== false, simklUpNext: body.simklUpNext !== false,
    malTokenId: /^[A-Za-z0-9_-]{8,128}$/.test(String(body.malTokenId || '').trim()) ? String(body.malTokenId).trim() : '',
    malWatching: body.malWatching !== false, malPlan: body.malPlan !== false,
    simklTrack: body.simklTrack !== false, malTrack: body.malTrack !== false, libraryToWatchlist: body.libraryToWatchlist !== false,
    traktWatchlist: body.traktWatchlist !== false,
    anime: body.anime === true,
    nuvioCollections: body.nuvioCollections !== false,
    nuvioCollectionLayout: normalizeCollectionLayout(body.nuvioCollectionLayout),
    nuvioSettings: body.nuvioSettings !== false,
    nuvioInstantDebrid: body.nuvioInstantDebrid !== false,
    nuvioPinCollections: body.nuvioPinCollections === true,
    stores: noDebrid ? false : body.stores !== false,
    trailers: body.trailers !== false,
    subtitles: body.subtitles !== false,
    openSubtitles: body.openSubtitles !== false,
    subSync: body.subSync === true,
    subMaker: body.subMaker === true,
    simulateSkipped: body.simulateSkipped === true,
    subdlKey: /^[A-Za-z0-9_-]{8,128}$/.test(String(body.subdlKey || '').trim()) ? String(body.subdlKey).trim() : '',
    subsourceKey: /^[A-Za-z0-9_-]{8,128}$/.test(String(body.subsourceKey || '').trim()) ? String(body.subsourceKey).trim() : '',
    kids: body.kids === true,
    no4k: body.no4k === true,
    maxSizeGb: MAX_SIZE_CHOICES.includes(Number(body.maxSizeGb)) ? Number(body.maxSizeGb) : 0,
    cachedOnly: noDebrid ? false : body.cachedOnly === true,
    removeWatchHub: body.removeWatchHub !== false,
    customAddons: custom.map(normalizeManifestUrl).filter(Boolean),
    standaloneAddons: Array.isArray(body.standaloneAddons)
      ? [...new Set(body.standaloneAddons.map(String).filter(Boolean))]
          .filter(key => !noStreams && (!noDebrid || FREE_STANDALONE_ADDONS.has(key)))
      : [],
    keepIndices: Array.isArray(body.keepIndices)
      ? body.keepIndices.filter(x => Number.isInteger(x) && x >= 0)
      : null
  };
}

function configChangePaths(before, after, prefix = '', out = []) {
  if (out.length >= 40) return out;
  if (prefix && /(?:credentials|password|apiKey|token|secret)/i.test(prefix)) return out;
  if (JSON.stringify(before) === JSON.stringify(after)) return out;
  if (before && after && !Array.isArray(before) && !Array.isArray(after) &&
      typeof before === 'object' && typeof after === 'object') {
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      configChangePaths(before[key], after[key], prefix ? prefix + '.' + key : key, out);
      if (out.length >= 40) break;
    }
  } else if (prefix) out.push(prefix);
  return out;
}

export {
  addonPlan, countedAddons, isWatchHubId, replaceableKind, replacementMissing, buildDesiredAddons, buildStandaloneAddons, buildStandaloneFor, configChangePaths, createWatchlyAddon, isManagedAddon,
  isWatchlyAddon, normalizeOptions, nuvioSettingsPatch
};
