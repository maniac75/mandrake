// Key validation and config for AIOMetadata, subtitles (SubSense, SubSync, SubMaker) and addon URL utilities.
import crypto from 'node:crypto';
import {
  AIOMETA_BASE, BOOTSTRAPPER_LOCALE_URL, COMMUNITY_LISTS, COUNTRY_CATALOGS, FENIXFLIX_BASE, HDHUB_BASE, HDHUB_CONTENT, HDHUB_ID, HDHUB_SALT,
  POSTERSPLUS_BASE, STUDIO_CATALOGS, SUBMAKER_BASE,
  SUBMAKER_CODES, SUBSENSE_BASE, SUBSENSE_CODES, SUBSYNC_BASE, SUBSYNC_CODES, logError
} from './config.js';
import { bootstrapperLocale, deepClone, deepMerge, fetchJson, randomSecret } from './accounts.js';
import { languageProfile } from './aiostreams.js';

// Custom poster pattern (private PostersPlus, Pictorium, own instance…): https and a title ID.
function validPosterPattern(pattern) {
  let url;
  try { url = new URL(pattern.replace(/\{[a-z_|?]+\}/gi, 'x')); } catch { return false; }
  return url.protocol === 'https:' && /\{(?:imdb_id|tmdb_id|tvdb_id|id)\??(?:\|[a-z_]+)*\??\}/.test(pattern) &&
    !/[\s<>"'`]/.test(pattern);
}

async function validateMetadataOptions(options) {
  if (options.rpdbMode === 'custom' && !validPosterPattern(options.posterPattern)) {
    throw new Error('El patrón de pósteres debe empezar con https:// e incluir un identificador como {imdb_id} o {tmdb_id}.');
  }
  for (const service of ['tmdb', 'tvdb', 'rpdb']) {
    if (options[service + 'Mode'] === 'personal' && !options[service + 'Key']) {
      throw new Error('Ingresa tu API key de ' + service.toUpperCase() + ' o cambia la opción.');
    }
  }
  if (options.tmdbMode === 'instance' || options.tvdbMode === 'instance') {
    const available = await fetchJson(AIOMETA_BASE + '/api/config', {}, 12000);
    if (options.tmdbMode === 'instance' && available.hasBuiltInTmdb !== true) {
      throw new Error('La instancia de AIOMetadata no ofrece clave TMDB ahora. Usa tu propia clave.');
    }
    if (options.tvdbMode === 'instance' && available.hasBuiltInTvdb !== true) {
      throw new Error('La instancia de AIOMetadata no ofrece clave TVDB ahora. Usa tu propia clave.');
    }
  }
}

async function handleValidateKey(body) {
  const service = String(body?.service || '').toLowerCase();
  const key = String(body?.key || '').trim();
  const known = new Set(['tmdb', 'tvdb', 'rpdb', 'mdblist', 'debridio', 'gemini', 'torbox', 'realdebrid', 'premiumize', 'alldebrid', 'debridlink', 'easydebrid', 'offcloud', 'debrider', 'easynews', 'trakttoken', 'simkltoken', 'maltoken', 'tmdbtoken', 'subdl', 'subsource']);
  if (!known.has(service)) throw new Error('Servicio de clave no reconocido');
  if (!key || key.length > 512 || /[\r\n]/.test(key)) return { status: 'invalid', message: 'Ingresa una clave válida.' };
  const unknown = { status: 'unknown', message: 'No hay una comprobación automática fiable para este servicio. Revisa que la clave esté completa.' };
  const secret = String(body?.secret || '');
  if (service === 'easynews' && !secret) return { status: 'unknown', message: 'Escribe también la contraseña para comprobar la cuenta de Easynews.' };
  if (secret.length > 512 || /[\r\n]/.test(secret)) return { status: 'invalid', message: 'Contraseña no válida.' };
  const names = { subdl: 'SubDL', subsource: 'SubSource', tmdb: 'TMDB', tmdbtoken: 'TMDB', tvdb: 'TVDB', rpdb: 'RPDB', mdblist: 'MDBList', debridio: 'Debridio', gemini: 'Gemini',
    torbox: 'TorBox', realdebrid: 'Real-Debrid', premiumize: 'Premiumize', alldebrid: 'AllDebrid', debridlink: 'Debrid-Link',
    easydebrid: 'EasyDebrid', offcloud: 'Offcloud', debrider: 'Debrider', easynews: 'Easynews', trakttoken: 'AIOMetadata', simkltoken: 'AIOMetadata', maltoken: 'AIOMetadata' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    let url, options = { signal: controller.signal, redirect: 'manual', headers: { Accept: 'application/json' } };
    const bearer = () => { options.headers.Authorization = 'Bearer ' + key; };
    if (service === 'tmdb' && (key.startsWith('eyJ') || key.length > 80)) {
      // The read token (v4) works on TMDB, but AIOMetadata only accepts the short API key (v3).
      return { status: 'invalid', message: 'Ese es el «Token de acceso de lectura» (el largo). Pega la «Clave de API» corta, de 32 caracteres, que aparece en la misma página de TMDB.' };
    }
    if (service === 'subdl' || service === 'subsource') {
      // SubSense validates the key against the service and is the one that will use it.
      const res = await fetch(SUBSENSE_BASE + '/api/' + service + '/validate', {
        method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ apiKey: key })
      });
      const data = await res.json().catch(() => null);
      if (data?.valid === true) return { status: 'valid', message: 'Clave verificada con ' + names[service] + '.' };
      if (data?.valid === false && /invalid/i.test(String(data.error || ''))) return { status: 'invalid', message: 'La clave fue rechazada por ' + names[service] + '.' };
      return unknown;
    }
    if (service === 'tmdbtoken') {
      if (!/^eyJ/.test(key)) return { status: 'invalid', message: 'Ese no es el token de lectura: el token es el largo, que empieza con «eyJ».' };
      url = 'https://api.themoviedb.org/3/configuration'; bearer();
    } else if (service === 'tmdb') {
      url = 'https://api.themoviedb.org/3/configuration?api_key=' + encodeURIComponent(key);
    } else if (service === 'tvdb') {
      url = 'https://api4.thetvdb.com/v4/login';
      options = { ...options, method: 'POST', headers: { ...options.headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ apikey: key }) };
    } else if (service === 'mdblist') {
      url = 'https://api.mdblist.com/user?apikey=' + encodeURIComponent(key);
    } else if (service === 'gemini') {
      url = 'https://generativelanguage.googleapis.com/v1beta/models';
      options.headers['x-goog-api-key'] = key;
    } else if (service === 'debridio') {
      // Debridio doesn't publish a verification endpoint: its manifest returns 403
      // ("Subscription is inactive") if the key doesn't exist or the subscription expired.
      const config = Buffer.from(JSON.stringify({ api_key: key, provider: 'torbox', providerKey: '' })).toString('base64');
      url = 'https://addon.debridio.com/' + config + '/manifest.json';
    } else if (service === 'torbox') {
      url = 'https://api.torbox.app/v1/api/user/me'; bearer();
    } else if (service === 'realdebrid') {
      url = 'https://api.real-debrid.com/rest/1.0/user'; bearer();
    } else if (service === 'premiumize') {
      url = 'https://www.premiumize.me/api/account/info?apikey=' + encodeURIComponent(key);
    } else if (service === 'alldebrid') {
      url = 'https://api.alldebrid.com/v4/user?agent=stremio-nuvio-wizard&apikey=' + encodeURIComponent(key);
    } else if (service === 'debridlink') {
      url = 'https://debrid-link.com/api/v2/account/infos'; bearer();
    } else if (service === 'easydebrid') {
      url = 'https://easydebrid.com/api/v1/user/details'; bearer();
    } else if (service === 'offcloud') {
      url = 'https://offcloud.com/api/account/info?key=' + encodeURIComponent(key);
    } else if (service === 'debrider') {
      url = 'https://debrider.app/api/v1/account'; bearer();
    } else if (service === 'trakttoken' || service === 'simkltoken' || service === 'maltoken') {
      // Token ID that AIOMetadata issues after authorizing Trakt; its API tells which user it belongs to.
      url = AIOMETA_BASE + '/api/oauth/token/info';
      options = { ...options, method: 'POST', headers: { ...options.headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ tokenId: key }) };
    } else if (service === 'rpdb') {
      url = 'https://api.ratingposterdb.com/' + encodeURIComponent(key) + '/isValid';
    } else {
      // Easynews: a minimal search with username and password; 401 = credentials rejected.
      url = 'https://members.easynews.com/2.0/search/solr-search/?gps=test&pby=1';
      options.headers.Authorization = 'Basic ' + Buffer.from(key + ':' + secret).toString('base64');
    }
    const response = await fetch(url, options);
    if (service === 'gemini' && (response.status === 400 || response.status === 403)) {
      return { status: 'invalid', message: 'Google rechazó la clave de Gemini.' };
    }
    if (service === 'debridio' && response.status === 403) {
      return { status: 'invalid', message: 'Debridio rechazó la clave o la suscripción no está activa.' };
    }
    if (/^(trakt|simkl|mal)token$/.test(service) && (response.status === 404 || response.status === 400)) {
      const label = { simkltoken: 'Simkl', maltoken: 'MyAnimeList', trakttoken: 'Trakt' }[service];
      return { status: 'invalid', message: 'AIOMetadata no reconoce ese Token ID. Vuelve a conectar ' + label + ' y copia el código completo.' };
    }
    if (response.status === 401 || response.status === 403) {
      return { status: 'invalid', message: service === 'easynews' ? 'Easynews rechazó el usuario o la contraseña.' : 'La clave fue rechazada por ' + names[service] + '.' };
    }
    if (response.status === 429 || response.status >= 500) return { status: 'unknown', message: 'El servicio no pudo responder ahora. Prueba de nuevo más tarde.' };
    if (!response.ok) return unknown;
    if (service === 'rpdb' || service === 'easynews') {
      return { status: 'valid', message: service === 'easynews' ? 'Cuenta de Easynews verificada.' : 'Clave verificada con RPDB.' };
    }
    const result = await response.json().catch(() => null);
    if (!result) return unknown;
    if (/^(trakt|simkl|mal)token$/.test(service)) {
      const provider = service.replace('token', ''), label = { trakt: 'Trakt', simkl: 'Simkl', mal: 'MyAnimeList' }[provider];
      if (result.provider !== provider) return { status: 'invalid', message: 'Ese Token ID no es de ' + label + '.' };
      if (result.status === 'invalid') return { status: 'invalid', message: 'La autorización de ' + label + ' venció o fue revocada. Vuelve a conectar ' + label + '.' };
      return { status: 'valid', message: label + ' conectado' + (result.username ? ' como @' + String(result.username).slice(0, 60) : '') + '.' };
    }
    if ((service === 'premiumize' || service === 'alldebrid') && result.status !== 'success') {
      return { status: 'invalid', message: 'La clave fue rechazada por ' + names[service] + '.' };
    }
    if ((service === 'debridlink' && result.success !== true) || (service === 'offcloud' && result.error)) {
      return { status: 'invalid', message: 'La clave fue rechazada por ' + names[service] + '.' };
    }
    if (service === 'tvdb' && !result?.data?.token) return { status: 'invalid', message: 'TVDB no aceptó esta API key.' };
    if (service === 'torbox' && result?.success === false) return { status: 'invalid', message: 'TorBox no aceptó esta API key.' };
    if (service === 'gemini') return { status: 'valid', message: 'Clave de Gemini verificada.' };
    if (service === 'debridio') {
      return result?.id ? { status: 'valid', message: 'Clave y suscripción de Debridio activas.' } : unknown;
    }
    const expires = debridExpiry(service, result);
    return { status: 'valid', message: 'Clave verificada con ' + names[service] + '.', ...(expires ? { expires } : {}) };
  } catch {
    return { status: 'unknown', message: 'No se pudo comprobar ahora. Comprueba la clave en el sitio del servicio.' };
  } finally {
    clearTimeout(timer);
  }
}

// Debrid subscription end date (ISO), if the service reports it. Shown in «Revisar y actualizar».
function debridExpiry(service, result) {
  const iso = v => { const d = new Date(v); return Number.isFinite(d.getTime()) && d.getTime() > 0 ? d.toISOString() : null; };
  const unix = v => (Number(v) > 0 ? iso(Number(v) * 1000) : null);
  if (service === 'torbox') return result?.data?.premium_expires_at ? iso(result.data.premium_expires_at) : null;
  if (service === 'realdebrid') return result?.expiration ? iso(result.expiration) : null;
  if (service === 'premiumize') return unix(result?.premium_until);
  if (service === 'alldebrid') return unix(result?.data?.user?.premiumUntil);
  return null;
}

async function configureAioMetadata(preset, options) {
  const wrapper = deepClone(preset.aioMetadataConfig || {});
  const config = deepClone(wrapper.config || {});
  config.language = options.language;
  config.catalogs = deepClone((options.kids ? wrapper.catalogs?.kids : wrapper.catalogs?.standard) || config.catalogs || []);
  // «Keep the catalogs I already have»: the rows of the installed AIOMetadata, rebuilt in the same order.
  const kept = !options.kids && Array.isArray(options.keptCatalogs) && options.keptCatalogs.length ? options.keptCatalogs : null;
  if (!options.kids) {
    config.catalogs = applyCatalogGroups(config.catalogs, options.catalogGroups);
    // Community lists go last by default and never on a Kids profile (nobody here has reviewed their content).
    if (options.catalogGroups?.community) {
      config.catalogs = Array.isArray(config.catalogs) ? config.catalogs : [];
      for (const catalog of communityCatalogs()) {
        if (!config.catalogs.some(c => c.id === catalog.id && c.type === catalog.type)) config.catalogs.push(catalog);
      }
    }
    if (kept) {
      // The community lists must be in the pool so the kept ones can be found.
      for (const catalog of communityCatalogs()) {
        if (!config.catalogs.some(c => c.id === catalog.id && c.type === catalog.type)) config.catalogs.push({ ...catalog, enabled: false });
      }
    } else {
      config.catalogs = latestBeforeTrending(orderCatalogGroups(config.catalogs, options.catalogOrder));
    }
  }

  const catalogLocale = bootstrapperLocale(options.language);
  if (catalogLocale !== 'en' && Array.isArray(config.catalogs)) {
    try {
      const locale = await fetchJson(BOOTSTRAPPER_LOCALE_URL + catalogLocale + '.json', {}, 12000);
      config.catalogs = config.catalogs.map(catalog => {
        const source = String(catalog.source || '');
        const type = String(catalog.type || '');
        const slug = String(catalog.name || '')
          .toLowerCase()
          .replace(/\s*&\s*/g, '_and_')
          .replace(/\+/g, '_plus')
          .replace(/\s+/g, '_')
          .replace(/[^\w_]/g, '');
        const key = 'catalogs_' + source + '_' + type + '_' + slug;
        return locale[key] ? { ...catalog, name: locale[key] } : catalog;
      });
    } catch (error) {
      logError('No pude traducir catálogos AIOMetadata:', error.message);
    }
  }

  if (options.kids) {
    config.ageRating = 'G';
    if (config.search?.engineEnabled) {
      config.search.engineEnabled['kitsu.search.series'] = false;
      config.search.engineEnabled['kitsu.search.movie'] = false;
    }
  }
  config.apiKeys = config.apiKeys || {};
  config.apiKeys.tmdb = options.tmdbMode === 'personal' ? options.tmdbKey : '';
  config.apiKeys.tvdb = options.tvdbMode === 'personal' ? options.tvdbKey : '';
  config.apiKeys.rpdb = options.rpdbMode === 'personal' ? options.rpdbKey : '';
  // MDBList (optional): MDBList search and watch tracking on the user's account.
  config.apiKeys.mdblist = options.mdblistKey || '';
  // AI search (optional): AIOMetadata uses Gemini with the user's key.
  config.apiKeys.gemini = options.geminiKey || '';
  // Trakt (optional): AIOMetadata Token ID and personal Trakt catalogs.
  if (options.traktTokenId) {
    config.apiKeys.traktTokenId = options.traktTokenId;
    config.catalogs = Array.isArray(config.catalogs) ? config.catalogs : [];
    const addCatalog = catalog => {
      if (!config.catalogs.some(c => c.id === catalog.id)) config.catalogs.unshift(catalog);
    };
    if (options.traktWatchlist) addCatalog({ id: 'trakt.watchlist', type: 'all', name: 'Trakt Watchlist', enabled: true, showInHome: true, source: 'trakt' });
    if (options.traktUpNext) addCatalog({ id: 'trakt.upnext', type: 'series', name: 'Trakt Up Next', enabled: true, showInHome: true, source: 'trakt', cacheTTL: 300 });
  } else {
    delete config.apiKeys.traktTokenId;
  }
  // Simkl and MyAnimeList (optional): same Token ID mechanism as Trakt.
  for (const [key, rows] of [
    ['simklTokenId', [['simklWatching', { id: 'simkl.watchlist.all.watching', type: 'all', name: 'Simkl Watching', metadata: { status: 'watching' } }],
      ['simklPlan', { id: 'simkl.watchlist.all.plantowatch', type: 'all', name: 'Simkl Plan to Watch', metadata: { status: 'plantowatch' } }],
      ['simklUpNext', { id: 'simkl.upnext', type: 'series', name: 'Simkl Up Next', cacheTTL: 300, metadata: { useShowPosterForUpNext: false, includeAnimeInUpNext: true } }]]],
    ['malTokenId', [['malWatching', { id: 'mal.userlist.watching', type: 'anime', name: 'MAL Watching' }],
      ['malPlan', { id: 'mal.userlist.plan_to_watch', type: 'anime', name: 'MAL Plan to Watch' }]]]
  ]) {
    const token = options[key];
    if (!token) { delete config.apiKeys[key]; continue; }
    config.apiKeys[key] = token;
    config.catalogs = Array.isArray(config.catalogs) ? config.catalogs : [];
    const source = key === 'malTokenId' ? 'mal' : 'simkl';
    for (const [flag, catalog] of rows.slice().reverse()) {
      if (options[flag] && !config.catalogs.some(c => c.id === catalog.id)) {
        config.catalogs.unshift({ ...catalog, enabled: true, showInHome: true, source });
      }
    }
  }
  // The personal lists were just put first. With a place chosen by the user, apply it; otherwise the
  // base order (author's request, 2026-12-12) puts them right after "Latest" and "Trending".
  if (kept) {
    const rebuilt = applyKeptCatalogs(config.catalogs, kept);
    config.catalogs = rebuilt.catalogs;
    options.keptMissing = rebuilt.missing;
  } else if (!options.kids) {
    config.catalogs = options.catalogOrder?.includes('tracker')
      ? orderCatalogGroups(config.catalogs, options.catalogOrder)
      : trackerAfterTrending(config.catalogs);
  }
  // Watch tracking (author's request, 2026-12-02): AIOMetadata receives Stremio's player
  // and library events (the manifest's "player" and "library" resources) and logs them to Simkl / MyAnimeList.
  // "Counts as watched" = when finished (playbackReporting), past 80% of the video.
  const trackSimkl = !!options.simklTokenId && options.simklTrack;
  const trackMal = !!options.malTokenId && options.malTrack;
  config.simklWatchTracking = trackSimkl;
  config.malWatchTracking = trackMal;
  if (trackSimkl || trackMal) {
    config.playbackReporting = true;
    config.stremioScrobbling = true;
    config.stremioScrobblingSince = config.stremioScrobblingSince || Date.now();
    config.stremioLibraryWatchlist = !!options.libraryToWatchlist;
  } else {
    config.stremioScrobbling = false;
    config.stremioLibraryWatchlist = false;
  }
  config.search = config.search || {};
  config.search.ai_enabled = !!options.geminiKey;
  if (options.geminiKey) {
    config.search.ai_provider = 'gemini';
    config.search.engineEnabled = { ...(config.search.engineEnabled || {}), 'gemini.search': true };
  }
  const ratingPosters = ['personal', 'postersplus', 'custom'].includes(options.rpdbMode);
  if (options.rpdbMode === 'personal') {
    config.posterRatingProvider = 'rpdb';
    delete config.customPosterUrlPattern;
  } else if (options.rpdbMode === 'postersplus') {
    // By IMDb ID; a title without IMDb keeps its normal poster.
    config.posterRatingProvider = 'custom';
    config.customPosterUrlPattern = POSTERSPLUS_BASE + '/p/' + options.postersPlusStyle + '/{type}/{imdb_id}.jpg';
  } else if (options.rpdbMode === 'custom') {
    config.posterRatingProvider = 'custom';
    config.customPosterUrlPattern = options.posterPattern;
  } else {
    config.posterRatingProvider = 'none';
    delete config.customPosterUrlPattern;
  }
  config.enableRatingPostersForLibrary = ratingPosters;
  if (Array.isArray(config.catalogs) && !ratingPosters) {
    config.catalogs = config.catalogs.map(c => ({ ...c, enableRatingPosters: false }));
  }

  const response = await fetchJson(AIOMETA_BASE + '/api/config/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ config, password: randomSecret(20) })
  }, 30000);
  if (!response?.success || !response?.installUrl) {
    throw new Error('AIOMetadata no devolvió una URL de instalación');
  }
  const manifest = await fetchJson(response.installUrl, {}, 30000);
  return { transportUrl: response.installUrl, transportName: 'http', manifest };
}

// Rows of an installed AIOMetadata, read from its manifest (the only thing the wizard can read back:
// each instance is saved with a throwaway password). Search, calendar and "more like this" are not catalogs.
function keptCatalogsFrom(addon) {
  const system = new Set(['search', 'calendarVideosIds', 'lastVideosIds', 'similar']);
  return (addon?.manifest?.catalogs || []).filter(c => {
    const id = String(c?.id || '');
    if (!id || /^(search\.|aiom\.|calendar-videos)/.test(id)) return false;
    return !(c.extra || []).some(e => e?.isRequired && system.has(String(e?.name || '')));
  }).map(c => ({ id: String(c.id), type: String(c.type || ''), name: String(c.name || ''),
    // A catalog that needs a filter is only in Discover, not on the home screen.
    home: !(c.extra || []).some(e => e?.isRequired) }));
}

// Puts the kept rows first, in their order and with their names; everything else is switched off.
// Rows the wizard cannot rebuild (lists added by hand in AIOMetadata) are returned in "missing".
function applyKeptCatalogs(catalogs, kept) {
  const list = Array.isArray(catalogs) ? catalogs : [];
  const used = new Set(), out = [], missing = [];
  const find = k => {
    const base = k.id.replace(/_(movie|series)$/, '');
    return list.find(c => !used.has(c) && c.id === k.id && c.type === k.type)
      || list.find(c => !used.has(c) && c.id === base && c.type === k.type)
      || (list.filter(c => c.id === k.id).length === 1 ? list.find(c => !used.has(c) && c.id === k.id) : undefined);
  };
  for (const k of kept) {
    const c = find(k);
    if (!c) { missing.push(k.name || k.id); continue; }
    used.add(c);
    out.push({ ...c, enabled: true, showInHome: k.home !== false, name: k.name || c.name });
  }
  // Personal lists just connected in this run (not in the old addon) stay on, first.
  const fresh = list.filter(c => !used.has(c) && c.enabled && catalogGroup(c) === 'tracker');
  const rest = list.filter(c => !used.has(c) && !fresh.includes(c)).map(c => ({ ...c, enabled: false }));
  return { catalogs: [...fresh, ...out, ...rest], missing };
}

// Same shape AIOMetadata's own "add a TMDB list" form produces.
function communityCatalogs() {
  return COMMUNITY_LISTS.map(list => ({
    id: 'tmdb.list.' + list.id + (list.type === 'movie' ? '.movies' : list.type === 'series' ? '.series' : ''),
    type: list.type, name: list.name, enabled: true, showInHome: true, source: 'tmdb', cacheTTL: 7200,
    metadata: { listId: list.id, listName: list.name, url: 'https://www.themoviedb.org/list/' + list.id }
  }));
}

function catalogGroup(catalog) {
  const id = String(catalog?.id || '');
  const source = String(catalog?.source || '');
  // The user's own lists (Trakt, Simkl, MyAnimeList): first unless the user moves them.
  if (source === 'trakt' || source === 'simkl' || id.startsWith('mal.userlist.')) return 'tracker';
  if (id.startsWith('tmdb.list.')) return 'community';
  if (source === 'streaming') return 'streaming';
  if (source === 'mal') return 'anime';
  if (source === 'flixpatrol') return 'top10';
  if (/^tmdb\.trending|latest_|top_rated/.test(id)) return 'trending';
  const base = id.replace(/\.[a-z0-9]{8}$/, '');
  if (/\.\d+$/.test(base)) return 'genres';
  if (/best_/.test(base)) return 'decades';
  if (STUDIO_CATALOGS.test(base)) return 'studios';
  if (COUNTRY_CATALOGS.test(base)) return 'countries';
  return 'themes';
}

// Checked: keeps what the preset enables in that group (or enables everything if the preset enables nothing).
// Unchecked: disables the whole group.
function applyCatalogGroups(catalogs, groups) {
  if (!groups || !Array.isArray(catalogs)) return catalogs;
  const defaultsOn = {};
  for (const c of catalogs) if (c.enabled) defaultsOn[catalogGroup(c)] = true;
  return catalogs.map(c => {
    const group = catalogGroup(c);
    if (!(group in groups)) return c;
    if (!groups[group]) return { ...c, enabled: false };
    // A group ticked under "Catálogos de inicio" must reach the home screen, not only Discover.
    return defaultsOn[group] ? c : { ...c, enabled: true, showInHome: true };
  });
}

// Home rows follow the catalog order, so the groups are laid out in the order the user chose.
// Inside each group the preset order is kept. Without a chosen order nothing moves.
function orderCatalogGroups(catalogs, order) {
  if (!Array.isArray(catalogs) || !Array.isArray(order) || !order.length) return catalogs;
  const rank = group => { const i = order.indexOf(group); return i < 0 ? order.length : i; };
  return catalogs.map((catalog, index) => ({ catalog, index, rank: rank(catalogGroup(catalog)) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index).map(entry => entry.catalog);
}

// Base home order (author's request, 2026-12-12): inside "Trending and new", the "Latest" rows
// come before the "Trending" ones. The slots the group occupies stay where they are.
function latestBeforeTrending(catalogs) {
  if (!Array.isArray(catalogs)) return catalogs;
  const slots = [];
  catalogs.forEach((c, i) => { if (catalogGroup(c) === 'trending') slots.push(i); });
  const isLatest = c => /latest_/.test(String(c?.id || ''));
  const group = slots.map(i => catalogs[i]);
  const sorted = [...group.filter(isLatest), ...group.filter(c => !isLatest(c))];
  const out = catalogs.slice();
  slots.forEach((slot, n) => { out[slot] = sorted[n]; });
  return out;
}

// Moves the user's own lists (Trakt, Simkl, MyAnimeList) to just after the last "Trending and new" row.
// Without that group they stay first.
function trackerAfterTrending(catalogs) {
  if (!Array.isArray(catalogs)) return catalogs;
  const own = catalogs.filter(c => catalogGroup(c) === 'tracker');
  if (!own.length) return catalogs;
  const rest = catalogs.filter(c => catalogGroup(c) !== 'tracker');
  let last = -1;
  rest.forEach((c, i) => { if (c.enabled !== false && catalogGroup(c) === 'trending') last = i; });
  if (last < 0) return [...own, ...rest];
  return [...rest.slice(0, last + 1), ...own, ...rest.slice(last + 1)];
}

async function buildSubSyncAddon(options) {
  const names = languageProfile(options.language, options).subtitles;
  const langs = [...new Set(names.map(n => SUBSYNC_CODES[n]).filter(Boolean))].slice(0, 3);
  const data = await fetchJson(SUBSYNC_BASE + '/api/config', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ langs: langs.length ? langs : ['eng'], videoFps: 0, maxPerLang: 3, manualFor: 0, film24: false,
      translate: false, translateModel: '', offsetMs: 0, apiKey: '', keepKeyFrom: '', removeKey: true })
  }, 15000);
  const config = String(data?.config || '');
  if (!/^[A-Za-z0-9_-]{8,2000}$/.test(config)) throw new Error('SubSync no entregó su configuración');
  const transportUrl = SUBSYNC_BASE + '/' + config + '/manifest.json';
  const manifest = await fetchJson(transportUrl, {}, 15000);
  if (manifest?.id !== 'community.subsync') throw new Error('SubSync respondió un manifiesto inesperado');
  return { transportUrl, transportName: '', manifest, flags: {} };
}

// HdHub's config segment (base64url JSON) from an install link; null when it is not one.
function hdhubConfigOf(url) {
  const m = String(url || '').match(/^https?:\/\/[^/]+\/([A-Za-z0-9_-]{8,4000})\/manifest\.json$/);
  if (!m) return null;
  try {
    const data = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'));
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch { return null; }
}

// True for an HdHub that this wizard installed (its link carries our signed token). One the user set up
// on HdHub's own page, with their verification or donation key, is theirs and is never replaced.
function isWizardHdHub(addon) {
  return /^mdk_/.test(String(hdhubConfigOf(addon?.transportUrl)?.mandrake_token || ''));
}

// Token format given by HdHub's author: mdk_<ms timestamp>.<nonce>.<first 32 hex of HMAC-SHA256(salt, "ts.nonce")>.
function hdhubToken(salt, now = Date.now(), nonce = crypto.randomBytes(6).toString('hex')) {
  const ts = String(now);
  const sig = crypto.createHmac('sha256', salt).update(ts + '.' + nonce).digest('hex').slice(0, 32);
  return 'mdk_' + ts + '.' + nonce + '.' + sig;
}

function hdhubUrl(options) {
  if (!HDHUB_SALT) throw new Error('HdHub no está disponible en este servidor');
  const torbox = (options.debrids || []).find(d => d.service === 'torbox')?.key || '';
  const config = {
    // HdHub only takes TorBox, and only in its own key format.
    torbox: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(torbox) ? torbox : 'unset',
    qualities: options.no4k ? '1080p,720p,480p' : '2160p,1080p,720p,480p',
    sort: 'desc',
    // No home rows: the wizard already builds the home screen.
    catalogs: ''
  };
  const content = HDHUB_CONTENT[options.language];
  if (content) config.content = content;
  config.mandrake_token = hdhubToken(HDHUB_SALT);
  const segment = Buffer.from(JSON.stringify(config)).toString('base64url');
  return HDHUB_BASE + '/' + segment + '/manifest.json';
}

async function buildHdHubAddon(options) {
  const transportUrl = hdhubUrl(options);
  const manifest = await fetchJson(transportUrl, {}, 20000);
  if (manifest?.id !== HDHUB_ID) throw new Error('HdHub respondió un manifiesto inesperado');
  return { transportUrl, transportName: 'http', manifest };
}

function randomAddonUserId() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.randomBytes(8);
  return Array.from(bytes, b => chars[b % chars.length]).join('');
}

async function buildSubSenseAddon(options) {
  const names = [...languageProfile(options.language, options).subtitles, 'English'];
  const languages = [...new Set(names.map(n => SUBSENSE_CODES[n]).filter(Boolean))].slice(0, 5);
  const config = { languages: languages.length ? languages : ['en'], maxSubtitles: 10 };
  if (options.subdlKey) config.subdlApiKey = options.subdlKey;
  if (options.subsourceKey) config.subsourceApiKey = options.subsourceKey;
  let configString = encodeURIComponent(JSON.stringify({ languages: config.languages, maxSubtitles: 10 }));
  if (config.subdlApiKey || config.subsourceApiKey) {
    const data = await fetchJson(SUBSENSE_BASE + '/api/config/encrypt', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ config })
    }, 15000);
    const enc = String(data?.encrypted || '');
    if (!/^[A-Za-z0-9_.~%-]{16,4000}$/.test(enc)) throw new Error('SubSense no cifró la configuración');
    configString = enc;
  }
  const transportUrl = SUBSENSE_BASE + '/' + randomAddonUserId() + '-' + configString + '/manifest.json';
  const manifest = await fetchJson(transportUrl, {}, 15000);
  if (manifest?.id !== 'com.subsense.nepiraw') throw new Error('SubSense respondió un manifiesto inesperado');
  return { transportUrl, transportName: '', manifest, flags: {} };
}

async function buildSubMakerAddon(options) {
  const names = languageProfile(options.language, options).subtitles;
  const langs = [...new Set(names.map(n => SUBMAKER_CODES[n]).filter(Boolean))];
  const target = langs.find(l => l !== 'eng') || langs[0] || 'eng';
  const uiLanguage = String(options.language || 'en').slice(0, 2);
  const config = options.geminiKey && target !== 'eng'
    ? { sourceLanguages: ['eng'], targetLanguages: [target], noTranslationLanguages: [], geminiApiKey: options.geminiKey, uiLanguage }
    : { noTranslationMode: true, noTranslationLanguages: [...new Set([...langs, 'eng'])].slice(0, 4), uiLanguage };
  const data = await fetchJson(SUBMAKER_BASE + '/api/create-session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config)
  }, 15000);
  const token = String(data?.token || '');
  if (!/^[A-Za-z0-9_-]{16,200}$/.test(token)) throw new Error('SubMaker no entregó su configuración');
  const transportUrl = SUBMAKER_BASE + '/addon/' + token + '/manifest.json';
  const manifest = await fetchJson(transportUrl, {}, 15000);
  if (manifest?.id !== 'com.stremio.submaker') throw new Error('SubMaker respondió un manifiesto inesperado');
  return { transportUrl, transportName: '', manifest, flags: {}, translate: !!config.geminiApiKey };
}

function presetAddon(preset, key, language) {
  const base = preset.languages?.en?.[key] || {};
  const local = preset.languages?.[language]?.[key] || {};
  const merged = deepMerge(base, local);
  if (!merged.transportUrl) throw new Error('Complemento sin URL: ' + key);
  return merged;
}

function normalizeManifestUrl(value) {
  let url = String(value || '').trim();
  if (!url) return '';
  if (url.startsWith('stremio://')) url = 'https://' + url.slice('stremio://'.length);
  return url;
}

async function customAddonFromUrl(value) {
  const url = normalizeManifestUrl(value);
  if (!/^https:\/\//i.test(url) || !/manifest\.json(?:[?#].*)?$/i.test(url)) {
    throw new Error('URL de complemento inválida: ' + value);
  }
  const manifest = await fetchJson(url, {}, 20000);
  if (!manifest?.id || !manifest?.name) throw new Error('Manifest incompleto: ' + value);
  return { transportUrl: url, transportName: 'http', manifest };
}

function decodeTransportData(url) {
  const match = String(url).match(/(https?:\/\/[^/]+(?:\/[^/]+)*\/)([^/=]+={0,2})(\/manifest\.json)$/);
  if (!match) throw new Error('URL StremThru inválida');
  return {
    base: match[1],
    data: JSON.parse(Buffer.from(match[2], 'base64').toString('utf8')),
    suffix: match[3]
  };
}

async function buildStoreAddon(preset, entry) {
  const base = deepClone(preset.extras?.stremthrustore);
  if (!base?.transportUrl) throw new Error('StremThru Store no disponible');
  const decoded = decodeTransportData(base.transportUrl);
  decoded.data.store_name = entry.service;
  decoded.data.store_token = entry.key;
  const token = Buffer.from(JSON.stringify(decoded.data)).toString('base64');
  const url = decoded.base + token + decoded.suffix;
  const manifest = await fetchJson(url, {}, 20000);
  // StremThru answers some rejected keys (EasyDebrid) with HTTP 200 and an error body instead of a manifest.
  if (!manifest?.id) throw new Error(manifest?.error?.message || 'StremThru Store no devolvió un manifiesto');
  return { transportUrl: url, transportName: 'http', manifest };
}

function encodeTransportData(decoded, data) {
  return decoded.base + Buffer.from(JSON.stringify(data)).toString('base64') + decoded.suffix;
}

async function manifestAddon(addon, overrideUrl) {
  const url = overrideUrl || addon.transportUrl;
  // FenixFlix refuses Node's default client name, so the wizard gives its own.
  const headers = url.startsWith(FENIXFLIX_BASE + '/') ? { 'User-Agent': 'Mandrake' } : {};
  let manifest = await fetchJson(url, { headers }, 25000);
  if (!manifest?.id || typeof manifest.name !== 'string') {
    // Some public instances rate-limit Cloudflare's shared addresses and answer HTTP 200 with a
    // "rate limit" stream instead of the manifest (Jackettio, 2026-12-16). The user's own device is
    // not limited, so the preset's copy of the same manifest is a safe stand-in; without one, skip it.
    if (addon?.manifest?.id && typeof addon.manifest.name === 'string') manifest = deepClone(addon.manifest);
    else throw new Error('El complemento no devolvió un manifiesto válido');
  }
  return {
    transportUrl: url,
    transportName: 'http',
    manifest
  };
}

export {
  applyKeptCatalogs, buildHdHubAddon, buildStoreAddon, buildSubMakerAddon, buildSubSenseAddon, buildSubSyncAddon, configureAioMetadata,
  customAddonFromUrl, hdhubConfigOf, hdhubToken, hdhubUrl, isWizardHdHub, debridExpiry, decodeTransportData, encodeTransportData, handleValidateKey, keptCatalogsFrom, manifestAddon,
  normalizeManifestUrl, presetAddon, validateMetadataOptions
};
