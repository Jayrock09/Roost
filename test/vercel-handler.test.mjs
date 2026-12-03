// Exercises api/index.js exactly like Vercel would call it (rewritten URL with ?path=), without needing Vercel.
import handler from '../api/index.js';
import { createGame, encodeState } from '../shared/core.js';
import assert from 'node:assert/strict';

const call = (url, headers = {}) => new Promise((resolve) => {
  const res = { headers: {}, statusCode: 200, setHeader(k, v) { this.headers[k] = v; }, end(body) { resolve({ status: this.statusCode, headers: this.headers, body }); } };
  handler({ url, headers: { host: 'roost.example.vercel.app', 'x-forwarded-proto': 'https', ...headers } }, res);
});
const code = encodeState(createGame('c4', 'abc12'));

let r = await call(`/api/index?path=/g/c4/${code}`);
assert.equal(r.status, 200); assert.match(r.body, /og:image" content="https:\/\/roost\.example\.vercel\.app\/img\/c4\//); assert.match(r.body, /discord:component-embed/);
r = await call(`/api/index?path=/img/c4/${code}.png`);
assert.equal(r.status, 200); assert.equal(r.headers['content-type'], 'image/png'); assert.ok(r.body.length > 50000);
assert.match(r.headers['cache-control'], /s-maxage=31536000/);
assert.equal(Buffer.from(r.body).subarray(1, 4).toString(), 'PNG');
r = await call(`/api/index?path=/g/c4/garbage`); assert.equal(r.status, 404);
r = await call(`/api/index?path=/`); assert.equal(r.status, 200); assert.match(r.body, /Roost/);
r = await call(`/api/index?path=/oembed&url=${encodeURIComponent('https://x.example/g/c4/' + code)}`); assert.equal(r.status, 200); assert.match(r.body, /"type":"photo"/);
r = await call(`/api/index?path=/new/nope`); assert.equal(r.status, 302);
console.log('vercel handler: all checks passed');
