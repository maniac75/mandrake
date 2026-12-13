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
function naturalBoardCount(addons) {
  const resourceName = r => (typeof r === 'string' ? r : String(r?.name || ''));
  let count = 0;
  for (const addon of Array.isArray(addons) ? addons : []) {
    const manifest = addon?.manifest || {};
    if (!(manifest.resources || []).some(r => ['catalog', 'meta'].includes(resourceName(r)))) continue;
    for (const catalog of manifest.catalogs || []) {
      const extra = Array.isArray(catalog?.extra) ? catalog.extra : [];
      const names = [...extra.map(e => String(e?.name || '')), ...(catalog?.extraSupported || []), ...(catalog?.extraRequired || [])];
      if (names.includes('lastVideosIds') || names.includes('calendarVideosIds')) continue;
      if (extra.some(e => e?.isRequired) || (catalog?.extraRequired || []).length) continue;
      count++;
    }
  }
  return count;
}

async function readWeights(auth) {
  const user = await stremioUser(auth.authKey);
  return cleanWeights(user?.premiumPrefs?.catalogWeights);
}

async function saveWeights(auth, weights) {
  const data = await stremioPost('premiumPrefs/saveCatalogWeights',
    { type: 'SaveCatalogWeights', authKey: auth.authKey, catalogWeights: weights });
  if (data?.error) throw new Error('Stremio no aceptó el cambio de orden: ' + String(data.error.message || data.error.code || data.error).slice(0, 160));
  return data;
}

const sameWeights = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function handleHomeOrder(body) {
  if (body?.platform === 'nuvio') return { supported: false };
  const auth = await resolveStremioAuth(body);
  const op = String(body?.op || 'status');
  const current = await readWeights(auth);
  if (op === 'status') return { supported: true, ...homeOrderSummary(current) };
  if (op === 'reset') {
    if (!current.board.length) return { ok: true, changed: false };
    const undoId = await backupCollection(auth.identity, [], null, { kind: 'home-order', catalogWeights: current });
    // First choice: no saved order for the home rows, so Stremio follows the addons from now on.
    let wanted = { ...current, board: [] }, method = 'cleared';
    await saveWeights(auth, wanted);
    let after = await readWeights(auth);
    if (after.board.length) {
      // Stremio kept the old list: write the natural order explicitly (every row visible).
      const count = naturalBoardCount(await getAddonCollection(auth));
      wanted = { ...current, board: Array.from({ length: count }, (_, i) => i + 1) };
      method = 'natural';
      await saveWeights(auth, wanted);
      after = await readWeights(auth);
    }
    if (!sameWeights(after.board, wanted.board)) {
      await saveWeights(auth, current).catch(() => {});
      throw new Error('Stremio no guardó el orden nuevo. El inicio quedó como estaba.');
    }
    return { ok: true, changed: true, method, undoId, before: homeOrderSummary(current) };
  }
  if (op === 'undo') {
    const backup = await readBackup(String(body?.undoId || ''));
    if (backup?.kind !== 'home-order' || !accountOwnsBackup(auth, backup)) throw new Error('Ese respaldo del orden no es de este perfil.');
    const wanted = cleanWeights(backup.catalogWeights);
    await saveWeights(auth, wanted);
    const after = await readWeights(auth);
    if (!sameWeights(after.board, wanted.board)) throw new Error('Stremio no restauró el orden anterior.');
    return { ok: true, ...homeOrderSummary(after) };
  }
  throw new Error('Operación desconocida');
}

export { cleanWeights, handleHomeOrder, homeOrderSummary, naturalBoardCount };
