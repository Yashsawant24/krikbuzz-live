import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import pg from 'pg';
import { WebSocket } from 'ws';
import { createSimulator } from '../src/balls.js';
import { nextBall, score, type Ball } from '../src/cricket.js';
import { createHub } from '../src/hub.js';
import { createApp } from '../src/app.js';

test('a full match ends, then loops with seq still rising', () => {
  let all: Ball[] = [];
  let loop = 1;
  for (let i = 0; i < 1000 && loop === 1; i++) {
    const b = nextBall(all, all.length, loop);
    loop = b.loop;
    all.push(b);
  }
  assert.equal(loop, 2);
  assert.equal(all.at(-1)!.seq, all.length);
  for (const innings of [1, 2]) {
    const s = score(all.filter((b) => b.loop === 1 && b.innings === innings));
    assert.ok(s.legalBalls <= 120 && s.wickets <= 10);
  }
});

test('50 clients get replay then live balls, in order, no gaps', async () => {
  const db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/krikbuzz' });
  await db.query(readFileSync(new URL('../src/schema.sql', import.meta.url), 'utf8'));
  const id = `test-${Date.now()}`;
  await db.query('INSERT INTO matches (id,title) VALUES ($1,$1)', [id]);
  const hub = createHub(db);
  const simulate = createSimulator(db, hub.publish);
  const server = createApp(db, 'x'.repeat(32), simulate).listen(0);
  hub.attach(server);
  for (let i = 0; i < 10; i++) await simulate(id);

  const port = (server.address() as any).port;
  const got: number[][] = [];
  const sockets = Array.from({ length: 50 }, (_, i) => {
    got[i] = [];
    const ws = new WebSocket(`ws://localhost:${port}/ws?matchId=${id}&since=4`);
    ws.on('message', (m) => got[i].push(JSON.parse(String(m)).seq));
    return ws;
  });
  // bowl while clients are still joining
  for (let i = 0; i < 10; i++) await simulate(id);
  await new Promise((r) => setTimeout(r, 1000));
  const expected = Array.from({ length: 16 }, (_, i) => i + 5);
  for (const seqs of got) assert.deepEqual(seqs, expected);

  sockets.forEach((s) => s.terminate());
  server.close();
  await db.end();
});
