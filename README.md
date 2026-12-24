# Krikbuzz Live

## Run the server (Node 22+, Postgres)
    cd server
    npm install
    cp .env.example .env    # then edit the values
    npm run migrate         # creates tables, demo match and admin user
    npm run dev             # http://localhost:4000/api/health
    npm test                # needs Postgres (TEST_DATABASE_URL to override; adds a test user)

## Status
- Done: auth and roles, schema, ball simulator, balls and score APIs, WebSocket replay
- Next: web UI (scoreboard and ball feed)
