import type { Server } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { ballsSince } from './balls.js';
import type { Ball } from './cricket.js';
import type { Db } from './db.js';

interface Client { ws: WebSocket; matchId: string; buffer: Ball[] | null; last: number }

export function createHub(db: Db) {
  const clients = new Set<Client>();

  return {
    attach(server: Server) {
      const wss = new WebSocketServer({ server, path: '/ws' });
      wss.on('connection', async (ws, req) => {
        const q = new URL(req.url!, 'http://x').searchParams;
        const since = Number(q.get('since') ?? 0);
        const matchId = q.get('matchId');
        if (!matchId || !Number.isInteger(since) || since < 0) return ws.close(1008, 'bad query');
        // Join first and hold live balls, so nothing is lost while the replay query runs
        const client: Client = { ws, matchId, buffer: [], last: since };
        const send = (b: Ball) => {
          if (b.seq <= client.last) return; // already sent
          ws.send(JSON.stringify(b));
          client.last = b.seq;
        };
        clients.add(client);
        ws.on('close', () => clients.delete(client));
        ws.on('error', () => ws.terminate());
        try {
          const missed = await ballsSince(db, matchId, since);
          for (const ball of [...missed, ...client.buffer!]) send(ball);
          client.buffer = null;
        } catch (err) {
          console.error(err);
          ws.close(1011, 'replay failed');
        }
      });
      const ping = setInterval(() => wss.clients.forEach((ws) => ws.ping()), 30_000);
      server.on('close', () => clearInterval(ping));
    },
    hasViewers: (matchId: string) => [...clients].some((c) => c.matchId === matchId),
    broadcast(matchId: string, message: object) {
      const data = JSON.stringify(message);
      for (const c of clients)
        if (c.matchId === matchId && c.ws.readyState === WebSocket.OPEN) c.ws.send(data);
    },
    publish(matchId: string, ball: Ball) {
      const message = JSON.stringify(ball);
      for (const c of clients) {
        if (c.matchId !== matchId) continue;
        if (c.buffer) c.buffer.push(ball);
        else if (ball.seq > c.last && c.ws.readyState === WebSocket.OPEN) {
          c.ws.send(message);
          c.last = ball.seq;
        }
      }
    },
  };
}
