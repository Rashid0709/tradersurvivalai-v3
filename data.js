// Market intelligence (global cues, FII/DII best-effort), option-chain summary, F&O scan scoring.
const cache = new Map();
async function memo(k, ttl, fn) { const c = cache.get(k); if (c && Date.now() - c.at < ttl) return c.v; const v = await fn(); cache.set(k, { at: Date.now(), v }); return v; }
const G = [['S&P 500', '%5EGSPC'], ['Nasdaq', '%5EIXIC'], ['Dow Jones', '%5EDJI'], ['Nikkei 225', '%5EN225'], ['Hang Seng', '%5EHSI'], ['Brent crude', 'BZ%3DF'], ['US dollar index', 'DX-Y.NYB'], ['USD/INR', 'INR%3DX'], ['US 10Y yield', '%5ETNX']];
async function yahoo(sym) {
  const r = await fetch('https://query1.finance.yahoo.com/v8/finance/chart/' + sym + '?interval=1d&range=1d', { headers: { 'User-Agent': 'Mozilla/5.0' } });
  const m = (await r.json()).chart.result[0].meta; return { price: m.regularMarketPrice, prev: m.chartPreviousClose, time: m.regularMarketTime * 1000 };
}
export const globalCues = () => memo('g', 300000, async () => {
  const res = await Promise.allSettled(G.map(([, s]) => yahoo(s)));
  return G.map(([name], i) => { const r = res[i]; return r.status === 'fulfilled' && r.value.price ? { name, price: r.value.price, chg: r.value.prev ? (r.value.price - r.value.prev) / r.value.prev * 100 : null, time: r.value.time } : { name, unavailable: true }; });
});
export const fiiDii = () => memo('f', 600000, async () => {
  try {
    const h = { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json', Referer: 'https://www.nseindia.com/' }, r1 = await fetch('https://www.nseindia.com/', { headers: h });
    const ck = (r1.headers.getSetCookie ? r1.headers.getSetCookie() : []).map(c => c.split(';')[0]).join('; ');
    const j = await (await fetch('https://www.nseindia.com/api/fiidiiTradeReact', { headers: { ...h, Cookie: ck } })).json();
    if (!Array.isArray(j) || !j.length) throw new Error('empty');
    return j.map(x => ({ category: x.category, date: x.date, buy: +x.buyValue, sell: +x.sellValue, net: +x.netValue }));
  } catch (e) { return null; }
});

export function summarizeChain(c) {
  const rows = c.rows.filter(r => r.strike > 0); if (!rows.length) return { ...c, rows: [] };
  const spot = c.spot || rows[Math.floor(rows.length / 2)].strike;
  const atmI = rows.reduce((b, r, i) => (Math.abs(r.strike - spot) < Math.abs(rows[b].strike - spot) ? i : b), 0);
  const win = rows.slice(Math.max(0, atmI - 8), atmI + 9), S = (k, f) => rows.reduce((a, r) => a + (r[k][f] || 0), 0);
  const pcr = S('ce', 'oi') ? S('pe', 'oi') / S('ce', 'oi') : null;
  let best = null; for (const k of rows) { let p = 0; for (const r of rows) { p += (r.ce.oi || 0) * Math.max(0, k.strike - r.strike) + (r.pe.oi || 0) * Math.max(0, r.strike - k.strike); } if (!best || p < best.p) best = { strike: k.strike, p }; }
  const top = k => rows.reduce((b, r) => ((r[k].oi || 0) > ((b && b[k].oi) || 0) ? r : b), null);
  return { expiries: c.expiries, expiry: c.expiry, spot, beta: c.beta, atm: rows[atmI].strike, rows: win, pcr, maxPain: best && best.strike, callWall: top('ce') && top('ce').strike, putWall: top('pe') && top('pe').strike, totals: { ceOI: S('ce', 'oi'), peOI: S('pe', 'oi') } };
}

export function scoreScan(list) {
  const rows = list.filter(x => x.prev > 0 && x.high >= x.low).map(x => {
    const chg = (x.ltp - x.prev) / x.prev * 100, pos = (x.ltp - x.low) / ((x.high - x.low) || 1), gap = (x.open - x.prev) / x.prev * 100, vw = x.vwap > 0 ? x.ltp > x.vwap : null;
    return { ...x, chg, pos, gap, aboveVwap: vw };
  });
  const mk = long => rows.map(x => {
    const d = long ? 1 : -1, c = x.chg * d, p = long ? x.pos : 1 - x.pos, why = [];
    if (c >= 0.4) why.push((long ? '+' : '') + x.chg.toFixed(2) + '% move'); if (p >= 0.65) why.push(long ? 'near day high' : 'near day low');
    if (x.aboveVwap === long) why.push(long ? 'above VWAP' : 'below VWAP'); if (x.gap * d > 0.2) why.push('gap in direction');
    const ok = c >= 0.4 && p >= 0.65 && (x.aboveVwap === null || x.aboveVwap === long);
    return { ...x, score: +(c * (0.5 + p)).toFixed(2), why, ok };
  }).filter(x => x.ok).sort((a, b) => b.score - a.score).slice(0, 8);
  return { long: mk(true), short: mk(false), covered: rows.length };
}
