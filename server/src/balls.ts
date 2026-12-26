import { nextBall, type Ball } from './cricket.js';
import type { Db } from './db.js';
import { template } from './commentary.js';
import { scoreOver } from './predictions.js';

const toBall = (r: any): Ball => {
  const b: Ball = {
  type: 'ball', seq: r.seq, loop: r.loop_no, innings: r.innings, over: r.over_no, ball: r.ball_no,
  batter: r.batter, bowler: r.bowler, runs: r.runs_bat, extras: r.extras, extraType: r.extra_type, wicket: r.wicket,
  };
  return { ...b, commentary: r.commentary ?? template(b) };
};

export async function ballsSince(db: Db, matchId: string, since: number) {
  const { rows } = await db.query('SELECT * FROM balls WHERE match_id=$1 AND seq>$2 ORDER BY seq', [matchId, since]);
  return rows.map(toBall);
}

export async function currentLoop(db: Db, matchId: string) {
  const { rows } = await db.query(
    'SELECT * FROM balls WHERE match_id=$1 AND loop_no=(SELECT MAX(loop_no) FROM balls WHERE match_id=$1) ORDER BY seq', [matchId]);
  return rows.map(toBall);
}

/** One writer: calls are queued so two balls never get the same seq. */
export function createSimulator(db: Db, publish: (matchId: string, ball: Ball) => void, keepLoops = 20) {
  let queue: Promise<unknown> = Promise.resolve();
  // Runs tasks one at a time, so a prediction can't slip in while a ball is being bowled
  const exclusive = <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  };

  // The current loop stays in memory, so the database isn't re-read for every ball or request
  const cache = new Map<string, Promise<Ball[]>>();
  const current = (matchId: string): Promise<Ball[]> => {
    let balls = cache.get(matchId);
    if (!balls) {
      balls = currentLoop(db, matchId);
      cache.set(matchId, balls);
      // don't remember failures or unknown matches
      balls.then((b) => { if (!b.length) cache.delete(matchId); }, () => cache.delete(matchId));
    }
    return balls;
  };

  const bowl = (matchId: string): Promise<Ball> =>
    exclusive(async () => {
      let history = await current(matchId);
      const last = history.at(-1);
      const b = nextBall(history, last?.seq ?? 0, last?.loop ?? 1);
      b.commentary = template(b);
      try {
        await db.query(
          `INSERT INTO balls (match_id,seq,loop_no,innings,over_no,ball_no,batter,bowler,runs_bat,extras,extra_type,wicket)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [matchId, b.seq, b.loop, b.innings, b.over, b.ball, b.batter, b.bowler, b.runs, b.extras, b.extraType, b.wicket]);
      } catch (err) {
        cache.delete(matchId); // reload next time, e.g. if another server wrote this seq during a deploy
        throw err;
      }
      const newLoop = last !== undefined && b.loop !== last.loop;
      if (newLoop) history = [];
      history.push(b);
      cache.set(matchId, Promise.resolve(history));
      // Old loops are removed so storage and replay size stay bounded
      if (newLoop)
        await db.query('DELETE FROM balls WHERE match_id=$1 AND loop_no<=$2', [matchId, b.loop - keepLoops]).catch(console.error);
      await scoreOver(db, matchId, history).catch(console.error);
      publish(matchId, b);
      return b;
    });
  return Object.assign(bowl, { exclusive, current });
}
