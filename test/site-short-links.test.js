// Short links on maniac75.com: they redirect, and the rest of the site is still served from /_site.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';

const asked = [];
const env = { ASSETS: { fetch: async req => { asked.push(new URL(req.url).pathname); return new Response('page', { status: 200 }); } } };
const get = (path, init) => worker.fetch(new Request('https://maniac75.com' + path, init), env, {});

test('/meds redirects to the store page, with or without the final slash', async () => {
  for (const path of ['/meds', '/meds/']) {
    const res = await get(path);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('Location'), 'https://chromewebstore.google.com/detail/homopnnhffhpnhomaecgaodhkodjndof');
  }
  assert.deepEqual(asked, []);
});

test('other addresses are not touched by the short links', async () => {
  for (const path of ['/', '/es/', '/medsx', '/meds/other']) assert.equal((await get(path)).status, 200);
  assert.deepEqual(asked, ['/_site/', '/_site/es/', '/_site/medsx', '/_site/meds/other']);
  assert.equal((await get('/meds', { method: 'POST' })).status, 405);
});
