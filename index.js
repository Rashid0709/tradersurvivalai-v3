import { DurableObject } from 'cloudflare:workers';
import { connectBroker, finishOauth, fetchAll, quote, optionChain, scanQuotes, sha, NAMES } from './brokers.js';
import { analyze, evalSignal, stats, gate, CFG, istNow, marketOpen } from './engine.js';
import { demoRaw, demoQuote, demoSignals, demoScan, demoChain, SCEN } from './demo.js';
import ASSETS from './assets.js';
import { globalCues, fiiDii, summarizeChain, scoreScan } from './data.js';

export class Store extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.sql = ctx.storage.sql; this.sql.exec('CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT NOT NULL)'); }
  get(k) { const r = this.sql.exec('SELECT v FROM kv WHERE k=?', k).toArray(); return r.length ? JSON.parse(r[0].v) : null; }
  put(k, v) { this.sql.exec('INSERT OR REPLACE INTO kv(k,v) VALUES(?,?)', k, JSON.stringify(v)); return true; }
  del(k) { this.sql.exec('DELETE FROM kv WHERE k=?', k); return true; }
  list(p) { return this.sql.exec('SELECT v FROM kv WHERE k>=? AND k<?', p, p + '\uffff').toArray().map(r => JSON.parse(r.v)); }
}
const MIME = { html: 'text/html; charset=utf-8', js: 'application/javascript; charset=utf-8', css: 'text/css; charset=utf-8' };
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
function serve(path) {
  let p = path === '/' ? '/index.html' : path; if (p === '/broker/callback' || p === '/broker/callback/') p = '/broker/callback/index.html';
  const body = ASSETS[p]; if (body == null) return new Response('Not found', { status: 404 }); const ext = p.split('.').pop();
  return new Response(body, { headers: { 'Content-Type': MIME[ext] || 'text/plain', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...(ext === 'html' ? { 'Content-Security-Policy': CSP } : {}) } });
}
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const NEED = { error: 'Broker connect karo (login required).', needsLogin: true, state: 'DATA_NOT_READY' };
const store = env => env.STORE.get(env.STORE.idFromName('main'));
const today = () => istNow(Date.now()).day;
const memo = new Map();
const cached = async (k, ttl, fn) => { const c = memo.get(k); if (c && Date.now() - c.at < ttl) return c.v; const v = await fn(); if (memo.size > 400) memo.clear(); memo.set(k, { at: Date.now(), v }); return v; };
const info = s => ({ connected: true, broker: s.broker, label: s.label, demo: s.broker === 'demo', scenario: s.scenario });

const slow = (s, name, key, ttl) => cached('P' + s.acct + name + key, ttl, async () => (await fetchAll(s, name, { [key]: 1 }))[key]);
async function liveData(s, name, ttl = 60000) {
  return cached('L' + s.sid + s.at + name, ttl, async () => {
    if (s.broker === 'demo') { const d = demoRaw(name, s.scenario || 'bull'); return { raw: d.raw, a: analyze(d.raw, d.now) }; }
    const daily = await slow(s, name, 'daily', 6 * 36e5), c15 = await slow(s, name, 'c15', 18e4), fast = await fetchAll(s, name, { c5: 1, q: 1 });
    const raw = { c5: fast.c5, c15, daily, q: fast.q }; return { raw, a: analyze(raw, Date.now()) };
  });
}
const acctSignals = (st, s) => (s.broker === 'demo' ? demoSignals() : st.list('g:' + s.acct + ':'));
function applyGate(a, g) { const an = { ...a }; if (!g.ok && (an.state === 'LONG' || an.state === 'SHORT')) { an.reasons = [...an.reasons, g.why]; an.blockedBy = g.why; an.state = 'WAIT'; } return an; }

async function api(req, env, u) {
  const path = u.pathname, sid = req.headers.get('x-sid') || '';
  if (!/^[a-f0-9]{32}$/.test(sid)) return J({ error: 'Browser session id missing. Page reload karo.', needsLogin: true }, 400);
  const st = store(env);
  if (path === '/api/session') {
    try {
      if (req.method === 'DELETE') { await st.del('s:' + sid); await st.del('p:' + sid); return J({ connected: false }); }
      const save = async x => { const { acctId, ...r } = x; r.acct = x.broker === 'demo' ? 'demo' : (await sha(x.broker + ':' + acctId)).slice(0, 24); r.sid = sid; r.at = Date.now(); await st.put('s:' + sid, r); return J(info(r)); };
      if (req.method === 'POST') {
        const b = await req.json();
        if (b.code) { const p = await st.get('p:' + sid); if (!p) throw new Error('Login session nahi mila. Dashboard se dobara connect karo.'); const s = await finishOauth(p, String(b.code)); await st.del('p:' + sid); return save(s); }
        if (b.broker === 'demo') return save({ broker: 'demo', label: 'Demo', scenario: SCEN[b.scenario] ? b.scenario : 'bull' });
        const r = await connectBroker(b);
        if (r.loginUrl) { await st.put('p:' + sid, r.pending); return J({ loginUrl: r.loginUrl }); }
        return save(r.session);
      }
      const s = await st.get('s:' + sid); return J(s ? info(s) : { connected: false });
    } catch (e) { return J({ error: e.message }, 400); }
  }
  const s = await st.get('s:' + sid); if (!s) return J(NEED, 401);
  try {
    const q = u.searchParams, name = (q.get('i') || 'NIFTY').toUpperCase(), demo = s.broker === 'demo';
    if (path === '/api/analysis') {
      if (!NAMES.includes(name)) return J({ error: 'Unknown instrument' }, 400);
      const { a } = await liveData(s, name), sigs = await acctSignals(st, s), todays = sigs.filter(x => x.date === today()), g = gate(todays);
      return J({ instrument: name, analysis: applyGate(a, g), gate: g, todaySignals: todays, source: s.broker, demo, cfg: CFG });
    }
    if (path === '/api/overview') {
      const cards = [], sigs = await acctSignals(st, s), g = gate(sigs.filter(x => x.date === today())); let focus = null;
      for (const n of NAMES) { const { a } = await liveData(s, n), an = applyGate(a, g); cards.push({ name: n, ltp: a.ltp, prevClose: a.prevClose, state: an.state, context: a.context, spark: a.chart.map(c => c.c) }); if (n === 'NIFTY') focus = an; }
      let vix = null; try { vix = demo ? demoQuote('VIX') : await cached('V' + s.sid, 30000, () => quote(s, 'VIX')); } catch (e) { /* optional */ }
      return J({ cards, focus, vix, gate: g, source: s.broker, demo });
    }
    if (path === '/api/journal') {
      const sigs = (await acctSignals(st, s)).sort((a, b) => (a.candle < b.candle ? 1 : -1));
      return J({ signals: sigs, stats: stats(sigs), gate: gate(sigs.filter(x => x.date === today())), demo, cfg: CFG });
    }
    if (path === '/api/intel') {
      const [cues, fii] = await Promise.all([globalCues(), fiiDii()]), ctx = []; let vix = null;
      for (const n of NAMES) { const { a } = await liveData(s, n); ctx.push({ name: n, state: a.state, context: a.context }); }
      try { vix = demo ? demoQuote('VIX') : await cached('V' + s.sid, 30000, () => quote(s, 'VIX')); } catch (e) { /* optional */ }
      return J({ vix, cues, fii, ctx, demo });
    }
    if (path === '/api/scan') {
      const raw = demo ? demoScan() : await cached('S' + s.sid, 20000, () => scanQuotes(s));
      return J({ ...scoreScan(raw), universe: raw.length, time: new Date().toISOString(), demo, source: s.broker });
    }
    if (path === '/api/options') {
      if (!NAMES.includes(name)) return J({ error: 'Unknown instrument' }, 400);
      const ex = q.get('expiry') || '', c = demo ? demoChain(name) : await cached('O' + s.sid + name + ex, 30000, () => optionChain(s, name, ex));
      return J({ ...summarizeChain(c), demo, instrument: name });
    }
    return J({ error: 'Not found' }, 404);
  } catch (e) {
    if (e.code === 'AUTH') { await st.del('s:' + sid); return J({ ...NEED, error: e.message }, 401); }
    if (e.message === 'UNSUPPORTED') return J({ unsupported: true, broker: s.broker });
    return J({ error: e.message }, 502);
  }
}

// ----- automatic journal: har 5 min, har connected (non-demo) account ke liye -----
async function tickOne(st, s) {
  const now = Date.now(); let all = await st.list('g:' + s.acct + ':');
  for (const name of NAMES) {
    try {
      const { raw, a } = await liveData(s, name, 0);
      for (const g of all.filter(x => x.date === today() && x.inst === name && x.status === 'OPEN')) { const n = evalSignal(g, raw.c5, now); if (n.status !== 'OPEN' || n.t1hit !== g.t1hit) { await st.put('g:' + s.acct + ':' + g.id, n); Object.assign(g, n); } }
      if ((a.state === 'LONG' || a.state === 'SHORT') && marketOpen(now) && gate(all.filter(x => x.date === today())).ok) {
        const p = a.plan, id = today() + '_' + name + '_' + p.side + '_' + p.signalCandle.slice(11, 16).replace(':', '');
        if (!all.some(x => x.id === id)) { const sig = { id, date: today(), inst: name, side: p.side, candle: p.signalCandle, entry: p.trigger, sl: p.sl, t1: p.t1, t2: p.t2, risk: p.risk, confluence: a.confluence[p.side.toLowerCase()], reasons: a.reasons, status: 'OPEN', r: null, rule: 'v0.3' }; await st.put('g:' + s.acct + ':' + id, sig); all.push(sig); }
      }
    } catch (e) { console.error(s.acct.slice(0, 6), name, e.message); if (e.code === 'AUTH') { await st.del('s:' + s.sid); return; } }
  }
}
async function tickAll(env) {
  const now = Date.now(), t = istNow(now); if (t.dow < 1 || t.dow > 5 || t.hm < '09:15' || t.hm > '15:35') return;
  const st = store(env), seen = new Set(), uniq = [];
  for (const s of await st.list('s:')) { if (s.broker === 'demo') continue; if (now - s.at > 30 * 36e5) { await st.del('s:' + s.sid); continue; } if (!seen.has(s.acct)) { seen.add(s.acct); uniq.push(s); } }
  const list = uniq.slice(0, 40);
  for (let i = 0; i < list.length; i += 5) await Promise.all(list.slice(i, i + 5).map(s => tickOne(st, s).catch(e => console.error(e.message))));
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url); if (!u.pathname.startsWith('/api/')) return serve(u.pathname);
    try { return await api(req, env, u); } catch (e) { return J({ error: e.message }, 500); }
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(tickAll(env)); },
};
