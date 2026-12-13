// Hourly addon watchdog (2026-12-13). Runs from a Cloudflare cron trigger, because GitHub's hourly
// schedule ran about once a day and an outage notice could wait a day for its "back" message.
// It remembers which addons are down in KV and posts to the Mandrake Discord (DISCORD_WEBHOOK secret)
// once when an addon goes down and once when that addon is back, one by one.
// The cron fires every 5 minutes (2026-12-13): with everything up it only checks once an hour; while
// something is down it checks every 5 minutes, so the "back" notice comes soon after the service returns.
const STATE_KEY = 'addon-watchdog';
const FULL_EVERY = 55 * 60 * 1000;  // "once an hour" with some slack for the 5-minute ticks

function names(list) { return list.map(r => r.name).join(', '); }

// check(): returns { results: [{ key, name, ok }] }. wait(ms): pause between the two checks.
// store: { get(key), put(key, value) } (KV). post(text): sends to Discord (may be null).
async function runWatchdog({ check, wait, store, post, now = Date.now() }) {
  let state = {}, lastCheck = 0;
  try {
    const saved = JSON.parse((await store.get(STATE_KEY)) || '{}');
    state = saved.down || {}; lastCheck = Date.parse(saved.checkedAt || '') || 0;
  } catch { state = {}; }
  // All up and checked less than an hour ago: nothing to do on this tick.
  if (!Object.keys(state).length && now - lastCheck < FULL_EVERY) return { skipped: true, down: [], wentDown: [], cameBack: [], messages: [] };
  const first = await check();
  let failing = new Map(first.results.filter(r => !r.ok).map(r => [r.key, r]));
  // Something new failing must fail twice, a few minutes apart, before it is announced.
  if ([...failing.keys()].some(k => !state[k])) {
    await wait(180000);
    const second = await check();
    const again = new Set(second.results.filter(r => !r.ok).map(r => r.key));
    failing = new Map([...failing].filter(([k]) => again.has(k) || state[k]));
  }
  const wentDown = [...failing.values()].filter(r => !state[r.key]);
  const cameBack = Object.entries(state).filter(([k]) => !failing.has(k)).map(([key, name]) => ({ key, name }));
  const messages = [];
  if (wentDown.length) messages.push(`⚠️ **Not responding right now:** ${names(wentDown)}. This is on the service's side, not your setup. We'll post here when it's back.`);
  if (cameBack.length) messages.push(`✅ **Back and responding again:** ${names(cameBack)}.`);
  const down = Object.fromEntries([...failing.values()].map(r => [r.key, r.name]));
  // The state is saved first: a failed Discord post must not repeat the notice every hour.
  await store.put(STATE_KEY, JSON.stringify({ down, checkedAt: new Date(now).toISOString() }));
  for (const text of messages) if (post) await post(text);
  return { down: Object.keys(down), wentDown: wentDown.map(r => r.key), cameBack: cameBack.map(r => r.key), messages };
}

async function discordPost(webhook, content) {
  const res = await fetch(webhook, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }) });
  if (!res.ok) throw new Error('Discord respondió ' + res.status);
}

export { discordPost, runWatchdog };
