import { nextBall, type Ball } from './cricket.js';
import type { Db } from './db.js';

export const BUCKETS = ['0-5', '6-10', '11+'];
const bucketIndex = (runs: number) => (runs <= 5 ? 0 : runs <= 10 ? 1 : 2);
export const points = (pick: string, runs: number) => {
  const gap = Math.abs(BUCKETS.indexOf(pick) - bucketIndex(runs));
  return gap === 0 ? 10 : gap === 1 ? 3 : 0; // 3 = neighbouring bucket
};

const upcoming = (history: Ball[]) => {
  const last = history.at(-1);
  return nextBall(history, last?.seq ?? 0, last?.loop ?? 1, () => 0.5);
};

/** The first over that has not started yet, or null if the innings has no more. */
export function openOver(history: Ball[]) {
  const n = upcoming(history);
  const started = history.some((b) => b.loop === n.loop && b.innings === n.innings && b.over === n.over);
  const over = started ? n.over + 1 : n.over;
  return over > 20 ? null : { loop: n.loop, innings: n.innings, over };
}

/** If the latest ball ended its over (or innings), score that over's predictions. */
export async function scoreOver(db: Db, matchId: string, history: Ball[]) {
  const b = history.at(-1)!;
  const n = upcoming(history);
  if (n.loop === b.loop && n.innings === b.innings && n.over === b.over) return;
  const runs = history
    .filter((x) => x.innings === b.innings && x.over === b.over)
    .reduce((sum, x) => sum + x.runs + x.extras, 0);
  for (const pick of BUCKETS) {
    await db.query(
      'UPDATE predictions SET points=$1 WHERE match_id=$2 AND loop_no=$3 AND innings=$4 AND over_no=$5 AND bucket=$6',
      [points(pick, runs), matchId, b.loop, b.innings, b.over, pick]);
  }
}
