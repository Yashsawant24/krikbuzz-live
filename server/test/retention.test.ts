import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { ballsSince, createSimulator, currentLoop } from '../src/balls.js';

test('memory matches the database, old loops are removed, restart continues', async () => {
  const db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/krikbuzz' });
  const id = `r-${Date.now()}`;
  await db.query('INSERT INTO matches (id,title) VALUES ($1,$1)', [id]);
  try {
    const simulate = createSimulator(db, () => {}, 1);
    let ball = await simulate(id);
    while (ball.loop < 3) ball = await simulate(id);
    assert.deepEqual(await simulate.current(id), await currentLoop(db, id));
    assert.deepEqual([...new Set((await ballsSince(db, id, 0)).map((b) => b.loop))], [3]);
    const restarted = createSimulator(db, () => {}, 1);
    assert.equal((await restarted(id)).seq, ball.seq + 1);
    // the first instance is now stale: it fails once, then recovers
    await assert.rejects(simulate(id));
    assert.equal((await simulate(id)).seq, ball.seq + 2);
  } finally {
    await db.end();
  }
});
