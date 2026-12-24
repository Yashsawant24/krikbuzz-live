# Krikbuzz Live
Live demo: https://krikbuzz-live-etzr.onrender.com

React + TypeScript, Node (Express, ws), Postgres, Gemini.

## Run locally
1. In `server`: `npm install`, copy `.env.example` to `.env` and fill it in (add `GEMINI_API_KEY`).
2. `npm run migrate`, then `npm run dev`.
3. In `client`: `npm install`, then `npm run dev`.

Tests: `npm test` in `server` (needs Postgres; set TEST_DATABASE_URL).

## Reconnect
The client sends its last `seq`. The server holds new balls, replays the missed ones, then releases the held ones without duplicates.

## AI safety
For questions, the AI only identifies what is asked; code calculates the numbers. Commentary is checked against ball data, with a template line as fallback.

## At 100,000 fans
The single server would likely break first (connections and fan-out), followed by the database during mass reconnects. Fix: several instances with Redis pub/sub, one simulator, shared rate limits, and caching recent balls.

## Known limits
Runs on one instance. AI quota limits commentary and moderation. Commentary checks are basic. Login has no rate limit.