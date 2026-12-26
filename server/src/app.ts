import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { authRouter, requireRole } from './auth.js';
import { ballsSince } from './balls.js';
import { score, type Ball } from './cricket.js';
import type { Db } from './db.js';
import { askMatch } from './ask.js';
import { moderate, rateLimiter } from './chat.js';
import { BUCKETS, openOver } from './predictions.js';

export function createApp(db: Db, secret: string, simulate: ((matchId: string) => Promise<Ball>) & { exclusive<T>(task: () => Promise<T>): Promise<T>; current(matchId: string): Promise<Ball[]> },
  chat: { publish?: (matchId: string, message: object) => void; moderate?: (text: string) => Promise<boolean>; ask?: (system: string, text: string) => Promise<string> } = {}) {
  const allowAsk = rateLimiter();
  const allow = rateLimiter();
  const app = express();
  app.use(cors(), express.json({ limit: '10kb' }));
  app.get('/api/health', (_req, res) => void res.json({ status: 'ok' }));
  app.use('/api/auth', authRouter(db, secret));
  app.get('/api/matches', async (_req, res) => {
    const { rows } = await db.query('SELECT id, title FROM matches');
    res.json({ matches: rows });
  });
  app.get('/api/matches/:id/balls', async (req, res) => {
    const since = Number(req.query.since ?? 0);
    if (!Number.isInteger(since) || since < 0) return void res.status(400).json({ error: 'Bad since' });
    res.json({ balls: await ballsSince(db, req.params.id, since) });
  });
  app.get('/api/matches/:id/score', async (req, res) => {
    const balls = await simulate.current(req.params.id);
    const innings = balls.at(-1)?.innings ?? 1;
    res.json({ innings, ...score(balls.filter((b) => b.innings === innings)) });
  });
  // What a newly opened screen needs: only the current loop, not all history
  app.get('/api/matches/:id/current', async (req, res) => {
    res.json({ balls: await simulate.current(req.params.id) });
  });
  app.get('/api/matches/:id/predictions/open', async (req, res) => {
    res.json({ open: openOver(await simulate.current(req.params.id)) });
  });
  app.post('/api/matches/:id/predictions', requireRole(db, secret, 'fan', 'admin'), async (req, res) => {
    const id = String(req.params.id);
    const { innings, over, bucket } = req.body ?? {};
    if (![1, 2].includes(innings) || !Number.isInteger(over) || over < 1 || over > 20 || !BUCKETS.includes(bucket))
      return void res.status(400).json({ error: 'Send innings, over and bucket' });
    const [status, body] = await simulate.exclusive(async (): Promise<[number, object]> => {
      const open = openOver(await simulate.current(id));
      if (!open || open.innings !== innings || open.over !== over)
        return [409, { error: 'Predictions are locked for that over' }];
      const { rows } = await db.query(
        `INSERT INTO predictions (user_id,match_id,loop_no,innings,over_no,bucket)
         SELECT $1::int,id,$3::int,$4::int,$5::int,$6 FROM matches WHERE id=$2
         ON CONFLICT DO NOTHING RETURNING bucket`,
        [res.locals.user.id, id, open.loop, innings, over, bucket]);
      return rows[0] ? [201, { innings, over, bucket }] : [409, { error: 'You already predicted this over' }];
    });
    res.status(status).json(body);
  });
  app.get('/api/matches/:id/leaderboard', async (req, res) => {
    const { rows } = await db.query(
      `SELECT u.name, SUM(p.points)::int AS points FROM predictions p JOIN users u ON u.id=p.user_id
       WHERE p.match_id=$1 AND p.points IS NOT NULL GROUP BY u.id, u.name ORDER BY points DESC, u.name LIMIT 20`,
      [req.params.id]);
    res.json({ leaderboard: rows });
  });
  app.get('/api/matches/:id/chat', async (req, res) => {
    const { rows } = await db.query(
      `SELECT c.id, u.name, c.text FROM chat_messages c JOIN users u ON u.id=c.user_id
       WHERE c.match_id=$1 ORDER BY c.id DESC LIMIT 50`, [req.params.id]);
    res.json({ messages: rows.reverse() });
  });
  app.post('/api/matches/:id/chat', requireRole(db, secret, 'fan', 'admin'), async (req, res) => {
    const id = String(req.params.id);
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 300) return void res.status(400).json({ error: 'Write 1 to 300 characters' });
    // limit first, so spam can't use up the AI quota
    if (!allow(res.locals.user.id)) return void res.status(429).json({ error: 'Slow down: 5 messages per 10 seconds' });
    if (!(await (chat.moderate ?? moderate)(text))) return void res.status(422).json({ error: 'Message blocked as abusive' });
    const { rows } = await db.query(
      `WITH m AS (INSERT INTO chat_messages (match_id,user_id,text) SELECT id,$2::int,$3 FROM matches WHERE id=$1 RETURNING id,user_id,text)
       SELECT m.id, u.name, m.text FROM m JOIN users u ON u.id=m.user_id`, [id, res.locals.user.id, text]);
    if (!rows[0]) return void res.status(404).json({ error: 'No such match' });
    chat.publish?.(id, { type: 'chat', ...rows[0] });
    res.status(201).json({ message: rows[0] });
  });
  app.post('/api/matches/:id/ask', requireRole(db, secret, 'fan', 'admin'), async (req, res) => {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!question || question.length > 200) return void res.status(400).json({ error: 'Ask 1 to 200 characters' });
    if (!allowAsk(res.locals.user.id)) return void res.status(429).json({ error: 'Slow down and try again shortly' });
    res.json({ answer: await askMatch(question, await simulate.current(String(req.params.id)), chat.ask) });
  });
  // Admin: bowl one extra ball now
  app.post('/api/matches/:id/simulate', requireRole(db, secret, 'admin'), async (req, res) => {
    const id = String(req.params.id);
    const { rows } = await db.query('SELECT id FROM matches WHERE id=$1', [id]);
    if (!rows[0]) return void res.status(404).json({ error: 'No such match' });
    res.json({ ball: await simulate(id) });
  });
  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error(err);
    res.status(err.status ?? 500).json({ error: err.status ? 'Bad request' : 'Server error' });
  };
  app.use(onError);
  return app;
}
