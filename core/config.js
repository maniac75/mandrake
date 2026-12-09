// Constantes del wizard, clave de respaldos y registro de errores. No depende de ningún otro módulo.

const BACKUP_RETENTION_DAYS = 30;

let BACKUP_KEY = null;          // Buffer de 32 bytes, lo entrega configure()

let RESOLVE_HOST = null;        // opcional (Node): resuelve DNS para bloquear IP privadas

// Registro sin URLs completas: pueden llevar claves Debrid o tokens.
function logError(...parts) {
  console.error(...parts.map(p => String(p?.message || p).replace(/https?:\/\/([^\/\s'"]+)[^\s'"]*/g, 'https://$1/…')));
}

function configure(options) {
  if (options.backupKey) {
    const key = Buffer.isBuffer(options.backupKey) ? options.backupKey : Buffer.from(String(options.backupKey), 'base64');
    if (key.length !== 32) throw new Error('BACKUP_KEY debe tener 32 bytes (base64)');
    BACKUP_KEY = key;
  }
  if (options.resolveHost) RESOLVE_HOST = options.resolveHost;
}

// AIOStreams nuevos se crean en la versión estable de Midnight. Los creados antes en la nightly
// (misma operadora y mismas funciones) se siguen actualizando donde están.
const AIO_BASE = 'https://aiostreamsfortheweebsstable.midnightignite.me';

const AIO_FAMILY = new Set([AIO_BASE, 'https://aiostreamsfortheweebs.midnightignite.me']);

const isOwnAioBase = base => AIO_FAMILY.has(String(base || '').replace(/\/+$/, ''));

const TAMTARO_URL = 'https://git.tamtaro.de/complete.json';

const PRESET_URL = 'https://raw.githubusercontent.com/DryKillLogic/stremio-account-bootstrapper/main/public/preset.json';

const AIOMETA_BASE = 'https://aiometadata.elfhosted.com';

const STREMIO_API = 'https://api.strem.io/api';

const WIZARD_VERSION = '0.51.10';

const NUVIO_API = 'https://api.nuvio.tv';

// Clave pública de aplicación de Nuvio; el usuario conserva sus credenciales.
const NUVIO_PUBLIC_KEY = 'sb_publishable_1Clq8rlTVACkdcZuqr6_AD__xUUC_EN';

// Idiomas del contenido. Coinciden con los del preset del Bootstrapper (complementos y traducciones).
const CONTENT_LANGUAGES = ['es-MX', 'es-ES', 'en', 'pt-BR', 'pt-PT', 'fr', 'it', 'de', 'nl'];

// Idiomas de audio y subtítulos que acepta AIOStreams (nombres exactos de su lista).
const AIO_AUDIO_LANGUAGES = new Set([
  'English', 'Japanese', 'Chinese', 'Russian', 'Arabic', 'Portuguese', 'Portuguese (Brazil)', 'Spanish', 'Latino',
  'French', 'German', 'Italian', 'Korean', 'Hindi', 'Bengali', 'Punjabi', 'Marathi', 'Gujarati', 'Tamil', 'Telugu',
  'Kannada', 'Malayalam', 'Thai', 'Vietnamese', 'Indonesian', 'Turkish', 'Hebrew', 'Persian', 'Ukrainian', 'Greek',
  'Lithuanian', 'Latvian', 'Estonian', 'Polish', 'Czech', 'Slovak', 'Hungarian', 'Romanian', 'Bulgarian', 'Serbian',
  'Croatian', 'Slovenian', 'Dutch', 'Danish', 'Finnish', 'Swedish', 'Norwegian', 'Malay'
]);

// Códigos de OpenSubtitles que usa la plantilla Tamtaro para cada idioma.
const SUBTITLE_CODES = {
  English: 'en', Spanish: 'es', Latino: 'ea', Portuguese: 'pt-pt', 'Portuguese (Brazil)': 'pt-br', French: 'fr',
  German: 'de', Italian: 'it', Dutch: 'nl', Japanese: 'ja', Korean: 'ko', Chinese: 'zh-cn', Russian: 'ru',
  Arabic: 'ar', Hindi: 'hi', Turkish: 'tr', Polish: 'pl', Swedish: 'sv', Norwegian: 'no', Danish: 'da',
  Finnish: 'fi', Greek: 'el', Hebrew: 'he', Czech: 'cs', Hungarian: 'hu', Romanian: 'ro', Ukrainian: 'uk',
  Vietnamese: 'vi', Thai: 'th', Indonesian: 'id', Malay: 'ms', Persian: 'fa', Bulgarian: 'bg', Croatian: 'hr',
  Serbian: 'sr', Slovak: 'sk', Slovenian: 'sl', Bengali: 'bn', Tamil: 'ta', Telugu: 'te', Malayalam: 'ml',
  Kannada: 'kn', Marathi: 'mr', Lithuanian: 'lt', Latvian: 'lv', Estonian: 'et'
};

// Watchly: recomendaciones según lo que ves (instancia pública de ElfHosted, código abierto).
const WATCHLY_BASE = 'https://watchly.elfhosted.com';

// PostersPlus: pósteres con notas y premios, instancia pública y gratuita de ElfHosted (sólo estilos predefinidos).
const POSTERSPLUS_BASE = 'https://postersplus.elfhosted.com';

const POSTERSPLUS_STYLES = new Set(['bar_sash', 'bar_notch', 'ratingbar_sash', 'ratingbar_notch', 'clean_sash',
  'clean_notch', 'tinted_mini_sash', 'tinted_mini_notch', 'mini_sash_oa', 'bar_notch_oa']);

const WATCHLY_LOCALES = {
  'es-MX': 'es-MX', 'es-ES': 'es-ES', en: 'en-US', 'pt-BR': 'pt-BR', 'pt-PT': 'pt-PT',
  fr: 'fr-FR', it: 'it-IT', de: 'de-DE', nl: 'nl-NL'
};

const CLASSIC_DEBRIDS = new Set(['torbox', 'realdebrid', 'premiumize', 'alldebrid', 'debridlink', 'easydebrid']);

const MANAGED_IDS = new Set([
  'com.linvo.cinemeta',
  'org.streailer.trailer',
  'com.subsense.nepiraw',
  'community.opensubtitlesv3.pro',
  'community.anime.kitsu',
  'community.argentinatv'
]);

// ---- Colecciones de inicio de Nuvio (filas y carpetas de la pantalla principal) ----
const BOOTSTRAPPER_LOCALE_URL = 'https://raw.githubusercontent.com/DryKillLogic/stremio-account-bootstrapper/main/src/locales/';

const REMOVE = Symbol('remove');

const AIO_HOSTS = new Set([
  'aiostreams.fortheweak.cloud', 'aiostreams-nightly.fortheweak.cloud',
  'aiostreamsfortheweebsstable.midnightignite.me', 'aiostreamsfortheweebs.midnightignite.me',
  'aiostreams.elfhosted.com', 'aiostreams.viren070.me',
  'aiostreams.stremio.ru', 'aiostreams-nightly.stremio.ru',
  'aio.atbphosting.com', 'aiostreams.12312023.xyz'
]);

// Grupos de catálogos de AIOMetadata (preset del Bootstrapper) para elegirlos antes de instalar.
const CATALOG_GROUPS = ['trending', 'top10', 'streaming', 'genres', 'decades', 'studios', 'countries', 'themes', 'anime'];

const STUDIO_CATALOGS = /20th_century|a24|blumhouse|dreamworks|illumination|lionsgate|lucas_films|mgm|paramount|pixar|sony_pictures|universal_pictures|walt_disney|warner_bros/;

const COUNTRY_CATALOGS = /(argentina|brazil|china|france|germany|india|italy|japan|mexico|south_korea|spain|united_kingdom|united_states)(_movies|_shows)?$/;

// SubSync: corrige subtítulos desfasados por la velocidad del video (23,976 / 25 fps). Sin cuentas ni claves.
const SUBSYNC_BASE = 'https://aa70b04b669d-subsync.baby-beamup.club';

const SUBSYNC_CODES = { English: 'eng', Spanish: 'spa', Latino: 'spa', Portuguese: 'por', 'Portuguese (Brazil)': 'pob',
  French: 'fre', German: 'ger', Italian: 'ita', Dutch: 'dut', Russian: 'rus', Polish: 'pol', Romanian: 'rum', Greek: 'gre',
  Turkish: 'tur', Arabic: 'ara', Serbian: 'srp', Croatian: 'hrv', Japanese: 'jpn', Korean: 'kor', Chinese: 'chi',
  Swedish: 'swe', Norwegian: 'nor', Danish: 'dan', Finnish: 'fin', Hebrew: 'heb', Czech: 'cze', Hungarian: 'hun',
  Ukrainian: 'ukr', Bulgarian: 'bul', Vietnamese: 'vie', Thai: 'tha', Indonesian: 'ind', Slovenian: 'slv', Slovak: 'slo' };

// SubSense: agregador de subtítulos. Se arma con los idiomas elegidos (más inglés de respaldo) y, si el
// usuario las da, sus claves gratuitas de SubDL y SubSource, que SubSense cifra en su propio servidor.
const SUBSENSE_BASE = 'https://subsense.nepiraw.com';

const SUBSENSE_CODES = { English: 'en', Spanish: 'es', Latino: 'es', Portuguese: 'pt', 'Portuguese (Brazil)': 'pt',
  French: 'fr', German: 'de', Italian: 'it', Dutch: 'nl', Japanese: 'ja', Korean: 'ko', Chinese: 'zh', Russian: 'ru',
  Arabic: 'ar', Turkish: 'tr', Polish: 'pl', Swedish: 'sv', Norwegian: 'no', Danish: 'da', Finnish: 'fi', Greek: 'el',
  Hebrew: 'he', Czech: 'cs', Hungarian: 'hu', Romanian: 'ro', Ukrainian: 'uk', Vietnamese: 'vi', Thai: 'th',
  Indonesian: 'id', Bulgarian: 'bg', Croatian: 'hr', Serbian: 'sr' };

// SubMaker (instancia pública de ElfHosted): busca subtítulos en varias fuentes y, con una clave de Gemini,
// ofrece «Traducir a …» con IA cuando no existen en el idioma elegido. Español latino = «spn».
const SUBMAKER_BASE = 'https://submaker.elfhosted.com';

const SUBMAKER_CODES = { English: 'eng', Spanish: 'spa', Latino: 'spn', Portuguese: 'por', 'Portuguese (Brazil)': 'pob',
  French: 'fre', German: 'ger', Italian: 'ita', Dutch: 'dut', Japanese: 'jpn', Korean: 'kor', Chinese: 'chi',
  Russian: 'rus', Arabic: 'ara', Turkish: 'tur', Polish: 'pol' };

const FREE_STANDALONE_ADDONS = new Set(['torrentsdb', 'cometa', 'animes']);

// Restablece la cuenta a los complementos oficiales (igual que el preset «factory» del Bootstrapper).
// Exige el respaldo preparado de la colección actual; si algo falla, vuelve a la colección anterior.
const FACTORY_KEYS = ['cinemeta-unmodified', 'stremiochannels', 'watchhub', 'publicdomains', 'opensubtitlesv3', 'localfiles'];

// ---- Revisar mi configuración: detecta complementos caídos o retirados en la cuenta del usuario ----
const RETIRED_ADDONS = [
  { match: id => id === 'com.stremio.thepiratebay.plus', name: 'ThePirateBay+', reason: 'retired' },
  { match: (id, host) => id === 'com.stremify' || host === 'stremify.hayd.uk', name: 'Stremify', reason: 'retired' },
  { match: (id, host) => host === 'enspanish.vercel.app', name: 'PeLis', reason: 'retired' },
  { match: id => id === 'community.argentinatv', name: 'Argentina TV', reason: 'retired' }
];

const AIO_PREF_KEYS = ['language', 'audioLanguages', 'subtitleLanguages', 'startPreset', 'resultFormat', 'anime', 'no4k', 'cachedOnly'];

// Formatos de la lista de resultados. «builtin» es un formato propio de AIOStreams; «tamtaro», uno de los
// que arma la plantilla Tamtaro (opción formatterChoice).
const RESULT_FORMATS = {
  lightgdrive: { builtin: 'lightgdrive' },
  minimalisticgdrive: { builtin: 'minimalisticgdrive' },
  'tamtaro-default': { tamtaro: 'Tamtaro (Default)' },
  'tamtaro-minimalist': { tamtaro: 'Tamtaro (Minimalist)' },
  'tamtaro-appletv': { tamtaro: 'Tamtaro (AppleTV)' },
  'tamtaro-nuvio': { tamtaro: 'Tamtaro (Nuvio P2P Instant)' }
};

// Probar la configuración: pide a AIOStreams y a un complemento de subtítulos de la cuenta una película
// conocida y cuenta lo que devuelven. No cambia nada y no devuelve enlaces ni nombres de archivos.
const TEST_TITLE = { id: 'tt0111161', name: 'The Shawshank Redemption' };

const ADDON_HEALTH_STATIC = [
  { key: 'aiostreams', name: 'AIOStreams (instance)', url: AIO_BASE + '/api/v1/status', expect: d => d?.success === true },
  { key: 'aiometadata', name: 'AIOMetadata', url: AIOMETA_BASE + '/api/config', expect: d => !!d && typeof d === 'object' },
  { key: 'tamtaro', name: 'Tamtaro template', url: TAMTARO_URL, expect: d => Array.isArray(d) && d.some(x => x?.metadata?.id === 'tamtaro.complete') },
  { key: 'watchly', name: 'Watchly', url: WATCHLY_BASE + '/health', expect: d => d?.status === 'healthy' },
  { key: 'postersplus', name: 'PostersPlus', url: POSTERSPLUS_BASE + '/server-caps', expect: d => Array.isArray(d?.presets) && d.presets.length > 0 },
  { key: 'subsync', name: 'SubSync', url: SUBSYNC_BASE + '/manifest.json', expect: d => d?.id === 'community.subsync' },
  { key: 'submaker', name: 'SubMaker', url: SUBMAKER_BASE + '/manifest.json', expect: d => d?.id === 'com.stremio.submaker' },
  { key: 'subtitlesync', name: 'Subtitle Sync', url: 'https://subtitlesync.stream/manifest.json', expect: d => d?.id === 'org.subtitlesync.reference' },
  { key: 'peerflix', name: 'Peerflix', url: 'https://addon.peerflix.mov/manifest.json' },
  { key: 'cometa', name: 'Cometa', url: 'https://cometa.stremx.net/manifest.json' },
  { key: 'latinobrid', name: 'Latinobrid', url: 'https://latinobrid.stremx.net/manifest.json' },
  { key: 'animes', name: 'AnimES', url: 'https://pigamer37.alwaysdata.net/onAirCatalogs=animeav1/manifest.json' },
  { key: 'linkanol', name: 'Linkañol', url: 'https://8bcec99c5d97-spanish-links-addon.baby-beamup.club/manifest.json' }
];

const ADDON_HEALTH_PRESET = [
  ['cinemeta', 'Cinemeta'], ['streailer', 'Streailer'], ['subsense', 'SubSense'],
  ['opensubtitlespro', 'OpenSubtitles PRO'], ['jackettio', 'Jackettio'], ['torrentsdb', 'TorrentsDB']
];

export {
  ADDON_HEALTH_PRESET, ADDON_HEALTH_STATIC, AIOMETA_BASE, AIO_AUDIO_LANGUAGES, AIO_BASE, AIO_HOSTS,
  AIO_PREF_KEYS, BACKUP_KEY, BACKUP_RETENTION_DAYS, BOOTSTRAPPER_LOCALE_URL, CATALOG_GROUPS, CLASSIC_DEBRIDS,
  CONTENT_LANGUAGES, COUNTRY_CATALOGS, FACTORY_KEYS, FREE_STANDALONE_ADDONS, MANAGED_IDS, NUVIO_API,
  NUVIO_PUBLIC_KEY, POSTERSPLUS_BASE, POSTERSPLUS_STYLES, PRESET_URL, REMOVE, RESULT_FORMATS, RESOLVE_HOST, RETIRED_ADDONS,
  STREMIO_API, STUDIO_CATALOGS, SUBMAKER_BASE, SUBMAKER_CODES, SUBSENSE_BASE, SUBSENSE_CODES, SUBSYNC_BASE,
  SUBSYNC_CODES, SUBTITLE_CODES, TAMTARO_URL, TEST_TITLE, WATCHLY_BASE, WATCHLY_LOCALES, WIZARD_VERSION,
  configure, isOwnAioBase, logError
};
