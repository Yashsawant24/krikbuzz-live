export interface Ball {
  type: 'ball'; seq: number; loop: number; innings: number; over: number; ball: number;
  batter: string; bowler: string; runs: number; extras: number; extraType: string | null; wicket: boolean; commentary?: string;
}

const team = (p: string) => Array.from({ length: 11 }, (_, i) => `${p} ${i + 1}`);
const TEAMS = [team('Pune'), team('Mumbai')];
export const legal = (b: Ball) => b.extraType === null;

export function score(balls: Ball[]) {
  const runs = balls.reduce((n, b) => n + b.runs + b.extras, 0);
  const wickets = balls.filter((b) => b.wicket).length;
  const n = balls.filter(legal).length;
  return { runs, wickets, legalBalls: n, overs: `${Math.floor(n / 6)}.${n % 6}`, runRate: n ? Number(((runs * 6) / n).toFixed(2)) : 0 };
}

const done = (balls: Ball[], target?: number) => {
  const s = score(balls);
  return s.wickets >= 10 || s.legalBalls >= 120 || (target !== undefined && s.runs >= target);
};

/** history = all balls of the current loop, in seq order. */
export function nextBall(history: Ball[], lastSeq: number, lastLoop: number, random = Math.random): Ball {
  let loop = lastLoop;
  const first = history.filter((b) => b.innings === 1);
  const second = history.filter((b) => b.innings === 2);
  const target = score(first).runs + 1;
  let innings = 1;
  let current = first;
  if (second.length && done(second, target)) { loop++; current = []; }
  else if (second.length || done(first)) { innings = 2; current = second; }

  // replay the innings to find who is on strike
  const batting = TEAMS[innings - 1];
  let striker = 0, other = 1, next = 2, count = 0;
  for (const b of current) {
    if (b.wicket) striker = next++;
    else if ((b.runs + (b.extraType ? b.extras - 1 : 0)) % 2) [striker, other] = [other, striker];
    if (legal(b) && ++count % 6 === 0) [striker, other] = [other, striker];
  }

  const n = current.filter(legal).length;
  const r = random();
  const extraType = r < 0.03 ? 'wide' : r < 0.05 ? 'noball' : null;
  const wicket = !extraType && r > 0.95;
  const runs = extraType || wicket ? 0 : [0, 0, 0, 1, 1, 1, 2, 4, 4, 6][Math.floor(random() * 10)];
  return {
    type: 'ball', seq: lastSeq + 1, loop, innings,
    over: Math.floor(n / 6) + 1, ball: (n % 6) + 1,
    batter: batting[striker], bowler: TEAMS[2 - innings][6 + (Math.floor(n / 6) % 5)],
    runs, extras: extraType ? 1 : 0, extraType, wicket,
  };
}
