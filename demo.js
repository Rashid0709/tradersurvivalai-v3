// DEMO data: synthetic, deterministic. Hamesha "DEMO DATA" label ke saath dikhaya jaata hai, kabhi live ke saath mix nahi hota.
import { istNow } from './engine.js';
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const gauss = r => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
export const BASE = { NIFTY: 24300, BANKNIFTY: 58400, FINNIFTY: 27100, VIX: 13.2 };
export const SCEN = { bull: 'Bullish breakout', bear: 'Bearish breakdown', range: 'Range day', wait: 'Waiting for confirmation' };
export const PARAM = { bull: { h: 0.5, hs: 5, f: 10, fs: 3, r: 0.6, rs: 5 }, bear: { h: -0.5, hs: 5, f: -10, fs: 3, r: -0.6, rs: 5 }, range: { h: 0, hs: 4, f: 0.5, fs: 1.5, r: 0, rs: 3 }, wait: { h: 0.3, hs: 5, f: 10, fs: 3, r: -0.9, rs: 4 } };
export const SEEDS = {"bull": {"NIFTY": {"seed": 3, "t": "10:35"}, "BANKNIFTY": {"seed": 1002, "t": "10:35"}, "FINNIFTY": {"seed": 2005, "t": "10:30"}}, "bear": {"NIFTY": {"seed": 2, "t": "11:15"}, "BANKNIFTY": {"seed": 1003, "t": "10:35"}, "FINNIFTY": {"seed": 2001, "t": "10:35"}}, "range": {"NIFTY": {"seed": 1, "t": "10:30"}, "BANKNIFTY": {"seed": 1005, "t": "10:30"}, "FINNIFTY": {"seed": 2004, "t": "10:30"}}, "wait": {"NIFTY": {"seed": 1, "t": "10:30"}, "BANKNIFTY": {"seed": 1001, "t": "10:30"}, "FINNIFTY": {"seed": 2001, "t": "10:30"}}};
const addDays = (day, d) => new Date(Date.parse(day + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10);
const hm = i => { const m = 555 + 5 * i; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
export function build(name, scen, seed, day) {
  const R = rng(seed), p = PARAM[scen]; let px = BASE[name]; const all = [];
  for (let d = -5; d <= 0; d++) {
    const ds = addDays(day, d); px *= 1 + (d === 0 ? p.f * 0.6 : gauss(R) * 3) / 1e4;
    for (let i = 0; i < 75; i++) {
      const mu = d < 0 ? p.h : i < 3 ? p.f : p.r, sg = d < 0 ? p.hs : i < 3 ? p.fs : p.rs, o = px, c = o * (1 + (mu + sg * gauss(R)) / 1e4), w = Math.abs(gauss(R)) * sg * 0.5 / 1e4;
      all.push({ ds, i, t: ds + 'T' + hm(i) + ':00+05:30', o, h: Math.max(o, c) * (1 + w * R()), l: Math.min(o, c) * (1 - w * R()), c }); px = c;
    }
  }
  return all;
}
const agg = cs => ({ o: cs[0].o, h: Math.max(...cs.map(x => x.h)), l: Math.min(...cs.map(x => x.l)), c: cs[cs.length - 1].c });
export function rawAt(all, day, t) {
  const now = Date.parse(day + 'T' + t + ':00+05:30'), cs = all.filter(c => Date.parse(c.t) + 3e5 <= now), c5 = cs.map(c => [c.t, c.o, c.h, c.l, c.c, 0]), c15 = [], daily = [], days = [...new Set(cs.map(c => c.ds))];
  for (const ds of days) { const dc = cs.filter(c => c.ds === ds); for (let k = 0; k + 3 <= dc.length; k += 3) { const a = agg(dc.slice(k, k + 3)); c15.push([dc[k].t, a.o, a.h, a.l, a.c, 0]); } const a = agg(dc); daily.push([ds + 'T00:00:00+05:30', a.o, a.h, a.l, a.c, 0]); }
  const today = cs.filter(c => c.ds === day), prev = cs.filter(c => c.ds < day);
  return { now, raw: { c5, c15, daily, q: { ltp: cs[cs.length - 1].c, close: prev.length ? prev[prev.length - 1].c : null } } };
}
export function demoRaw(name, scen) {
  const day = istNow(Date.now()).day, s = (SEEDS[scen] || SEEDS.bull || {})[name] || { seed: 1, t: '11:30' };
  return rawAt(build(name, scen in SEEDS ? scen : 'bull', s.seed, day), day, s.t);
}
export function demoQuote(name) { if (name === 'VIX') return { ltp: 13.42, close: 13.1 }; return demoRaw(name, 'bull').raw.q; }
export function demoSignals() {
  const R = rng(7), out = [], day = istNow(Date.now()).day; let d = -1;
  while (out.length < 26 && d > -70) {
    const ds = addDays(day, d--), dow = new Date(ds + 'T00:00:00Z').getUTCDay(); if (dow === 0 || dow === 6) continue;
    for (let k = 0; k < (R() < 0.7 ? 1 : 2) && out.length < 26; k++) {
      const u = R(), status = u < 0.5 ? 'SL' : u < 0.78 ? 'T2' : 'EOD', r = status === 'SL' ? -1 : status === 'T2' ? 2 : +(R() * 2.2 - 0.7).toFixed(2), inst = ['NIFTY', 'BANKNIFTY', 'FINNIFTY'][Math.floor(R() * 3)], side = R() < 0.55 ? 'LONG' : 'SHORT', hh = 9 + Math.floor(R() * 4), mm = 5 * Math.floor(R() * 12), e = Math.round(BASE[inst] * (0.97 + R() * 0.05));
      const risk = Math.round(e * 0.0012), dd = side === 'LONG' ? 1 : -1;
      out.push({ id: ds + '_' + inst + '_' + k, date: ds, inst, side, candle: ds + 'T' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ':00+05:30', entry: e, sl: e - dd * risk, t1: e + dd * risk, t2: e + dd * 2 * risk, risk, status, r, demo: true, reasons: ['DEMO: sample signal'] });
    }
  }
  return out;
}
import { SYMS } from './brokers.js';
export function demoScan() {
  const R = rng(11);
  return SYMS.map(sym => { const prev = 400 + R() * 2600, ch = (R() - 0.5) * 5, ltp = prev * (1 + ch / 100), open = prev * (1 + (R() - 0.5) * 0.012), hi = Math.max(ltp, open) * (1 + R() * 0.004), lo = Math.min(ltp, open) * (1 - R() * 0.004); return { sym, ltp, prev, open, high: hi, low: lo, vol: Math.round(R() * 5e6), vwap: (ltp + (hi + lo) / 2) / 2 }; });
}
export function demoChain(name) {
  const R = rng(5), step = name === 'BANKNIFTY' ? 100 : 50, spot = BASE[name], atm = Math.round(spot / step) * step, day = istNow(Date.now()).day, rows = [];
  for (let k = -20; k <= 20; k++) { const s = atm + k * step, peakC = Math.exp(-Math.pow((k - 6) / 5, 2)), peakP = Math.exp(-Math.pow((k + 6) / 5, 2)), ce = Math.round((2e5 + 1.2e6 * peakC) * (0.8 + R() * 0.4)), pe = Math.round((2e5 + 1.2e6 * peakP) * (0.8 + R() * 0.4)); rows.push({ strike: s, ce: { ltp: Math.max(1, spot - s + 40 + R() * 20), oi: ce, chg: Math.round((R() - 0.4) * ce * 0.2), vol: Math.round(ce * 0.6), iv: 12 + R() * 4 }, pe: { ltp: Math.max(1, s - spot + 40 + R() * 20), oi: pe, chg: Math.round((R() - 0.4) * pe * 0.2), vol: Math.round(pe * 0.6), iv: 12 + R() * 4 } }); }
  return { expiries: [7, 14, 21].map(d => addDays(day, d)), expiry: addDays(day, 7), spot, rows };
}
