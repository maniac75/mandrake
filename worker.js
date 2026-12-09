// Cloudflare Worker: sirve la API del wizard. Los archivos de public/ los entrega Workers Static Assets.
import core from './core.js';

const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8'
};

const MAX_BODY = 3_000_000;
// La validación de claves tiene su propio límite (02-dic-2026): al recuperar las claves guardadas se revisan
// 10 o más de una vez, y con el límite de inicio de sesión (10/min) las últimas fallaban.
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

// Mudanzas: (28-nov-2026) el wizard pasó a ser Mandrake en wizard.mandrake-setup.workers.dev; (08-dic-2026)
// pasó a su dominio propio, NEW_ORIGIN. Las direcciones anteriores redirigen todo, pero conservan su API.
// Solo la más antigua, con ?legacy=1, muestra la página completa hasta el 28-dic para abrir los respaldos
// creados antes del 28-nov (están cifrados con la clave de la cuenta antigua).
const OLD_HOST = 'wizard.stremio-nuvio.workers.dev';
const MOVED_HOSTS = new Set([OLD_HOST, 'wizard.mandrake-setup.workers.dev']);
const NEW_ORIGIN = 'https://mandrake.maniac75.com';
const LEGACY_UNTIL = Date.parse('2026-12-29T03:00:00Z');

function redirectPage(target) {
  const nonce = crypto.randomUUID().replace(/-/g, '');
  const safe = JSON.stringify(target).replace(/</g, '\\u003c');
  // El idioma elegido vive en el navegador de la dirección antigua: se pasa a la nueva en la URL.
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

// maniac75.com (la raíz del dominio) es la página de inicio del autor: archivos estáticos en public/_site/.
const SITE_HOST = 'maniac75.com';
const SITE_PREFIX = '/_site';

async function serveSite(request, env, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  // El inglés pasó a ser la página principal (08-dic-2026): la dirección /en/ anterior lleva a la raíz.
  if (url.pathname === '/en' || url.pathname === '/en/') return Response.redirect(url.origin + '/', 301);
  const target = new URL(url);
  target.pathname = SITE_PREFIX + url.pathname;
  let res = await env.ASSETS.fetch(new Request(target, request));
  if (res.status === 404) {
    const miss = new URL(url); miss.pathname = SITE_PREFIX + '/404.html'; miss.search = '';
    const page = await env.ASSETS.fetch(new Request(miss, { headers: request.headers }));
    if (page.ok) res = new Response(page.body, { status: 404, headers: page.headers });
  }
  // Las redirecciones de Static Assets (p. ej. /en → /en/) traen el prefijo interno: se quita.
  const location = res.headers.get('Location');
  if (location && location.startsWith(SITE_PREFIX)) {
    const out = new Response(res.body, res);
    out.headers.set('Location', location.slice(SITE_PREFIX.length) || '/');
    return out;
  }
  return res;
}

// Contador público de instalaciones exitosas (09-dic-2026). Sólo un número en KV (STATS), sin datos de nadie.
// Parte de 100: las instalaciones de antes de este contador (cuando el wizard se alojaba en el PC de maniac75
// y en la dirección anterior), que no quedaron registradas con exactitud.
const INSTALLS_BASE = 100;
const INSTALLS_KEY = 'installs';
async function readInstalls(env) {
  if (!env.STATS) return null;
  return INSTALLS_BASE + (Number(await env.STATS.get(INSTALLS_KEY)) || 0);
}
async function countInstall(env) {
  if (!env.STATS) return;
  try { await env.STATS.put(INSTALLS_KEY, String((Number(await env.STATS.get(INSTALLS_KEY)) || 0) + 1)); }
  catch (error) { console.error('No se pudo sumar la instalación:', String(error?.message || error)); }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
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
      return reply(200, { installs }, { 'Cache-Control': 'public, max-age=300' });
    }

    if (!configured) {
      if (!env.BACKUP_KEY) return reply(500, { error: 'Falta configurar BACKUP_KEY en el servidor' });
      core.configure({ backupKey: env.BACKUP_KEY });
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

    // Sólo el código de país (2 letras) para las estadísticas anónimas; nada de ciudad ni IP.
    const result = await core.handleApi(request.method, url.pathname, body, { country: request.cf?.country });
    if (request.method === 'POST' && url.pathname === '/api/configure' && result?.status === 200) ctx.waitUntil(countInstall(env));
    return result ? reply(result.status, result.body) : reply(404, { error: 'No encontrado' });
  }
};
