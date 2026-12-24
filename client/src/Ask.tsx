import { useState, type FormEvent } from 'react';

export function Ask() {
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const token = JSON.parse(localStorage.getItem('session') ?? 'null')?.token;
    if (!token) return setReply('Log in below to ask.');
    setBusy(true);
    try {
      const res = await fetch('/api/matches/demo/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      setReply(res.ok ? data.answer : data.error);
    } catch {
      setReply('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>Ask the match</h2>
      <form onSubmit={submit}>
        <label>Question<input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Who is the top scorer?" required maxLength={200} /></label>
        <button disabled={busy}>{busy ? 'Checking…' : 'Ask'}</button>
      </form>
      <p role="status">{reply}</p>
    </section>
  );
}
