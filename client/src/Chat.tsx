import { useEffect, useState, type FormEvent } from 'react';
import type { Message } from './useMatch';

const url = '/api/matches/demo/chat';

export function Chat({ live, status }: { live: Message[]; status: string }) {
  const [history, setHistory] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  // reload on every (re)connect to pick up missed messages
  useEffect(() => {
    if (status !== 'live') return;
    fetch(url).then((r) => r.json()).then((d) => setHistory(d.messages)).catch(() => {});
  }, [status]);

  const messages = [...new Map([...history, ...live].map((m) => [m.id, m])).values()]
    .sort((a, b) => a.id - b.id).slice(-50);

  async function send(e: FormEvent) {
    e.preventDefault();
    const token = JSON.parse(localStorage.getItem('session') ?? 'null')?.token;
    if (!token) return setError('Log in below to chat.');
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) return setError((await res.json()).error);
      setText('');
      setError('');
    } catch {
      setError('Could not reach the server. Try again.');
    }
  }

  return (
    <section>
      <h2>Fan chat</h2>
      <ul className="chat" aria-live="polite">
        {!messages.length && <li>No messages yet. Say hello.</li>}
        {[...messages].reverse().map((m) => <li key={m.id}><strong>{m.name}</strong> {m.text}</li>)}
      </ul>
      <form onSubmit={send}>
        <label>Message<input value={text} onChange={(e) => setText(e.target.value)} required maxLength={300} /></label>
        <button>Send</button>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  );
}
