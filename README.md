# Krikbuzz Live

Real-time cricket match centre with predictions, fan chat and AI.

Live demo: https://krikbuzz-live-etzr.onrender.com

## Setup
Needs Node 22+ and Postgres.

1. In `server`: `npm install`, copy `.env.example` to `.env`, fill it in and add `GEMINI_API_KEY`.
2. `npm run migrate`, then `npm run dev`.
3. In `client`: `npm install`, then `npm run dev` and open http://localhost:5173.

Tests: `npm test` in `server`. They need Postgres (`TEST_DATABASE_URL`) and add test data, so use a test database.

## Test logins
| Role | Email | Password |
|---|---|---|
| Fan | testfan@krikbuzz.com | your-test-fan-password |
Admin credentials are not published here.

## Feature status
| Feature | Status |
|---|---|
| Sign up, log in, server-side roles | Done |
| Sequenced ball feed and scorecard | Done |
| WebSocket fan-out and replay | Done; 50 clients connected to the live link, none missed a ball |
| Predictions and leaderboard | Done |
| Chat, rate limit, AI moderation | Done; falls back to a word list if the AI is unavailable |
| AI commentary | Partial: template line for every ball, AI line when viewers are connected and quota allows |
| Ask the match | Done for a fixed set of question types |
| Redis scaling, innings summary, bonus features | Not built |

## AI usage log
| Tool | Used for |
|---|---|
| Claude (AI assistant) | Wrote most of the application code, tests and documentation drafts; guided setup, debugging and deployment |
| Me | Installed and ran the project, set up the database and API keys, tested features, and deployed it, following AI step-by-step guidance |
| Gemini API (in the app) | Commentary, chat moderation, understanding questions |
