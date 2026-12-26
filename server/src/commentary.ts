import { askGemini } from './ai.js';
import type { Ball } from './cricket.js';
import type { Db } from './db.js';

export const template = (b: Ball) =>
  `${b.bowler} to ${b.batter}: ${b.wicket ? 'OUT!' : b.extraType === 'wide' ? 'wide ball.' : b.extraType ? 'no ball.'
    : b.runs === 6 ? 'SIX!' : b.runs === 4 ? 'FOUR!' : b.runs === 0 ? 'no run.' : `${b.runs} run${b.runs > 1 ? 's' : ''}.`}`;

/** Rejects lines that claim something the ball data doesn't say. */
export function grounded(line: string, b: Ball) {
  const text = line.replaceAll(b.batter, '').replaceAll(b.bowler, '').toLowerCase();
  if ((text.match(/\d+/g) ?? []).some((n) => Number(n) !== b.runs)) return false;
  if (/\b(six|sixer|maximum)\b/.test(text) && b.runs !== 6) return false;
  if (/\b(four|boundary)\b/.test(text) && b.runs !== 4 && b.runs !== 6) return false;
  if (/\b(wicket|dismissed|is out|gone|caught)\b/.test(text) && !b.wicket) return false;
  return line.length > 0 && line.length <= 160;
}

const RULES = `You write cricket commentary. The input is a JSON array of balls. For each ball write one lively line of at most 18 words,
using only that ball's fields. Never mention scores, totals, records, shot direction or anything not in the data.
Reply only with a JSON array: [{"seq": 1, "line": "..."}]`;

export const parseJson = (s: string) => JSON.parse(s.replace(/```(json)?/g, '').trim());

/** Batches balls so AI calls stay low and never delay the live feed. */
export function createCommentator(db: Db, send: (matchId: string, message: object) => void, ask = askGemini) {
  const waiting = new Map<string, Ball[]>();
  return {
    add(matchId: string, ball: Ball) {
      waiting.set(matchId, [...(waiting.get(matchId) ?? []), ball].slice(-10));
    },
    async flush(matchId: string) {
      const balls = waiting.get(matchId);
      if (!balls?.length) return;
      waiting.delete(matchId);
      try {
        const lines = parseJson(await ask(RULES, JSON.stringify(balls)));
        for (const b of balls) {
          const line = lines.find((l: any) => l.seq === b.seq)?.line;
          if (typeof line !== 'string' || !grounded(line, b)) continue; // keeps the template line
          await db.query('UPDATE balls SET commentary=$1 WHERE match_id=$2 AND seq=$3', [line, matchId, b.seq]);
          b.commentary = line; // also updates the copy held in memory
          send(matchId, { type: 'commentary', seq: b.seq, text: line });
        }
      } catch (err) {
        console.warn('AI commentary unavailable:', (err as Error).message);
      }
    },
  };
}
