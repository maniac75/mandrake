// Install counter as a Durable Object (2026-12-13). A single instance handles one request at a time,
// so two installs finishing together can no longer overwrite each other (the old KV read + write could).
// The total is mirrored to KV (STATS) so the public /api/stats keeps reading it cheaply.
// Since 2026-12-19 it also keeps a permanent daily record (Chile date): installs by platform and
// country, plus failed installs. Only counts and 2-letter country codes, never anyone's data.
// Since 2027-01-02 each day also counts which add-ons were installed (fixed names) and how many people
// left for Subtitle Sync. These can arrive on their own (`install: false`), without adding an install.
// Each day is mirrored to KV as «installs-day:YYYY-MM-DD» so it can be read from outside the site.
export const INSTALLS_KEY = 'installs';
export const DAY_PREFIX = 'installs-day:';

export function chileDay(date = new Date()) {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

const isName = value => typeof value === 'string' && /^[a-z]{2,24}$/.test(value);
function addNames(totals, names) {
  const out = { ...(totals || {}) };
  for (const name of new Set(names)) out[name] = (Number(out[name]) || 0) + 1;
  return out;
}

// Adds one install (ok), one failed install, or only add-ons and links, to a day's record. Pure, for tests.
function addToDay(record, { ok = true, install = true, platform = null, country = null, addons = [], link = null } = {}) {
  const day = { ok: 0, failed: 0, stremio: 0, nuvio: 0, countries: {}, ...(record || {}) };
  day.countries = { ...(day.countries || {}) };
  if (!ok) { day.failed += 1; return day; }
  const names = (Array.isArray(addons) ? addons : []).filter(isName);
  if (names.length) day.addons = addNames(day.addons, names);
  if (isName(link)) day.links = addNames(day.links, [link]);
  if (!install) return day;
  day.ok += 1;
  if (platform === 'stremio' || platform === 'nuvio') day[platform] += 1;
  const cc = /^[A-Z]{2}$/.test(String(country || '')) ? country : '??';
  day.countries[cc] = (day.countries[cc] || 0) + 1;
  return day;
}

export class InstallCounter {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
    let info = {};
    try { info = await request.json(); } catch {}
    // blockConcurrencyWhile: the next install waits until this one is saved, even across the KV calls.
    return Response.json({ installs: await this.state.blockConcurrencyWhile(() => this.add(info || {})) });
  }

  async add(info = {}) {
    const storage = this.state.storage;
    const ok = info.ok !== false, install = info.install !== false;
    let count = await storage.get(INSTALLS_KEY);
    // First run: start from the number KV had counted until now.
    if (typeof count !== 'number') count = (Number(await this.env.STATS?.get(INSTALLS_KEY)) || 0);
    if (ok && install) {
      count += 1;
      await storage.put(INSTALLS_KEY, count);
      try { await this.env.STATS?.put(INSTALLS_KEY, String(count)); }
      catch (error) { console.error('Could not mirror the install count to KV:', String(error?.message || error)); }
    }
    const key = DAY_PREFIX + chileDay();
    const day = addToDay(await storage.get(key), { ok, install, platform: info.platform, country: info.country, addons: info.addons, link: info.link });
    await storage.put(key, day);
    try { await this.env.STATS?.put(key, JSON.stringify(day)); }
    catch (error) { console.error('Could not mirror the day record to KV:', String(error?.message || error)); }
    return count;
  }
}
