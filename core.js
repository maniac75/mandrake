// Núcleo del wizard, independiente del entorno (Node o Cloudflare Workers): rutas de la API y punto de entrada.
// El código está repartido por tema en core/*.js.
import { WIZARD_VERSION, configure, logError } from './core/config.js';
import { handleNuvioCollectionsCatalog, handleTraktStatus } from './core/accounts.js';
import { customAddonFromUrl, debridExpiry, handleValidateKey } from './core/services.js';
import { buildStandaloneAddons, normalizeOptions } from './core/plan.js';
import { handleTemplateHealth, languageProfile, tamtaroContractProblems } from './core/aiostreams.js';
import { handleAnalyze, handleBackup, handleConfigure, handleConnect } from './core/setup.js';
import {
  handleAioPush, handleFactoryReset, handleNuvioApplyProfiles, handleOrganize, handleRestore,
  handleRestoreJson, handleTransferApply, handleTransferCheck, handleTransferPreview
} from './core/transfer.js';
import {
  aioKeysFromConfig, findDuplicateAddons, handleAddonHealth, handleAioMetadataUpdate, handleAioUpdate,
  handleCheckSetup, handleHealth, handleRefreshAddons, handleRemoveAddons, handleRemoveDuplicates,
  handleRetrySkipped, handleTestSetup, handleWatchlyReconnect, manifestUpdate, summarizeTestStreams,
  summarizeTestSubtitles
} from './core/review.js';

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
  'POST /api/aio-push': handleAioPush,
  'POST /api/organize': handleOrganize,
  'POST /api/factory-reset': handleFactoryReset,
  'POST /api/trakt-status': handleTraktStatus,
  'POST /api/restore': handleRestore,
  'POST /api/nuvio-apply-profiles': handleNuvioApplyProfiles,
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

// Devuelve { status, body } o null si la ruta no es de la API.
async function handleApi(method, pathname, body, context) {
  if (method === 'GET' && pathname === '/api/health') return { status: 200, body: await handleHealth() };
  if (method === 'GET' && pathname === '/api/addon-health') return { status: 200, body: await handleAddonHealth() };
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
    // No registrar URLs completas: pueden llevar claves Debrid o tokens.
    const safe = String(error?.message || error).replace(/https?:\/\/([^\/\s'"]+)[^\s'"]*/g, 'https://$1/…');
    logError(new Date().toISOString(), method, pathname, safe);
    recordStep(pathname, body, false, started, error, context);
    return { status: 400, body: { error: error?.message || 'Error inesperado' } };
  }
}

// Contadores anónimos por paso: sólo el paso, la app, si funcionó y un tipo de error genérico.
// Nunca se registran correos, contraseñas, claves, URLs ni el texto del error.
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
  if (/429|too many|demasiad/.test(m)) return 'rate_limit';
  return 'other';
}

// Contador anónimo de pantallas vistas: sólo el nombre de la pantalla (de una lista fija), el modo,
// la app y el país. Sirve para saber en qué pantalla se abandona el asistente. Sin cuenta, IP ni claves.
const VIEW_SCREENS = ['account', 'backup', 'quick', 'preferences', 'debrid', 'subtitles', 'metadata', 'tracking', 'extras', 'review', 'plan', 'plan-details', 'plan-confirm', 'done'];

function recordView(body, context) {
  try {
    const screen = VIEW_SCREENS.includes(body?.screen) ? body.screen : null;
    if (!screen) return;
    const country = /^[A-Z]{2}$/.test(String(context?.country || '')) ? context.country : null;
    console.log(JSON.stringify({ event: 'view', screen, mode: body.mode === 'custom' || body.mode === 'quick' ? body.mode : 'simple',
      platform: body.platform === 'nuvio' || body.platform === 'stremio' ? body.platform : null, country }));
  } catch {}
}

function recordStep(pathname, body, ok, started, error, context) {
  try {
    const platform = body?.platform || body?.target?.platform || null;
    const country = /^[A-Z]{2}$/.test(String(context?.country || '')) ? context.country : null;
    console.log(JSON.stringify({ event: 'step', step: String(pathname).replace(/^\/api\//, ''),
      platform: platform === 'nuvio' || platform === 'stremio' ? platform : null, country,
      ok, ms: Date.now() - started, ...(ok ? {} : { error: errorType(error) }) }));
  } catch {}
}

export default { configure, handleApi, WIZARD_VERSION,
  // Sólo para las pruebas (test/):
  buildStandaloneAddons, debridExpiry, findDuplicateAddons,
  _normalizeOptions: normalizeOptions, _aioKeysFromConfig: aioKeysFromConfig, _summarizeTestStreams: summarizeTestStreams,
  _summarizeTestSubtitles: summarizeTestSubtitles, _manifestUpdate: manifestUpdate, _languageProfile: languageProfile, _tamtaroContractProblems: tamtaroContractProblems };
