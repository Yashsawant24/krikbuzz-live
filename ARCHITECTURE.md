# Architecture

```mermaid
flowchart LR
  C[React client] -->|REST| API[Express API]
  C <-->|WebSocket| Hub[WebSocket hub]
  Sim[Ball simulator] --> DB[(Postgres)]
  Sim --> Hub
  Sim --> Com[Commentary batcher]
  API --> DB
  Hub --> DB
  Com --> G[Gemini]
  API --> G
  Com --> DB
  Com --> Hub
```

One Node process runs the API, hub and simulator, and serves the built client.

## Data model
| Table | Key | Holds |
|---|---|---|
| users | id; unique email | name, password hash, role |
| matches | id | title |
| balls | (match_id, seq) | loop, innings, over, ball, players, runs, extras, wicket, commentary |
| predictions | (user_id, match_id, loop_no, innings, over_no) | bucket, points |
| chat_messages | id | match, user, text, time |

## How it works
- **Ordering:** one queue writes balls, so `seq` only increases, including across match loops.
- **Memory:** the current match loop is cached, so the database is not re-read for every ball.
- **Reconnect:** the client sends its last `seq`. New balls are held while missed ones are replayed, and duplicates are skipped.
- **Predictions:** they share the simulator's queue, so none can slip in as an over starts. The primary key blocks doubles. Scoring: 10 for the right bucket, 3 for a neighbouring one.
- **Ask the match:** the AI classifies the question; code calculates the answer from stored balls.
- **Commentary:** the ball is sent first. AI lines are batched every 10 seconds and checked against ball data.

## Trade-offs
- One instance is simple, but is a single point of failure. Queue and rate limits live in memory.
- Batching saves AI quota but delays AI commentary.
- Chat stays open when the AI is down, so some abuse may pass the word list.
- The commentary check is basic and can miss false claims.
- Only the last 20 match loops (a few hours) are kept, so replay is bounded; older balls are lost. Login has no rate limit.

## At 100,000 fans
The single server's connections and fan-out would likely fail first, then the database during mass reconnects. Plan: several hub instances with Redis pub/sub, one simulator, shared rate limits and cached recent balls. None of this is built yet.
