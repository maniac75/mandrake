// AIOStreams: Tamtaro template, config building, and creation or update on the instance.
import { AIO_BACKUP_BASE, AIO_BASE, AIO_HOSTS, REMOVE, RESULT_FORMATS, SUBTITLE_CODES, TAMTARO_URL, isOwnAioBase, logError } from './config.js';
import { deepClone, fetchJson, randomSecret } from './accounts.js';
import { findAioAddon } from './setup.js';

function getNested(obj, key) {
  let cur = obj;
  for (const part of String(key).split('.')) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
    cur = cur[part];
  }
  return cur;
}

function jsString(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(jsString).join(',');
  if (typeof value === 'object') return '[object Object]';
  return String(value);
}

function truthy(value) {
  return value !== undefined &&
    value !== null &&
    value !== '' &&
    value !== false &&
    !(Array.isArray(value) && value.length === 0);
}

function evaluateCondition(condition, inputs, services) {
  const trimmed = String(condition || '').trim();
  const orParts = trimmed.split(/ or (?=!?(?:inputs|services)\b)/);
  if (orParts.length > 1) return orParts.some(p => evaluateCondition(p.trim(), inputs, services));
  const xorParts = trimmed.split(/ xor (?=!?(?:inputs|services)\b)/);
  if (xorParts.length > 1) return xorParts.filter(p => evaluateCondition(p.trim(), inputs, services)).length % 2 === 1;
  const andParts = trimmed.split(/ and (?=!?(?:inputs|services)\b)/);
  if (andParts.length > 1) return andParts.every(p => evaluateCondition(p.trim(), inputs, services));

  const negated = trimmed.startsWith('!');
  const expr = negated ? trimmed.slice(1).trim() : trimmed;
  let result = false;

  const num = expr.match(/^(\w+)\.(.+?)\s+(>=|<=|>|<)\s+(-?\d+(?:\.\d+)?)$/);
  if (num) {
    const [, ns, key, op, rhsRaw] = num;
    if (ns === 'inputs') {
      const lhs = Number(getNested(inputs, key));
      const rhs = Number(rhsRaw);
      if (!Number.isNaN(lhs)) {
        result = op === '>=' ? lhs >= rhs :
          op === '<=' ? lhs <= rhs :
          op === '>' ? lhs > rhs : lhs < rhs;
      }
    }
    return negated ? !result : result;
  }

  const op = expr.match(/^(\w+)\.(.+?)\s+(==|!=|includes)\s+(.+)$/);
  if (op) {
    const [, ns, key, operator, rhsRaw] = op;
    if (ns === 'inputs') {
      const lhs = getNested(inputs, key);
      const rhs = rhsRaw.trim();
      if (operator === '==') result = jsString(lhs) === rhs;
      else if (operator === '!=') result = jsString(lhs) !== rhs;
      else if (Array.isArray(lhs)) result = lhs.includes(rhs);
      else if (typeof lhs === 'string') result = lhs.includes(rhs);
    }
    return negated ? !result : result;
  }

  const dot = expr.indexOf('.');
  if (dot === -1) {
    result = expr === 'services' ? services.length > 0 : false;
    return negated ? !result : result;
  }

  const ns = expr.slice(0, dot);
  const key = expr.slice(dot + 1);
  if (ns === 'inputs') result = truthy(getNested(inputs, key));
  else if (ns === 'services') result = services.includes(key);
  return negated ? !result : result;
}

function resolveRef(ref, inputs, services) {
  const value = String(ref || '').trim();
  if (value === 'services') return services.slice();
  if (value.startsWith('inputs.')) return getNested(inputs, value.slice(7));
  if (value.startsWith('services.')) return services.includes(value.slice(9));
  return undefined;
}

function applyTemplate(value, inputs, services) {
  if (Array.isArray(value)) {
    const out = [];
    for (const item of value) {
      if (item && typeof item === 'object' && '__if' in item &&
          !evaluateCondition(item.__if, inputs, services)) continue;

      if (item && typeof item === 'object' && '__if' in item) {
        const rest = { ...item };
        delete rest.__if;
        if ('__value' in rest) {
          const v = applyTemplate(rest.__value, inputs, services);
          if (Array.isArray(v)) out.push(...v); else out.push(v);
          continue;
        }
        const v = applyTemplate(rest, inputs, services);
        if (Array.isArray(v)) out.push(...v); else out.push(v);
        continue;
      }

      if (item && typeof item === 'object' && '__value' in item) {
        const v = applyTemplate(item.__value, inputs, services);
        if (Array.isArray(v)) out.push(...v); else out.push(v);
        continue;
      }

      const v = applyTemplate(item, inputs, services);
      if (Array.isArray(v)) out.push(...v); else out.push(v);
    }
    return out;
  }

  if (value && typeof value === 'object') {
    if ('__switch' in value) {
      const resolved = resolveRef(value.__switch, inputs, services);
      const key = resolved === undefined || resolved === null ? null : String(resolved);
      const chosen = key !== null && value.cases && key in value.cases ?
        value.cases[key] : (value.default ?? null);
      return applyTemplate(chosen, inputs, services);
    }
    if ('__if' in value && '__value' in value) {
      return evaluateCondition(value.__if, inputs, services) ?
        applyTemplate(value.__value, inputs, services) : REMOVE;
    }
    if (value.__remove === true) return REMOVE;

    const out = {};
    for (const [key, child] of Object.entries(value)) {
      const v = applyTemplate(child, inputs, services);
      if (v !== REMOVE) out[key] = v;
    }
    return out;
  }

  if (typeof value === 'string') {
    if (value === '{{services}}') return services.slice();
    const single = value.match(/^\{\{(inputs|services)\.([^}]+)\}\}$/);
    if (single) {
      const [, ns, key] = single;
      if (ns === 'inputs') {
        const v = getNested(inputs, key);
        return v === undefined || v === null ? '' : v;
      }
      if (key.includes('.')) return '{{services.' + key + '}}';
      return services.includes(key);
    }
    return value
      .replace(/\{\{services\}\}/g, services.join(','))
      .replace(/\{\{(inputs|services)\.([^}]+)\}\}/g, (_, ns, key) => {
        if (ns === 'inputs') {
          const v = getNested(inputs, key);
          return v === undefined || v === null ? '' : String(v);
        }
        if (key.includes('.')) return '{{services.' + key + '}}';
        return String(services.includes(key));
      });
  }
  return value;
}

function resolveCredentials(value, credentialValues) {
  if (typeof value === 'string') {
    return value.replace(
      /\{\{services\.(\w[\w-]*)\.(\w[\w-]*)\}\}/g,
      (_, serviceId, credKey) => credentialValues['service_' + serviceId + '_' + credKey] || ''
    );
  }
  if (Array.isArray(value)) return value.map(v => resolveCredentials(v, credentialValues));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, child] of Object.entries(value)) out[key] = resolveCredentials(child, credentialValues);
    return out;
  }
  return value;
}

function defaultsFromInputs(options) {
  const out = {};
  for (const option of options || []) {
    if (!option || typeof option !== 'object' || !option.id) continue;
    if (option.type === 'alert' || option.type === 'socials') continue;
    if (option.type === 'subsection') {
      const sub = defaultsFromInputs(option.subOptions || []);
      if (Object.keys(sub).length) out[option.id] = sub;
      else if ('default' in option) out[option.id] = deepClone(option.default);
    } else if ('default' in option) {
      out[option.id] = deepClone(option.default);
    }
  }
  return out;
}

function dedupeConfig(config) {
  if (Array.isArray(config.preferredLanguages)) {
    config.preferredLanguages = [...new Set(config.preferredLanguages)];
  }
  const sort = config.sortCriteria || {};
  for (const bucket of Object.keys(sort)) {
    if (!Array.isArray(sort[bucket])) continue;
    const seen = new Set();
    sort[bucket] = sort[bucket].filter(item => {
      const key = item && item.key;
      if (!key) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  return config;
}

function subtitleCodesFor(names) {
  const codes = [];
  for (const name of names) {
    const code = SUBTITLE_CODES[name];
    if (code && !codes.includes(code)) codes.push(code);
    if (name === 'Spanish' && !codes.includes('sp')) codes.push('sp');
  }
  return codes.length ? codes : ['en'];
}

// Language profile for AIOStreams. options.audioLanguages / subtitleLanguages (advanced) replace
// the default order for the main language.
function languageProfile(language, options) {
  const map = {
    // Spanish: original audio first (almost always English) and the dub after; Spanish subtitles
    // (author's request, 2026-12-01: most films are in English and he prefers the original audio).
    'es-MX': { required: ['English', 'Latino', 'Spanish'], subtitles: ['Latino', 'Spanish', 'English'] },
    'es-ES': { required: ['English', 'Spanish'], subtitles: ['Spanish', 'English'] },
    'en': { required: ['English'], subtitles: ['English'] },
    'pt-BR': { required: ['Portuguese (Brazil)', 'Portuguese'], subtitles: ['Portuguese (Brazil)', 'Portuguese', 'English'] },
    'pt-PT': { required: ['Portuguese', 'Portuguese (Brazil)'], subtitles: ['Portuguese', 'Portuguese (Brazil)', 'English'] },
    'fr': { required: ['French'], subtitles: ['French', 'English'] },
    'it': { required: ['Italian'], subtitles: ['Italian', 'English'] },
    'de': { required: ['German'], subtitles: ['German', 'English'] },
    'nl': { required: ['Dutch'], subtitles: ['Dutch', 'English'] }
  };
  const base = map[language] || map['es-MX'];
  const audio = options?.audioLanguages?.length ? options.audioLanguages : base.required;
  const subtitles = options?.subtitleLanguages?.length ? options.subtitleLanguages : base.subtitles;
  const codes = subtitleCodesFor(subtitles);
  // es-MX keeps its tested list of codes (includes "sp").
  return {
    required: [...audio],
    subtitles: [...subtitles],
    primary: audio[0],
    // The user's own language (the first non-English one): its versions pass the quality filters.
    passthrough: audio.find(name => name !== 'English') || audio[0],
    subtitleCodes: language === 'es-MX' && !options?.subtitleLanguages?.length ? ['ea', 'es', 'sp', 'en'] : codes
  };
}

function buildTamtaroInputs(template, options) {
  const inputs = defaultsFromInputs(template?.metadata?.inputs || []);
  const lang = languageProfile(options.language, options);
  const hasDebrid = options.debrids.length > 0;

  inputs.languages = lang.required;
  inputs.strictLanguage = false;
  inputs.subtitles = lang.subtitles;
  inputs.addonPreset = 'default';
  inputs.includeAddon = {
    ...(inputs.includeAddon || {}),
    timeout: 5000,
    noAnime: options.anime === false,
    httpAddons: true,
    kdramaAddons: false,
    debridio: Boolean(options.debridioKey),
    p2pAddons: !hasDebrid,
    subtitleLanguages: lang.subtitleCodes
  };
  inputs.formatterChoice = RESULT_FORMATS[options.resultFormat]?.tamtaro || 'Tamtaro (Default)';
  // Tamtaro's order with resolution first: all 4K before 1080p (its "None" option);
  // within each resolution, quality and Tamtaro's score decide the order.
  inputs.sortingP2P = { ...(inputs.sortingP2P || {}), '1080PRemuxBoost': 'none' };
  inputs.sorting = {
    ...(inputs.sorting || {}),
    '1080PRemuxBoost': 'none',
    library: 'default',
    selScore: 'default',
    language: 'default',
    subtitle: 'default',
    subLevels: 'default'
  };
  inputs.torboxTier = 'nonPro';
  inputs.coreFilterNonUsenet = 3;
  inputs.coreFilterUsenet = 3;
  inputs.coreFilterPriority = 'Merged';
  inputs.variants = 'includeVariants';
  inputs.deviceExclude = options.no4k ? ['4k'] : [];
  inputs.LanguagePassthrough = {
    ...(inputs.LanguagePassthrough || {}),
    language: lang.passthrough,
    languageAmount: 5,
    languagePin: false,
    languageAnimeOnly: false,
    subLanguage: 'none',
    subLanguageAmount: 5,
    subLanguagePin: false,
    subLanguageAnimeOnly: false
  };
  inputs.misc = {
    ...(inputs.misc || {}),
    keepScore: false,
    ignoreRSE: false,
    showStats: false,
    digitalRelease: false,
    addonName: 'AIOStreams',
    addonLogo: 'https://raw.githubusercontent.com/Tam-Taro/SEL-Filtering-and-Sorting/refs/heads/main/logo/aios.png'
  };
  return inputs;
}

// File size cap: AIOStreams keeps a [min, max] range in bytes for movies, series and anime,
// one global set and one per resolution. A per-resolution range wins over the global one, so the
// cap is applied to the global ranges and to every per-resolution range the template has.
function applyMaxSize(config, gb) {
  const cap = Number(gb) * 1e9;
  if (!(cap > 0)) return config;
  const clamp = range => [
    Array.isArray(range) && range[0] > 0 && range[0] < cap ? range[0] : 0,
    Array.isArray(range) && range[1] > 0 ? Math.min(range[1], cap) : cap
  ];
  const size = { ...(config.size || {}) };
  const global = { ...(size.global || {}) };
  global.movies = clamp(global.movies);
  global.series = clamp(global.series);
  if (global.anime) global.anime = clamp(global.anime);
  size.global = global;
  if (size.resolution) {
    size.resolution = Object.fromEntries(Object.entries(size.resolution).map(([name, ranges]) => [
      name,
      Object.fromEntries(Object.entries(ranges || {}).map(([kind, range]) => [kind, clamp(range)]))
    ]));
  }
  config.size = size;
  return config;
}

async function buildAioConfig(options) {
  const hasDebrid = options.debrids.length > 0;
  const document = await fetchJson(TAMTARO_URL);
  const template = document.find(x => x?.metadata?.id === 'tamtaro.complete');
  if (!template) throw new Error('No encontré el template Tamtaro Complete');

  const services = [...options.debrids.map(x => x.service), ...(options.easynews ? ['easynews'] : [])];
  const inputs = buildTamtaroInputs(template, options);
  let config = applyTemplate(template.config, inputs, services);
  const generatedEasynews = (config.presets || []).filter(p => /^easynews/i.test(String(p?.type || '')));

  const credentialValues = {};
  for (const entry of options.debrids) {
    credentialValues['service_' + entry.service + '_apiKey'] = entry.key;
  }
  config = resolveCredentials(config, credentialValues);

  // The config is the current Tamtaro template as-is, plus the wizard's language settings.
  if (/^es-/.test(options.language) && !options.audioLanguages?.length) {
    // "Original" (the original language per the film's metadata, when AIOStreams has it) goes first;
    // without that data English wins. Dubbed versions still show up, further down.
    const order = ['Original', ...languageProfile(options.language, options).required, 'Dual Audio', 'Multi', 'Dubbed', 'Unknown'];
    config.requiredLanguages = [...order];
    config.preferredLanguages = [...order];
  }

  if (options.debridioKey && !options.debrids.length) {
    throw new Error('Debridio necesita un servicio Debrid: agrega uno o deja vacía la clave de Debridio.');
  }
  if (options.debridioKey && !options.debrids.some(d => d.service !== 'offcloud')) {
    throw new Error('Debridio no funciona sólo con Offcloud: agrega otro servicio Debrid o deja vacía la clave de Debridio.');
  }
  if (options.debridioKey) {
    let configured = 0;
    const visit = (value) => {
      if (!value || typeof value !== 'object') return;
      if (Array.isArray(value)) { value.forEach(visit); return; }
      if (['debridio', 'debridio-watchtower'].includes(value.type) && value.options) {
        value.options.debridioApiKey = options.debridioKey;
        configured++;
      }
      Object.values(value).forEach(visit);
    };
    visit(config);
    if (!configured) throw new Error('La plantilla AIOStreams no incluyó Debridio; no se aplicaron cambios.');
  }

  // OpenSubtitles V3+ subtitles inside AIOStreams follow the chosen language
  // (the base profile ships with Latin American Spanish).
  const subtitleCodes = languageProfile(options.language, options).subtitleCodes;
  for (const preset of config.presets || []) {
    if (preset?.type === 'opensubtitles-v3-plus' && preset.options) preset.options.language = [...subtitleCodes];
  }

  // Brazilian Portuguese: Brazuca Torrents adds local sources (same as the Bootstrapper).
  if (options.language === 'pt-BR') {
    config.presets = config.presets || [];
    if (!config.presets.some(p => p?.type === 'brazuca-torrents')) {
      config.presets.push({ type: 'brazuca-torrents', instanceId: 'b7a', enabled: true,
        options: { name: 'Brazuca Torrents', timeout: 5000, resources: ['stream'] } });
    }
  }

  config.services = options.debrids.map(entry => ({
    id: entry.service,
    enabled: true,
    credentials: { apiKey: entry.key }
  }));
  if (options.easynews) {
    config.services.push({ id: 'easynews', enabled: true,
      credentials: { username: options.easynews.username, password: options.easynews.password } });
    // The recommended profile lacks the Easynews search: it is taken from the Tamtaro template.
    config.presets = config.presets || [];
    for (const preset of generatedEasynews) {
      if (!config.presets.some(p => p?.type === preset.type)) config.presets.push(deepClone(preset));
    }
  }
  // Results format: one of AIOStreams' own, or the Tamtaro one the template already set up.
  const chosenFormat = RESULT_FORMATS[options.resultFormat] || RESULT_FORMATS.lightgdrive;
  if (chosenFormat.builtin) config.formatter = { id: chosenFormat.builtin };
  else if (chosenFormat.custom) config.formatter = { id: 'custom', definitions: { custom: { ...chosenFormat.custom } } };
  // Results order follows the Tamtaro template: its sortCriteria list and preferred stream types
  // go together (type ordering is ascending over that list), so neither is touched.
  if (!hasDebrid) {
    config.presets = (config.presets || []).filter(preset => preset?.type !== 'hdhub');
    for (const preset of config.presets || []) {
      if (preset?.options && Object.prototype.hasOwnProperty.call(preset.options, 'includeP2P')) {
        preset.options.includeP2P = true;
      }
    }
    config.excludeUncached = false;
    config.excludeUncachedFromAddons = [];
    config.excludeUncachedFromServices = [];
    config.excludeUncachedFromStreamTypes = [];
  }
  // AIOStreams separates the short key (v3) from the read token (v4); if a token arrives, it goes in its own field.
  delete config.tmdbApiKey; delete config.tmdbAccessToken;
  if (options.tmdbMode === 'personal' && options.tmdbKey) {
    if (options.tmdbKey.startsWith('eyJ')) config.tmdbAccessToken = options.tmdbKey;
    else config.tmdbApiKey = options.tmdbKey;
  }
  // Optional read token (v4): AIOStreams uses it in addition to the short key.
  if (options.tmdbMode === 'personal' && options.tmdbToken) config.tmdbAccessToken = options.tmdbToken;
  if (options.tvdbMode === 'personal' && options.tvdbKey) config.tvdbApiKey = options.tvdbKey;
  else delete config.tvdbApiKey;
  if (!config.tmdbApiKey && !config.tmdbAccessToken) {
    if (config.yearMatching) config.yearMatching.enabled = false;
    if (config.titleMatching) config.titleMatching.enabled = false;
    config.bitrate = { ...(config.bitrate || {}), useMetadataRuntime: false };
  }
  if (options.httpOnly) {
    config.excludedStreamTypes = ['p2p'];
    config.preferredStreamTypes = ['http', 'live'];
  }
  if (options.cachedOnly && hasDebrid) config.excludeUncached = true;
  else if (!hasDebrid) config.excludeUncached = false;
  applyMaxSize(config, options.maxSizeGb);

  return {
    config: dedupeConfig(config),
    templateVersion: template.metadata.version
  };
}

// Translates the most common AIOStreams rejections into a message the user can act on.
function friendlyAioError(error) {
  const m = String(error?.message || error || '');
  if (/TMDB/i.test(m) && /(401|unauthori[sz]ed|invalid|validate)/i.test(m)) {
    return 'AIOStreams rechazó tu clave de TMDB. Revísala en el paso 4 o elige la clave integrada.';
  }
  if (/TVDB/i.test(m) && /(401|unauthori[sz]ed|invalid|validate)/i.test(m)) {
    return 'AIOStreams rechazó tu clave de TVDB. Revísala en el paso 4 o elige la clave integrada.';
  }
  if (/debridio/i.test(m)) return 'Falta la clave de Debridio o no es válida. Revisa el campo Debridio en el paso 3, o déjalo vacío.';
  if (/requires at least one usable service/i.test(m)) {
    return 'AIOStreams pidió un servicio Debrid para una de las fuentes. Vuelve a intentarlo; si se repite, avísanos en GitHub.';
  }
  if (/(torbox|real.?debrid|alldebrid|premiumize|debrid.?link|offcloud|easydebrid).*(invalid|unauthori|401|403)/i.test(m)) {
    return 'AIOStreams no aceptó tu clave de Debrid. Revísala en el paso 3.';
  }
  return 'El servidor de AIOStreams rechazó la configuración: ' + m;
}

function parseAioManifest(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.port || !AIO_HOSTS.has(u.hostname)) return null;
    const match = u.pathname.match(/^\/stremio\/([^/]+)\/([^/]+)(?:\/v\/[^/]+)?\/manifest\.json$/);
    if (!match) return null;
    return { uuid: match[1], token: match[2], url, base: u.origin };
  } catch {
    return null;
  }
}

function basicAuth(user, pass) {
  return 'Basic ' + Buffer.from(user + ':' + pass).toString('base64');
}

async function rollbackAioChange(rollback) {
  if (!rollback) return;
  if (rollback.kind === 'updated') {
    await fetchJson(rollback.base + '/api/v1/user', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': basicAuth(rollback.uuid, rollback.token)
      },
      body: JSON.stringify({ config: rollback.previousConfig })
    }, 30000);
    return;
  }
  if (rollback.kind === 'created') {
    await fetchJson(rollback.base + '/api/v1/user', {
      method: 'DELETE',
      headers: { 'Authorization': basicAuth(rollback.uuid, rollback.password) }
    }, 30000);
  }
}

// Tamtaro template watch: the wizard uses it exactly as published, so a change to it can
// break installs. Checks that the template still has the options the wizard sets, that the
// resulting config keeps the expected order and that AIOStreams accepts it (formatting engine, no account).
function tamtaroContractProblems(template) {
  const problems = [];
  const inputs = template?.metadata?.inputs || [];
  const top = id => inputs.find(input => input?.id === id);
  const sub = (id, subId) => (top(id)?.subOptions || []).find(option => option?.id === subId);
  const values = option => (option?.options || []).map(item => item?.value);
  const need = (label, option, wanted) => {
    if (!option) { problems.push('Falta la opción «' + label + '» en la plantilla'); return; }
    for (const value of wanted || []) if (!values(option).includes(value)) problems.push('«' + label + '» ya no acepta «' + value + '»');
  };
  need('languages', top('languages'), ['English', 'Latino', 'Spanish', 'Original']);
  need('subtitles', top('subtitles'));
  need('includeAddon', top('includeAddon'));
  need('formatterChoice', top('formatterChoice'), Object.values(RESULT_FORMATS).map(format => format.tamtaro).filter(Boolean));
  need('sorting.1080PRemuxBoost', sub('sorting', '1080PRemuxBoost'), ['none']);
  need('sortingP2P.1080PRemuxBoost', sub('sortingP2P', '1080PRemuxBoost'), ['none']);
  need('LanguagePassthrough.language', sub('LanguagePassthrough', 'language'), ['Latino', 'Spanish', 'French', 'Portuguese (Brazil)']);
  need('coreFilterPriority', top('coreFilterPriority'), ['Merged']);
  need('deviceExclude', top('deviceExclude'), ['4k']);
  return problems;
}
async function handleTemplateHealth() {
  const problems = [];
  let version = '';
  try {
    const document = await fetchJson(TAMTARO_URL);
    const template = document.find(x => x?.metadata?.id === 'tamtaro.complete');
    if (!template) throw new Error('No encontré el template Tamtaro Complete');
    version = template.metadata.version || '';
    problems.push(...tamtaroContractProblems(template));
    const cases = [
      ['con Debrid', { language: 'es-MX', anime: true, debrids: [{ service: 'torbox', key: 'x'.repeat(36) }] }],
      ['sin Debrid', { language: 'en', anime: true, debrids: [], resultFormat: 'tamtaro-default' }]
    ];
    for (const [label, options] of cases) {
      const built = await buildAioConfig({ subtitleLanguages: [], audioLanguages: [], ...options });
      const config = built.config;
      const keys = list => (list || []).map(item => item.key);
      const main = options.debrids.length ? keys(config.sortCriteria?.cached) : keys(config.sortCriteria?.global);
      if (keys(config.sortCriteria?.global)[0] !== 'cached') problems.push(label + ': el orden ya no empieza por «en caché»');
      if (!main.includes('resolution') || main.indexOf('resolution') > main.indexOf('quality') ||
          (main.includes('streamExpressionMatched') && main.indexOf('streamExpressionMatched') < main.indexOf('resolution'))) {
        problems.push(label + ': la resolución ya no va antes que la calidad en el orden');
      }
      if (!(config.presets || []).length) problems.push(label + ': la configuración quedó sin fuentes');
      const sample = { id: 'check', type: options.debrids.length ? 'debrid' : 'p2p', filename: 'Big.Buck.Bunny.2008.1080p.BluRay.x264.mkv', size: 1e9,
        addon: { name: 'Torrentio', manifestUrl: 'https://example.org/manifest.json', enabled: true, timeout: 5000, preset: { id: 'check', type: 'torrentio', options: {} } },
        torrent: { infoHash: 'a'.repeat(40), seeders: 10 },
        parsedFile: { title: 'Big Buck Bunny', year: '2008', resolution: '1080p', quality: 'BluRay', visualTags: [], audioTags: [], audioChannels: [], languages: ['English'], seasons: [], episodes: [] } };
      if (options.debrids.length) sample.service = { id: 'torbox', cached: true };
      try {
        const formatted = await fetchJson(AIO_BASE + '/api/v1/format', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stream: sample, context: { userData: config } }) }, 20000);
        if (!formatted?.data?.name) problems.push(label + ': AIOStreams no devolvió un resultado con formato');
      } catch (error) {
        problems.push(label + ': AIOStreams rechazó la configuración (' + String(error?.message || error).slice(0, 300) + ')');
      }
    }
  } catch (error) {
    problems.push('No se pudo armar la configuración: ' + String(error?.message || error).slice(0, 300));
  }
  return { ok: problems.length === 0, template: version, problems, checkedAt: new Date().toISOString() };
}

// Is the server down (no answer, timeout, 5xx, rate limit or a page instead of data), as opposed to
// rejecting this configuration? Only an outage justifies trying the backup server.
function isAioOutage(error) {
  const status = error?.httpStatus;
  return !status || status >= 500 || status === 429 || error.reason === 'non_json';
}

// Creates an AIOStreams on one server and checks that it answers. If the check fails, it is deleted.
async function createAioOn(base, config) {
  const password = randomSecret(24);
  const created = await fetchJson(base + '/api/v1/user', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ config, password })
  }, 30000);
  const uuid = created?.data?.uuid;
  const encrypted = created?.data?.encryptedPassword;
  if (!uuid || !encrypted) throw new Error('AIOStreams no devolvió UUID/token');
  const manifestUrl = base + '/stremio/' + uuid + '/' + encrypted + '/manifest.json';
  const rollback = { kind: 'created', base, uuid, password };
  try {
    const manifest = await fetchJson(manifestUrl, {}, 30000);
    return { manifestUrl, manifest, recovery: { uuid, password, manifestUrl }, rollback };
  } catch (error) {
    try { await rollbackAioChange(rollback); }
    catch (rollbackError) { logError('Falló rollback AIOStreams:', rollbackError.message); }
    throw error;
  }
}

// New AIOStreams: main server first; the backup one only if the main one is down.
async function createAio(config) {
  try {
    return { ...await createAioOn(AIO_BASE, config), backupServer: false };
  } catch (error) {
    if (!isAioOutage(error)) throw new Error(friendlyAioError(error));
    logError('AIOStreams principal sin respuesta; se usa el de respaldo:', error);
    try {
      return { ...await createAioOn(AIO_BACKUP_BASE, config), backupServer: true };
    } catch (backupError) {
      if (!isAioOutage(backupError)) throw new Error(friendlyAioError(backupError));
      logError('AIOStreams de respaldo sin respuesta:', backupError);
      throw new Error('Los servidores de AIOStreams no responden en este momento. Espera unos minutos y vuelve a intentar.');
    }
  }
}

async function createOrUpdateAio(options, currentAddons) {
  const built = await buildAioConfig(options);
  const installed = findAioAddon(currentAddons);
  const parsed = installed && parseAioManifest(installed.transportUrl);
  const existing = options.aioInstallMode === 'update' && parsed &&
    (options.instanceMode === 'keep' || isOwnAioBase(parsed.base))
    ? { addon: installed, parsed } : null;
  if (installed && options.aioInstallMode === 'update' && options.instanceMode === 'keep' && !parsed) {
    throw new Error('No se puede conservar AIOStreams: su instancia no permite una actualización verificada. Elige instalar uno nuevo.');
  }

  let manifestUrl;
  let rollback = null;

  try {
    if (existing) {
      const { uuid, token, url, base } = existing.parsed;
      const adminPassword = options.aioPassword || token;
      const previous = await fetchJson(base + '/api/v1/user?raw=true', {
        headers: { 'Authorization': basicAuth(uuid, adminPassword) }
      }, 30000);
      const previousConfig = previous?.data?.userData;
      if (!previousConfig) throw new Error('No pude respaldar la configuración AIOStreams actual');

      rollback = { kind: 'updated', base, uuid, token: adminPassword, previousConfig };
      await fetchJson(base + '/api/v1/user', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': basicAuth(uuid, adminPassword)
        },
        body: JSON.stringify({ config: built.config })
      }, 30000);
      manifestUrl = url;
    } else {
      const created = await createAio(built.config);
      return {
        addon: { transportUrl: created.manifestUrl, transportName: 'http', manifest: created.manifest },
        recovery: created.recovery,
        rollback: created.rollback,
        mode: installed ? 'migrated' : 'created',
        backupServer: created.backupServer,
        templateVersion: built.templateVersion
      };
    }

    const manifest = await fetchJson(manifestUrl, {}, 30000);
    return {
      addon: { transportUrl: manifestUrl, transportName: 'http', manifest },
      recovery: null,
      rollback,
      mode: 'updated',
      backupServer: false,
      templateVersion: built.templateVersion
    };
  } catch (error) {
    if (rollback) {
      try { await rollbackAioChange(rollback); }
      catch (rollbackError) { logError('Falló rollback AIOStreams:', rollbackError.message); }
    }
    throw error;
  }
}

export {
  applyMaxSize, basicAuth, buildAioConfig, createOrUpdateAio, handleTemplateHealth, tamtaroContractProblems, friendlyAioError, languageProfile, parseAioManifest,
  rollbackAioChange
};
