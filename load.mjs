const url = process.argv[2].replace(/\/$/, '');
const { balls } = await (await fetch(`${url}/api/matches/demo/current`)).json();
const since = balls.at(-1)?.seq ?? 0;
const seen = new Map();
const problems = {};
const note = (p) => (problems[p] = (problems[p] ?? 0) + 1);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let open = 0, latest = since;
const start = Date.now();

for (let i = 0; i < 50; i++) {
  const ws = new WebSocket(`${url.replace('http', 'ws')}/ws?matchId=demo&since=${since}`);
  ws.onopen = () => open++;
  ws.onerror = (e) => note(`error: ${e.message ?? e.error?.message ?? 'unknown'}`);
  ws.onclose = (e) => note(`closed: ${e.code}`);
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type !== 'ball') return;
    latest = Math.max(latest, m.seq);
    if (!seen.has(m.seq)) seen.set(m.seq, []);
    seen.get(m.seq).push(Date.now());
  };
}

while (open < 50 && Date.now() - start < 60000) await wait(500);
console.log('clients connected:', open, 'after', Date.now() - start, 'ms');
await wait(3000);
const from = latest + 1;
await wait(30000);
const done = [...seen].filter(([seq, t]) => seq >= from && Date.now() - t[0] > 2000).map(([, t]) => t);
console.log('balls checked:', done.length);
console.log('balls missed by some client:', done.filter((t) => t.length < open).length);
console.log('max gap between first and last client (ms):', Math.max(...done.map((t) => t.at(-1) - t[0])));
console.log('problems:', problems);
process.exit();