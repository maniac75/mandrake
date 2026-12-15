// Addon watchdog (2026-12-13). Runs from a Cloudflare cron trigger, because GitHub's hourly
// schedule ran about once a day and an outage notice could wait a day for its "back" message.
// It remembers which addons are down in KV and posts to the Mandrake Discord (DISCORD_WEBHOOK secret).
// The cron fires every 5 minutes: with everything up it checks every 15 minutes; while something is
// down it checks every 5 minutes, so the "back" update comes soon after the service returns.
// One message per outage: it says the addon is down and is edited in place when the addon is back,
// with how long it was down, so the channel keeps one line per outage.
// Only outages longer than 15 minutes are announced (2026-12-13): short blips and slow wake-ups
// filled the channel, and users rarely notice them. A blip that ends sooner says nothing at all.
const STATE_KEY = 'addon-watchdog';
const FULL_EVERY = 14 * 60 * 1000;  // "every 15 minutes" with slack for the 5-minute ticks
const ANNOUNCE_AFTER = 14 * 60 * 1000;  // "down for 15 minutes", same slack

// Addons the watchdog leaves out (2026-12-15): AnimES's free host kills it many times a day, which
// posted ~18 notices a day; one standing "unstable" notice replaces them. Remove a key once it is stable.
const QUIET = new Set(['animes']);

const minutes = ms => Math.max(1, Math.round(ms / 60000));
function duration(ms) {
  const m = minutes(ms);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`;
}
// Discord shows <t:…:t> in each reader's own time zone.
const stamp = ms => `<t:${Math.floor(ms / 1000)}:t>`;
const downText = name => `⚠️ **Not responding right now:** ${name}. This is on the service's side, not your setup. This message will update when it's back.`;
const backText = (name, since, now) => `✅ **${name} is back.** It was down for about ${duration(now - since)} (${stamp(since)}–${stamp(now)}).`;

// Older saved state kept only the addon name per key, and announced every outage at once.
function readDown(saved) {
  const out = {};
  for (const [key, v] of Object.entries(saved?.down || {})) {
    out[key] = typeof v === 'string' ? { name: v, since: null, msg: null, announced: true }
      : { name: v?.name || key, since: v?.since || null, msg: v?.msg || null, announced: v?.announced ?? true };
  }
  return out;
}

// Automatic "unstable" mark (2026-12-15): an addon announced down 3 times within 24 hours gets one
// standing notice instead of one per outage, and the wizard shows it as unstable. Its outages are
// then tracked silently; after 48 hours without a failed check the notice is edited to say it is stable.
const UNSTABLE_AFTER = 3;
const UNSTABLE_WINDOW = 24 * 3600 * 1000;
const STABLE_AFTER = 48 * 3600 * 1000;
const unstableText = (name, count) => `⚠️ **${name} is unstable:** it went down ${count} times in the last day. This is on the service's side, not your setup. Notices for each outage are paused; this message will update when it's stable again.`;
const stableText = (name, since, now) => `✅ **${name} looks stable again.** It had no outages for 2 days (unstable ${stamp(since)}–${stamp(now)}).`;

function readUnstable(saved) {
  const out = {};
  for (const [key, v] of Object.entries(saved?.unstable || {})) {
    if (v && typeof v === 'object') out[key] = { name: v.name || key, since: v.since || null, lastFail: v.lastFail || v.since || null, msg: v.msg || null };
  }
  return out;
}

// Keys currently marked unstable, for the wizard (GET /api/addon-health).
async function unstableAddons(store) {
  try { return Object.keys(readUnstable(JSON.parse((await store.get(STATE_KEY)) || '{}'))); } catch { return []; }
}

// check(): returns { results: [{ key, name, ok }] }. wait(ms): pause between the two checks.
// store: { get(key), put(key, value) } (KV). post(text) → message id (or null); edit(id, text).
// post/edit may be null (no webhook): the state is still kept.
async function runWatchdog({ check, wait, store, post, edit, now = Date.now() }) {
  let state = {}, lastCheck = 0, unstable = {}, flaps = {};
  try {
    const saved = JSON.parse((await store.get(STATE_KEY)) || '{}');
    state = readDown(saved); unstable = readUnstable(saved);
    for (const [k, v] of Object.entries(saved.flaps || {})) if (Array.isArray(v)) flaps[k] = v.filter(t => now - t < UNSTABLE_WINDOW);
    // A muted addon leaves the state silently: no "back" message for an outage that did not end.
    for (const k of QUIET) { delete state[k]; delete unstable[k]; delete flaps[k]; }
    lastCheck = Date.parse(saved.checkedAt || '') || 0;
  } catch { state = {}; unstable = {}; flaps = {}; }
  // All up and checked less than 15 minutes ago: nothing to do on this tick.
  if (!Object.keys(state).length && now - lastCheck < FULL_EVERY) return { skipped: true, down: [], wentDown: [], cameBack: [], messages: [] };
  const quietCheck = async () => { const r = await check(); return { ...r, results: r.results.filter(x => !QUIET.has(x.key)) }; };
  const first = await quietCheck();
  // An unstable addon's failures only move its "last failure" time: no confirmation, no notice.
  for (const r of first.results) if (!r.ok && unstable[r.key]) unstable[r.key].lastFail = now;
  let failing = new Map(first.results.filter(r => !r.ok && !unstable[r.key]).map(r => [r.key, r]));
  // Something new failing must fail twice, a few minutes apart, before it is announced.
  if ([...failing.keys()].some(k => !state[k])) {
    await wait(180000);
    const second = await quietCheck();
    const again = new Set(second.results.filter(r => !r.ok).map(r => r.key));
    failing = new Map([...failing].filter(([k]) => again.has(k) || state[k]));
  }
  const wentDown = [...failing.values()].filter(r => !state[r.key]);
  const cameBack = Object.entries(state).filter(([k]) => !failing.has(k)).map(([key, v]) => ({ key, ...v }));
  const down = {};
  for (const r of failing.values()) down[r.key] = state[r.key] || { name: r.name, since: now, msg: null, announced: false };
  // Down long enough and not said yet: announce it on this tick.
  const toAnnounce = Object.entries(down).filter(([, v]) => !v.announced && (!v.since || now - v.since >= ANNOUNCE_AFTER))
    .map(([key, v]) => ({ key, ...v }));
  for (const r of toAnnounce) down[r.key].announced = true;
  // The third announced outage in a day turns into the "unstable" notice, and the addon leaves `down`.
  const becameUnstable = [];
  for (const r of toAnnounce) {
    flaps[r.key] = [...(flaps[r.key] || []), now];
    if (flaps[r.key].length >= UNSTABLE_AFTER) {
      becameUnstable.push({ ...r, count: flaps[r.key].length });
      unstable[r.key] = { name: r.name, since: now, lastFail: now, msg: null };
      delete down[r.key]; delete flaps[r.key];
    }
  }
  const stableAgain = Object.entries(unstable).filter(([, v]) => now - (v.lastFail || 0) >= STABLE_AFTER).map(([key, v]) => ({ key, ...v }));
  for (const r of stableAgain) delete unstable[r.key];
  const save = () => store.put(STATE_KEY, JSON.stringify({ down, unstable, flaps, checkedAt: new Date(now).toISOString() }));
  // The state is saved first: a failed Discord post must not repeat the notice on every tick.
  await save();
  const messages = [];
  const say = async (text, id) => {
    messages.push(text);
    let done = false;
    if (id && edit) { try { await edit(id, text); done = true; } catch { done = false; } }
    // Without the original message (older notice, or it was deleted) the update is a new message.
    if (!done && post) { try { return await post(text); } catch { /* logged by the caller's result */ } }
    return id || null;
  };
  for (const r of toAnnounce) {
    if (becameUnstable.some(u => u.key === r.key)) continue;
    const id = await say(downText(r.name)); if (down[r.key]) down[r.key].msg = id;
  }
  for (const r of becameUnstable) unstable[r.key].msg = await say(unstableText(r.name, r.count));
  for (const r of cameBack) {
    if (!r.announced) continue;  // back before it was ever announced: nothing to say
    await say(r.since ? backText(r.name, r.since, now) : `✅ **${r.name} is back.**`, r.msg);
  }
  for (const r of stableAgain) await say(stableText(r.name, r.since, now), r.msg);
  if (toAnnounce.length || becameUnstable.length) await save();
  return { down: Object.keys(down), wentDown: wentDown.map(r => r.key), announced: toAnnounce.map(r => r.key),
    cameBack: cameBack.map(r => r.key), unstable: Object.keys(unstable), becameUnstable: becameUnstable.map(r => r.key),
    stableAgain: stableAgain.map(r => r.key), messages };
}

function webhookUrl(webhook, path) {
  const u = new URL(webhook);
  if (path) u.pathname = u.pathname.replace(/\/$/, '') + path;
  return u;
}

// Posts and returns the new message id (wait=true makes Discord answer with the message).
async function discordPost(webhook, content) {
  const u = webhookUrl(webhook); u.searchParams.set('wait', 'true');
  const res = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }) });
  if (!res.ok) throw new Error('Discord respondió ' + res.status);
  const data = await res.json().catch(() => null);
  return data?.id ? String(data.id) : null;
}

// Edits a message this webhook posted earlier.
async function discordEdit(webhook, id, content) {
  if (!/^\d+$/.test(String(id))) throw new Error('id de mensaje no válido');
  const res = await fetch(webhookUrl(webhook, '/messages/' + id), { method: 'PATCH', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }) });
  if (!res.ok) throw new Error('Discord respondió ' + res.status);
}

export { discordEdit, discordPost, runWatchdog, unstableAddons };
