import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askMatch, REFUSAL } from '../src/ask.js';
import { grounded, template } from '../src/commentary.js';
import type { Ball } from '../src/cricket.js';

const ball: Ball = { type: 'ball', seq: 1, loop: 1, innings: 1, over: 1, ball: 1, batter: 'Pune 1', bowler: 'Mumbai 7', runs: 4, extras: 0, extraType: null, wicket: false };

test('commentary cannot invent events or numbers', () => {
  assert.ok(grounded('Pune 1 finds the boundary for 4!', ball));
  assert.ok(!grounded('Pune 1 reaches 50!', ball));
  assert.ok(!grounded('A huge six!', ball));
  assert.ok(!grounded('Mumbai 7 takes a wicket!', ball));
  assert.equal(template(ball), 'Mumbai 7 to Pune 1: FOUR!');
});

test('answers use stored data and refuse the rest', async () => {
  const reply = (json: string) => askMatch('q', [ball], async () => json);
  assert.match(await reply('{"intent":"top_scorer"}'), /Pune 1, 4 runs/);
  assert.equal(await reply('{"intent":"unknown"}'), REFUSAL);
  assert.equal(await reply('{"intent":"player_runs","player":"Virat"}'), REFUSAL);
  const down = async () => { throw new Error('down'); };
  assert.match(await askMatch('Who is the top scorer?', [ball], down), /4 runs/);
  assert.equal(await askMatch('Who will win?', [ball], down), REFUSAL);
});
