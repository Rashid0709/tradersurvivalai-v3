// Deterministic, explainable rules. Thresholds CFG mein hain. Confluence = sirf rule-count, win probability nahi.
export const CFG = { maxSignals: 2, dayStopR: -2, rr: 2, extendATR: 1, stopATR: 2, rsiLong: [50, 78], rsiShort: [22, 50], bodyMin: 0.3, adxMin: 20, staleMin: 10 };
const P = a => a.map(x => ({ t: x[0], o: x[1], h: x[2], l: x[3], c: x[4], v: x[5] }));
const ms = c => new Date(c.t).getTime();
const sum = a => a.reduce((x, y) => x + y, 0);
const ema = (v, n) => { const k = 2 / (n + 1); let e = v[0]; return v.map((x, i) => (i ? (e = x * k + e * (1 - k)) : e)); };
function rsi(v, n = 14) {
  if (v.length <= n) return null; let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = v[i] - v[i - 1]; d > 0 ? (g += d) : (l -= d); }
  g /= n; l /= n;
  for (let i = n + 1; i < v.length; i++) { const d = v[i] - v[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
const trs = cs => cs.map((c, i) => (i ? Math.max(c.h - c.l, Math.abs(c.h - cs[i - 1].c), Math.abs(c.l - cs[i - 1].c)) : c.h - c.l));
function atr(cs, n = 14) {
  if (cs.length <= n) return null; const tr = trs(cs); let a = sum(tr.slice(1, n + 1)) / n;
  for (let i = n + 1; i < tr.length; i++) a = (a * (n - 1) + tr[i]) / n; return a;
}
function adx(cs, n = 14) {
  if (cs.length < 3 * n) return null;
  const tr = trs(cs).slice(1), pm = [], mm = [];
  for (let i = 1; i < cs.length; i++) { const up = cs[i].h - cs[i - 1].h, dn = cs[i - 1].l - cs[i].l; pm.push(up > dn && up > 0 ? up : 0); mm.push(dn > up && dn > 0 ? dn : 0); }
  let a = sum(tr.slice(0, n)), b = sum(pm.slice(0, n)), d = sum(mm.slice(0, n)), r;
  const calc = () => { const p = 100 * b / a, m = 100 * d / a; return { p, m, dx: 100 * Math.abs(p - m) / ((p + m) || 1) }; };
  r = calc(); const dx = [r.dx];
  for (let i = n; i < tr.length; i++) { a = a - a / n + tr[i]; b = b - b / n + pm[i]; d = d - d / n + mm[i]; r = calc(); dx.push(r.dx); }
  let ad = sum(dx.slice(0, n)) / Math.min(n, dx.length); for (let i = n; i < dx.length; i++) ad = (ad * (n - 1) + dx[i]) / n;
  return { adx: ad, pdi: r.p, mdi: r.m };
}
export const istNow = now => { const s = new Date(now + 19800000).toISOString(); return { day: s.slice(0, 10), hm: s.slice(11, 16), dow: new Date(now + 19800000).getUTCDay() }; };
export const marketOpen = now => { const t = istNow(now); return t.dow >= 1 && t.dow <= 5 && t.hm >= '09:15' && t.hm < '15:30'; };

export function analyze({ c5, c15, daily, q }, now = Date.now()) {
  const T = istNow(now), a5 = P(c5), a15 = P(c15), ad = P(daily);
  const cl5 = a5.filter(c => ms(c) + 3e5 <= now), tc5 = cl5.filter(c => c.t.slice(0, 10) === T.day);
  const out = { time: new Date(now).toISOString(), ltp: q && q.ltp, prevClose: q && q.close, open: marketOpen(now), chart: a5.filter(c => c.t.slice(0, 10) === T.day).slice(-90), levels: {}, ind: {}, checks: { long: [], short: [] }, reasons: [], state: 'WAIT', context: null };
  const done = (st, r) => { out.state = st; if (r) out.reasons.push(r); return out; };
  if (!tc5.length) return done('DATA_NOT_READY', 'Aaj ke closed 5m candles nahi mile (market band, holiday ya pre-open).');
  const last = tc5[tc5.length - 1]; out.lastCandle = last;
  if (out.open && now - ms(last) > (CFG.staleMin + 5) * 6e4) return done('DATA_NOT_READY', 'Data stale hai: last closed candle ' + last.t.slice(11, 16) + ' IST.');
  const f15 = a15.find(c => c.t.slice(0, 10) === T.day && c.t.slice(11, 16) === '09:15'), pd = ad.filter(c => c.t.slice(0, 10) < T.day).pop();
  const closes = cl5.map(c => c.c), e20 = ema(closes, 20), r14 = rsi(closes), at = atr(cl5), ax = adx(cl5);
  const typ = c => (c.h + c.l + c.c) / 3, avwap = sum(tc5.map(typ)) / tc5.length;
  const ctxC = tc5.filter(c => c.t.slice(11, 16) < '09:30'), avw0 = ctxC.length ? sum(ctxC.map(typ)) / ctxC.length : avwap;
  out.first15 = f15 || null;
  out.levels = { f15h: f15 && f15.h, f15l: f15 && f15.l, pdh: pd && pd.h, pdl: pd && pd.l, avwap };
  out.ind = { ema20: e20[e20.length - 1], rsi: r14, atr: at, adx: ax && ax.adx, pdi: ax && ax.pdi, mdi: ax && ax.mdi };
  if (!f15 || ms(f15) + 9e5 > now) return done('WAIT', 'Pehli 15m candle (9:15 se 9:30) close hone ka wait.');
  if (r14 == null || at == null || !ax) return done('DATA_NOT_READY', 'Indicators ke liye candles kam hain.');
  const rng = f15.h - f15.l, body = Math.abs(f15.c - f15.o) / (rng || 1), pos = (f15.c - f15.o > 0 ? (f15.c - f15.l) : (f15.c - f15.l)) / (rng || 1);
  const ctx = body < CFG.bodyMin ? 'range' : f15.c > f15.o && pos >= 0.6 && f15.c > avw0 ? 'bullish' : f15.c < f15.o && pos <= 0.4 && f15.c < avw0 ? 'bearish' : 'unclear';
  out.context = ctx;
  const px = last.c, E = e20[e20.length - 1];
  const mk = long => {
    const lvl = long ? f15.h : f15.l, d = long ? 1 : -1, rr = long ? CFG.rsiLong : CFG.rsiShort;
    const sl = long ? Math.min(last.l, lvl) - 0.1 * at : Math.max(last.h, lvl) + 0.1 * at, risk = Math.abs(px - sl);
    const items = [
      ['bias', '15m directional bias (' + ctx + ')', ctx === (long ? 'bullish' : 'bearish')],
      ['breakout', '5m close ' + (long ? 'above' : 'below') + ' first-15m ' + (long ? 'high' : 'low') + ' (' + lvl.toFixed(1) + ')', long ? px > lvl : px < lvl],
      ['vwap', 'Price ' + (long ? 'above' : 'below') + ' session average (VWAP proxy)', long ? px > avwap : px < avwap],
      ['ema', 'Price ' + (long ? 'above' : 'below') + ' EMA20', long ? px > E : px < E],
      ['rsi', 'RSI ' + r14.toFixed(0) + ' within ' + rr[0] + '-' + rr[1], r14 >= rr[0] && r14 <= rr[1]],
      ['adx', 'ADX ' + ax.adx.toFixed(0) + ' ≥ ' + CFG.adxMin + (long ? ' with +DI above -DI' : ' with -DI above +DI'), ax.adx >= CFG.adxMin && (long ? ax.pdi > ax.mdi : ax.mdi > ax.pdi)],
      ['vol', 'Volume confirmation (brokers do not give index volume)', null],
      ['closed', '5m candle close confirmed', true],
      ['ext', 'Breakout not extended (within ' + CFG.extendATR + ' ATR)', Math.abs(px - lvl) <= CFG.extendATR * at],
      ['stop', 'Stop on correct side, within ' + CFG.stopATR + ' ATR', (long ? sl < px : sl > px) && risk > 0 && risk <= CFG.stopATR * at],
    ].map(([k, label, ok]) => ({ k, label, ok }));
    return { items, sl, risk, d, lvl };
  };
  const L = mk(true), S = mk(false); out.checks = { long: L.items, short: S.items };
  const cnt = it => { const v = it.filter(c => c.ok !== null); return v.filter(c => c.ok).length + '/' + v.length; };
  out.confluence = { long: cnt(L.items), short: cnt(S.items) };
  if (ctx === 'range' || ctx === 'unclear') return done('NO_TRADE', 'No statistical edge: 15m context is ' + ctx + '. Aggressive signal nahi.');
  const long = ctx === 'bullish', sd = long ? L : S, fail = sd.items.filter(c => c.ok === false);
  if (fail.length) return done('WAIT', 'Direction visible (' + ctx + ') but confirmation missing: ' + fail.map(c => c.label).join('; ') + '.');
  out.plan = { side: long ? 'LONG' : 'SHORT', trigger: px, sl: sd.sl, risk: sd.risk, t1: px + sd.d * sd.risk, t2: px + sd.d * CFG.rr * sd.risk, signalCandle: last.t };
  return done(long ? 'LONG' : 'SHORT', '15m ' + ctx + ' + 5m close beyond first-15m level; EMA, VWAP proxy, RSI and ADX align.');
}

// Outcome: SL pehle (conservative), phir T2. 15:15 ke baad EOD. R multiples mein.
export function evalSignal(sig, c5raw, now = Date.now()) {
  const d = sig.side === 'LONG' ? 1 : -1, cs = P(c5raw).filter(c => c.t > sig.candle && ms(c) + 3e5 <= now);
  for (const c of cs) {
    if (d > 0 ? c.l <= sig.sl : c.h >= sig.sl) return { ...sig, status: 'SL', r: -1, closedAt: c.t };
    if (d > 0 ? c.h >= sig.t1 : c.l <= sig.t1) sig.t1hit = true;
    if (d > 0 ? c.h >= sig.t2 : c.l <= sig.t2) return { ...sig, status: 'T2', r: CFG.rr, closedAt: c.t };
  }
  if (istNow(now).hm >= '15:15' && cs.length) { const lc = cs[cs.length - 1]; return { ...sig, status: 'EOD', r: +(d * (lc.c - sig.entry) / sig.risk).toFixed(2), closedAt: lc.t }; }
  return sig;
}
export const closedOnly = l => l.filter(s => s.status && s.status !== 'OPEN');
export function stats(list) {
  const f = closedOnly(list).sort((a, b) => (a.candle < b.candle ? -1 : 1)), n = f.length, w = f.filter(s => s.r > 0).length;
  let cum = 0, peak = 0, dd = 0, streak = 0, maxStreak = 0; const curve = [];
  for (const s of f) { cum += s.r; peak = Math.max(peak, cum); dd = Math.max(dd, peak - cum); curve.push(+cum.toFixed(2)); streak = s.r < 0 ? streak + 1 : 0; maxStreak = Math.max(maxStreak, streak); }
  const by = k => Object.values(f.reduce((m, s) => { const x = m[s[k]] || (m[s[k]] = { key: s[k], n: 0, w: 0, r: 0 }); x.n++; x.w += s.r > 0 ? 1 : 0; x.r += s.r; return m; }, {})).map(x => ({ ...x, r: +x.r.toFixed(2) }));
  return { signals: list.length, closed: n, open: list.length - n, winRate: n ? Math.round(w / n * 100) : null, totalR: +cum.toFixed(2), avgR: n ? +(cum / n).toFixed(2) : null, maxDrawdownR: +dd.toFixed(2), curStreak: streak, maxLossStreak: maxStreak, curve, byInst: by('inst'), bySide: by('side') };
}
export function gate(todays) {
  const r = closedOnly(todays).reduce((a, s) => a + s.r, 0);
  if (todays.length >= CFG.maxSignals) return { ok: false, dayR: +r.toFixed(2), used: todays.length, why: 'Aaj ke ' + CFG.maxSignals + ' signals ho chuke. Ab aur nahi.' };
  if (r <= CFG.dayStopR) return { ok: false, dayR: +r.toFixed(2), used: todays.length, why: 'Daily stop hit (' + r.toFixed(1) + 'R). Aaj band.' };
  return { ok: true, dayR: +r.toFixed(2), used: todays.length, why: 'Discipline gate khula hai.' };
}
