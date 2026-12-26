import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import pg from 'pg';
import { createApp } from '../src/app.js';

test('health, signup, login and roles', async () => {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/krikbuzz';
  const db = new pg.Pool({ connectionString: url });
  await db.query(readFileSync(new URL('../src/schema.sql', import.meta.url), 'utf8'));
  const server = createApp(db, 'x'.repeat(32), Object.assign(async () => { throw new Error('unused'); }, { exclusive: <T>(t: () => Promise<T>) => t(), current: async () => [] })).listen(0);
  const base = `http://localhost:${(server.address() as any).port}/api`;
  const post = (path: string, body: object, token = '') =>
    fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  try {
    assert.deepEqual(await (await fetch(base + '/health')).json(), { status: 'ok' });
    const user = { email: `t${Date.now()}@test.com`, password: 'password123', name: 'A', role: 'admin' };
    const signup = await post('/auth/signup', user);
    assert.equal(signup.status, 201);
    const { token, user: saved } = (await signup.json()) as any;
    assert.equal(saved.role, 'fan');
    assert.equal((await post('/auth/signup', user)).status, 409);
    assert.equal((await post('/auth/login', user)).status, 200);
    assert.equal((await post('/auth/login', { ...user, password: 'nope' })).status, 401);
    assert.equal((await post('/matches/demo/simulate', {})).status, 401);
    assert.equal((await post('/matches/demo/simulate', {}, token)).status, 403);
  } finally {
    server.close();
    await db.end();
  }
});
