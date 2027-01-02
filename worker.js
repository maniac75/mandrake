// Cloudflare Worker: serves the wizard API. Files in public/ are served by Workers Static Assets.
import core from './core.js';
import { InstallCounter, INSTALLS_KEY } from './core/install-counter.js';

// The Durable Object class must be exported by the Worker's main module.
export { InstallCounter };

const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8'
};

const MAX_BODY = 3_000_000;
// Key validation has its own rate limit (2026-12-02): restoring saved keys checks
// 10 or more at once, and under the login limit (10/min) the last ones failed.
const LOGIN_PATHS = new Set(['/api/connect', '/api/check-setup']);
const KEY_PATHS = new Set(['/api/validate-key']);
let configured = false;

function reply(status, body, extra) {
  return new Response(JSON.stringify(body), { status, headers: { ...SECURITY_HEADERS, ...(extra || {}) } });
}

async function allowed(limiter, key) {
  if (!limiter) return true;
  try { return (await limiter.limit({ key })).success; } catch { return true; }
}

// Moves: (2026-11-28) the wizard became Mandrake at wizard.mandrake-setup.workers.dev; (2026-12-08)
// it moved to its own domain, NEW_ORIGIN. The old addresses redirect everything but keep their API.
// Only the oldest one, with ?legacy=1, shows the full page until Dec 28 so backups created before
// Nov 28 can be opened (they are encrypted with the old account's key).
const OLD_HOST = 'wizard.stremio-nuvio.workers.dev';
const MOVED_HOSTS = new Set([OLD_HOST, 'wizard.mandrake-setup.workers.dev']);
const NEW_ORIGIN = 'https://mandrake.maniac75.com';
const LEGACY_UNTIL = Date.parse('2026-12-29T03:00:00Z');

function redirectPage(target) {
  const nonce = crypto.randomUUID().replace(/-/g, '');
  const safe = JSON.stringify(target).replace(/</g, '\\u003c');
  // The chosen language lives in the old address's browser storage: pass it to the new one in the URL.
  const html = '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="robots" content="noindex">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Mandrake</title>' +
    '<noscript><meta http-equiv="refresh" content="0;url=' + target.replace(/"/g, '&quot;') + '"></noscript></head>' +
    '<body style="font-family:system-ui,sans-serif;padding:24px">Redirigiendo a <a href="' + target.replace(/"/g, '&quot;') + '">Mandrake</a>…' +
    '<script nonce="' + nonce + '">(function(){var t=' + safe + ',u;try{u=new URL(t);var la=localStorage.getItem("stremio-wizard-ui-language");' +
    'u.searchParams.set("mig","1");if(la)u.searchParams.set("la",la);t=u.toString()+location.hash;}catch(e){t+=location.hash;}location.replace(t);})();</script></body></html>';
  return new Response(html, { status: 200, headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; script-src 'nonce-" + nonce + "'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
  } });
}

function legacyRedirect(request, url) {
  if (!MOVED_HOSTS.has(url.hostname) || url.pathname.startsWith('/api/')) return null;
  const cookie = request.headers.get('Cookie') || '';
  const wantsLegacy = url.searchParams.get('legacy') === '1' || /(?:^|;\s*)mandrake_legacy=1/.test(cookie);
  if (url.hostname === OLD_HOST && wantsLegacy && Date.now() < LEGACY_UNTIL) return 'legacy';
  const target = NEW_ORIGIN + url.pathname + url.search;
  const accept = request.headers.get('Accept') || '';
  const isPage = request.method === 'GET' && accept.includes('text/html');
  return isPage ? redirectPage(target) : Response.redirect(target, 301);
}

// maniac75.com (the domain root) is the author's home page: static files in public/_site/.
const SITE_HOST = 'maniac75.com';
const SITE_PREFIX = '/_site';
// Short links on the site's own domain (2026-12-30). Temporary redirects, so a target can change later.
const SHORT_LINKS = {
  '/meds': 'https://chromewebstore.google.com/detail/homopnnhffhpnhomaecgaodhkodjndof',
};

// Static Assets answers a file whole. Safari plays a video only from a server that gives it in parts.
async function inParts(request, res) {
  const headers = new Headers(res.headers);
  headers.set('Accept-Ranges', 'bytes');
  const m = request.method === 'GET' && /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
  if (!m || (!m[1] && !m[2]) || (m[1] && m[2] && Number(m[2]) < Number(m[1]))) return new Response(res.body, { status: 200, headers });
  const all = await res.arrayBuffer();
  const size = all.byteLength;
  const from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const to = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (from >= size) {
    headers.set('Content-Range', `bytes */${size}`);
    headers.delete('Content-Length');
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', `bytes ${from}-${to}/${size}`);
  headers.set('Content-Length', String(to - from + 1));
  return new Response(all.slice(from, to + 1), { status: 206, headers });
}

async function serveSite(request, env, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  // English became the main page (2026-12-08): the old /en/ address redirects to the root.
  if (url.pathname === '/en' || url.pathname === '/en/') return Response.redirect(url.origin + '/', 301);
  const short = SHORT_LINKS[url.pathname.replace(/\/$/, '')];
  if (short) return Response.redirect(short, 302);
  const target = new URL(url);
  target.pathname = SITE_PREFIX + url.pathname;
  let res = await env.ASSETS.fetch(new Request(target, request));
  if (res.status === 200 && url.pathname.endsWith('.mp4')) return inParts(request, res);
  if (res.status === 404) {
    const miss = new URL(url); miss.pathname = SITE_PREFIX + '/404.html'; miss.search = '';
    const page = await env.ASSETS.fetch(new Request(miss, { headers: request.headers }));
    if (page.ok) res = new Response(page.body, { status: 404, headers: page.headers });
  }
  // Static Assets redirects (e.g. /en → /en/) carry the internal prefix: strip it.
  const location = res.headers.get('Location');
  if (location && location.startsWith(SITE_PREFIX)) {
    const out = new Response(res.body, res);
    out.headers.set('Location', location.slice(SITE_PREFIX.length) || '/');
    return out;
  }
  return res;
}

// Public counter of successful installs (2026-12-09). Just a number in KV (STATS), no one's data.
// Starts at 139 (maniac75's decision): installs made before this counter existed (when it was self-hosted
// and at the previous address), which were not recorded exactly.
const INSTALLS_BASE = 139;
async function readInstalls(env) {
  if (!env.STATS) return null;
  return INSTALLS_BASE + (Number(await env.STATS.get(INSTALLS_KEY)) || 0);
}
// Public stats panel (2026-12-19): installs per day, by app and by country. Reads the daily records
// the InstallCounter keeps (installs-day:) plus the days saved before it existed (installs-past:).
// Only counts and 2-letter country codes; failed installs are not shown. Cached for 5 minutes.
let STATS_DETAIL_CACHE = null;
async function readStatsDetail(env) {
  if (STATS_DETAIL_CACHE && Date.now() - STATS_DETAIL_CACHE.at < 5 * 60 * 1000) return STATS_DETAIL_CACHE.value;
  const names = [];
  let cursor;
  do {
    const page = await env.STATS.list({ prefix: 'installs-', cursor });
    names.push(...page.keys.map(k => k.name));
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  const records = await Promise.all(names.map(async name => [name, await env.STATS.get(name, 'json').catch(() => null)]));
  const days = new Map();
  const countries = {};
  let stremio = 0, nuvio = 0;
  for (const [name, rec] of records) {
    const day = name.slice(name.indexOf(':') + 1);
    if (!rec || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const ok = Number(rec.ok) || 0;
    days.set(day, (days.get(day) || 0) + ok);
    stremio += Number(rec.stremio) || 0;
    nuvio += Number(rec.nuvio) || 0;
    for (const [cc, n] of Object.entries(rec.countries || {})) {
      if (/^[A-Z]{2}$/.test(cc)) countries[cc] = (countries[cc] || 0) + (Number(n) || 0);
    }
  }
  const value = {
    installs: await readInstalls(env),
    days: [...days].sort((a, b) => a[0].localeCompare(b[0])).map(([day, installs]) => ({ day, installs })),
    apps: { stremio, nuvio },
    countries: Object.entries(countries).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  };
  STATS_DETAIL_CACHE = { at: Date.now(), value };
  return value;
}

// Each install is added by the InstallCounter Durable Object (one at a time, nothing lost),
// which mirrors the total to KV for readInstalls.
// It also keeps the permanent daily record (platform, 2-letter country, failed installs, add-ons, outgoing links).
async function countInstall(env, info) {
  if (!env.INSTALL_COUNTER) return;
  try {
    const stub = env.INSTALL_COUNTER.get(env.INSTALL_COUNTER.idFromName('installs'));
    const res = await stub.fetch('https://counter/add', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(info) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
  } catch (error) { console.error('No se pudo sumar la instalación:', String(error?.message || error)); }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Public addresses only over https (local use has no certificate). 308 keeps the method of anything that is not a page.
    if (url.protocol === 'http:' && (url.hostname === SITE_HOST || url.hostname === new URL(NEW_ORIGIN).hostname || MOVED_HOSTS.has(url.hostname))) {
      url.protocol = 'https:';
      return Response.redirect(url.href, request.method === 'GET' || request.method === 'HEAD' ? 301 : 308);
    }
    if (url.hostname === SITE_HOST) return serveSite(request, env, url);
    if (url.pathname === SITE_PREFIX || url.pathname.startsWith(SITE_PREFIX + '/')) return reply(404, { error: 'No encontrado' });
    const moved = legacyRedirect(request, url);
    if (moved === 'legacy') {
      const res = await env.ASSETS.fetch(request);
      if (url.searchParams.get('legacy') !== '1') return res;
      const out = new Response(res.body, res);
      out.headers.append('Set-Cookie', 'mandrake_legacy=1; Max-Age=86400; Path=/; Secure; HttpOnly; SameSite=Lax');
      return out;
    }
    if (moved) return moved;
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (request.method === 'GET' && url.pathname === '/api/stats') {
      const installs = await readInstalls(env).catch(() => null);
      return reply(200, { installs }, { 'Cache-Control': 'public, max-age=60' });
    }

    if (request.method === 'GET' && url.pathname === '/api/stats/detail') {
      if (!env.STATS) return reply(404, { error: 'No encontrado' });
      const detail = await readStatsDetail(env).catch(() => null);
      return detail ? reply(200, detail, { 'Cache-Control': 'public, max-age=300' }) : reply(503, { error: 'Sin datos por ahora' });
    }

    if (!configured) {
      if (!env.BACKUP_KEY) return reply(500, { error: 'Falta configurar BACKUP_KEY en el servidor' });
      core.configure({ backupKey: env.BACKUP_KEY, hdhubSalt: env.HDHUB_SALT || '' });
      configured = true;
    }

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (!(await allowed(env.API_LIMITER, ip)) ||
        (LOGIN_PATHS.has(url.pathname) && !(await allowed(env.LOGIN_LIMITER, ip))) ||
        (KEY_PATHS.has(url.pathname) && !(await allowed(env.KEY_LIMITER || env.LOGIN_LIMITER, ip)))) {
      return reply(429, { error: 'Demasiadas solicitudes. Espera un minuto e inténtalo de nuevo.' }, { 'Retry-After': '60' });
    }

    let body = null;
    if (request.method === 'POST') {
      const length = Number(request.headers.get('Content-Length') || 0);
      if (length > MAX_BODY) return reply(413, { error: 'Solicitud demasiado grande' });
      const text = await request.text();
      if (text.length > MAX_BODY) return reply(413, { error: 'Solicitud demasiado grande' });
      try { body = text ? JSON.parse(text) : {}; } catch { return reply(400, { error: 'JSON inválido' }); }
    }

    // Only the country code (2 letters) for anonymous stats; no city or IP.
    const result = await core.handleApi(request.method, url.pathname, body, { country: request.cf?.country, store: env.STATS });
    if (request.method === 'POST' && url.pathname === '/api/configure' && result) {
      const platform = body?.platform === 'nuvio' ? 'nuvio' : 'stremio';  // same default as normalizeOptions
      ctx.waitUntil(countInstall(env, { ok: result.status === 200, platform, country: request.cf?.country || null, addons: result.body?.countedAddons || [] }));
    }
    // Add-ons that only went in with the retry: the install itself was already counted.
    if (request.method === 'POST' && url.pathname === '/api/retry-skipped' && result?.body?.countedAddons?.length) {
      ctx.waitUntil(countInstall(env, { install: false, addons: result.body.countedAddons }));
    }
    if (request.method === 'POST' && url.pathname === '/api/view' && body?.screen === 'subtitlesync') {
      ctx.waitUntil(countInstall(env, { install: false, link: 'subtitlesync' }));
    }
    return result ? reply(result.status, result.body) : reply(404, { error: 'No encontrado' });
  },

  // Addon watchdog, every 5 minutes (cron trigger in wrangler.jsonc). Posts to Discord only when an addon goes
  // down or comes back; needs the DISCORD_WEBHOOK secret for that, and keeps its state in STATS.
  async scheduled(event, env, ctx) {
    if (!env.STATS) return;
    ctx.waitUntil(core.watchdog(env).then(
      r => r.skipped || console.log(JSON.stringify({ event: 'watchdog', down: r.down, wentDown: r.wentDown, announced: r.announced, cameBack: r.cameBack, posted: !!env.DISCORD_WEBHOOK })),
      e => console.error('watchdog:', String(e?.message || e))));
  }
};
