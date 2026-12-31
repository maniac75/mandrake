// The video on maniac75.com is served in parts: Safari on the iPhone plays none that is not.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';

const file = Uint8Array.from({ length: 100 }, (_, i) => i);
const env = { ASSETS: { fetch: async req => new URL(req.url).pathname.endsWith('/missing.mp4')
  ? new Response('no', { status: 404 })
  : new Response(req.method === 'HEAD' ? null : file, { status: 200, headers: { 'Content-Type': 'video/mp4', 'Content-Length': '100', ETag: '"a"' } }) } };
const get = (path, headers, method = 'GET') => worker.fetch(new Request('https://maniac75.com' + path, { headers, method }), env, {});
const bytes = async res => [...new Uint8Array(await res.arrayBuffer())];

test('a part of the video is answered as a part', async () => {
  for (const [range, from, to] of [['bytes=0-1', 0, 1], ['bytes=10-19', 10, 19], ['bytes=90-', 90, 99], ['bytes=-5', 95, 99], ['bytes=95-500', 95, 99]]) {
    const res = await get('/video/highdrift.mp4', { Range: range });
    assert.equal(res.status, 206, range);
    assert.equal(res.headers.get('Content-Range'), `bytes ${from}-${to}/100`);
    assert.equal(res.headers.get('Content-Length'), String(to - from + 1));
    assert.equal(res.headers.get('Content-Type'), 'video/mp4');
    assert.deepEqual(await bytes(res), [...file.slice(from, to + 1)]);
  }
});

test('a part past the end is refused', async () => {
  for (const range of ['bytes=100-', 'bytes=-0']) {
    const res = await get('/video/highdrift.mp4', { Range: range });
    assert.equal(res.status, 416, range);
    assert.equal(res.headers.get('Content-Range'), 'bytes */100');
  }
});

test('without a part, or with one not understood, the whole video is answered', async () => {
  for (const headers of [{}, { Range: 'bytes=0-1,5-6' }, { Range: 'bytes=9-3' }, { Range: 'bytes=-' }, { Range: 'x' }]) {
    const res = await get('/video/highdrift.mp4', headers);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Accept-Ranges'), 'bytes');
    assert.equal((await bytes(res)).length, 100);
  }
  assert.equal((await get('/video/highdrift.mp4', { Range: 'bytes=0-1' }, 'HEAD')).status, 200);
});

test('nothing else is cut', async () => {
  assert.equal((await get('/img/highdrift-icon.png', { Range: 'bytes=0-1' })).status, 200);
  assert.equal((await get('/video/missing.mp4', { Range: 'bytes=0-1' })).status, 404);
});
