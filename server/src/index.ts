import { fileURLToPath } from 'node:url';
import express from 'express';
import pg from 'pg';
import { createApp } from './app.js';
import { createSimulator } from './balls.js';
import { createCommentator } from './commentary.js';
import { createHub } from './hub.js';

const { DATABASE_URL, JWT_SECRET, PORT = '4000' } = process.env;
if (!DATABASE_URL || !JWT_SECRET || JWT_SECRET.length < 32)
  throw new Error('Set DATABASE_URL and a JWT_SECRET of 32+ characters');

const db = new pg.Pool({ connectionString: DATABASE_URL });
const hub = createHub(db);
const commentator = createCommentator(db, hub.broadcast);
const simulate = createSimulator(db, (id, ball) => {
  hub.publish(id, ball); // the ball goes out first; AI never delays it
  if (hub.hasViewers(id)) commentator.add(id, ball); // no AI calls when nobody is watching
});
setInterval(() => void commentator.flush('demo'), 10_000);

const app = createApp(db, JWT_SECRET, simulate, { publish: hub.broadcast });
// In production this server also serves the built website
app.use(express.static(fileURLToPath(new URL('../../client/dist', import.meta.url))));
const server = app.listen(Number(PORT), () => console.log(`API on ${PORT}`));
hub.attach(server);

// The demo match bowls every 2.5 s, forever
const tick = async () => {
  await simulate('demo').catch(console.error);
  setTimeout(tick, 2500);
};
void tick();