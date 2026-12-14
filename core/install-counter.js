// Install counter as a Durable Object (2026-12-13). A single instance handles one request at a time,
// so two installs finishing together can no longer overwrite each other (the old KV read + write could).
// The total is mirrored to KV (STATS) so the public /api/stats keeps reading it cheaply.
export const INSTALLS_KEY = 'installs';

export class InstallCounter {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
    // blockConcurrencyWhile: the next install waits until this one is saved, even across the KV calls.
    return Response.json({ installs: await this.state.blockConcurrencyWhile(() => this.add()) });
  }

  async add() {
    const storage = this.state.storage;
    let count = await storage.get(INSTALLS_KEY);
    // First run: start from the number KV had counted until now.
    if (typeof count !== 'number') count = (Number(await this.env.STATS?.get(INSTALLS_KEY)) || 0);
    count += 1;
    await storage.put(INSTALLS_KEY, count);
    try { await this.env.STATS?.put(INSTALLS_KEY, String(count)); }
    catch (error) { console.error('Could not mirror the install count to KV:', String(error?.message || error)); }
    return count;
  }
}
