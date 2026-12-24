import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { createApp } from '../src/app.js';
import { createSimulator } from '../src/balls.js';
import { moderate, rateLimiter } from '../src/chat.js';

test('moderation and rate limit', async () => {
  assert.equal(await moderate('great shot', async () => 'ALLOW'), true);
  assert.equal(await moderate('you idiot', async () => 'BLOCK'), false);
  assert.equal(await moderate('chutiya', async () => 'ALLOW'), false);
  const allow = rateLimiter();
  for (let i = 0; i < 5; i++) assert.equal(allow(1, 0), true);
  assert.equal(allow(1, 9999), false);
  assert.equal(allow(1, 10_000), true);
});

test('chat returns 201, 422 and 429', async () => {
  const db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/krikbuzz' });
  const id = `c-${Date.now()}`;
  await db.query('INSERT INTO matches (id,title) VALUES ($1,$1)', [id]);
  const server = createApp(db, 'x'.repeat(32), createSimulator(db, () => {}), { moderate: async (t) => t !== 'abuse' }).listen(0);
  const base = `http://localhost:${(server.address() as any).port}/api`;
  const post = (path: string, body: object, token = '') => fetch(base + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body),
  });
  try {
    const { token } = (await (await post('/auth/signup', { email: `${id}@test.com`, password: 'password123', name: id })).json()) as any;
    const statuses = [];
    for (const text of ['hi', 'abuse', 'a', 'b', 'c', 'd']) statuses.push((await post(`/matches/${id}/chat`, { text }, token)).status);
    assert.deepEqual(statuses, [201, 422, 201, 201, 201, 429]);
  } finally {
    server.close();
    await db.end();
  }
});
