import { useEffect, useState } from 'react';

const api = '/api/matches/demo';
interface Over { loop: number; innings: number; over: number }

export function Predict({ version }: { version: string }) {
  const [open, setOpen] = useState<Over | null>(null);
  const [board, setBoard] = useState<{ name: string; points: number }[]>([]);
  const [message, setMessage] = useState('');

  // refresh after each ball
  useEffect(() => {
    let stale = false;
    const get = async (path: string) => (await fetch(api + path)).json();
    Promise.all([get('/predictions/open'), get('/leaderboard')])
      .then(([o, l]) => {
        if (stale) return;
        setOpen(o.open);
        setBoard(l.leaderboard);
      })
      .catch(() => {});
    return () => { stale = true; };
  }, [version]);

  useEffect(() => setMessage(''), [open?.loop, open?.innings, open?.over]);

  async function predict(bucket: string) {
    const token = JSON.parse(localStorage.getItem('session') ?? 'null')?.token;
    if (!token) return setMessage('Log in below to predict.');
    try {
      const res = await fetch(api + '/predictions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ innings: open!.innings, over: open!.over, bucket }),
      });
      const data = await res.json();
      setMessage(res.ok ? `You picked ${bucket}.` : data.error);
    } catch {
      setMessage('Could not reach the server. Try again.');
    }
  }

  return (
    <>
      <section>
        <h2>{open ? `How many runs in over ${open.over}?` : 'Predictions are closed'}</h2>
        {open && (
          <div className="picks">
            {['0-5', '6-10', '11+'].map((b) => <button key={b} onClick={() => predict(b)}>{b}</button>)}
          </div>
        )}
        <p role="status">{message}</p>
      </section>
      <section>
        <h2>Leaderboard</h2>
        {!board.length && <p>No points yet. Make the first prediction.</p>}
        <ol>{board.map((r, i) => <li key={i}>{r.name}: {r.points} points</li>)}</ol>
      </section>
    </>
  );
}
