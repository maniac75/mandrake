// Wizard constants, backup key and error logging. Depends on no other module.

const BACKUP_RETENTION_DAYS = 30;

let BACKUP_KEY = null;          // 32-byte Buffer, provided by configure()

let RESOLVE_HOST = null;        // optional (Node): resolves DNS to block private IPs

// Shared secret agreed with HdHub's author: it signs the install links this server creates, so his
// server accepts them without its own verification step. Only ever a server secret, never in the repo.
let HDHUB_SALT = '';

// Logging without full URLs: they may contain Debrid keys or tokens.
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
  if (typeof options.hdhubSalt === 'string') HDHUB_SALT = options.hdhubSalt.trim();
}

// New AIOStreams instances are created on Midnight's stable version. Existing ones are updated on
// their own server (see AIO_HOSTS and handleAioUpdate).
const AIO_BASE = 'https://aiostreamsfortheweebsstable.midnightignite.me';

// Used only when AIO_BASE is down while creating a new AIOStreams. Same program, other operator; it also
// allows Torrentio and trusts the Tamtaro template's synced lists. Accounts are not moved between the two.
const AIO_BACKUP_BASE = 'https://aiostreams.fortheweak.cloud';

const TAMTARO_URL = 'https://git.tamtaro.de/complete.json';

const PRESET_URL = 'https://raw.githubusercontent.com/DryKillLogic/stremio-account-bootstrapper/main/public/preset.json';

const AIOMETA_BASE = 'https://aiometadata.elfhosted.com';

const STREMIO_API = 'https://api.strem.io/api';

const WIZARD_VERSION = '2.2.2';

const NUVIO_API = 'https://api.nuvio.tv';

// Nuvio's public app key; the user keeps their own credentials.
const NUVIO_PUBLIC_KEY = 'sb_publishable_1Clq8rlTVACkdcZuqr6_AD__xUUC_EN';

// Content languages. They match the Bootstrapper preset's (addons and translations).
const CONTENT_LANGUAGES = ['es-MX', 'es-ES', 'en', 'pt-BR', 'pt-PT', 'fr', 'it', 'de', 'nl'];

// Audio and subtitle languages accepted by AIOStreams (exact names from its list).
const AIO_AUDIO_LANGUAGES = new Set([
  'English', 'Japanese', 'Chinese', 'Russian', 'Arabic', 'Portuguese', 'Portuguese (Brazil)', 'Spanish', 'Latino',
  'French', 'German', 'Italian', 'Korean', 'Hindi', 'Bengali', 'Punjabi', 'Marathi', 'Gujarati', 'Tamil', 'Telugu',
  'Kannada', 'Malayalam', 'Thai', 'Vietnamese', 'Indonesian', 'Turkish', 'Hebrew', 'Persian', 'Ukrainian', 'Greek',
  'Lithuanian', 'Latvian', 'Estonian', 'Polish', 'Czech', 'Slovak', 'Hungarian', 'Romanian', 'Bulgarian', 'Serbian',
  'Croatian', 'Slovenian', 'Dutch', 'Danish', 'Finnish', 'Swedish', 'Norwegian', 'Malay'
]);

// OpenSubtitles codes the Tamtaro template uses for each language.
const SUBTITLE_CODES = {
  English: 'en', Spanish: 'es', Latino: 'ea', Portuguese: 'pt-pt', 'Portuguese (Brazil)': 'pt-br', French: 'fr',
  German: 'de', Italian: 'it', Dutch: 'nl', Japanese: 'ja', Korean: 'ko', Chinese: 'zh-cn', Russian: 'ru',
  Arabic: 'ar', Hindi: 'hi', Turkish: 'tr', Polish: 'pl', Swedish: 'sv', Norwegian: 'no', Danish: 'da',
  Finnish: 'fi', Greek: 'el', Hebrew: 'he', Czech: 'cs', Hungarian: 'hu', Romanian: 'ro', Ukrainian: 'uk',
  Vietnamese: 'vi', Thai: 'th', Indonesian: 'id', Malay: 'ms', Persian: 'fa', Bulgarian: 'bg', Croatian: 'hr',
  Serbian: 'sr', Slovak: 'sk', Slovenian: 'sl', Bengali: 'bn', Tamil: 'ta', Telugu: 'te', Malayalam: 'ml',
  Kannada: 'kn', Marathi: 'mr', Lithuanian: 'lt', Latvian: 'lv', Estonian: 'et'
};

// Watchly: recommendations based on what you watch (public ElfHosted instance, open source).
const WATCHLY_BASE = 'https://watchly.elfhosted.com';

// PostersPlus: posters with ratings and awards, free public ElfHosted instance (preset styles only).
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

// ---- Nuvio home collections (rows and folders on the main screen) ----
const BOOTSTRAPPER_LOCALE_URL = 'https://raw.githubusercontent.com/DryKillLogic/stremio-account-bootstrapper/main/src/locales/';

const REMOVE = Symbol('remove');

const AIO_HOSTS = new Set([
  'aiostreams.fortheweak.cloud', 'aiostreams-nightly.fortheweak.cloud',
  'aiostreamsfortheweebsstable.midnightignite.me', 'aiostreamsfortheweebs.midnightignite.me',
  'aiostreams.elfhosted.com', 'aiostreams.viren070.me',
  'aiostreams.stremio.ru', 'aiostreams-nightly.stremio.ru',
  'aio.atbphosting.com', 'aiostreams.12312023.xyz'
]);

// AIOMetadata catalog groups (Bootstrapper preset) to choose before installing.
const CATALOG_GROUPS = ['trending', 'top10', 'streaming', 'genres', 'decades', 'studios', 'countries', 'themes', 'anime', 'community'];

// Optional home rows from public TMDB lists kept by the "Stremio & Nuvio ESP" community guide
// (https://stremio-and-nuvio-esp.gitbook.io/docs/addons-adicionales/catalogos-propios). Off by default:
// a third party maintains them, so they can change or disappear. AIOMetadata reads them as `tmdb.list.<id>`.
const COMMUNITY_LISTS = [
  { id: '8635033', type: 'movie', name: 'Stremio & Nuvio ESP · Películas' },
  { id: '8667886', type: 'series', name: 'Stremio & Nuvio ESP · Series' },
  { id: '8701359', type: 'all', name: 'Stremio & Nuvio ESP · Documentales' },
  { id: '8713827', type: 'movie', name: 'Stremio & Nuvio ESP · El Peliculote del día' }
];

const STUDIO_CATALOGS = /20th_century|a24|blumhouse|dreamworks|illumination|lionsgate|lucas_films|mgm|paramount|pixar|sony_pictures|universal_pictures|walt_disney|warner_bros/;

const COUNTRY_CATALOGS = /(argentina|brazil|china|france|germany|india|italy|japan|mexico|south_korea|spain|united_kingdom|united_states)(_movies|_shows)?$/;

// SubSync: fixes subtitles out of sync due to video frame rate (23.976 / 25 fps). No accounts or keys.
const SUBSYNC_BASE = 'https://aa70b04b669d-subsync.baby-beamup.club';

const SUBSYNC_CODES = { English: 'eng', Spanish: 'spa', Latino: 'spa', Portuguese: 'por', 'Portuguese (Brazil)': 'pob',
  French: 'fre', German: 'ger', Italian: 'ita', Dutch: 'dut', Russian: 'rus', Polish: 'pol', Romanian: 'rum', Greek: 'gre',
  Turkish: 'tur', Arabic: 'ara', Serbian: 'srp', Croatian: 'hrv', Japanese: 'jpn', Korean: 'kor', Chinese: 'chi',
  Swedish: 'swe', Norwegian: 'nor', Danish: 'dan', Finnish: 'fin', Hebrew: 'heb', Czech: 'cze', Hungarian: 'hun',
  Ukrainian: 'ukr', Bulgarian: 'bul', Vietnamese: 'vie', Thai: 'tha', Indonesian: 'ind', Slovenian: 'slv', Slovak: 'slo' };

// SubSense: subtitle aggregator. Built with the chosen languages (plus English as fallback) and, if the
// user provides them, their free SubDL and SubSource keys, which SubSense encrypts on its own server.
const SUBSENSE_BASE = 'https://subsense.nepiraw.com';

const SUBSENSE_CODES = { English: 'en', Spanish: 'es', Latino: 'es', Portuguese: 'pt', 'Portuguese (Brazil)': 'pt',
  French: 'fr', German: 'de', Italian: 'it', Dutch: 'nl', Japanese: 'ja', Korean: 'ko', Chinese: 'zh', Russian: 'ru',
  Arabic: 'ar', Turkish: 'tr', Polish: 'pl', Swedish: 'sv', Norwegian: 'no', Danish: 'da', Finnish: 'fi', Greek: 'el',
  Hebrew: 'he', Czech: 'cs', Hungarian: 'hu', Romanian: 'ro', Ukrainian: 'uk', Vietnamese: 'vi', Thai: 'th',
  Indonesian: 'id', Bulgarian: 'bg', Croatian: 'hr', Serbian: 'sr' };

// SubMaker (public ElfHosted instance): searches several subtitle sources and, with a Gemini key,
// offers AI "Translate to …" when none exist in the chosen language. Latin American Spanish = "spn".
const SUBMAKER_BASE = 'https://submaker.elfhosted.com';

const SUBMAKER_CODES = { English: 'eng', Spanish: 'spa', Latino: 'spn', Portuguese: 'por', 'Portuguese (Brazil)': 'pob',
  French: 'fre', German: 'ger', Italian: 'ita', Dutch: 'dut', Japanese: 'jpn', Korean: 'kor', Chinese: 'chi',
  Russian: 'rus', Arabic: 'ara', Turkish: 'tur', Polish: 'pol' };

const FREE_STANDALONE_ADDONS = new Set(['torrentsdb', 'cometa', 'animes', 'hdhub', 'fenixflix']);

// FenixFlix: direct web links dubbed or subtitled in Brazilian Portuguese. No account or key needed.
const FENIXFLIX_BASE = 'https://fenixflix.fenixhub.online';
const FENIXFLIX_ID = 'com.fenixflix';
// Its server refuses requests from Cloudflare (403, 2 Jan 2027) but answers people's devices, so the wizard
// installs this copy of its streams-only manifest and neither asks nor monitors that server.
const FENIXFLIX_MANIFEST = {
  id: FENIXFLIX_ID, version: '1.3.3', name: 'FenixFlix',
  description: 'Addon de filmes, séries, novelas, doramas e animes dublados e legendados em português (PT-BR), com conteúdos em qualidade HD e 4K',
  logo: 'https://files.catbox.moe/mtoh35.png', background: 'https://dl.strem.io/addon-background.jpg',
  resources: ['stream'], types: ['movie', 'series', 'anime'], catalogs: [],
  idPrefixes: ['tt', 'tmdb', 'dramabox', 'kitsu', 'mal', 'anilist', 'anidb', 'zeusanime2', 'zeusanimev2', 'zeusanime'],
  behaviorHints: { configurable: true, configurationRequired: false }
};
// A fresh copy of the saved manifest for an addon this server can't read; null for every other address.
function savedManifest(url) {
  return String(url || '').startsWith(FENIXFLIX_BASE + '/') ? JSON.parse(JSON.stringify(FENIXFLIX_MANIFEST)) : null;
}

// HdHub (TheVolecitor): direct web sources, no torrents. Installing it normally needs a captcha on its
// own page; its author lets this wizard install it with a signed token instead (1 Jan 2027).
const HDHUB_BASE = 'https://hdhub.thevolecitor.qzz.io';
const HDHUB_ID = 'com.stremio.HdHub';
// Its extra content sources, by the wizard's content language.
const HDHUB_CONTENT = { 'es-MX': 'latin', 'es-ES': 'latin', 'pt-BR': 'portuguese', 'pt-PT': 'portuguese',
  fr: 'french', it: 'italian', de: 'german' };

// Resets the account to the official addons (same as the Bootstrapper's "factory" preset).
// Requires the prepared backup of the current collection; if anything fails, reverts to the previous collection.
const FACTORY_KEYS = ['cinemeta-unmodified', 'stremiochannels', 'watchhub', 'publicdomains', 'opensubtitlesv3', 'localfiles'];

// ---- Review my setup: detects down or retired addons in the user's account ----
const RETIRED_ADDONS = [
  { match: id => id === 'com.stremio.thepiratebay.plus', name: 'ThePirateBay+', reason: 'retired' },
  { match: (id, host) => id === 'com.stremify' || host === 'stremify.hayd.uk', name: 'Stremify', reason: 'retired' },
  { match: (id, host) => host === 'enspanish.vercel.app', name: 'PeLis', reason: 'retired' },
  { match: id => id === 'community.argentinatv', name: 'Argentina TV', reason: 'retired' },
  // ElfHosted switches off its public Jackettio instance on 1 Jan 2027.
  { match: (id, host) => id === 'jackettio.elfhosted.com' || host === 'jackettio.elfhosted.com', name: 'Jackettio', reason: 'retired' }
];

const AIO_PREF_KEYS = ['language', 'audioLanguages', 'subtitleLanguages', 'startPreset', 'resultFormat', 'anime', 'no4k', 'cachedOnly', 'maxSizeGb'];
// File size caps offered (GB); 0 means no limit.
const MAX_SIZE_CHOICES = [2, 5, 10, 15, 20, 25, 30];

// Results list formats. "builtin" is one of AIOStreams' own formats; "tamtaro", one of those
// built by the Tamtaro template (formatterChoice option); "custom", a template of our own.
// lightgdrive-compact: AIOStreams' Light Google Drive with size and languages on one line
// (4 lines instead of 5), because some TV apps cut off the fifth line.
const LIGHTGDRIVE_COMPACT = {
  name: `{stream.proxied["🕵️ "||""]}{stream.private["🔑 "||""]}{stream.type::=p2p["[P2P] "||""]}{?[{service.shortName}?}{stream.library["☁️"||""]}{service.cached["⚡] "||"⏳] "]}{addon.name}{? {stream.resolution}?}{stream.seadexBest[" (Best)"||""]}{stream.seadex::and::stream.seadexBest::isfalse[" (SeaDex Alt.)"||""]}{stream.rseMatched::exists::and::stream.seadex::isfalse::and::stream.rseMatched::string::~T1::or::stream.rseMatched::string::~T2::or::stream.rseMatched::string::~T3::or::stream.rseMatched::string::~T4::or::stream.rseMatched::string::~T5::or::stream.rseMatched::string::~T6::or::stream.rseMatched::string::~T7::or::stream.rseMatched::string::~T8[" ({stream.rseMatched::first})"||""]}{stream.regexMatched::exists::and::stream.rseMatched::exists::isfalse::and::stream.seadex::isfalse[" ({stream.regexMatched})"||""]}`,
  description: `{?📁 {stream.title::title}?}{? ({stream.year})?}{? {stream.seasonEpisode::join(' • ')}?}
{?🎥 {stream.quality} ?}{?🎞️ {stream.encode} ?}{?🏷️ {stream.releaseGroup}?}{?📡 {stream.network} ?}{stream.editions::exists[" 🏆 {stream.editions::join(' • ')}"||""]}
{?📺 {stream.visualTags::join(' • ')} ?}{?🎧 {stream.audioTags::join(' • ')} ?}{?🔊 {stream.audioChannels::join(' • ')}?}
{stream.size::>0["📦 {stream.size::sbytes} "||""]}{stream.folderSize::>0["/ {stream.folderSize::sbytes} "||""]}{stream.duration::>0["⏱️ {stream.duration::time} "||""]}{?📅 {stream.age} ?}{?🔍 {stream.indexer} ?}{?🌐 {stream.languageEmojis::join(' / ')}?}{stream.subtitles::exists["📝 {stream.subtitleEmojis::join(' / ')}"||""]}
{?ℹ️ {stream.message}?}`
};
const RESULT_FORMATS = {
  lightgdrive: { builtin: 'lightgdrive' },
  'lightgdrive-compact': { custom: LIGHTGDRIVE_COMPACT },
  minimalisticgdrive: { builtin: 'minimalisticgdrive' },
  'tamtaro-default': { tamtaro: 'Tamtaro (Default)' },
  'tamtaro-minimalist': { tamtaro: 'Tamtaro (Minimalist)' },
  'tamtaro-appletv': { tamtaro: 'Tamtaro (AppleTV)' },
  'tamtaro-nuvio': { tamtaro: 'Tamtaro (Nuvio P2P Instant)' }
};

// Test the setup: asks AIOStreams and a subtitle addon on the account for a well-known
// film and counts what they return. Changes nothing and returns no links or file names.
const TEST_TITLE = { id: 'tt0111161', name: 'The Shawshank Redemption' };

const ADDON_HEALTH_STATIC = [
  { key: 'aiostreams', name: 'AIOStreams (instance)', url: AIO_BASE + '/api/v1/status', expect: d => d?.success === true, timeout: 20000 },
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
  { key: 'castellanobrid', name: 'Castellanobrid', url: 'https://castellanobrid.stremx.net/manifest.json' },
  // AnimES can take several seconds to answer the first request after being idle.
  { key: 'animes', name: 'AnimES', url: 'https://eb33844c60da-animeflv-stremio-addon.baby-beamup.club/onAirCatalogs=animeav1/manifest.json', timeout: 25000 },
  { key: 'linkanol', name: 'Linkañol', url: 'https://8bcec99c5d97-spanish-links-addon.baby-beamup.club/manifest.json' }
];

// Public directory asked for an addon's new address when ours fails (core/directory.js). `domain`: the
// addon's URL carries a Debrid key, so a new address only counts inside that domain. Linkañol is left out
// (its key would go to a shared hosting domain) and so is Peerflix (the address listed there doesn't answer).
const ADDON_DIRECTORY_API = 'https://stremio-addons.net/api/v0/addons/';
const ADDON_DIRECTORY = {
  animes: { uuid: 'a6a8d1d8-e564-42dc-bd55-0f027b8ca494', id: 'com.animeflv.stremio.addon' },
  latinobrid: { uuid: 'b79853eb-1cf9-49a7-b8c1-d027b966b4e1', id: 'community.latinobrid', domain: 'stremx.net' },
  castellanobrid: { uuid: '78d2c504-5bda-414e-a92e-d0f8e1a37dfc', id: 'community.castellanobrid', domain: 'stremx.net' }
};

const ADDON_HEALTH_PRESET = [
  ['cinemeta', 'Cinemeta'], ['streailer', 'Streailer'], ['subsense', 'SubSense'],
  ['opensubtitlespro', 'OpenSubtitles PRO'], ['torrentsdb', 'TorrentsDB']
];

export {
  savedManifest,
  ADDON_DIRECTORY, ADDON_DIRECTORY_API, ADDON_HEALTH_PRESET, ADDON_HEALTH_STATIC, AIOMETA_BASE, AIO_AUDIO_LANGUAGES, AIO_BACKUP_BASE, AIO_BASE, AIO_HOSTS,
  AIO_PREF_KEYS, MAX_SIZE_CHOICES, COMMUNITY_LISTS, BACKUP_KEY, BACKUP_RETENTION_DAYS, BOOTSTRAPPER_LOCALE_URL, CATALOG_GROUPS, CLASSIC_DEBRIDS,
  CONTENT_LANGUAGES, COUNTRY_CATALOGS, FACTORY_KEYS, FENIXFLIX_BASE, FENIXFLIX_ID, FREE_STANDALONE_ADDONS, HDHUB_BASE, HDHUB_CONTENT, HDHUB_ID, HDHUB_SALT,
  MANAGED_IDS, NUVIO_API,
  NUVIO_PUBLIC_KEY, POSTERSPLUS_BASE, POSTERSPLUS_STYLES, PRESET_URL, REMOVE, RESULT_FORMATS, RESOLVE_HOST, RETIRED_ADDONS,
  STREMIO_API, STUDIO_CATALOGS, SUBMAKER_BASE, SUBMAKER_CODES, SUBSENSE_BASE, SUBSENSE_CODES, SUBSYNC_BASE,
  SUBSYNC_CODES, SUBTITLE_CODES, TAMTARO_URL, TEST_TITLE, WATCHLY_BASE, WATCHLY_LOCALES, WIZARD_VERSION,
  configure, logError
};
