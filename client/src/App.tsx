import { Account } from './Account';
import { Ask } from './Ask';
import { Chat } from './Chat';
import { Predict } from './Predict';
import { useMatch, type Ball } from './useMatch';

const total = (balls: Ball[]) => balls.reduce((n, b) => n + b.runs + b.extras, 0);
const mark = (b: Ball) => (b.wicket ? 'W' : b.extraType === 'wide' ? 'Wd' : b.extraType ? 'Nb' : String(b.runs));
const describe = (b: Ball) =>
  b.wicket ? 'out' : b.extraType === 'wide' ? 'wide' : b.extraType ? 'no ball' : `${b.runs} run${b.runs === 1 ? '' : 's'}`;

export function App() {
  const { balls, status, chat } = useMatch('demo');
  const innings = balls.at(-1)?.innings ?? 1;
  const current = balls.filter((b) => b.innings === innings);
  const runs = total(current);
  const legal = current.filter((b) => !b.extraType).length;
  const thisOver = current.filter((b) => b.over === current.at(-1)?.over);
  const target = total(balls.filter((b) => b.innings === 1)) + 1;

  return (
    <main>
      <header>
        <h1>Krikbuzz Live</h1>
        <p role="status" className={status}>
          {status === 'live' ? 'Live' : status === 'loading' ? 'Connecting…' : 'Reconnecting…'}
        </p>
      </header>

      <section className="board" aria-label="Scoreboard">
        <p>{innings === 1 ? 'Pune batting, first innings' : `Mumbai need ${Math.max(target - runs, 0)} more runs`}</p>
        <p className="score">{runs}/{current.filter((b) => b.wicket).length}</p>
        <p>Overs {Math.floor(legal / 6)}.{legal % 6}, run rate {legal ? ((runs * 6) / legal).toFixed(2) : '0.00'}</p>
        <ol className="over" aria-label="This over">
          {thisOver.map((b) => (
            <li key={b.seq} className={b.wicket ? 'wicket' : b.runs >= 4 ? 'boundary' : ''} aria-label={describe(b)}>{mark(b)}</li>
          ))}
        </ol>
      </section>

      <Predict version={`${balls.at(-1)?.loop}-${innings}-${current.at(-1)?.over}-${legal}`} />

      <Ask />

      <Chat live={chat} status={status} />

      <section>
        <h2>Ball by ball</h2>
        {!current.length && <p>{status === 'loading' ? 'Loading the match…' : 'Waiting for the first ball.'}</p>}
        <ul className="feed">
          {[...current].reverse().slice(0, 30).map((b) => (
            <li key={b.seq}>
              <strong>{b.over - 1}.{b.ball}</strong>
              <span>{b.bowler} to {b.batter}, {describe(b)}<br /><em>{b.commentary}</em></span>
            </li>
          ))}
        </ul>
      </section>

      <Account />
    </main>
  );
}
