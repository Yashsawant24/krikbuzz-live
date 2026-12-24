import { useState, type FormEvent } from 'react';

const saved = () => {
  try { return JSON.parse(localStorage.getItem('session') ?? 'null'); } catch { return null; }
};

export function Account() {
  const [session, setSession] = useState<{ token: string; user: { name: string; role: string } } | null>(saved);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),
      });
      const data = await res.json();
      if (!res.ok) return setError(data.error);
      localStorage.setItem('session', JSON.stringify(data));
      setSession(data);
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (session)
    return (
      <section className="account">
        <p>Signed in as {session.user.name}</p>
        <button onClick={() => { localStorage.removeItem('session'); setSession(null); }}>Log out</button>
      </section>
    );

  return (
    <section className="account">
      <h2>{mode === 'login' ? 'Log in' : 'Sign up'}</h2>
      <form onSubmit={submit}>
        {mode === 'signup' && <label>Name<input name="name" required maxLength={50} autoComplete="name" /></label>}
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password<input name="password" type="password" required minLength={mode === 'signup' ? 8 : 1}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} /></label>
        {error && <p role="alert" className="error">{error}</p>}
        <button disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Sign up'}</button>
      </form>
      <button className="link" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }}>
        {mode === 'login' ? 'New here? Sign up' : 'Have an account? Log in'}
      </button>
    </section>
  );
}
