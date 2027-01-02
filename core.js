// Wizard core, independent of the runtime (Node or Cloudflare Workers): API routes and entry point.
// The code is split by topic across core/*.js.
import { discordEdit, discordPost, runWatchdog, unstableAddons } from './core/watchdog.js';
import { WIZARD_VERSION, configure, logError } from './core/config.js';
import { handleNuvioCollectionsCatalog, handleTraktStatus, setAddonCollection } from './core/accounts.js';
import { applyKeptCatalogs, buildStoreAddon, configureAioMetadata, manifestAddon, customAddonFromUrl, debridExpiry, handleValidateKey, keptCatalogsFrom } from './core/services.js';
import { addonPlan, buildStandaloneAddons, buildStandaloneFor, normalizeOptions } from './core/plan.js';
import { applyMaxSize, handleTemplateHealth, languageProfile, tamtaroContractProblems } from './core/aiostreams.js';
import { handleAnalyze, handleBackup, handleConfigure, handleConnect } from './core/setup.js';
import { handleHomeOrder, homeOrderSummary, naturalBoardCount, wizardBoard, restoreHomeOrder, homeOrderForBackup } from './core/homeorder.js';
import {
  handleFactoryReset, handleNuvioApplyProfiles, handleOrganize, handleRestore,
  handleRestoreJson, handleTransferApply, handleTransferCheck, handleTransferPreview
} from './core/transfer.js';
import {
  aioKeysFromConfig, checkAddonTarget, computeAddonHealth, findDuplicateAddons, handleAddonHealth, handleAioMetadataUpdate, handleAioUpdate,
  handleCheckSetup, handleHealth, handleRefreshAddons, handleRemoveAddons, handleRemoveDuplicates,
  handleRetrySkipped, handleTestSetup, handleWatchlyReconnect, manifestUpdate, summarizeTestStreams,
  summarizeTestSubtitles
} from './core/review.js';
import {
  handleNuvioWatchedCopy, handleNuvioWatchedPreview, handleNuvioWatchedUndo,
  handleStremioWatchedCopy, handleStremioWatchedEpisodes, handleStremioWatchedPreview, handleStremioWatchedRead
} from './core/watched.js';

const ROUTES = {
  'POST /api/validate-key': handleValidateKey,
  'POST /api/connect': handleConnect,
  'POST /api/nuvio-collections-catalog': handleNuvioCollectionsCatalog,
  'POST /api/analyze': handleAnalyze,
  'POST /api/backup': handleBackup,
  'POST /api/configure': handleConfigure,
  'POST /api/transfer-check': handleTransferCheck,
  'POST /api/transfer-preview': handleTransferPreview,
  'POST /api/transfer-apply': handleTransferApply,
  'POST /api/organize': handleOrganize,
  'POST /api/factory-reset': handleFactoryReset,
  'POST /api/trakt-status': handleTraktStatus,
  'POST /api/restore': handleRestore,
  'POST /api/home-order': handleHomeOrder,
  'POST /api/nuvio-apply-profiles': handleNuvioApplyProfiles,
  'POST /api/nuvio-watched-preview': handleNuvioWatchedPreview,
  'POST /api/nuvio-watched-copy': handleNuvioWatchedCopy,
  'POST /api/nuvio-watched-undo': handleNuvioWatchedUndo,
  'POST /api/stremio-watched-read': handleStremioWatchedRead,
  'POST /api/stremio-watched-episodes': handleStremioWatchedEpisodes,
  'POST /api/stremio-watched-preview': handleStremioWatchedPreview,
  'POST /api/stremio-watched-copy': handleStremioWatchedCopy,
  'POST /api/check-setup': handleCheckSetup,
  'POST /api/test-setup': handleTestSetup,
  'POST /api/watchly-reconnect': handleWatchlyReconnect,
  'POST /api/aiometadata-update': handleAioMetadataUpdate,
  'POST /api/remove-duplicates': handleRemoveDuplicates,
  'POST /api/retry-skipped': handleRetrySkipped,
  'POST /api/remove-addons': handleRemoveAddons,
  'POST /api/refresh-addons': handleRefreshAddons,
  'POST /api/aio-update': handleAioUpdate,
  'POST /api/restore-json': handleRestoreJson,
  'POST /api/validate-addon': async body => {
    const addon = await customAddonFromUrl(body.url);
    return { ok: true, name: addon.manifest.name, id: addon.manifest.id, resources: addon.manifest.resources || [] };
  }
};

// Returns { status, body }, or null if the route is not an API route.
async function handleApi(method, pathname, body, context) {
  if (method === 'GET' && pathname === '/api/health') return { status: 200, body: await handleHealth() };
  if (method === 'GET' && pathname === '/api/addon-health') {
    // Adds the addons the watchdog marked unstable (KV), which the wizard shows but still allows.
    const unstable = context?.store ? await unstableAddons(context.store) : [];
    return { status: 200, body: { ...(await handleAddonHealth()), unstable } };
  }
  if (method === 'GET' && pathname === '/api/template-health') return { status: 200, body: await handleTemplateHealth() };
  if (method === 'POST' && pathname === '/api/view') { recordView(body, context); return { status: 200, body: { ok: true } }; }
  const handler = ROUTES[method + ' ' + pathname];
  if (!handler) return pathname.startsWith('/api/') ? { status: 404, body: { error: 'No encontrado' } } : null;
  const started = Date.now();
  try {
    const result = { status: 200, body: await handler(body || {}) };
    recordStep(pathname, body, true, started, null, context);
    return result;
  } catch (error) {
    // Never log full URLs: they may contain Debrid keys or tokens.
    const safe = String(error?.message || error).replace(/https?:\/\/([^\/\s'"]+)[^\s'"]*/g, 'https://$1/…');
    logError(new Date().toISOString(), method, pathname, safe);
    recordStep(pathname, body, false, started, error, context);
    // A change that failed after saving a backup hands it over: it is only kept in the user's browser.
    return { status: 400, body: { error: error?.message || 'Error inesperado', ...(error?.backupId ? { backupId: error.backupId } : {}) } };
  }
}

// Anonymous per-step counters: only the step, the app, whether it worked and a generic error type.
// Emails, passwords, keys, URLs and error text are never logged (see errorReason for the short failure code).
function errorType(error) {
  const m = String(error?.message || error || '').toLowerCase();
  if (/abort|timeout|timed out|tiempo de espera/.test(m)) return 'timeout';
  if (/429|too many|demasiad|rate limit|limitando/.test(m)) return 'rate_limit';
  if (/no tiene perfiles/.test(m)) return 'nuvio_no_profile';
  if (/http 400/.test(m)) return 'http_400';
  if (/contraseña|incorrect|password|credencial|credential|login|sesión|session|unauthorized|401|invalid_grant/.test(m)) return 'auth';
  if (/clave|api key|apikey|token/.test(m)) return 'key';
  if (/respaldo|backup/.test(m)) return 'backup';
  if (/aiostreams|aio\b/.test(m)) return 'aiostreams';
  if (/nuvio/.test(m)) return 'nuvio';
  if (/stremio/.test(m)) return 'stremio';
  return 'other';
}

// Short, fixed failure reason for the same counters: which service answered, its HTTP status, a code
// from a fixed list, and the upstream error code only if it is a short plain identifier. Never the error text.
const KNOWN_REASONS = [
  [/stremio rechazó la colección/i, 'stremio_set_rejected'],
  [/nuvio rechazó los complementos/i, 'nuvio_set_rejected'],
  [/no devolvió una colección válida/i, 'stremio_get_invalid'],
  [/no entregó acceso a ese perfil/i, 'stremio_profile_access'],
  [/ese perfil de stremio ya no existe/i, 'stremio_profile_gone'],
  [/respaldo pertenece a otra cuenta/i, 'backup_other_account'],
  [/respuesta no json/i, 'non_json'],
  [/no tiene perfiles/i, 'nuvio_no_profile'],
  [/limitando|rate limit|429|too many/i, 'rate_limit'],
  [/abort|timeout|timed out|tiempo de espera/i, 'timeout'],
  [/correo o contraseña|incorrect|invalid_grant|unauthorized/i, 'bad_credentials'],
  [/authkey/i, 'bad_authkey']
];
function errorReason(error) {
  const parts = [];
  const label = value => /^[a-z_]{1,24}$/.test(String(value || '')) ? String(value) : '';
  if (label(error?.service)) parts.push(error.service);
  if (Number.isInteger(error?.httpStatus) && error.httpStatus >= 100 && error.httpStatus < 600) parts.push('http_' + error.httpStatus);
  const known = label(error?.reason) || (KNOWN_REASONS.find(([re]) => re.test(String(error?.message || error || ''))) || [])[1];
  if (known) parts.push(known);
  const code = String(error?.upstreamCode ?? '');
  if (/^[A-Za-z0-9_]{1,20}$/.test(code)) parts.push('code_' + code);
  return parts.join(':') || 'unclassified';
}

// Anonymous screen-view counter: only the screen name (from a fixed list), the mode,
// the app and the country. Shows on which screen people abandon the wizard. No account, IP or keys.
const VIEW_SCREENS = ['account', 'backup', 'tools', 'quick', 'preferences', 'content', 'nuvio', 'debrid', 'subtitles', 'metadata', 'catalogs', 'tracking', 'extras', 'review', 'plan', 'plan-details', 'plan-confirm', 'done', 'subtitlesync'];

function recordView(body, context) {
  try {
    const screen = VIEW_SCREENS.includes(body?.screen) ? body.screen : null;
    if (!screen) return;
    const country = /^[A-Z]{2}$/.test(String(context?.country || '')) ? context.country : null;
    console.log(JSON.stringify({ event: 'view', screen, mode: body.mode === 'custom' || body.mode === 'quick' ? body.mode : 'simple',
      platform: body.platform === 'nuvio' || body.platform === 'stremio' ? body.platform : null, country }));
  } catch {}
}

// Only the fixed-shape detail some errors carry (numbers, field names, a known public host).
function logDetail(error) {
  const d = error?.logDetail;
  if (!d || typeof d !== 'object') return {};
  const out = {};
  if (Number.isInteger(d.index)) out.index = d.index;
  if (Number.isInteger(d.total)) out.total = d.total;
  if (typeof d.kept === 'boolean') out.kept = d.kept;
  if (Array.isArray(d.fields)) out.fields = d.fields.filter(k => /^[A-Za-z_]{1,24}$/.test(String(k))).slice(0, 12);
  if (typeof d.host === 'string' && /^[a-z0-9.-]{1,80}$/i.test(d.host)) out.host = d.host;
  return { detail: out };
}

function recordStep(pathname, body, ok, started, error, context) {
  try {
    const platform = body?.platform || body?.target?.platform || null;
    const country = /^[A-Z]{2}$/.test(String(context?.country || '')) ? context.country : null;
    console.log(JSON.stringify({ event: 'step', step: String(pathname).replace(/^\/api\//, ''),
      platform: platform === 'nuvio' || platform === 'stremio' ? platform : null, country,
      ok, ms: Date.now() - started, ...(ok ? {} : { error: errorType(error), reason: errorReason(error), ...logDetail(error) }) }));
  } catch {}
}

// Addon watchdog, called by the Worker's cron trigger (worker.js).
async function watchdog(env) {
  const webhook = env?.DISCORD_WEBHOOK;
  return runWatchdog({
    check: computeAddonHealth,
    wait: ms => new Promise(r => setTimeout(r, ms)),
    store: env.STATS,
    post: webhook ? text => discordPost(webhook, text) : null,
    edit: webhook ? (id, text) => discordEdit(webhook, id, text) : null
  });
}

export default { configure, handleApi, WIZARD_VERSION, watchdog,
  // For tests only (test/):
  buildStandaloneAddons, _buildStandaloneFor: buildStandaloneFor, computeAddonHealth, debridExpiry, findDuplicateAddons,
  _normalizeOptions: normalizeOptions, _errorReason: errorReason, _aioKeysFromConfig: aioKeysFromConfig, _summarizeTestStreams: summarizeTestStreams,
  _summarizeTestSubtitles: summarizeTestSubtitles, _manifestUpdate: manifestUpdate, _languageProfile: languageProfile, _tamtaroContractProblems: tamtaroContractProblems, _applyMaxSize: applyMaxSize, _addonPlan: addonPlan, _configureAioMetadata: configureAioMetadata,
  _handleHomeOrder: handleHomeOrder, _homeOrderSummary: homeOrderSummary, _naturalBoardCount: naturalBoardCount, _wizardBoard: wizardBoard,
  _restoreHomeOrder: restoreHomeOrder, _runWatchdog: runWatchdog, _unstableAddons: unstableAddons, _checkAddonTarget: checkAddonTarget, _homeOrderForBackup: homeOrderForBackup,
  _applyKeptCatalogs: applyKeptCatalogs, _keptCatalogsFrom: keptCatalogsFrom,
  _setAddonCollection: setAddonCollection, _buildStoreAddon: buildStoreAddon, _manifestAddon: manifestAddon };
