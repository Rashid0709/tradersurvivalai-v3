// Brokers: sab READ-ONLY (login, candles, quote, option chain, scanner quotes). Koi order/trade endpoint nahi.
// Har adapter candles ko [ISO-IST, o, h, l, c, v] mein normalize karta hai; engine broker-agnostic hai.
export class BrokerAuthError extends Error { constructor(m) { super(m); this.code = 'AUTH'; } }
const enc = encodeURIComponent, sleep = ms => new Promise(r => setTimeout(r, ms));
export async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const ist = ms => new Date(ms + 19800000).toISOString().slice(0, 19) + '+05:30';
const fmt = (ms, sec) => { const d = new Date(ms + 19800000).toISOString(); return d.slice(0, 10) + ' ' + d.slice(11, sec ? 19 : 16); };
const dday = ms => new Date(ms + 19800000).toISOString().slice(0, 10);
const mask = c => (c ? String(c)[0] + '••••' + String(c).slice(-3) : '');
async function jf(url, opt) { const r = await fetch(url, opt); const j = await r.json().catch(() => ({})); return { r, j }; }
const pick = (o, ks) => Object.fromEntries(ks.filter(k => typeof o[k] === 'string' && o[k].length < 600).map(k => [k, o[k].trim()]));
const need = (o, ks) => { for (const k of ks) if (!o[k]) throw new Error('Saari fields bharo.'); };
const ALL = { c5: 1, c15: 1, daily: 1, q: 1 };
const par = async J => { const ks = Object.keys(J), v = await Promise.all(ks.map(k => J[k])); return Object.fromEntries(ks.map((k, i) => [k, v[i]])); };
export const NAMES = ['NIFTY', 'BANKNIFTY', 'FINNIFTY'];
export const SYMS = ['RELIANCE', 'TCS', 'HDFCBANK', 'ICICIBANK', 'INFY', 'SBIN', 'BHARTIARTL', 'ITC', 'LT', 'KOTAKBANK', 'AXISBANK', 'HINDUNILVR', 'BAJFINANCE', 'MARUTI', 'SUNPHARMA', 'TATASTEEL', 'NTPC', 'ONGC', 'POWERGRID', 'ASIANPAINT', 'ULTRACEMCO', 'TITAN', 'WIPRO', 'HCLTECH', 'M&M', 'ADANIENT', 'ADANIPORTS', 'COALINDIA', 'JSWSTEEL', 'BAJAJFINSV', 'INDUSINDBK', 'TECHM', 'DRREDDY', 'CIPLA', 'EICHERMOT', 'GRASIM', 'HINDALCO', 'BPCL', 'APOLLOHOSP', 'BRITANNIA', 'SBILIFE', 'HDFCLIFE'];

// ---------- Angel One ----------
const AB = 'https://apiconnect.angelone.in', AT = { NIFTY: ['99926000', 'Nifty 50'], BANKNIFTY: ['99926009', 'Nifty Bank'], FINNIFTY: ['99926037', 'Nifty Fin Service'], VIX: ['99919000', 'India VIX'] };
const ah = (jwt, key) => ({ 'Content-Type': 'application/json', Accept: 'application/json', 'X-UserType': 'USER', 'X-SourceID': 'WEB', 'X-ClientLocalIP': '127.0.0.1', 'X-ClientPublicIP': '127.0.0.1', 'X-MACAddress': '00:00:00:00:00:00', 'X-PrivateKey': key, ...(jwt ? { Authorization: 'Bearer ' + jwt } : {}) });
async function acall(s, path, body) {
  const { r, j } = await jf(AB + path, { method: 'POST', headers: ah(s.jwt, s.apiKey), body: JSON.stringify(body) });
  if (!j.status) { if (/token|session|invalid|unauthor|expire/i.test(j.message || '')) throw new BrokerAuthError('Angel One session expire. Dobara connect karo.'); throw new Error('Angel API: ' + (j.message || r.status)); }
  return j.data;
}
const angel = {
  async connect(b) {
    need(b, ['apiKey', 'clientCode', 'pin', 'totp']);
    if (!/^\d{4,6}$/.test(b.pin) || !/^\d{6}$/.test(b.totp)) throw new Error('PIN 4-6 digit aur TOTP 6 digit hona chahiye.');
    const { r, j } = await jf(AB + '/rest/auth/angelbroking/user/v1/loginByPassword', { method: 'POST', headers: ah(null, b.apiKey), body: JSON.stringify({ clientcode: b.clientCode, password: b.pin, totp: b.totp }) });
    if (!j.status) throw new Error('Angel One login failed: ' + (j.message || r.status));
    return { broker: 'angel', jwt: j.data.jwtToken, apiKey: b.apiKey, label: mask(b.clientCode), acctId: b.clientCode.toUpperCase() };
  },
  async quote(s, n) { const t = AT[n], q = await acall(s, '/rest/secure/angelbroking/order/v1/getLtpData', { exchange: 'NSE', tradingsymbol: t[1], symboltoken: t[0] }); return { ltp: q.ltp, close: q.close }; },
  async fetchAll(s, n, need = ALL) {
    const t = AT[n], now = Date.now(), cd = (iv, d) => acall(s, '/rest/secure/angelbroking/historical/v1/getCandleData', { exchange: 'NSE', symboltoken: t[0], interval: iv, fromdate: fmt(now - d * 864e5), todate: fmt(now) }), o = {};
    if (need.c5) { o.c5 = await cd('FIVE_MINUTE', 6); await sleep(350); }
    if (need.c15) { o.c15 = await cd('FIFTEEN_MINUTE', 4); await sleep(350); }
    if (need.daily) { o.daily = await cd('ONE_DAY', 12); await sleep(350); }
    if (need.q) o.q = await this.quote(s, n);
    return o;
  },
};

// ---------- Dhan ----------
const DH = 'https://api.dhan.co/v2', DI = { NIFTY: '13', BANKNIFTY: '25', FINNIFTY: '27', VIX: '21' };
const dh = s => ({ 'Content-Type': 'application/json', Accept: 'application/json', 'access-token': s.token, ...(s.clientId ? { 'client-id': s.clientId } : {}) });
async function dcall(s, path, body) {
  const { r, j } = await jf(DH + path, body ? { method: 'POST', headers: dh(s), body: JSON.stringify(body) } : { headers: dh(s) });
  const msg = j.errorMessage || j.message || '';
  if (r.status === 401 || r.status === 403 || /token|authenticat/i.test(msg)) throw new BrokerAuthError('Dhan token galat ya expire. Naya access token daalo.');
  if (!r.ok) throw new Error('Dhan API: ' + (msg || r.status));
  return j;
}
const dts = t => ist((t < 1.6e9 ? t + 315532800 : t) * 1000);
const dz = j => (j.timestamp || []).map((t, i) => [dts(t), j.open[i], j.high[i], j.low[i], j.close[i], j.volume ? j.volume[i] : 0]);
const dhan = {
  async connect(b) { need(b, ['clientId', 'token']); const p = await dcall({ token: b.token }, '/profile'); const id = p.dhanClientId || b.clientId; return { broker: 'dhan', clientId: b.clientId, token: b.token, label: mask(id), acctId: String(id) }; },
  async quote(s, n) { const q = await dcall(s, '/marketfeed/ohlc', { IDX_I: [+DI[n]] }), x = ((q.data || {}).IDX_I || {})[DI[n]] || {}; return { ltp: x.last_price, close: x.ohlc && x.ohlc.close }; },
  async fetchAll(s, n, need = ALL) {
    const id = DI[n], now = Date.now(), J = {}, intra = iv => dcall(s, '/charts/intraday', { securityId: id, exchangeSegment: 'IDX_I', instrument: 'INDEX', interval: iv, fromDate: fmt(now - 6 * 864e5, 1), toDate: fmt(now, 1) }).then(dz);
    if (need.c5) J.c5 = intra('5'); if (need.c15) J.c15 = intra('15');
    if (need.daily) J.daily = dcall(s, '/charts/historical', { securityId: id, exchangeSegment: 'IDX_I', instrument: 'INDEX', expiryCode: 0, fromDate: dday(now - 12 * 864e5), toDate: dday(now + 864e5) }).then(dz);
    if (need.q) J.q = this.quote(s, n);
    return par(J);
  },
  async optionChain(s, n, expiry) {
    const base = { UnderlyingScrip: +DI[n], UnderlyingSeg: 'IDX_I' }, ex = await dcall(s, '/optionchain/expirylist', base), expiries = ex.data || [];
    const e = expiry && expiries.includes(expiry) ? expiry : expiries[0], c = await dcall(s, '/optionchain', { ...base, Expiry: e }), d = c.data || {}, oc = d.oc || {};
    const side = x => ({ ltp: x.last_price, oi: x.oi, chg: (x.oi || 0) - (x.previous_oi || 0), vol: x.volume, iv: x.implied_volatility });
    return { expiries, expiry: e, spot: d.last_price, rows: Object.keys(oc).map(k => ({ strike: +k, ce: side(oc[k].ce || {}), pe: side(oc[k].pe || {}) })).sort((a, b) => a.strike - b.strike) };
  },
};

// ---------- Fyers (OAuth) ----------
const FY = 'https://api-t1.fyers.in', FS = { NIFTY: 'NSE:NIFTY50-INDEX', BANKNIFTY: 'NSE:NIFTYBANK-INDEX', FINNIFTY: 'NSE:FINNIFTY-INDEX', VIX: 'NSE:INDIAVIX-INDEX' };
async function fget(s, path) {
  const { r, j } = await jf(FY + path, { headers: { Authorization: s.appId + ':' + s.token } });
  if (j.s !== 'ok') { if (r.status === 401 || /token|expire|authenticat|invalid/i.test(j.message || '')) throw new BrokerAuthError('Fyers session expire. Dobara login karo.'); throw new Error('Fyers API: ' + (j.message || r.status)); }
  return j;
}
const fyers = {
  oauth: true,
  loginUrl: b => { need(b, ['appId', 'secret']); return FY + '/api/v3/generate-authcode?client_id=' + enc(b.appId) + '&redirect_uri=' + enc(b.redirect) + '&response_type=code&state=tsai'; },
  async finish(p, code) {
    const { j } = await jf(FY + '/api/v3/validate-authcode', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ grant_type: 'authorization_code', appIdHash: await sha(p.appId + ':' + p.secret), code }) });
    if (!j.access_token) throw new Error('Fyers login failed: ' + (j.message || 'token nahi mila'));
    const s = { broker: 'fyers', appId: p.appId, token: j.access_token, label: p.appId.split('-')[0], acctId: p.appId };
    try { const pr = await fget(s, '/api/v3/profile'); if (pr.data && pr.data.fy_id) { s.acctId = pr.data.fy_id; s.label = mask(pr.data.fy_id); } } catch (e) { /* ok */ }
    return s;
  },
  async quote(s, n) { const q = await fget(s, '/data/quotes?symbols=' + enc(FS[n])), v = ((q.d || [])[0] || {}).v || {}; return { ltp: v.lp, close: v.prev_close_price }; },
  async fetchAll(s, n, need = ALL) {
    const now = Date.now(), J = {}, hist = (res, d) => fget(s, '/data/history?symbol=' + enc(FS[n]) + '&resolution=' + res + '&date_format=1&range_from=' + dday(now - d * 864e5) + '&range_to=' + dday(now) + '&cont_flag=1').then(j => (j.candles || []).map(c => [ist(c[0] * 1000), c[1], c[2], c[3], c[4], c[5]]));
    if (need.c5) J.c5 = hist('5', 6); if (need.c15) J.c15 = hist('15', 4); if (need.daily) J.daily = hist('D', 12); if (need.q) J.q = this.quote(s, n);
    return par(J);
  },
  async optionChain(s, n) {
    const j = await fget(s, '/data/options-chain-v3?symbol=' + enc(FS[n]) + '&strikecount=12'), d = j.data || {}, by = {}; let spot;
    for (const o of d.optionsChain || []) {
      if (!(o.strike_price > 0)) { spot = o.ltp; continue; }
      const r = by[o.strike_price] || (by[o.strike_price] = { strike: o.strike_price, ce: {}, pe: {} });
      Object.assign(o.option_type === 'CE' ? r.ce : r.pe, { ltp: o.ltp, oi: o.oi, chg: o.oich, vol: o.volume });
    }
    const expiries = (d.expiryData || []).map(e => e.date);
    return { expiries, expiry: expiries[0], spot, rows: Object.values(by).sort((a, b) => a.strike - b.strike), beta: true };
  },
  async scan(s) {
    const out = [];
    for (let i = 0; i < SYMS.length; i += 40) {
      const list = SYMS.slice(i, i + 40).map(x => 'NSE:' + x + '-EQ'), j = await fget(s, '/data/quotes?symbols=' + enc(list.join(',')));
      for (const r of j.d || []) { const v = r.v || {}; if (r.s === 'ok' && v.lp) out.push({ sym: r.n.replace('NSE:', '').replace('-EQ', ''), ltp: v.lp, prev: v.prev_close_price, open: v.open_price, high: v.high_price, low: v.low_price, vol: v.volume, vwap: v.atp }); }
    }
    return out;
  },
};

// ---------- Zerodha Kite (OAuth) ----------
const KT = 'https://api.kite.trade', KI = { NIFTY: 256265, BANKNIFTY: 260105, FINNIFTY: 257801, VIX: 264969 }, KQ = { NIFTY: 'NSE:NIFTY 50', BANKNIFTY: 'NSE:NIFTY BANK', FINNIFTY: 'NSE:NIFTY FIN SERVICE', VIX: 'NSE:INDIA VIX' };
async function kget(s, path) {
  const { r, j } = await jf(KT + path, { headers: { 'X-Kite-Version': '3', Authorization: 'token ' + s.apiKey + ':' + s.token } });
  if (j.status !== 'success') { if (r.status === 403 || j.error_type === 'TokenException') throw new BrokerAuthError('Kite session expire. Dobara login karo.'); throw new Error('Kite API: ' + (j.message || r.status)); }
  return j.data;
}
const kc = d => d.candles.map(c => [ist(new Date(String(c[0]).replace(/([+-]\d\d)(\d\d)$/, '$1:$2')).getTime()), c[1], c[2], c[3], c[4], c[5]]);
const kite = {
  oauth: true,
  loginUrl: b => { need(b, ['apiKey', 'secret']); return 'https://kite.zerodha.com/connect/login?v=3&api_key=' + enc(b.apiKey); },
  async finish(p, code) {
    const { j } = await jf(KT + '/session/token', { method: 'POST', headers: { 'X-Kite-Version': '3', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ api_key: p.apiKey, request_token: code, checksum: await sha(p.apiKey + code + p.secret) }).toString() });
    if (j.status !== 'success') throw new Error('Kite login failed: ' + (j.message || 'token nahi mila'));
    return { broker: 'kite', apiKey: p.apiKey, token: j.data.access_token, label: mask(j.data.user_id || p.apiKey), acctId: j.data.user_id || p.apiKey };
  },
  async quote(s, n) { const q = (await kget(s, '/quote?i=' + enc(KQ[n])))[KQ[n]] || {}; return { ltp: q.last_price, close: q.ohlc && q.ohlc.close }; },
  async fetchAll(s, n, need = ALL) {
    const now = Date.now(), o = {}, hist = (iv, d) => kget(s, '/instruments/historical/' + KI[n] + '/' + iv + '?from=' + enc(fmt(now - d * 864e5, 1)) + '&to=' + enc(fmt(now, 1))).then(kc);
    if (need.c5) { o.c5 = await hist('5minute', 6); await sleep(350); }
    if (need.c15) { o.c15 = await hist('15minute', 4); await sleep(350); }
    if (need.daily) { o.daily = await hist('day', 12); await sleep(350); }
    if (need.q) o.q = await this.quote(s, n);
    return o;
  },
  async scan(s) {
    const q = await kget(s, '/quote?' + SYMS.map(x => 'i=' + enc('NSE:' + x)).join('&')), out = [];
    for (const k of Object.keys(q)) { const v = q[k], o = v.ohlc || {}; if (v.last_price) out.push({ sym: k.replace('NSE:', ''), ltp: v.last_price, prev: o.close, open: o.open, high: o.high, low: o.low, vol: v.volume, vwap: v.average_price }); }
    return out;
  },
};

// ---------- Upstox (OAuth) ----------
const UP = 'https://api.upstox.com', UK = { NIFTY: 'NSE_INDEX|Nifty 50', BANKNIFTY: 'NSE_INDEX|Nifty Bank', FINNIFTY: 'NSE_INDEX|Nifty Fin Service', VIX: 'NSE_INDEX|India VIX' };
const uerr = j => (j.errors && j.errors[0] && j.errors[0].message) || j.message || '';
async function uget(s, path) {
  const { r, j } = await jf(UP + path, { headers: { Authorization: 'Bearer ' + s.token, Accept: 'application/json' } });
  if (j.status !== 'success') { if (r.status === 401 || /token|unauthor/i.test(uerr(j))) throw new BrokerAuthError('Upstox session expire. Dobara login karo.'); throw new Error('Upstox API: ' + (uerr(j) || r.status)); }
  return j.data;
}
const uz = d => ((d && d.candles) || []).map(c => [ist(new Date(c[0]).getTime()), c[1], c[2], c[3], c[4], c[5]]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
const upstox = {
  oauth: true,
  loginUrl: b => { need(b, ['apiKey', 'secret']); return UP + '/v2/login/authorization/dialog?client_id=' + enc(b.apiKey) + '&redirect_uri=' + enc(b.redirect) + '&response_type=code&state=tsai'; },
  async finish(p, code) {
    const { j } = await jf(UP + '/v2/login/authorization/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: new URLSearchParams({ code, client_id: p.apiKey, client_secret: p.secret, redirect_uri: p.redirect, grant_type: 'authorization_code' }).toString() });
    if (!j.access_token) throw new Error('Upstox login failed: ' + (uerr(j) || 'token nahi mila'));
    return { broker: 'upstox', apiKey: p.apiKey, token: j.access_token, label: mask(j.user_id || p.apiKey), acctId: j.user_id || p.apiKey };
  },
  async quote(s, n) { const d = await uget(s, '/v2/market-quote/quotes?instrument_key=' + enc(UK[n])), x = Object.values(d || {})[0] || {}; return { ltp: x.last_price, close: typeof x.net_change === 'number' && x.last_price != null ? x.last_price - x.net_change : x.ohlc && x.ohlc.close }; },
  async fetchAll(s, n, need = ALL) {
    const k = enc(UK[n]), now = Date.now(), fromD = d => dday(now - d * 864e5), yest = fromD(1), J = {};
    const mins = (m, d) => Promise.all([uget(s, '/v3/historical-candle/' + k + '/minutes/' + m + '/' + yest + '/' + fromD(d)), uget(s, '/v3/historical-candle/intraday/' + k + '/minutes/' + m)]).then(([h, i]) => uz(h).concat(uz(i)));
    if (need.c5) J.c5 = mins(5, 6); if (need.c15) J.c15 = mins(15, 4);
    if (need.daily) J.daily = uget(s, '/v3/historical-candle/' + k + '/days/1/' + fromD(0) + '/' + fromD(12)).then(uz);
    if (need.q) J.q = this.quote(s, n);
    return par(J);
  },
  async optionChain(s, n, expiry) {
    const key = enc(UK[n]), cs = await uget(s, '/v2/option/contract?instrument_key=' + key), td = dday(Date.now()), ex = c => (typeof c.expiry === 'number' ? dday(c.expiry) : String(c.expiry).slice(0, 10));
    const expiries = [...new Set((cs || []).map(ex))].filter(e => e >= td).sort(), e = expiry && expiries.includes(expiry) ? expiry : expiries[0], rows = (await uget(s, '/v2/option/chain?instrument_key=' + key + '&expiry_date=' + e)) || [];
    const side = x => { const m = (x && x.market_data) || {}, g = (x && x.option_greeks) || {}; return { ltp: m.ltp, oi: m.oi, chg: (m.oi || 0) - (m.prev_oi || 0), vol: m.volume, iv: g.iv }; };
    return { expiries, expiry: e, spot: rows[0] && rows[0].underlying_spot_price, rows: rows.map(r => ({ strike: r.strike_price, ce: side(r.call_options), pe: side(r.put_options) })).sort((a, b) => a.strike - b.strike), beta: true };
  },
};

const A = { angel, dhan, fyers, upstox, kite };
const FIELDS = ['apiKey', 'clientCode', 'pin', 'totp', 'clientId', 'token', 'appId', 'secret', 'redirect'];
export async function connectBroker(body) {
  const a = A[body.broker]; if (!a) throw new Error(body.broker === 'icici' ? 'ICICI Direct abhi supported nahi (coming soon).' : 'Ye broker supported nahi hai.');
  const b = pick(body, FIELDS);
  if (a.oauth) { if (!/^https:\/\/[^/]+\/broker\/callback\/$/.test(b.redirect || '')) throw new Error('Redirect URL galat hai.'); return { loginUrl: a.loginUrl(b), pending: { broker: body.broker, ...b } }; }
  return { session: await a.connect(b) };
}
export const finishOauth = (p, code) => A[p.broker].finish(p, code);
const ad = s => { const a = A[s.broker]; if (!a) throw new BrokerAuthError('Session invalid. Dobara connect karo.'); return a; };
export const fetchAll = (s, n, need) => ad(s).fetchAll(s, n, need);
export const quote = (s, n) => ad(s).quote(s, n);
export const optionChain = (s, n, e) => { const a = ad(s); if (!a.optionChain) throw new Error('UNSUPPORTED'); return a.optionChain(s, n, e); };
export const scanQuotes = s => { const a = ad(s); if (!a.scan) throw new Error('UNSUPPORTED'); return a.scan(s); };
