import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { createApp } from '../src/app.js';
import { createSimulator } from '../src/balls.js';
import { points } from '../src/predictions.js';

test('points', () => {
  assert.equal(points('0-5', 5), 10);
  assert.equal(points('6-10', 5), 3);
  assert.equal(points('11+', 5), 0);
});

test('one prediction per over, locked once started, then scored', async () => {
  const db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/krikbuzz' });
  const id = `p-${Date.now()}`;
  await db.query('INSERT INTO matches (id,title) VALUES ($1,$1)', [id]);
  const simulate = createSimulator(db, () => {});
  const server = createApp(db, 'x'.repeat(32), simulate).listen(0);
  const base = `http://localhost:${(server.address() as any).port}/api`;
  const post = async (path: string, body: object, token = '') => {
    const res = await fetch(base + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as any };
  };
  try {
    const { body } = await post('/auth/signup', { email: `${id}@test.com`, password: 'password123', name: id });
    const pick = (over: number) => post(`/matches/${id}/predictions`, { innings: 1, over, bucket: '6-10' }, body.token);
    assert.equal((await pick(1)).status, 201);
    assert.equal((await pick(1)).status, 409); // double
    await simulate(id);
    assert.equal((await pick(1)).status, 409); // locked
    assert.equal((await pick(2)).status, 201);
    while ((await simulate(id)).over === 1);
    const { rows } = await db.query('SELECT points FROM predictions WHERE match_id=$1 AND over_no=1', [id]);
    assert.ok([10, 3].includes(rows[0].points));
  } finally {
    server.close();
    await db.end();
  }
});
