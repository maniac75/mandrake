// Copying what was already watched into a Nuvio profile: from another profile of the same account, or from Stremio.
// Only adds what the target profile lacks: nothing is replaced or removed there, except by the undo.
import { fetchJson, nuvioRpc, resolveStremioAuth } from './accounts.js';
import { STREMIO_API } from './config.js';

const PAGE_SIZE = 900;
// Cloudflare limits the outbound calls each request can make: reading both profiles (up to 2 × 15 pages)
// plus 8 writes stays below it. The page repeats the copy request while something remains.
const MAX_PAGES = 15;
const BATCH_SIZE = 500;
const MAX_BATCHES = 8;

const intOrNull = value => value === null || value === undefined || value === '' || !Number.isInteger(Number(value)) ? null : Number(value);

function watchedRow(row) {
  const id = String(row?.content_id || '').trim();
  if (!id) return null;
  return { content_id: id, content_type: String(row.content_type || ''), title: String(row.title || ''),
    season: intOrNull(row.season), episode: intOrNull(row.episode), watched_at: Number(row.watched_at) || 0 };
}

// Same key Nuvio uses to delete: title, season and episode.
const watchedKey = row => JSON.stringify([row.content_id, row.season, row.episode]);

// Map of everything watched in the profile. It never returns a partial history: any doubt is an error.
async function pullWatched(auth, profileId) {
  const rows = new Map();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const data = await nuvioRpc(auth, 'sync_pull_watched_items', { p_profile_id: profileId, p_page: page, p_page_size: PAGE_SIZE });
    if (!Array.isArray(data)) throw new Error('Nuvio no devolvió el historial del perfil');
    const before = rows.size;
    for (const raw of data) {
      const row = watchedRow(raw);
      if (row) rows.set(watchedKey(row), row);
    }
    if (data.length < PAGE_SIZE) return rows;
    if (rows.size === before) throw new Error('Nuvio no devolvió el historial del perfil');
  }
  throw new Error('El historial de ese perfil es demasiado grande para copiarlo desde aquí');
}

async function watchedAccount(body) {
  if (body?.platform !== 'nuvio') throw new Error('Copiar lo visto solo funciona con Nuvio');
  const auth = await resolveStremioAuth(body);
  const known = new Set(auth.profiles.map(p => Number(p.profile_index)));
  const target = Number(body.targetProfile);
  if (!known.has(target)) throw new Error('Selecciona un perfil existente de Nuvio');
  return { auth, known, target };
}

// «items» is what the page read from Stremio (see below); without it, the source is another profile of the account.
async function watchedContext(body, items) {
  const { auth, known, target } = await watchedAccount(body);
  let from, to;
  if (items) {
    from = items;
    to = await pullWatched(auth, target);
  } else {
    const source = Number(body.sourceProfile);
    if (!known.has(source)) throw new Error('Selecciona un perfil existente de Nuvio');
    if (source === target) throw new Error('Elige un perfil distinto al de origen');
    [from, to] = await Promise.all([pullWatched(auth, source), pullWatched(auth, target)]);
  }
  const missing = [...from].filter(([key]) => !to.has(key)).map(([, row]) => row);
  return { auth, target, from, to, missing };
}

const isMovie = row => row.season === null && row.episode === null && row.content_type === 'movie';

// Names for the person to recognize what will be copied. Nuvio stores the episode's own title in some rows and the
// series' name in others, so a series is grouped only when its name is certain; if not, each episode is listed.
const MAX_TITLES = 300;
function watchedTitles(from, missing) {
  const nameOf = row => row.title && row.title !== row.content_id ? row.title : '';
  const seriesNames = new Map(), seen = new Map();
  for (const row of from.values()) {
    const name = nameOf(row);
    if (!name || isMovie(row)) continue;
    if (row.season === null) { seriesNames.set(row.content_id, name); continue; }
    const key = JSON.stringify([row.content_id, name]);
    if (seen.has(key) && !seriesNames.has(row.content_id)) seriesNames.set(row.content_id, name);
    seen.set(key, true);
  }
  const list = [], groups = new Map();
  for (const row of [...missing].sort((a, b) => isMovie(b) - isMovie(a) || b.watched_at - a.watched_at)) {
    const series = !isMovie(row) && seriesNames.get(row.content_id);
    if (!series) { list.push({ title: nameOf(row) || row.content_id, season: row.season, episode: row.episode }); continue; }
    if (!groups.has(row.content_id)) {
      const group = { title: series, episodes: 0 };
      groups.set(row.content_id, group);
      list.push(group);
    }
    if (row.season !== null) groups.get(row.content_id).episodes++;
  }
  return { titles: list.slice(0, MAX_TITLES), moreTitles: Math.max(0, list.length - MAX_TITLES) };
}

// Read only. «missing» stays in the page: it is what the undo is allowed to remove.
async function handleNuvioWatchedPreview(body, items) {
  const { from, to, missing } = await watchedContext(body, items);
  const movies = missing.filter(isMovie).length;
  return { ok: true, source: from.size, target: to.size, movies, episodes: missing.length - movies,
    ...watchedTitles(from, missing),
    missing: missing.map(r => [r.content_id, r.season, r.episode, r.watched_at]) };
}

async function handleNuvioWatchedCopy(body, items) {
  const { auth, target, missing } = await watchedContext(body, items);
  const now = missing.slice(0, BATCH_SIZE * MAX_BATCHES);
  for (let i = 0; i < now.length; i += BATCH_SIZE) {
    const data = await nuvioRpc(auth, 'sync_push_watched_items', { p_profile_id: target, p_items: now.slice(i, i + BATCH_SIZE) });
    if (data?.success === false) throw new Error('Nuvio rechazó lo visto');
  }
  return { ok: true, sent: now.length, remaining: missing.length - now.length };
}

// Removes only what the copy added. If the date no longer matches, the person watched it again there: it stays.
async function handleNuvioWatchedUndo(body) {
  const { auth, target } = await watchedAccount(body);
  const wanted = new Map((Array.isArray(body.items) ? body.items : []).filter(Array.isArray).map(item => {
    const row = watchedRow({ content_id: item[0], season: item[1], episode: item[2], watched_at: item[3] });
    return row && [watchedKey(row), row];
  }).filter(Boolean));
  if (!wanted.size) throw new Error('No hay nada que deshacer');
  const current = await pullWatched(auth, target);
  const added = [...wanted].filter(([key, row]) => current.has(key) && Math.abs(current.get(key).watched_at - row.watched_at) < 1000);
  const addedKeys = new Set(added.map(([key]) => key));
  // A key without season is the whole title. If the profile has its own episodes of it, leave the mark alone:
  // it isn't documented whether Nuvio would delete those episodes too.
  const ownEpisodes = new Set([...current].filter(([key, row]) => row.season !== null && !addedKeys.has(key)).map(([, row]) => row.content_id));
  const mine = added.map(([, row]) => row).filter(row => row.season !== null || !ownEpisodes.has(row.content_id));
  const now = mine.slice(0, BATCH_SIZE * MAX_BATCHES);
  for (let i = 0; i < now.length; i += BATCH_SIZE) {
    const keys = now.slice(i, i + BATCH_SIZE).map(r => ({ content_id: r.content_id,
      ...(r.season === null ? {} : { season: r.season }), ...(r.episode === null ? {} : { episode: r.episode }) }));
    const data = await nuvioRpc(auth, 'sync_delete_watched_items', { p_profile_id: target, p_keys: keys });
    if (data?.success === false) throw new Error('Nuvio rechazó el cambio');
  }
  return { ok: true, removed: now.length, remaining: mine.length - now.length,
    kept: [...wanted.keys()].filter(key => current.has(key)).length - mine.length };
}

// ---- From Stremio ----
// Stremio keeps one library entry per title. A movie is watched when it was played to the end or marked by hand.
// For a series, the watched episodes are a compressed row of bits, one per episode in the order Stremio lists them,
// plus the last watched episode as an anchor («tt…:1:5:5:eJy…»). Reading it needs the series' episode list (Cinemeta).
const CINEMETA = 'https://v3-cinemeta.strem.io';
const IMDB_ID = /^tt\d{5,12}$/;
const SERIES_PER_REQUEST = 20;
const MAX_ITEMS = PAGE_SIZE * MAX_PAGES;

const stremioDate = item => Date.parse(item?.state?.lastWatched || '') || Date.parse(item?._mtime || '') || Date.now();

async function handleStremioWatchedRead(body) {
  if (body?.source?.platform === 'nuvio') throw new Error('Conecta la cuenta de Stremio de donde quieres traer lo visto');
  const auth = await resolveStremioAuth(body.source);
  const data = await fetchJson(STREMIO_API + '/datastoreGet', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ authKey: auth.authKey, collection: 'libraryItem', ids: [], all: true }) }, 30000);
  if (!Array.isArray(data?.result)) throw new Error('Stremio no devolvió la biblioteca de la cuenta');
  const movies = [], series = [];
  let skipped = 0;
  for (const item of data.result) {
    const state = item?.state || {}, id = String(item?._id || ''), name = String(item?.name || '').slice(0, 200);
    const field = typeof state.watched === 'string' && state.watched.length <= 20000 ? state.watched : '';
    const played = Number(state.timesWatched) > 0 || Number(state.flaggedWatched) > 0;
    if (item?.type === 'movie' && played && IMDB_ID.test(id)) movies.push([id, 'movie', name, null, null, stremioDate(item)]);
    else if (item?.type === 'series' && field && IMDB_ID.test(id)) series.push([id, name, field, stremioDate(item)]);
    else if (played || field) skipped++;
  }
  return { ok: true, movies, series, skipped };
}

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Same order as Stremio (stremio-core, VideoSortedVecAdapter): by season with specials last, then by episode.
function stremioVideoOrder(videos) {
  const seen = new Set(), list = [];
  for (const video of Array.isArray(videos) ? videos : []) {
    const id = String(video?.id || '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const season = Number(video.season), episode = Number(video.episode ?? video.number);
    const numbered = Number.isInteger(season) && Number.isInteger(episode) && season >= 0 && episode >= 0;
    list.push({ id, season: numbered ? season : null, episode: numbered ? episode : null, released: Date.parse(video.released || '') || null });
  }
  const last = season => season === 0 ? Infinity : season;
  return list.sort((a, b) => {
    if (a.season !== null && b.season !== null) return (last(a.season) - last(b.season)) || (a.episode - b.episode);
    if (a.season !== null) return -1;
    if (b.season !== null) return 1;
    if (a.released && b.released) return a.released - b.released;
    return a.released ? -1 : b.released ? 1 : 0;
  });
}

// Episodes marked as watched, or null when the mark can't be read against this episode list
// (Stremio itself shows nothing watched in that case).
async function watchedEpisodes(field, videos) {
  const parts = String(field).split(':');
  if (parts.length < 3) return null;
  const encoded = parts.pop(), anchorLength = Number(parts.pop()), anchor = parts.join(':');
  if (!Number.isInteger(anchorLength)) return null;
  const order = stremioVideoOrder(videos), index = order.findIndex(v => v.id === anchor);
  if (index < 0) return null;
  let bits;
  try { bits = await inflate(Buffer.from(encoded, 'base64')); } catch { return null; }
  const offset = anchorLength - index - 1;
  return order.filter((video, i) => {
    const at = i + offset;
    return video.season !== null && at >= 0 && at < order.length && ((bits[at >> 3] || 0) >> (at & 7)) & 1;
  });
}

// No account needed: it only reads public episode lists. The page asks in small groups.
async function handleStremioWatchedEpisodes(body) {
  const wanted = (Array.isArray(body?.series) ? body.series : []).filter(s => Array.isArray(s) && IMDB_ID.test(String(s[0])));
  if (!wanted.length || wanted.length > SERIES_PER_REQUEST) throw new Error('Lista de series no válida');
  const rows = [], unread = [];
  await Promise.all(wanted.map(async ([id, name, field, at]) => {
    const title = String(name || '').slice(0, 200);
    let episodes = null;
    try {
      const data = await fetchJson(CINEMETA + '/meta/series/' + id + '.json', null, 15000);
      episodes = await watchedEpisodes(String(field || '').slice(0, 20000), data?.meta?.videos);
    } catch { /* counted below */ }
    if (!episodes) { unread.push(title || id); return; }
    // One second apart, the last episode at the date Stremio keeps for the series: Nuvio orders by date.
    const base = Number(at) || Date.now();
    episodes.forEach((video, i) => rows.push([id, 'series', title, video.season, video.episode, base - (episodes.length - 1 - i) * 1000]));
  }));
  return { ok: true, rows, unread };
}

function stremioItems(body) {
  const list = Array.isArray(body?.items) ? body.items : [];
  if (!list.length) throw new Error('No hay nada visto en Stremio para pasar');
  if (list.length > MAX_ITEMS) throw new Error('El historial de esa cuenta es demasiado grande para copiarlo desde aquí');
  const items = new Map();
  for (const item of list) {
    if (!Array.isArray(item) || !IMDB_ID.test(String(item[0]))) continue;
    const episode = item[3] !== null && item[3] !== undefined;
    const row = watchedRow({ content_id: item[0], content_type: episode ? 'series' : 'movie', title: String(item[2] || '').slice(0, 200),
      season: episode ? item[3] : null, episode: episode ? item[4] : null, watched_at: item[5] });
    if (row && (!episode || (row.season !== null && row.episode !== null))) items.set(watchedKey(row), row);
  }
  if (!items.size) throw new Error('No hay nada visto en Stremio para pasar');
  return items;
}

const nuvioTarget = body => ({ ...(body?.target || {}), platform: 'nuvio', targetProfile: Number(body?.target?.profileId) });
const handleStremioWatchedPreview = body => handleNuvioWatchedPreview(nuvioTarget(body), stremioItems(body));
const handleStremioWatchedCopy = body => handleNuvioWatchedCopy(nuvioTarget(body), stremioItems(body));

export {
  handleNuvioWatchedCopy, handleNuvioWatchedPreview, handleNuvioWatchedUndo,
  handleStremioWatchedCopy, handleStremioWatchedEpisodes, handleStremioWatchedPreview, handleStremioWatchedRead,
  watchedEpisodes
};
