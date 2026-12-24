import { useEffect, useState } from 'react';

export interface Ball {
  seq: number; loop: number; innings: number; over: number; ball: number;
  batter: string; bowler: string; runs: number; extras: number; extraType: string | null; wicket: boolean; commentary?: string;
}

export interface Message { id: number; name: string; text: string }

export function useMatch(id: string) {
  const [balls, setBalls] = useState<Ball[]>([]);
  const [status, setStatus] = useState<'loading' | 'live' | 'offline'>('loading');

  const [chat, setChat] = useState<Message[]>([]);

  useEffect(() => {
    let ws: WebSocket | undefined;
    let timer: number | undefined;
    let stopped = false;
    let lastSeq = 0;
    let loaded = false;

    const add = (incoming: Ball[]) => {
      const fresh = incoming.filter((b) => b.seq > lastSeq);
      if (!fresh.length) return;
      lastSeq = fresh[fresh.length - 1].seq;
      setBalls((old) => {
        const all = [...old, ...fresh];
        const loop = all[all.length - 1].loop;
        return all.filter((b) => b.loop === loop);
      });
    };
    const retry = () => {
      if (stopped) return;
      setStatus('offline');
      timer = window.setTimeout(connect, 1500);
    };
    async function connect() {
      try {
        if (!loaded) {
          const res = await fetch(`/api/matches/${id}/current`);
          if (!res.ok) throw new Error();
          const data = await res.json();
          if (stopped) return;
          add(data.balls);
          loaded = true;
        }
      } catch {
        return retry();
      }
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
      // since=lastSeq makes the server send everything we missed first
      ws = new WebSocket(`${scheme}://${location.host}/ws?matchId=${id}&since=${lastSeq}`);
      ws.onopen = () => setStatus('live');
      ws.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (data.type === 'chat') setChat((old) => [...old.slice(-49), data]);
        else if (data.type === 'commentary')
          setBalls((old) => old.map((b) => (b.seq === data.seq ? { ...b, commentary: data.text } : b)));
        else add([data]);
      };
      ws.onclose = retry;
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      ws?.close();
    };
  }, [id]);

  return { balls, status, chat };
}
