// Stremio's own home order ("Organize content", paid accounts). Stremio stores it in the account
// (user.premiumPrefs.catalogWeights = { board, search, streams }) and, while it exists, it wins over
// the order of the addons. Each entry is the 1-based index of the row in the natural order of the
// installed addons (negative = hidden; [id, "title"] = renamed), so it goes stale whenever the addon
// list changes. Source: Stremio/stremio-core (models/ctx/update_content_settings.rs,
// types/content_settings/content_settings_bucket.rs). An empty "board" means "follow the addons".
import {
  accountOwnsBackup, backupCollection, getAddonCollection, readBackup, resolveStremioAuth,
  stremioPost, stremioUser
} from './accounts.js';

const weightId = w => Math.abs(Number(Array.isArray(w) ? w[0] : w)) || 0;
const weightHidden = w => Number(Array.isArray(w) ? w[0] : w) < 0;

function cleanWeights(raw) {
  const list = v => (Array.isArray(v) ? v : []).filter(w => weightId(w) > 0);
  return { board: list(raw?.board), search: list(raw?.search), streams: list(raw?.streams) };
}

function homeOrderSummary(weights) {
  const board = cleanWeights(weights).board;
  return { saved: board.length > 0, rows: board.length, hidden: board.filter(weightHidden).length,
    renamed: board.filter(w => Array.isArray(w) && w[1]).length };
}

// Rows Stremio puts on the home screen, in the natural order of the addons (same rule as stremio-core).
// The 1-based index in this list is the id Stremio uses for each row.
function naturalBoardRows(addons) {
  const resourceName = r => (typeof r === 'string' ? r : String(r?.name || ''));
  const rows = [];
  for (const addon of Array.isArray(addons) ? addons : []) {
    const manifest = addon?.manifest || {};
    if (!(manifest.resources || []).some(r => ['catalog', 'meta'].includes(resourceName(r)))) continue;
    for (const catalog of manifest.catalogs || []) {
      const extra = Array.isArray(catalog?.extra) ? catalog.extra : [];
      const names = [...extra.map(e => String(e?.name || '')), ...(catalog?.extraSupported || []), ...(catalog?.extraRequired || [])];
      if (names.includes('lastVideosIds') || names.includes('calendarVideosIds')) continue;
      if (extra.some(e => e?.isRequired) || (catalog?.extraRequired || []).length) continue;
      rows.push({ addon, catalog });
    }
  }
  return rows;
}

const naturalBoardCount = addons => naturalBoardRows(addons).length;

const isWatchly = addon => /watchly/i.test(String(addon?.manifest?.id || '')) || /watchly/i.test(String(addon?.transportUrl || ''));
const isTopPicks = catalog => /^watchly\.rec\b/.test(String(catalog?.id || ''));

// The wizard's home order. Addon order alone cannot mix rows of two addons, so with Watchly its
// «Top Picks for You» goes first, then every other addon as installed, and Watchly's other rows
// stay in the list switched off (the user can turn them on in Stremio). Without extra Watchly rows
// the natural order is already right and nothing needs to be saved (empty list).
function wizardBoard(addons) {
  const rows = naturalBoardRows(addons).map((row, i) => ({ ...row, id: i + 1 }));
  const watchly = rows.filter(r => isWatchly(r.addon));
  const top = watchly.filter(r => isTopPicks(r.catalog));
  const extra = watchly.filter(r => !isTopPicks(r.catalog));
  if (!top.length || !extra.length) return { board: [], off: 0 };
  const rest = rows.filter(r => !isWatchly(r.addon));
  return { board: [...top.map(r => r.id), ...rest.map(r => r.id), ...extra.map(r => -r.id)], off: extra.length,
    first: [...top, ...rest].slice(0, 10).map(r => String(r.catalog?.name || r.catalog?.id || '') + ' (' + String(r.catalog?.type || '') + ')') };
}

function hasOrganize(user, weights) {
  const expire = user?.premium_expire ?? user?.premiumExpire;
  const until = typeof expire === 'number' ? expire : Date.parse(String(expire || ''));
  return until > Date.now() || !!(user?.features?.catalogWeights ?? user?.features?.catalog_weights) || weights.board.length > 0;
}

async function readState(auth) {
  const user = await stremioUser(auth.authKey);
  const weights = cleanWeights(user?.premiumPrefs?.catalogWeights);
  return { weights, paid: hasOrganize(user, weights) };
}

const readWeights = async auth => (await readState(auth)).weights;

async function saveWeights(auth, weights) {
  const data = await stremioPost('premiumPrefs/saveCatalogWeights',
    { type: 'SaveCatalogWeights', authKey: auth.authKey, catalogWeights: weights });
  if (data?.error) throw new Error('Stremio no aceptó el cambio de orden: ' + String(data.error.message || data.error.code || data.error).slice(0, 160));
  return data;
}

// The home order saved in a Stremio account, to keep inside an addon backup: it only fits the addon
// list it was made for, so it must come back together with those addons. null when there is none.
async function savedHomeOrder(auth) {
  if (auth?.platform === 'nuvio') return null;
  const weights = await readWeights(auth);
  return weights.board.length || weights.search.length || weights.streams.length ? weights : null;
}

// The same, as the extra part of an addon backup. A failed read is written down, so that order is not replaced later.
async function homeOrderForBackup(auth) {
  try {
    const catalogWeights = await savedHomeOrder(auth);
    return catalogWeights ? { catalogWeights } : null;
  } catch (error) { return { homeOrderUnread: true }; }
}

// Puts back the home order kept in an addon backup (best effort: free accounts cannot save one).
async function restoreHomeOrder(auth, saved) {
  if (auth?.platform === 'nuvio' || !saved) return false;
  try {
    const wanted = cleanWeights(saved);
    await saveWeights(auth, wanted);
    return sameWeights(await readWeights(auth), wanted);
  } catch (error) { return false; }
}

const sameWeights = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function handleHomeOrder(body) {
  if (body?.platform === 'nuvio') return { supported: false };
  const auth = await resolveStremioAuth(body);
  const op = String(body?.op || 'status');
  const { weights: current, paid } = await readState(auth);
  if (op === 'undo') {
    const backup = await readBackup(String(body?.undoId || ''));
    if (backup?.kind !== 'home-order' || !accountOwnsBackup(auth, backup)) throw new Error('Ese respaldo del orden no es de este perfil.');
    const wanted = cleanWeights(backup.catalogWeights);
    await saveWeights(auth, wanted);
    const after = await readWeights(auth);
    if (!sameWeights(after.board, wanted.board)) throw new Error('Stremio no restauró el orden anterior.');
    return { ok: true, ...homeOrderSummary(after) };
  }
  const wanted = wizardBoard(await getAddonCollection(auth));
  // «differs»: Stremio is not showing the wizard's order (only accounts that have the feature).
  const differs = paid && !sameWeights(current.board, wanted.board);
  if (op === 'status') return { supported: true, ...homeOrderSummary(current), paid, differs, off: wanted.off, total: wanted.board.length, first: wanted.first || [] };
  if (op === 'reset') {
    // Free accounts have no saved home order in Stremio: nothing to do.
    if (!paid || sameWeights(current.board, wanted.board)) return { ok: true, changed: false, paid };
    // The addon backup made before this change promises to bring the order back.
    if (body.backupId && current.board.length) {
      const before = await readBackup(String(body.backupId));
      if (!accountOwnsBackup(auth, before)) throw new Error('Ese respaldo pertenece a otra cuenta');
      if (before.homeOrderUnread) throw new Error('el respaldo no pudo guardar el orden que tenías, así que no se cambió');
    }
    const undoId = await backupCollection(auth.identity, [], null, { kind: 'home-order', catalogWeights: current });
    await saveWeights(auth, { ...current, board: wanted.board });
    const after = await readWeights(auth);
    if (!sameWeights(after.board, wanted.board)) {
      await saveWeights(auth, current).catch(() => {});
      throw new Error('Stremio no guardó el orden nuevo. El inicio quedó como estaba.');
    }
    return { ok: true, changed: true, method: wanted.board.length ? 'ordered' : 'cleared', off: wanted.off, undoId, before: homeOrderSummary(current) };
  }
  throw new Error('Operación desconocida');
}

export { handleHomeOrder, homeOrderForBackup, homeOrderSummary, naturalBoardCount, restoreHomeOrder, savedHomeOrder, wizardBoard };
