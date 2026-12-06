// src/index.js
import { DurableObject } from "cloudflare:workers";

// src/brokers.js
var BrokerAuthError = class extends Error {
  constructor(m) {
    super(m);
    this.code = "AUTH";
  }
};
var enc = encodeURIComponent;
var sleep = (ms2) => new Promise((r) => setTimeout(r, ms2));
async function sha(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
var ist = (ms2) => new Date(ms2 + 198e5).toISOString().slice(0, 19) + "+05:30";
var fmt = (ms2, sec) => {
  const d = new Date(ms2 + 198e5).toISOString();
  return d.slice(0, 10) + " " + d.slice(11, sec ? 19 : 16);
};
var dday = (ms2) => new Date(ms2 + 198e5).toISOString().slice(0, 10);
var mask = (c) => c ? String(c)[0] + "\u2022\u2022\u2022\u2022" + String(c).slice(-3) : "";
async function jf(url, opt) {
  const r = await fetch(url, opt);
  const j = await r.json().catch(() => ({}));
  return { r, j };
}
var pick = (o, ks) => Object.fromEntries(ks.filter((k) => typeof o[k] === "string" && o[k].length < 600).map((k) => [k, o[k].trim()]));
var need = (o, ks) => {
  for (const k of ks) if (!o[k]) throw new Error("Saari fields bharo.");
};
var ALL = { c5: 1, c15: 1, daily: 1, q: 1 };
var par = async (J2) => {
  const ks = Object.keys(J2), v = await Promise.all(ks.map((k) => J2[k]));
  return Object.fromEntries(ks.map((k, i) => [k, v[i]]));
};
var NAMES = ["NIFTY", "BANKNIFTY", "FINNIFTY"];
var SYMS = ["RELIANCE", "TCS", "HDFCBANK", "ICICIBANK", "INFY", "SBIN", "BHARTIARTL", "ITC", "LT", "KOTAKBANK", "AXISBANK", "HINDUNILVR", "BAJFINANCE", "MARUTI", "SUNPHARMA", "TATASTEEL", "NTPC", "ONGC", "POWERGRID", "ASIANPAINT", "ULTRACEMCO", "TITAN", "WIPRO", "HCLTECH", "M&M", "ADANIENT", "ADANIPORTS", "COALINDIA", "JSWSTEEL", "BAJAJFINSV", "INDUSINDBK", "TECHM", "DRREDDY", "CIPLA", "EICHERMOT", "GRASIM", "HINDALCO", "BPCL", "APOLLOHOSP", "BRITANNIA", "SBILIFE", "HDFCLIFE"];
var AB = "https://apiconnect.angelone.in";
var AT = { NIFTY: ["99926000", "Nifty 50"], BANKNIFTY: ["99926009", "Nifty Bank"], FINNIFTY: ["99926037", "Nifty Fin Service"], VIX: ["99919000", "India VIX"] };
var IPC = { ip: null, at: 0 };
async function pubIp() {
  if (Date.now() - IPC.at < 6e5) return IPC.ip;
  let ip = null;
  try {
    const r = await fetch("https://api.ipify.org?format=json", { signal: AbortSignal.timeout(2500) });
    ip = (await r.json()).ip || null;
  } catch (e) {
  }
  IPC = { ip, at: Date.now() };
  return ip;
}
var ah = (jwt, key, ip) => ({ "Content-Type": "application/json", Accept: "application/json", "X-UserType": "USER", "X-SourceID": "WEB", "X-ClientLocalIP": "192.168.1.10", "X-ClientPublicIP": ip || "127.0.0.1", "X-MACAddress": "9a:6b:3c:1d:2e:4f", "X-PrivateKey": key, ...jwt ? { Authorization: "Bearer " + jwt } : {} });
async function acall(s, path, body) {
  const hist = path.includes("/historical/"), key = hist ? s.histKey || s.apiKey : s.apiKey;
  const { r, j } = await jf(AB + path, { method: "POST", headers: ah(s.jwt, key, await pubIp()), body: JSON.stringify(body) });
  if (!j.status) {
    const m = j.message || "", ec = j.errorcode || "", tail = (m || r.status) + (ec ? " [" + ec + "]" : "");
    if (hist && /invalid api key/i.test(m)) throw new Error(s.histKey ? "Angel One ne Historical API key reject ki. Key check karo: ye Historical Data app ki key honi chahiye. (Angel: " + tail + ")" : 'Angel One: candles ke liye alag "Historical Data API" key chahiye, Trading API key se candles nahi milte. SmartAPI portal par Historical API ka app banao aur uski key Connect form ke "Historical API key" field mein daalo, phir dobara connect karo. (Angel: ' + tail + ")");
    if (r.status === 401 || r.status === 403 || ["AG8001", "AG8002", "AG8003", "AB8050", "AB8051"].includes(ec) || /invalid token|token (has )?expired|invalid session|session expired/i.test(m)) throw new BrokerAuthError("Angel One session expire ya token invalid. Dobara connect karo. (" + tail + ")");
    throw new Error("Angel API: " + tail);
  }
  return j.data;
}
var angel = {
  async connect(b) {
    need(b, ["apiKey", "clientCode", "pin", "totp"]);
    if (!/^\d{4,6}$/.test(b.pin) || !/^\d{6}$/.test(b.totp)) throw new Error("PIN 4-6 digit aur TOTP 6 digit hona chahiye.");
    const { r, j } = await jf(AB + "/rest/auth/angelbroking/user/v1/loginByPassword", { method: "POST", headers: ah(null, b.apiKey, await pubIp()), body: JSON.stringify({ clientcode: b.clientCode, password: b.pin, totp: b.totp }) });
    if (!j.status) throw new Error("Angel One login failed: " + (j.message || r.status));
    const sess = { broker: "angel", jwt: j.data.jwtToken, apiKey: b.apiKey, histKey: b.histKey || "", label: mask(b.clientCode), acctId: b.clientCode.toUpperCase(), rec: false };
    if (!sess.histKey) {
      try {
        await acall(sess, "/rest/secure/angelbroking/historical/v1/getCandleData", { exchange: "NSE", symboltoken: "99926000", interval: "ONE_DAY", fromdate: fmt(Date.now() - 5 * 864e5), todate: fmt(Date.now()) });
      } catch (e) {
        if (/Historical Data API/.test(e.message)) {
          try {
            await this.quote(sess, "NIFTY");
            sess.rec = true;
          } catch (e2) {
            sess.rec = false;
          }
        }
      }
    }
    return sess;
  },
  async quote(s, n) {
    const t = AT[n], f = (q) => ({ ltp: q.ltp, close: q.close, open: q.open, high: q.high, low: q.low });
    try {
      return f(await acall(s, "/rest/secure/angelbroking/order/v1/getLtpData", { exchange: "NSE", tradingsymbol: t[1], symboltoken: t[0] }));
    } catch (e) {
      if (e.code === "AUTH" || !/Invalid API Key/i.test(e.message)) throw e;
      const d = await acall(s, "/rest/secure/angelbroking/market/v1/quote/", { mode: "OHLC", exchangeTokens: { NSE: [t[0]] } }), x = (d && d.fetched || [])[0];
      if (!x) throw e;
      return f(x);
    }
  },
  async fetchAll(s, n, need2 = ALL) {
    const t = AT[n], now = Date.now(), cd = (iv, d) => acall(s, "/rest/secure/angelbroking/historical/v1/getCandleData", { exchange: "NSE", symboltoken: t[0], interval: iv, fromdate: fmt(now - d * 864e5), todate: fmt(now) }), o = {};
    if (need2.c5) {
      o.c5 = await cd("FIVE_MINUTE", 6);
      await sleep(350);
    }
    if (need2.c15) {
      o.c15 = await cd("FIFTEEN_MINUTE", 4);
      await sleep(350);
    }
    if (need2.daily) {
      o.daily = await cd("ONE_DAY", 12);
      await sleep(350);
    }
    if (need2.q) o.q = await this.quote(s, n);
    return o;
  }
};
var DH = "https://api.dhan.co/v2";
var DI = { NIFTY: "13", BANKNIFTY: "25", FINNIFTY: "27", VIX: "21" };
var dh = (s) => ({ "Content-Type": "application/json", Accept: "application/json", "access-token": s.token, ...s.clientId ? { "client-id": s.clientId } : {} });
async function dcall(s, path, body) {
  const { r, j } = await jf(DH + path, body ? { method: "POST", headers: dh(s), body: JSON.stringify(body) } : { headers: dh(s) });
  const msg = j.errorMessage || j.message || "";
  if (r.status === 401 || r.status === 403 || /token|authenticat/i.test(msg)) throw new BrokerAuthError("Dhan token galat ya expire. Naya access token daalo.");
  if (!r.ok) throw new Error("Dhan API: " + (msg || r.status));
  return j;
}
var dts = (t) => ist((t < 16e8 ? t + 315532800 : t) * 1e3);
var dz = (j) => (j.timestamp || []).map((t, i) => [dts(t), j.open[i], j.high[i], j.low[i], j.close[i], j.volume ? j.volume[i] : 0]);
var dhan = {
  async connect(b) {
    need(b, ["clientId", "token"]);
    const p = await dcall({ token: b.token }, "/profile");
    const id = p.dhanClientId || b.clientId;
    return { broker: "dhan", clientId: b.clientId, token: b.token, label: mask(id), acctId: String(id) };
  },
  async quote(s, n) {
    const q = await dcall(s, "/marketfeed/ohlc", { IDX_I: [+DI[n]] }), x = ((q.data || {}).IDX_I || {})[DI[n]] || {};
    return { ltp: x.last_price, close: x.ohlc && x.ohlc.close };
  },
  async fetchAll(s, n, need2 = ALL) {
    const id = DI[n], now = Date.now(), J2 = {}, intra = (iv) => dcall(s, "/charts/intraday", { securityId: id, exchangeSegment: "IDX_I", instrument: "INDEX", interval: iv, fromDate: fmt(now - 6 * 864e5, 1), toDate: fmt(now, 1) }).then(dz);
    if (need2.c5) J2.c5 = intra("5");
    if (need2.c15) J2.c15 = intra("15");
    if (need2.daily) J2.daily = dcall(s, "/charts/historical", { securityId: id, exchangeSegment: "IDX_I", instrument: "INDEX", expiryCode: 0, fromDate: dday(now - 12 * 864e5), toDate: dday(now + 864e5) }).then(dz);
    if (need2.q) J2.q = this.quote(s, n);
    return par(J2);
  },
  async optionChain(s, n, expiry) {
    const base = { UnderlyingScrip: +DI[n], UnderlyingSeg: "IDX_I" }, ex = await dcall(s, "/optionchain/expirylist", base), expiries = ex.data || [];
    const e = expiry && expiries.includes(expiry) ? expiry : expiries[0], c = await dcall(s, "/optionchain", { ...base, Expiry: e }), d = c.data || {}, oc = d.oc || {};
    const side = (x) => ({ ltp: x.last_price, oi: x.oi, chg: (x.oi || 0) - (x.previous_oi || 0), vol: x.volume, iv: x.implied_volatility });
    return { expiries, expiry: e, spot: d.last_price, rows: Object.keys(oc).map((k) => ({ strike: +k, ce: side(oc[k].ce || {}), pe: side(oc[k].pe || {}) })).sort((a, b) => a.strike - b.strike) };
  }
};
var FY = "https://api-t1.fyers.in";
var FS = { NIFTY: "NSE:NIFTY50-INDEX", BANKNIFTY: "NSE:NIFTYBANK-INDEX", FINNIFTY: "NSE:FINNIFTY-INDEX", VIX: "NSE:INDIAVIX-INDEX" };
async function fget(s, path) {
  const { r, j } = await jf(FY + path, { headers: { Authorization: s.appId + ":" + s.token } });
  if (j.s !== "ok") {
    if (r.status === 401 || [-8, -15, -16, -17].includes(j.code) || /token.*(expire|invalid)|expired|could not authenticate/i.test(j.message || "")) throw new BrokerAuthError("Fyers session expire. Dobara login karo. (" + (j.message || r.status) + ")");
    throw new Error("Fyers API: " + (j.message || r.status) + (j.code ? " [" + j.code + "]" : ""));
  }
  return j;
}
var fyers = {
  oauth: true,
  loginUrl: (b) => {
    need(b, ["appId", "secret"]);
    return FY + "/api/v3/generate-authcode?client_id=" + enc(b.appId) + "&redirect_uri=" + enc(b.redirect) + "&response_type=code&state=tsai";
  },
  async finish(p, code) {
    const { j } = await jf(FY + "/api/v3/validate-authcode", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ grant_type: "authorization_code", appIdHash: await sha(p.appId + ":" + p.secret), code }) });
    if (!j.access_token) throw new Error("Fyers login failed: " + (j.message || "token nahi mila"));
    const s = { broker: "fyers", appId: p.appId, token: j.access_token, label: p.appId.split("-")[0], acctId: p.appId };
    try {
      const pr = await fget(s, "/api/v3/profile");
      if (pr.data && pr.data.fy_id) {
        s.acctId = pr.data.fy_id;
        s.label = mask(pr.data.fy_id);
      }
    } catch (e) {
    }
    return s;
  },
  async quote(s, n) {
    const q = await fget(s, "/data/quotes?symbols=" + enc(FS[n])), v = ((q.d || [])[0] || {}).v || {};
    return { ltp: v.lp, close: v.prev_close_price };
  },
  async fetchAll(s, n, need2 = ALL) {
    const now = Date.now(), J2 = {}, hist = (res, d) => fget(s, "/data/history?symbol=" + enc(FS[n]) + "&resolution=" + res + "&date_format=1&range_from=" + dday(now - d * 864e5) + "&range_to=" + dday(now) + "&cont_flag=1").then((j) => (j.candles || []).map((c) => [ist(c[0] * 1e3), c[1], c[2], c[3], c[4], c[5]]));
    if (need2.c5) J2.c5 = hist("5", 6);
    if (need2.c15) J2.c15 = hist("15", 4);
    if (need2.daily) J2.daily = hist("D", 12);
    if (need2.q) J2.q = this.quote(s, n);
    return par(J2);
  },
  async optionChain(s, n) {
    const j = await fget(s, "/data/options-chain-v3?symbol=" + enc(FS[n]) + "&strikecount=12"), d = j.data || {}, by = {};
    let spot;
    for (const o of d.optionsChain || []) {
      if (!(o.strike_price > 0)) {
        spot = o.ltp;
        continue;
      }
      const r = by[o.strike_price] || (by[o.strike_price] = { strike: o.strike_price, ce: {}, pe: {} });
      Object.assign(o.option_type === "CE" ? r.ce : r.pe, { ltp: o.ltp, oi: o.oi, chg: o.oich, vol: o.volume });
    }
    const expiries = (d.expiryData || []).map((e) => e.date);
    return { expiries, expiry: expiries[0], spot, rows: Object.values(by).sort((a, b) => a.strike - b.strike), beta: true };
  },
  async scan(s) {
    const out = [];
    for (let i = 0; i < SYMS.length; i += 40) {
      const list = SYMS.slice(i, i + 40).map((x) => "NSE:" + x + "-EQ"), j = await fget(s, "/data/quotes?symbols=" + enc(list.join(",")));
      for (const r of j.d || []) {
        const v = r.v || {};
        if (r.s === "ok" && v.lp) out.push({ sym: r.n.replace("NSE:", "").replace("-EQ", ""), ltp: v.lp, prev: v.prev_close_price, open: v.open_price, high: v.high_price, low: v.low_price, vol: v.volume, vwap: v.atp });
      }
    }
    return out;
  }
};
var KT = "https://api.kite.trade";
var KI = { NIFTY: 256265, BANKNIFTY: 260105, FINNIFTY: 257801, VIX: 264969 };
var KQ = { NIFTY: "NSE:NIFTY 50", BANKNIFTY: "NSE:NIFTY BANK", FINNIFTY: "NSE:NIFTY FIN SERVICE", VIX: "NSE:INDIA VIX" };
async function kget(s, path) {
  const { r, j } = await jf(KT + path, { headers: { "X-Kite-Version": "3", Authorization: "token " + s.apiKey + ":" + s.token } });
  if (j.status !== "success") {
    if (r.status === 403 || j.error_type === "TokenException") throw new BrokerAuthError("Kite session expire. Dobara login karo.");
    throw new Error("Kite API: " + (j.message || r.status));
  }
  return j.data;
}
var kc = (d) => d.candles.map((c) => [ist(new Date(String(c[0]).replace(/([+-]\d\d)(\d\d)$/, "$1:$2")).getTime()), c[1], c[2], c[3], c[4], c[5]]);
var kite = {
  oauth: true,
  loginUrl: (b) => {
    need(b, ["apiKey", "secret"]);
    return "https://kite.zerodha.com/connect/login?v=3&api_key=" + enc(b.apiKey);
  },
  async finish(p, code) {
    const { j } = await jf(KT + "/session/token", { method: "POST", headers: { "X-Kite-Version": "3", "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ api_key: p.apiKey, request_token: code, checksum: await sha(p.apiKey + code + p.secret) }).toString() });
    if (j.status !== "success") throw new Error("Kite login failed: " + (j.message || "token nahi mila"));
    return { broker: "kite", apiKey: p.apiKey, token: j.data.access_token, label: mask(j.data.user_id || p.apiKey), acctId: j.data.user_id || p.apiKey };
  },
  async quote(s, n) {
    const q = (await kget(s, "/quote?i=" + enc(KQ[n])))[KQ[n]] || {};
    return { ltp: q.last_price, close: q.ohlc && q.ohlc.close };
  },
  async fetchAll(s, n, need2 = ALL) {
    const now = Date.now(), o = {}, hist = (iv, d) => kget(s, "/instruments/historical/" + KI[n] + "/" + iv + "?from=" + enc(fmt(now - d * 864e5, 1)) + "&to=" + enc(fmt(now, 1))).then(kc);
    if (need2.c5) {
      o.c5 = await hist("5minute", 6);
      await sleep(350);
    }
    if (need2.c15) {
      o.c15 = await hist("15minute", 4);
      await sleep(350);
    }
    if (need2.daily) {
      o.daily = await hist("day", 12);
      await sleep(350);
    }
    if (need2.q) o.q = await this.quote(s, n);
    return o;
  },
  async scan(s) {
    const q = await kget(s, "/quote?" + SYMS.map((x) => "i=" + enc("NSE:" + x)).join("&")), out = [];
    for (const k of Object.keys(q)) {
      const v = q[k], o = v.ohlc || {};
      if (v.last_price) out.push({ sym: k.replace("NSE:", ""), ltp: v.last_price, prev: o.close, open: o.open, high: o.high, low: o.low, vol: v.volume, vwap: v.average_price });
    }
    return out;
  }
};
var UP = "https://api.upstox.com";
var UK = { NIFTY: "NSE_INDEX|Nifty 50", BANKNIFTY: "NSE_INDEX|Nifty Bank", FINNIFTY: "NSE_INDEX|Nifty Fin Service", VIX: "NSE_INDEX|India VIX" };
var uerr = (j) => j.errors && j.errors[0] && j.errors[0].message || j.message || "";
async function uget(s, path) {
  const { r, j } = await jf(UP + path, { headers: { Authorization: "Bearer " + s.token, Accept: "application/json" } });
  if (j.status !== "success") {
    if (r.status === 401 || /token|unauthor/i.test(uerr(j))) throw new BrokerAuthError("Upstox session expire. Dobara login karo.");
    throw new Error("Upstox API: " + (uerr(j) || r.status));
  }
  return j.data;
}
var uz = (d) => (d && d.candles || []).map((c) => [ist(new Date(c[0]).getTime()), c[1], c[2], c[3], c[4], c[5]]).sort((a, b) => a[0] < b[0] ? -1 : 1);
var upstox = {
  oauth: true,
  loginUrl: (b) => {
    need(b, ["apiKey", "secret"]);
    return UP + "/v2/login/authorization/dialog?client_id=" + enc(b.apiKey) + "&redirect_uri=" + enc(b.redirect) + "&response_type=code&state=tsai";
  },
  async finish(p, code) {
    const { j } = await jf(UP + "/v2/login/authorization/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body: new URLSearchParams({ code, client_id: p.apiKey, client_secret: p.secret, redirect_uri: p.redirect, grant_type: "authorization_code" }).toString() });
    if (!j.access_token) throw new Error("Upstox login failed: " + (uerr(j) || "token nahi mila"));
    return { broker: "upstox", apiKey: p.apiKey, token: j.access_token, label: mask(j.user_id || p.apiKey), acctId: j.user_id || p.apiKey };
  },
  async quote(s, n) {
    const d = await uget(s, "/v2/market-quote/quotes?instrument_key=" + enc(UK[n])), x = Object.values(d || {})[0] || {};
    return { ltp: x.last_price, close: typeof x.net_change === "number" && x.last_price != null ? x.last_price - x.net_change : x.ohlc && x.ohlc.close };
  },
  async fetchAll(s, n, need2 = ALL) {
    const k = enc(UK[n]), now = Date.now(), fromD = (d) => dday(now - d * 864e5), yest = fromD(1), J2 = {};
    const mins = (m, d) => Promise.all([uget(s, "/v3/historical-candle/" + k + "/minutes/" + m + "/" + yest + "/" + fromD(d)), uget(s, "/v3/historical-candle/intraday/" + k + "/minutes/" + m)]).then(([h, i]) => uz(h).concat(uz(i)));
    if (need2.c5) J2.c5 = mins(5, 6);
    if (need2.c15) J2.c15 = mins(15, 4);
    if (need2.daily) J2.daily = uget(s, "/v3/historical-candle/" + k + "/days/1/" + fromD(0) + "/" + fromD(12)).then(uz);
    if (need2.q) J2.q = this.quote(s, n);
    return par(J2);
  },
  async optionChain(s, n, expiry) {
    const key = enc(UK[n]), cs = await uget(s, "/v2/option/contract?instrument_key=" + key), td = dday(Date.now()), ex = (c) => typeof c.expiry === "number" ? dday(c.expiry) : String(c.expiry).slice(0, 10);
    const expiries = [...new Set((cs || []).map(ex))].filter((e2) => e2 >= td).sort(), e = expiry && expiries.includes(expiry) ? expiry : expiries[0], rows = await uget(s, "/v2/option/chain?instrument_key=" + key + "&expiry_date=" + e) || [];
    const side = (x) => {
      const m = x && x.market_data || {}, g = x && x.option_greeks || {};
      return { ltp: m.ltp, oi: m.oi, chg: (m.oi || 0) - (m.prev_oi || 0), vol: m.volume, iv: g.iv };
    };
    return { expiries, expiry: e, spot: rows[0] && rows[0].underlying_spot_price, rows: rows.map((r) => ({ strike: r.strike_price, ce: side(r.call_options), pe: side(r.put_options) })).sort((a, b) => a.strike - b.strike), beta: true };
  }
};
async function angelDiag(s) {
  const out = [], ip = await pubIp();
  out.push({ step: "Outbound IP (jo Angel ko dikhta hai)", ok: !!ip, ms: 0, detail: ip || "IP nahi mila" });
  const raw = async (path, body, ipv) => {
    const r = await fetch(AB + path, { method: body ? "POST" : "GET", headers: ah(s.jwt, s.apiKey, ipv), body: body ? JSON.stringify(body) : void 0 }), j = await r.json().catch(() => ({}));
    if (!j.status) throw new Error("HTTP " + r.status + " \xB7 " + (j.message || "no message") + (j.errorcode ? " [" + j.errorcode + "]" : ""));
    return j.data;
  };
  const step = async (name, fn) => {
    try {
      out.push({ step: name, ok: true, ms: 0, detail: String(await fn()).slice(0, 300) });
    } catch (e) {
      out.push({ step: name, ok: false, ms: 0, detail: String(e.message).slice(0, 300) });
    }
  };
  await step("Profile (getProfile)", async () => {
    const d = await raw("/rest/secure/angelbroking/user/v1/getProfile", null, ip);
    return "OK" + (d && d.exchanges ? " \xB7 exchanges " + d.exchanges.join(",") : "");
  });
  await step("Live price NIFTY (getLtpData, real IP header)", async () => "OK \xB7 LTP " + (await raw("/rest/secure/angelbroking/order/v1/getLtpData", { exchange: "NSE", tradingsymbol: "Nifty 50", symboltoken: "99926000" }, ip)).ltp);
  await step("Live price NIFTY (getLtpData, 127.0.0.1 header)", async () => "OK \xB7 LTP " + (await raw("/rest/secure/angelbroking/order/v1/getLtpData", { exchange: "NSE", tradingsymbol: "Nifty 50", symboltoken: "99926000" }, null)).ltp);
  await step("Market Data API (OHLC)", async () => {
    const d = await raw("/rest/secure/angelbroking/market/v1/quote/", { mode: "OHLC", exchangeTokens: { NSE: ["99926000"] } }, ip), x = (d && d.fetched || [])[0];
    if (!x) throw new Error("koi data nahi");
    return "OK \xB7 LTP " + x.ltp;
  });
  return out;
}
var A = { angel, dhan, fyers, upstox, kite };
var FIELDS = ["histKey", "apiKey", "clientCode", "pin", "totp", "clientId", "token", "appId", "secret", "redirect"];
async function connectBroker(body) {
  const a = A[body.broker];
  if (!a) throw new Error(body.broker === "icici" ? "ICICI Direct abhi supported nahi (coming soon)." : "Ye broker supported nahi hai.");
  const b = pick(body, FIELDS);
  if (a.oauth) {
    if (!/^https:\/\/[^/]+\/broker\/callback\/$/.test(b.redirect || "")) throw new Error("Redirect URL galat hai.");
    return { loginUrl: a.loginUrl(b), pending: { broker: body.broker, ...b } };
  }
  return { session: await a.connect(b) };
}
var finishOauth = (p, code) => A[p.broker].finish(p, code);
var ad = (s) => {
  const a = A[s.broker];
  if (!a) throw new BrokerAuthError("Session invalid. Dobara connect karo.");
  return a;
};
var fetchAll = (s, n, need2) => ad(s).fetchAll(s, n, need2);
var quote = (s, n) => ad(s).quote(s, n);
var optionChain = (s, n, e) => {
  const a = ad(s);
  if (!a.optionChain) throw new Error("UNSUPPORTED");
  return a.optionChain(s, n, e);
};
var scanQuotes = (s) => {
  const a = ad(s);
  if (!a.scan) throw new Error("UNSUPPORTED");
  return a.scan(s);
};

// src/engine.js
var CFG = { maxSignals: 2, dayStopR: -2, rr: 2, extendATR: 1, stopATR: 2, rsiLong: [50, 78], rsiShort: [22, 50], bodyMin: 0.3, adxMin: 20, staleMin: 10 };
var P = (a) => a.map((x) => ({ t: x[0], o: x[1], h: x[2], l: x[3], c: x[4], v: x[5] }));
var ms = (c) => new Date(c.t).getTime();
var sum = (a) => a.reduce((x, y) => x + y, 0);
var ema = (v, n) => {
  const k = 2 / (n + 1);
  let e = v[0];
  return v.map((x, i) => i ? e = x * k + e * (1 - k) : e);
};
function rsi(v, n = 14) {
  if (v.length <= n) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) {
    const d = v[i] - v[i - 1];
    d > 0 ? g += d : l -= d;
  }
  g /= n;
  l /= n;
  for (let i = n + 1; i < v.length; i++) {
    const d = v[i] - v[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n;
    l = (l * (n - 1) + Math.max(-d, 0)) / n;
  }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
var trs = (cs) => cs.map((c, i) => i ? Math.max(c.h - c.l, Math.abs(c.h - cs[i - 1].c), Math.abs(c.l - cs[i - 1].c)) : c.h - c.l);
function atr(cs, n = 14) {
  if (cs.length <= n) return null;
  const tr = trs(cs);
  let a = sum(tr.slice(1, n + 1)) / n;
  for (let i = n + 1; i < tr.length; i++) a = (a * (n - 1) + tr[i]) / n;
  return a;
}
function adx(cs, n = 14) {
  if (cs.length < 3 * n) return null;
  const tr = trs(cs).slice(1), pm = [], mm = [];
  for (let i = 1; i < cs.length; i++) {
    const up = cs[i].h - cs[i - 1].h, dn = cs[i - 1].l - cs[i].l;
    pm.push(up > dn && up > 0 ? up : 0);
    mm.push(dn > up && dn > 0 ? dn : 0);
  }
  let a = sum(tr.slice(0, n)), b = sum(pm.slice(0, n)), d = sum(mm.slice(0, n)), r;
  const calc = () => {
    const p = 100 * b / a, m = 100 * d / a;
    return { p, m, dx: 100 * Math.abs(p - m) / (p + m || 1) };
  };
  r = calc();
  const dx = [r.dx];
  for (let i = n; i < tr.length; i++) {
    a = a - a / n + tr[i];
    b = b - b / n + pm[i];
    d = d - d / n + mm[i];
    r = calc();
    dx.push(r.dx);
  }
  let ad2 = sum(dx.slice(0, n)) / Math.min(n, dx.length);
  for (let i = n; i < dx.length; i++) ad2 = (ad2 * (n - 1) + dx[i]) / n;
  return { adx: ad2, pdi: r.p, mdi: r.m };
}
var istNow = (now) => {
  const s = new Date(now + 198e5).toISOString();
  return { day: s.slice(0, 10), hm: s.slice(11, 16), dow: new Date(now + 198e5).getUTCDay() };
};
var marketOpen = (now) => {
  const t = istNow(now);
  return (globalThis.__ANYDAY || t.dow >= 1 && t.dow <= 5) && t.hm >= "09:15" && t.hm < "15:30";
};
function analyze({ c5, c15, daily, q }, now = Date.now()) {
  const T = istNow(now), a5 = P(c5), a15 = P(c15), ad2 = P(daily);
  const cl5 = a5.filter((c) => ms(c) + 3e5 <= now), tc5 = cl5.filter((c) => c.t.slice(0, 10) === T.day);
  const out = { time: new Date(now).toISOString(), ltp: q && q.ltp, prevClose: q && q.close, open: marketOpen(now), chart: a5.filter((c) => c.t.slice(0, 10) === T.day).slice(-90), levels: {}, ind: {}, checks: { long: [], short: [] }, reasons: [], state: "WAIT", context: null };
  const done = (st, r) => {
    out.state = st;
    if (r) out.reasons.push(r);
    return out;
  };
  if (!tc5.length) return done("DATA_NOT_READY", "Aaj ke closed 5m candles nahi mile (market band, holiday ya pre-open).");
  const last = tc5[tc5.length - 1];
  out.lastCandle = last;
  if (out.open && now - ms(last) > (CFG.staleMin + 5) * 6e4) return done("DATA_NOT_READY", "Data stale hai: last closed candle " + last.t.slice(11, 16) + " IST.");
  const f15 = a15.find((c) => c.t.slice(0, 10) === T.day && c.t.slice(11, 16) === "09:15"), pd = ad2.filter((c) => c.t.slice(0, 10) < T.day).pop();
  const closes = cl5.map((c) => c.c), e20 = ema(closes, 20), r14 = rsi(closes), at = atr(cl5), ax = adx(cl5);
  const typ = (c) => (c.h + c.l + c.c) / 3, avwap = sum(tc5.map(typ)) / tc5.length;
  const ctxC = tc5.filter((c) => c.t.slice(11, 16) < "09:30"), avw0 = ctxC.length ? sum(ctxC.map(typ)) / ctxC.length : avwap;
  out.first15 = f15 || null;
  out.levels = { f15h: f15 && f15.h, f15l: f15 && f15.l, pdh: pd && pd.h, pdl: pd && pd.l, avwap };
  out.ind = { ema20: e20[e20.length - 1], rsi: r14, atr: at, adx: ax && ax.adx, pdi: ax && ax.pdi, mdi: ax && ax.mdi };
  if (!f15 && T.hm >= "09:31") return done("DATA_NOT_READY", "Aaj ki pehli 15m candle (9:15 se 9:30) data mein nahi hai, isliye aaj ka context nahi ban sakta.");
  if (!f15 || ms(f15) + 9e5 > now) return done("WAIT", "Pehli 15m candle (9:15 se 9:30) close hone ka wait.");
  if (r14 == null || at == null || !ax) {
    out.warm = { have: cl5.length, need: 42 };
    return done("DATA_NOT_READY", "Candles abhi kam hain (" + cl5.length + " / 42). Indicators ke liye aur candles chahiye.");
  }
  const rng2 = f15.h - f15.l, body = Math.abs(f15.c - f15.o) / (rng2 || 1), pos = (f15.c - f15.o > 0 ? f15.c - f15.l : f15.c - f15.l) / (rng2 || 1);
  const ctx = body < CFG.bodyMin ? "range" : f15.c > f15.o && pos >= 0.6 && f15.c > avw0 ? "bullish" : f15.c < f15.o && pos <= 0.4 && f15.c < avw0 ? "bearish" : "unclear";
  out.context = ctx;
  const px = last.c, E = e20[e20.length - 1];
  const mk = (long2) => {
    const lvl = long2 ? f15.h : f15.l, d = long2 ? 1 : -1, rr = long2 ? CFG.rsiLong : CFG.rsiShort;
    const sl = long2 ? Math.min(last.l, lvl) - 0.1 * at : Math.max(last.h, lvl) + 0.1 * at, risk = Math.abs(px - sl);
    const items = [
      ["bias", "15m directional bias (" + ctx + ")", ctx === (long2 ? "bullish" : "bearish")],
      ["breakout", "5m close " + (long2 ? "above" : "below") + " first-15m " + (long2 ? "high" : "low") + " (" + lvl.toFixed(1) + ")", long2 ? px > lvl : px < lvl],
      ["vwap", "Price " + (long2 ? "above" : "below") + " session average (VWAP proxy)", long2 ? px > avwap : px < avwap],
      ["ema", "Price " + (long2 ? "above" : "below") + " EMA20", long2 ? px > E : px < E],
      ["rsi", "RSI " + r14.toFixed(0) + " within " + rr[0] + "-" + rr[1], r14 >= rr[0] && r14 <= rr[1]],
      ["adx", "ADX " + ax.adx.toFixed(0) + " \u2265 " + CFG.adxMin + (long2 ? " with +DI above -DI" : " with -DI above +DI"), ax.adx >= CFG.adxMin && (long2 ? ax.pdi > ax.mdi : ax.mdi > ax.pdi)],
      ["vol", "Volume confirmation (brokers do not give index volume)", null],
      ["closed", "5m candle close confirmed", true],
      ["ext", "Breakout not extended (within " + CFG.extendATR + " ATR)", Math.abs(px - lvl) <= CFG.extendATR * at],
      ["stop", "Stop on correct side, within " + CFG.stopATR + " ATR", (long2 ? sl < px : sl > px) && risk > 0 && risk <= CFG.stopATR * at]
    ].map(([k, label, ok]) => ({ k, label, ok }));
    return { items, sl, risk, d, lvl };
  };
  const L = mk(true), S = mk(false);
  out.checks = { long: L.items, short: S.items };
  const cnt = (it) => {
    const v = it.filter((c) => c.ok !== null);
    return v.filter((c) => c.ok).length + "/" + v.length;
  };
  out.confluence = { long: cnt(L.items), short: cnt(S.items) };
  if (ctx === "range" || ctx === "unclear") return done("NO_TRADE", "No statistical edge: 15m context is " + ctx + ". Aggressive signal nahi.");
  const long = ctx === "bullish", sd = long ? L : S, fail = sd.items.filter((c) => c.ok === false);
  if (fail.length) return done("WAIT", "Direction visible (" + ctx + ") but confirmation missing: " + fail.map((c) => c.label).join("; ") + ".");
  out.plan = { side: long ? "LONG" : "SHORT", trigger: px, sl: sd.sl, risk: sd.risk, t1: px + sd.d * sd.risk, t2: px + sd.d * CFG.rr * sd.risk, signalCandle: last.t };
  return done(long ? "LONG" : "SHORT", "15m " + ctx + " + 5m close beyond first-15m level; EMA, VWAP proxy, RSI and ADX align.");
}
function evalSignal(sig, c5raw, now = Date.now()) {
  const d = sig.side === "LONG" ? 1 : -1, cs = P(c5raw).filter((c) => c.t > sig.candle && ms(c) + 3e5 <= now);
  for (const c of cs) {
    if (d > 0 ? c.l <= sig.sl : c.h >= sig.sl) return { ...sig, status: "SL", r: -1, closedAt: c.t };
    if (d > 0 ? c.h >= sig.t1 : c.l <= sig.t1) sig.t1hit = true;
    if (d > 0 ? c.h >= sig.t2 : c.l <= sig.t2) return { ...sig, status: "T2", r: CFG.rr, closedAt: c.t };
  }
  if (istNow(now).hm >= "15:15" && cs.length) {
    const lc = cs[cs.length - 1];
    return { ...sig, status: "EOD", r: +(d * (lc.c - sig.entry) / sig.risk).toFixed(2), closedAt: lc.t };
  }
  return sig;
}
var closedOnly = (l) => l.filter((s) => s.status && s.status !== "OPEN");
function stats(list) {
  const f = closedOnly(list).sort((a, b) => a.candle < b.candle ? -1 : 1), n = f.length, w = f.filter((s) => s.r > 0).length;
  let cum = 0, peak = 0, dd = 0, streak = 0, maxStreak = 0;
  const curve = [];
  for (const s of f) {
    cum += s.r;
    peak = Math.max(peak, cum);
    dd = Math.max(dd, peak - cum);
    curve.push(+cum.toFixed(2));
    streak = s.r < 0 ? streak + 1 : 0;
    maxStreak = Math.max(maxStreak, streak);
  }
  const by = (k) => Object.values(f.reduce((m, s) => {
    const x = m[s[k]] || (m[s[k]] = { key: s[k], n: 0, w: 0, r: 0 });
    x.n++;
    x.w += s.r > 0 ? 1 : 0;
    x.r += s.r;
    return m;
  }, {})).map((x) => ({ ...x, r: +x.r.toFixed(2) }));
  return { signals: list.length, closed: n, open: list.length - n, winRate: n ? Math.round(w / n * 100) : null, totalR: +cum.toFixed(2), avgR: n ? +(cum / n).toFixed(2) : null, maxDrawdownR: +dd.toFixed(2), curStreak: streak, maxLossStreak: maxStreak, curve, byInst: by("inst"), bySide: by("side") };
}
function gate(todays) {
  const r = closedOnly(todays).reduce((a, s) => a + s.r, 0);
  if (todays.length >= CFG.maxSignals) return { ok: false, dayR: +r.toFixed(2), used: todays.length, why: "Aaj ke " + CFG.maxSignals + " signals ho chuke. Ab aur nahi." };
  if (r <= CFG.dayStopR) return { ok: false, dayR: +r.toFixed(2), used: todays.length, why: "Daily stop hit (" + r.toFixed(1) + "R). Aaj band." };
  return { ok: true, dayR: +r.toFixed(2), used: todays.length, why: "Discipline gate khula hai." };
}

// src/demo.js
function rng(a) {
  return () => {
    a |= 0;
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
var gauss = (r) => {
  let u = 0;
  while (!u) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
};
var BASE = { NIFTY: 24300, BANKNIFTY: 58400, FINNIFTY: 27100, VIX: 13.2 };
var SCEN = { bull: "Bullish breakout", bear: "Bearish breakdown", range: "Range day", wait: "Waiting for confirmation" };
var PARAM = { bull: { h: 0.5, hs: 5, f: 10, fs: 3, r: 0.6, rs: 5 }, bear: { h: -0.5, hs: 5, f: -10, fs: 3, r: -0.6, rs: 5 }, range: { h: 0, hs: 4, f: 0.5, fs: 1.5, r: 0, rs: 3 }, wait: { h: 0.3, hs: 5, f: 10, fs: 3, r: -0.9, rs: 4 } };
var SEEDS = { "bull": { "NIFTY": { "seed": 3, "t": "10:35" }, "BANKNIFTY": { "seed": 1002, "t": "10:35" }, "FINNIFTY": { "seed": 2005, "t": "10:30" } }, "bear": { "NIFTY": { "seed": 2, "t": "11:15" }, "BANKNIFTY": { "seed": 1003, "t": "10:35" }, "FINNIFTY": { "seed": 2001, "t": "10:35" } }, "range": { "NIFTY": { "seed": 1, "t": "10:30" }, "BANKNIFTY": { "seed": 1005, "t": "10:30" }, "FINNIFTY": { "seed": 2004, "t": "10:30" } }, "wait": { "NIFTY": { "seed": 1, "t": "10:30" }, "BANKNIFTY": { "seed": 1001, "t": "10:30" }, "FINNIFTY": { "seed": 2001, "t": "10:30" } } };
var addDays = (day, d) => new Date(Date.parse(day + "T00:00:00Z") + d * 864e5).toISOString().slice(0, 10);
var hm = (i) => {
  const m = 555 + 5 * i;
  return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
};
function build(name, scen, seed, day) {
  const R = rng(seed), p = PARAM[scen];
  let px = BASE[name];
  const all = [];
  for (let d = -5; d <= 0; d++) {
    const ds = addDays(day, d);
    px *= 1 + (d === 0 ? p.f * 0.6 : gauss(R) * 3) / 1e4;
    for (let i = 0; i < 75; i++) {
      const mu = d < 0 ? p.h : i < 3 ? p.f : p.r, sg = d < 0 ? p.hs : i < 3 ? p.fs : p.rs, o = px, c = o * (1 + (mu + sg * gauss(R)) / 1e4), w = Math.abs(gauss(R)) * sg * 0.5 / 1e4;
      all.push({ ds, i, t: ds + "T" + hm(i) + ":00+05:30", o, h: Math.max(o, c) * (1 + w * R()), l: Math.min(o, c) * (1 - w * R()), c });
      px = c;
    }
  }
  return all;
}
var agg = (cs) => ({ o: cs[0].o, h: Math.max(...cs.map((x) => x.h)), l: Math.min(...cs.map((x) => x.l)), c: cs[cs.length - 1].c });
function rawAt(all, day, t) {
  const now = Date.parse(day + "T" + t + ":00+05:30"), cs = all.filter((c) => Date.parse(c.t) + 3e5 <= now), c5 = cs.map((c) => [c.t, c.o, c.h, c.l, c.c, 0]), c15 = [], daily = [], days = [...new Set(cs.map((c) => c.ds))];
  for (const ds of days) {
    const dc = cs.filter((c) => c.ds === ds);
    for (let k = 0; k + 3 <= dc.length; k += 3) {
      const a2 = agg(dc.slice(k, k + 3));
      c15.push([dc[k].t, a2.o, a2.h, a2.l, a2.c, 0]);
    }
    const a = agg(dc);
    daily.push([ds + "T00:00:00+05:30", a.o, a.h, a.l, a.c, 0]);
  }
  const today2 = cs.filter((c) => c.ds === day), prev = cs.filter((c) => c.ds < day);
  return { now, raw: { c5, c15, daily, q: { ltp: cs[cs.length - 1].c, close: prev.length ? prev[prev.length - 1].c : null } } };
}
function demoRaw(name, scen) {
  const day = istNow(Date.now()).day, s = (SEEDS[scen] || SEEDS.bull || {})[name] || { seed: 1, t: "11:30" };
  return rawAt(build(name, scen in SEEDS ? scen : "bull", s.seed, day), day, s.t);
}
function demoQuote(name) {
  if (name === "VIX") return { ltp: 13.42, close: 13.1 };
  return demoRaw(name, "bull").raw.q;
}
function demoSignals() {
  const R = rng(7), out = [], day = istNow(Date.now()).day;
  let d = -1;
  while (out.length < 26 && d > -70) {
    const ds = addDays(day, d--), dow = (/* @__PURE__ */ new Date(ds + "T00:00:00Z")).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    for (let k = 0; k < (R() < 0.7 ? 1 : 2) && out.length < 26; k++) {
      const u = R(), status = u < 0.5 ? "SL" : u < 0.78 ? "T2" : "EOD", r = status === "SL" ? -1 : status === "T2" ? 2 : +(R() * 2.2 - 0.7).toFixed(2), inst = ["NIFTY", "BANKNIFTY", "FINNIFTY"][Math.floor(R() * 3)], side = R() < 0.55 ? "LONG" : "SHORT", hh = 9 + Math.floor(R() * 4), mm = 5 * Math.floor(R() * 12), e = Math.round(BASE[inst] * (0.97 + R() * 0.05));
      const risk = Math.round(e * 12e-4), dd = side === "LONG" ? 1 : -1;
      out.push({ id: ds + "_" + inst + "_" + k, date: ds, inst, side, candle: ds + "T" + String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0") + ":00+05:30", entry: e, sl: e - dd * risk, t1: e + dd * risk, t2: e + dd * 2 * risk, risk, status, r, demo: true, reasons: ["DEMO: sample signal"] });
    }
  }
  return out;
}
function demoScan() {
  const R = rng(11);
  return SYMS.map((sym) => {
    const prev = 400 + R() * 2600, ch = (R() - 0.5) * 5, ltp = prev * (1 + ch / 100), open = prev * (1 + (R() - 0.5) * 0.012), hi = Math.max(ltp, open) * (1 + R() * 4e-3), lo = Math.min(ltp, open) * (1 - R() * 4e-3);
    return { sym, ltp, prev, open, high: hi, low: lo, vol: Math.round(R() * 5e6), vwap: (ltp + (hi + lo) / 2) / 2 };
  });
}
function demoChain(name) {
  const R = rng(5), step = name === "BANKNIFTY" ? 100 : 50, spot = BASE[name], atm = Math.round(spot / step) * step, day = istNow(Date.now()).day, rows = [];
  for (let k = -20; k <= 20; k++) {
    const s = atm + k * step, peakC = Math.exp(-Math.pow((k - 6) / 5, 2)), peakP = Math.exp(-Math.pow((k + 6) / 5, 2)), ce = Math.round((2e5 + 12e5 * peakC) * (0.8 + R() * 0.4)), pe = Math.round((2e5 + 12e5 * peakP) * (0.8 + R() * 0.4));
    rows.push({ strike: s, ce: { ltp: Math.max(1, spot - s + 40 + R() * 20), oi: ce, chg: Math.round((R() - 0.4) * ce * 0.2), vol: Math.round(ce * 0.6), iv: 12 + R() * 4 }, pe: { ltp: Math.max(1, s - spot + 40 + R() * 20), oi: pe, chg: Math.round((R() - 0.4) * pe * 0.2), vol: Math.round(pe * 0.6), iv: 12 + R() * 4 } });
  }
  return { expiries: [7, 14, 21].map((d) => addDays(day, d)), expiry: addDays(day, 7), spot, rows };
}

// src/assets.js
var assets_default = { "/app.js": `(function () {
'use strict';
var $ = function (s) { return document.querySelector(s); };
var NAV = [['WORKSPACE', [['overview', 'Overview', '\u25A6'], ['intel', 'Market Intelligence', '\u25C8']]], ['MARKETS', [['nifty', 'NIFTY Analysis', '\u2301'], ['banknifty', 'BANKNIFTY Analysis', '\u2301'], ['finnifty', 'FINNIFTY Analysis', '\u2301'], ['scanner', 'F&O Scanner', '\u2315'], ['options', 'Option Chain', '\u25A4']]], ['TOOLS', [['decisions', 'Trade Decisions', '\u25CE'], ['risk', 'Risk Monitor', '\u25C7'], ['journal', 'Trading Journal', '\u25A7'], ['performance', 'Performance', '\u2197']]], ['ACCOUNT', [['connect', 'Connect Broker', '\u21C4'], ['settings', 'Settings', '\u2699']]]];
var TITLE = {}; NAV.forEach(function (s) { s[1].forEach(function (n) { TITLE[n[0]] = n[1]; }); });
var BR = {
  fyers: { n: 'Fyers', g: 'free', m: 'o', rd: 1, d: 'Free \xB7 Standard plan', f: [['appId', 'App ID (jaise ABCD1234-100)', 0, 1], ['secret', 'Secret ID', 1, 0]], need: ['Fyers App ID aur Secret ID', 'App mein Redirect URL set'], steps: ['myapi.fyers.in par app banao', 'Redirect URL wahi daalo jo yahan dikhta hai', 'App ID + Secret yahan daalo', 'Fyers ke login page par login karo'], h: 'Login dabane par Fyers ka login page khulega.' },
  upstox: { n: 'Upstox', g: 'free', m: 'o', rd: 1, d: 'Free \xB7 trading + data APIs', f: [['apiKey', 'API key', 0, 1], ['secret', 'API secret', 1, 0]], need: ['Upstox API key aur secret', 'App mein Redirect URL set'], steps: ['account.upstox.com/developer/apps par app banao', 'Redirect URL wahi daalo jo yahan dikhta hai', 'API key + secret yahan daalo', 'Upstox ke login page par login karo'], h: 'Login dabane par Upstox ka login page khulega.' },
  angel: { n: 'Angel One SmartAPI', g: 'free', m: 'd', rd: 1, d: 'Free \xB7 session ends at midnight IST', f: [['apiKey', 'SmartAPI API key (Trading)', 1, 1], ['histKey', 'Historical API key (optional, na ho to Lite mode)', 1, 1, null, null, 1], ['clientCode', 'Client code', 0, 1], ['pin', 'PIN (4-6 digit)', 1, 0, 'numeric', 6], ['totp', 'TOTP (6-digit from authenticator)', 0, 0, 'numeric', 6]], need: ['Aapki maujooda SmartAPI (Trading) key', 'Client code + PIN', 'Authenticator ka 6-digit TOTP (roz naya)', 'Historical key optional hai, sirf full accuracy ke liye'], steps: ['Apni same SmartAPI key yahan daalo, nayi key banane ki zaroorat nahi', 'Client code, PIN aur abhi ka TOTP daalo', 'Connect dabao. Candles Angel se na mile to Lite mode apne aap chalu hota hai'], h: 'Lite mode: live price se candles khud record hote hain. Pehli 15m candle ke liye roz 9:15 se pehle connect karo, aur pehle din ~3.5 ghante tak candles jama hote hain. Angel ka session roz midnight par khatam hota hai.' },
  kite: { n: 'Zerodha Kite', g: 'paid', m: 'o', rd: 1, d: 'Kite Connect plan \xB7 charged by Zerodha', f: [['apiKey', 'Kite Connect API key', 0, 1], ['secret', 'API secret', 1, 0]], need: ['Paid Kite Connect plan', 'API key aur secret', 'App mein Redirect URL set'], steps: ['developers.kite.trade par app banao', 'Redirect URL wahi daalo jo yahan dikhta hai', 'API key + secret yahan daalo', 'Zerodha ke login page par login karo'], h: 'Quotes aur historical data ke liye paid Kite Connect plan chahiye.' },
  dhan: { n: 'Dhan', g: 'paid', m: 'd', d: 'Trading API free \xB7 data plan may be charged by Dhan', f: [['clientId', 'Dhan Client ID', 0, 1], ['token', 'Access token', 1, 0]], need: ['Dhan Client ID', 'DhanHQ access token', 'Data API plan (Dhan charge kar sakta hai)'], steps: ['web.dhan.co par DhanHQ Trading APIs kholo', 'Access token generate karo', 'Client ID + token yahan daalo'], h: 'Token Dhan ki taraf se kuch ghanton ya dino mein expire hota hai.' },
  icici: { n: 'ICICI Direct Breeze', g: 'soon', m: 's' }, shoonya: { n: 'Shoonya (Finvasia)', g: 'soon', m: 's' }, aliceblue: { n: 'Alice Blue ANT', g: 'soon', m: 's' }, fivepaisa: { n: '5paisa Xstream', g: 'soon', m: 's' }
};
var BN = { upstox: 'Upstox', angel: 'Angel One', dhan: 'Dhan', fyers: 'Fyers', kite: 'Zerodha Kite', demo: 'Demo' };
var SID = (function () { function r() { var a = new Uint8Array(16); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); } try { var s = localStorage.getItem('tsai_sid'); if (s && /^[a-f0-9]{32}$/.test(s)) return s; s = r(); localStorage.setItem('tsai_sid', s); return s; } catch (e) { return r(); } })();
var S = { sess: { connected: false } }, route = 'overview', timer = null, CUR = null, tok = 0;
function api(u, o) { o = o || {}; o.headers = Object.assign({ 'X-Sid': SID }, o.headers || {}); return fetch(u, o).then(function (r) { return r.json(); }).then(function (j) { if (j && j.analysis && typeof j.analysis.open === 'boolean') S.open = j.analysis.open; if (j && j.focus && typeof j.focus.open === 'boolean') S.open = j.focus.open; if (j && j.needsLogin && S.sess.connected && u.indexOf('/api/session') < 0) { S.sess = { connected: false }; refreshTop(); } return j; }); }
function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
function f(n, d) { if (d == null) d = 2; return n == null || isNaN(n) ? '\u2013' : Number(n).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function cls(n) { return n > 0 ? 'up' : n < 0 ? 'dn' : ''; }
function pc(a, b) { return a != null && b ? (a - b) / b * 100 : null; }
function sg(n, d) { return n == null ? '\u2013' : (n > 0 ? '+' : '') + f(n, d == null ? 2 : d); }
var LBL = { LONG: 'LONG BIAS', SHORT: 'SHORT BIAS', WAIT: 'WAIT', NO_TRADE: 'NO TRADE', DATA_NOT_READY: 'DATA NOT READY' }, SC = { LONG: 'up', SHORT: 'dn', WAIT: 'am', NO_TRADE: 'mu', DATA_NOT_READY: 'am' };
function kv(a, b) { return '<div class="kv"><span>' + a + '</span><span>' + b + '</span></div>'; }
function card(t, s, body) { return '<div class="card">' + (t ? '<h3>' + t + '</h3>' : '') + (s ? '<p class="sub">' + s + '</p>' : '') + body + '</div>'; }
function banner(d) { if (d && d.lite) return '<div class="banner"><b>LITE MODE.</b> Aapki Angel key se candles nahi milte, isliye candles live price se khud record ho rahe hain. Pehla din ~3.5 ghante lagta hai, aur values thodi approximate hain. Pehli 15m candle ke liye roz 9:15 se pehle connect karo.</div>'; return d && d.demo ? '<div class="banner"><b>DEMO DATA.</b> Ye synthetic values hain, live prices ya trading recommendation nahi. Asli data ke liye broker connect karo.</div>' : ''; }

function candles(ch, L, h) {
  if (!ch || !ch.length) return '<p class="mute">Chart ke liye candles nahi.</p>';
  L = L || {}; var hi = Math.max.apply(0, ch.map(function (x) { return x.h; })), lo = Math.min.apply(0, ch.map(function (x) { return x.l; }));
  ['f15h', 'f15l', 'avwap'].forEach(function (k) { if (L[k]) { hi = Math.max(hi, L[k]); lo = Math.min(lo, L[k]); } }); var pad = (hi - lo) * .06 || 1; hi += pad; lo -= pad;
  var W = 760, H = h || 260, y = function (v) { return H - (v - lo) / (hi - lo) * H; }, w = W / Math.max(ch.length, 30), s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="5 minute candles">';
  [['f15h', '#1fa97f'], ['f15l', '#e5484d'], ['avwap', '#d99a1b']].forEach(function (p) { if (L[p[0]]) s += '<line x1="0" x2="' + W + '" y1="' + y(L[p[0]]) + '" y2="' + y(L[p[0]]) + '" stroke="' + p[1] + '" stroke-dasharray="4 4" opacity=".8"/>'; });
  ch.forEach(function (x, i) { var col = x.c >= x.o ? '#1fa97f' : '#e5484d', cx = i * w + w / 2; s += '<line x1="' + cx + '" x2="' + cx + '" y1="' + y(x.h) + '" y2="' + y(x.l) + '" stroke="' + col + '"/><rect x="' + (cx - w * .32) + '" y="' + y(Math.max(x.o, x.c)) + '" width="' + w * .64 + '" height="' + Math.max(1, Math.abs(y(x.o) - y(x.c))) + '" fill="' + col + '"/>'; });
  return s + '</svg>';
}
function line(v, col, h, zero) {
  if (!v || v.length < 2) return '<p class="mute">Data kam hai.</p>'; var W = 400, H = h || 60, mx = Math.max.apply(0, v.concat(zero ? [0] : [])), mn = Math.min.apply(0, v.concat(zero ? [0] : [])), r = (mx - mn) || 1, p = v.map(function (x, i) { return (i / (v.length - 1) * W).toFixed(1) + ',' + (H - (x - mn) / r * (H - 4) - 2).toFixed(1); }).join(' ');
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" style="height:' + H + 'px">' + (zero ? '<line x1="0" x2="' + W + '" y1="' + (H - (0 - mn) / r * (H - 4) - 2) + '" y2="' + (H - (0 - mn) / r * (H - 4) - 2) + '" stroke="#8d887d" stroke-dasharray="3 3" opacity=".5"/>' : '') + '<polyline fill="none" stroke="' + col + '" stroke-width="2" points="' + p + '"/></svg>';
}
function connectCta() { return card('Broker connect karo', 'Apne broker se connect karo ya demo se explore karo.', '<a class="btn" href="#/connect" style="text-decoration:none;display:inline-block">Connect broker \u2192</a>'); }

var P = {};
P.overview = function () { return api('/api/overview').then(function (d) { if (d.error) return err(d);
  var h = new Date(Date.now() + 19800000).getUTCHours(), g = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening', a = d.focus || {};
  var cards = d.cards.map(function (c) { var ch = pc(c.ltp, c.prevClose); return '<div class="card"><div class="eyebrow">' + c.name + ' \xB7 INDEX NSE</div><div class="big">' + f(c.ltp) + '</div><div class="' + cls(ch) + '">' + sg(ch) + '% <span class="pill ' + SC[c.state] + '" style="margin-left:6px">' + LBL[c.state] + '</span></div>' + line(c.spark, ch >= 0 ? '#1fa97f' : '#e5484d', 44) + '</div>'; }).join('');
  var vix = d.vix ? kv('INDIA VIX', f(d.vix.ltp) + ' <span class="' + cls(pc(d.vix.ltp, d.vix.close)) + '">' + sg(pc(d.vix.ltp, d.vix.close)) + '%</span>') : '';
  return banner(d) + '<div class="eyebrow">' + new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).toUpperCase() + '</div><h1>' + g + ', Trader \u2726</h1><p class="mute">A clearer view of the market starts with better decisions.</p>'
    + briefing(d) + '<h2>Market snapshot</h2><div class="grid g3">' + cards + '</div><div class="grid g2" style="margin-top:14px">'
    + card('Market structure', 'NIFTY 50 \xB7 5-minute \xB7 dashed: first-15m high/low and session average', candles(a.chart, a.levels, 230))
    + card('Decision intelligence', 'Current evaluation \xB7 rule-based, no prediction guarantee', '<div class="eyebrow">CURRENT CLASSIFICATION</div><div class="state ' + SC[a.state] + '">' + LBL[a.state] + '</div><p class="mute">' + esc((a.reasons || [])[0] || '') + '</p>' + kv('15-minute context', esc(a.context || 'Pending')) + kv('5-minute confirmation', a.plan ? '<span class="up">Confirmed</span>' : 'Pending') + kv('Risk/reward check', a.plan ? '1 : ' + f(Math.abs(a.plan.t2 - a.plan.trigger) / a.plan.risk, 1) : 'Not evaluated') + '<p style="margin-top:10px"><a href="#/decisions" class="mute">View decision framework \u2197</a></p>') + '</div>'
    + '<div class="grid g2" style="margin-top:14px">' + card('Market watchlist', 'Index instruments', '<div class="sc"><table><tr><th>INSTRUMENT</th><th class="n">PRICE</th><th class="n">CHANGE</th></tr>' + d.cards.map(function (c) { var ch = pc(c.ltp, c.prevClose); return '<tr><td><b>' + c.name + '</b></td><td class="n">' + f(c.ltp) + '</td><td class="n ' + cls(ch) + '">' + sg(ch) + '%</td></tr>'; }).join('') + '</table></div>' + vix)
    + card('Broker connection', 'Your account, your permission', kv('Broker', esc(BN[S.sess.broker] || '\u2013')) + kv('Account', esc(S.sess.label || '\u2013')) + kv('Access', 'Read-only \xB7 No order placement') + '<p><a href="#/connect" class="mute">Manage connection \u2197</a></p>') + '</div>'; }); };

function briefing(d) {
  var cs = d.cards, act = cs.filter(function (c) { return c.state === 'LONG' || c.state === 'SHORT'; }), g = d.gate, head;
  if (cs.some(function (c) { return c.state === 'DATA_NOT_READY'; })) head = 'Data poora ready nahi hai. Jab tak data na aaye, koi signal nahi.';
  else if (act.length) head = act.map(function (c) { return c.name + ' ' + LBL[c.state]; }).join(' \xB7 ') + ': rules poore hain, par entry aapka apna faisla hai.';
  else head = 'Abhi kisi index mein trade ka case nahi bana. Wait karna bhi ek position hai.';
  return '<div class="card brief"><div class="eyebrow">TODAY\u2019S BRIEFING</div><p class="lead">' + esc(head) + '</p>' + cs.map(function (c) { var r = String(c.reason || ''); return '<div class="kv"><span><b>' + c.name + '</b> <span class="' + SC[c.state] + '">' + LBL[c.state] + '</span></span><span style="font-family:Inter;color:var(--mute);text-align:right;max-width:62%;font-size:12.5px">' + esc(r.length > 150 ? r.slice(0, 147) + '\u2026' : r) + '</span></div>'; }).join('') + '<p class="sub" style="margin:10px 0 0">Aaj ke signals ' + g.used + ' / 2 \xB7 ' + (g.ok ? 'discipline gate khula hai' : esc(g.why)) + '</p></div>';
}
function checklist(items) { return items.map(function (c) { return '<div class="ck"><i class="' + (c.ok === true ? 'up' : c.ok === false ? 'dn' : 'mu') + '">' + (c.ok === true ? '\u2713' : c.ok === false ? '\u2717' : '\u2013') + '</i><span class="' + (c.ok === null ? 'mu' : '') + '">' + esc(c.label) + '</span></div>'; }).join(''); }
function analysisPage(name) { return function () { return api('/api/analysis?i=' + name).then(function (d) { if (d.error) return err(d); var a = d.analysis, i = a.ind || {}, L = a.levels || {}, c = a.first15, lc = a.lastCandle, t = function (x) { return x ? '<span class="tag">AUTO</span>' : ''; };
  var inputs = kv('15m candle 09:15\u201309:30' + t(1), c ? 'O ' + f(c.o, 1) + ' H ' + f(c.h, 1) + ' L ' + f(c.l, 1) + ' C ' + f(c.c, 1) : 'Pending') + kv('Last completed 5m candle' + t(1), lc ? 'C ' + f(lc.c, 1) + ' \xB7 ' + esc(lc.t.slice(11, 16)) : '\u2013') + kv('Session average (VWAP proxy)' + t(1), f(L.avwap, 1)) + kv('EMA20 / RSI14' + t(1), f(i.ema20, 1) + ' / ' + f(i.rsi, 0)) + kv('ATR14' + t(1), f(i.atr, 1)) + kv('ADX / +DI / -DI' + t(1), f(i.adx, 0) + ' / ' + f(i.pdi, 0) + ' / ' + f(i.mdi, 0)) + kv('Previous day high / low' + t(1), f(L.pdh, 1) + ' / ' + f(L.pdl, 1)) + kv('Volume', 'Not provided for index') + '<p class="sub" style="margin-top:8px">Saari values broker data se apne aap bharti hain. Manual input ki zaroorat nahi.</p>';
  var plan = a.plan ? '<div class="card" style="margin-top:12px;border-color:' + (a.state === 'LONG' ? '#1fa97f' : '#e5484d') + '"><h3>Trade plan (index points)</h3>' + kv('Trigger (5m close)', f(a.plan.trigger, 1)) + kv('Invalidation / SL', f(a.plan.sl, 1)) + kv('T1 (1R) / T2 (2R)', f(a.plan.t1, 1) + ' / ' + f(a.plan.t2, 1)) + kv('Risk (points)', f(a.plan.risk, 1)) + '<p class="sub">Index levels hain, option premium nahi. Koi order system se nahi jata.</p></div>' : '';
  var dec = '<div class="eyebrow">CURRENT CLASSIFICATION</div><div class="state ' + SC[a.state] + '">' + LBL[a.state] + '</div>' + a.reasons.map(function (r) { return '<p class="mute" style="margin:6px 0">' + esc(r) + '</p>'; }).join('') + (a.warm ? '<p class="sub" style="margin:10px 0 4px">Candles jama ho rahe hain: ' + a.warm.have + ' / ' + a.warm.need + '</p>' + meter(a.warm.have, a.warm.need) : '') + kv('Discipline gate', '<span class="' + (d.gate.ok ? 'up' : 'dn') + '">' + (d.gate.ok ? 'Open' : 'Closed') + '</span>') + kv('Signals today / R today', d.gate.used + ' / ' + CFGmax(d) + ' \xB7 ' + sg(d.gate.dayR, 1) + 'R') + plan;
  return banner(d) + '<h1 style="font-size:24px">' + name + ' Analysis</h1><p class="mute">15-minute context + 5-minute confirmation \xB7 ' + (a.time ? 'data time ' + new Date(a.time).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST' : '') + '</p>'
    + card('5-minute chart', 'Dashed: first-15m high/low, session average', candles(a.chart, L, 250)) + '<div class="grid g2" style="margin-top:14px"><div>' + card('Market data inputs', name + ' index \xB7 auto-filled', inputs) + '</div><div>' + card('Decision intelligence', 'Rule-based checklist \xB7 no prediction guarantee', dec) + '</div></div>'
    + '<div class="grid g2" style="margin-top:14px">' + card('Long checklist', (a.confluence ? a.confluence.long : '\u2013') + ' rules pass', checklist(a.checks.long)) + card('Short checklist', (a.confluence ? a.confluence.short : '\u2013') + ' rules pass', checklist(a.checks.short)) + '</div>'; }); }; }
function CFGmax(d) { return d.cfg ? d.cfg.maxSignals : 2; }
P.nifty = analysisPage('NIFTY'); P.banknifty = analysisPage('BANKNIFTY'); P.finnifty = analysisPage('FINNIFTY');

P.decisions = function () { return Promise.all(['NIFTY', 'BANKNIFTY', 'FINNIFTY'].map(function (n) { return api('/api/analysis?i=' + n); })).then(function (r) { var bad = r.filter(function (x) { return x.error; })[0]; if (bad) return err(bad); var g = r[0].gate;
  var cards = r.map(function (d) { var a = d.analysis; return '<div class="card"><div class="eyebrow">' + d.instrument + '</div><div class="state ' + SC[a.state] + '">' + LBL[a.state] + '</div><p class="mute">' + esc((a.reasons || [])[0] || '') + '</p>' + kv('15m context', esc(a.context || '\u2013')) + kv('Long / Short rules', (a.confluence ? a.confluence.long + ' / ' + a.confluence.short : '\u2013')) + (a.plan ? kv('Trigger / SL', f(a.plan.trigger, 1) + ' / ' + f(a.plan.sl, 1)) : '') + '<a href="#/' + d.instrument.toLowerCase() + '" class="mute">Full checklist \u2197</a></div>'; }).join('');
  var leg = [['LONG BIAS', 'up', 'Evidence supports a potential long setup, subject to entry confirmation.'], ['SHORT BIAS', 'dn', 'Evidence supports a potential short setup, subject to entry confirmation.'], ['WAIT', 'am', 'Direction may be visible, but entry conditions are incomplete.'], ['NO TRADE', 'mu', 'No statistical edge: conditions are unsuitable, conflicting or too risky.']].map(function (x) { return kv('<b class="' + x[1] + '">' + x[0] + '</b>', '<span style="font-family:Inter;color:var(--mute)">' + x[2] + '</span>'); }).join('');
  return banner(r[0]) + '<h1 style="font-size:24px">Trade Decisions</h1><p class="mute">Decisions over predictions. A bullish bias is not an instruction to buy a call.</p><div class="grid g3">' + cards + '</div><div class="grid g2" style="margin-top:14px">' + card('Decision framework', 'Four possible outcomes', leg) + card('Discipline gate', 'Overtrading protection', '<div class="state ' + (g.ok ? 'up' : 'dn') + '" style="font-size:22px">' + (g.ok ? 'OPEN' : 'CLOSED') + '</div><p class="mute">' + esc(g.why) + '</p>') + '</div>'; }); };

function meter(v, max, bad) { var p = Math.min(100, Math.max(0, v / max * 100)); return '<div class="meter ' + (p >= 100 ? 'bad' : p >= 66 ? 'warn' : '') + '"><i style="width:' + p + '%"></i></div>'; }
P.risk = function () { return api('/api/journal').then(function (d) { if (d.error) return err(d); var g = d.gate, s = d.stats, c = d.cfg || { maxSignals: 2, dayStopR: -2 };
  return banner(d) + '<h1 style="font-size:24px">Risk Monitor</h1><p class="mute">Risk before reward. Limits aapke journal se apne aap calculate hote hain.</p><div class="card" style="border-color:' + (g.ok ? '#1fa97f' : '#e5484d') + '"><div class="eyebrow">TODAY</div><div class="state ' + (g.ok ? 'up' : 'dn') + '">' + (g.ok ? 'TRADING ALLOWED' : 'STOP FOR TODAY') + '</div><p class="mute">' + esc(g.why) + '</p></div><div class="grid g2" style="margin-top:14px">'
    + card('Signals today', g.used + ' of ' + c.maxSignals + ' used', meter(g.used, c.maxSignals)) + card('Daily loss (R)', f(g.dayR, 1) + 'R vs limit ' + c.dayStopR + 'R', meter(Math.max(0, -g.dayR), -c.dayStopR)) + '</div><div class="grid g4" style="margin-top:14px">'
    + [['Max drawdown', f(s.maxDrawdownR, 1) + 'R'], ['Current loss streak', s.curStreak], ['Worst loss streak', s.maxLossStreak], ['Closed signals', s.closed]].map(function (x) { return '<div class="card"><div class="eyebrow">' + x[0].toUpperCase() + '</div><div class="big" style="font-size:22px">' + x[1] + '</div></div>'; }).join('') + '</div>'; }); };

P.journal = function () { return api('/api/journal').then(function (d) { if (d.error) return err(d);
  var rows = d.signals.map(function (s) { return '<tr><td>' + esc(s.date) + ' ' + esc(s.candle.slice(11, 16)) + '</td><td>' + s.inst + '</td><td class="' + (s.side === 'LONG' ? 'up' : 'dn') + '">' + s.side + '</td><td class="n">' + f(s.entry, 1) + '</td><td class="n">' + f(s.sl, 1) + '</td><td>' + esc(s.status) + (s.t1hit ? ' (T1)' : '') + '</td><td class="n ' + cls(s.r) + '">' + (s.r == null ? '\u2013' : sg(s.r, 2) + 'R') + '</td></tr>'; }).join('');
  return banner(d) + '<h1 style="font-size:24px">Trading Journal</h1><p class="mute">Har signal apne aap log hota hai aur outcome bhi. Losing trades kabhi chhupaye nahi jaate.</p>' + card('Signals', d.signals.length + ' logged \xB7 ' + d.stats.open + ' open', '<div class="sc"><table><tr><th>TIME (IST)</th><th>INSTRUMENT</th><th>SIDE</th><th class="n">ENTRY</th><th class="n">SL</th><th>STATUS</th><th class="n">RESULT</th></tr>' + (rows || '<tr><td colspan="7" class="mute">Abhi koi signal nahi. Jab saare rules poore honge, system khud log karega.</td></tr>') + '</table></div>'); }); };

P.performance = function () { return api('/api/journal').then(function (d) { if (d.error) return err(d); var s = d.stats, by = function (a) { return a.map(function (x) { return '<tr><td>' + x.key + '</td><td class="n">' + x.n + '</td><td class="n">' + Math.round(x.w / x.n * 100) + '%</td><td class="n ' + cls(x.r) + '">' + sg(x.r, 1) + 'R</td></tr>'; }).join(''); };
  return banner(d) + '<h1 style="font-size:24px">Performance</h1><p class="mute">Sab kuch R multiples mein, rules ke hisaab se. Hindsight selection nahi.</p>' + (s.closed < 30 ? '<div class="banner">Sample chhota hai (' + s.closed + ' closed signals). Isse koi edge mat maano, kam se kam 30+ signals ka forward test dekho.</div>' : '')
    + '<div class="grid g4">' + [['Win rate', s.winRate == null ? '\u2013' : s.winRate + '%'], ['Total R', sg(s.totalR, 1) + 'R'], ['Avg R / signal', s.avgR == null ? '\u2013' : sg(s.avgR, 2) + 'R'], ['Max drawdown', f(s.maxDrawdownR, 1) + 'R']].map(function (x) { return '<div class="card"><div class="eyebrow">' + x[0].toUpperCase() + '</div><div class="big" style="font-size:22px">' + x[1] + '</div></div>'; }).join('') + '</div>'
    + '<div style="margin-top:14px">' + card('Equity curve (cumulative R)', 'Closed signals ke hisaab se', line(s.curve, '#c4553a', 140, true)) + '</div><div class="grid g2" style="margin-top:14px">' + card('By instrument', '', '<table><tr><th>INSTRUMENT</th><th class="n">N</th><th class="n">WIN</th><th class="n">R</th></tr>' + (by(s.byInst) || '<tr><td colspan="4" class="mute">\u2013</td></tr>') + '</table>') + card('By side', '', '<table><tr><th>SIDE</th><th class="n">N</th><th class="n">WIN</th><th class="n">R</th></tr>' + (by(s.bySide) || '<tr><td colspan="4" class="mute">\u2013</td></tr>') + '</table>') + '</div>'; }); };

P.intel = function () { return api('/api/intel').then(function (d) { if (d.error) return err(d);
  var cues = d.cues.map(function (c) { return c.unavailable ? '<tr><td>' + c.name + '</td><td class="n mu" colspan="2">unavailable</td></tr>' : '<tr><td>' + c.name + '</td><td class="n">' + f(c.price) + '</td><td class="n ' + cls(c.chg) + '">' + sg(c.chg) + '%</td></tr>'; }).join('');
  var fii = d.fii ? '<table><tr><th>CATEGORY</th><th class="n">BUY</th><th class="n">SELL</th><th class="n">NET (\u20B9 Cr)</th></tr>' + d.fii.map(function (x) { return '<tr><td>' + esc(x.category) + '</td><td class="n">' + f(x.buy) + '</td><td class="n">' + f(x.sell) + '</td><td class="n ' + cls(x.net) + '">' + sg(x.net) + '</td></tr>'; }).join('') + '</table><p class="sub">Source: NSE (best-effort), ' + esc(d.fii[0].date) + '</p>' : '<p class="mute">FII/DII data abhi available nahi (NSE source ne response nahi diya). Koi andaza nahi dikhaya jata.</p>';
  var ctx = d.ctx.map(function (c) { return kv(c.name, '<span class="' + SC[c.state] + '">' + LBL[c.state] + '</span> \xB7 ' + esc(c.context || '\u2013')); }).join('');
  return banner(d) + '<h1 style="font-size:24px">Market Intelligence</h1><p class="mute">Global cues, volatility, institutional flow aur aapke indices ka context.</p><div class="grid g2">' + card('India VIX', 'Volatility', d.vix ? '<div class="big">' + f(d.vix.ltp) + '</div><div class="' + cls(pc(d.vix.ltp, d.vix.close)) + '">' + sg(pc(d.vix.ltp, d.vix.close)) + '%</div>' : '<p class="mute">Unavailable</p>') + card('Index context (15m)', 'Aaj ka classification', ctx) + '</div><div class="grid g2" style="margin-top:14px">' + card('Global cues', 'Source: Yahoo Finance (best-effort, delayed)', '<table>' + cues + '</table>') + card('FII / DII cash flows', 'Institutional positioning', fii) + '</div>'; }); };

P.scanner = function () { return api('/api/scan').then(function (d) { if (d.error) return err(d);
  if (d.unsupported) return '<h1 style="font-size:24px">F&O Scanner</h1>' + card('Aapke broker ke saath abhi available nahi', '', '<p class="mute">Scanner abhi Fyers aur Zerodha Kite ke quote API se chalta hai. ' + esc(BN[d.broker] || '') + ' ke liye stock-token mapping ka kaam baaki hai. Demo mode mein scanner dekh sakte ho.</p><a class="btn" href="#/connect">Broker badlo \u2197</a>');
  var tb = function (l, c) { return '<div class="sc"><table><tr><th>STOCK</th><th class="n">LTP</th><th class="n">MOVE</th><th>WHY</th></tr>' + (l.map(function (x) { return '<tr><td><b>' + esc(x.sym) + '</b></td><td class="n">' + f(x.ltp) + '</td><td class="n ' + c + '">' + sg(x.chg) + '%</td><td class="mute">' + esc(x.why.join(' \xB7 ')) + '</td></tr>'; }).join('') || '<tr><td colspan="4" class="mute">Koi candidate nahi.</td></tr>') + '</table></div>'; };
  return banner(d) + '<h1 style="font-size:24px">F&O Scanner</h1><p class="mute">Coverage: ' + d.covered + ' / ' + d.universe + ' stocks \xB7 scan ' + new Date(d.time).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST. Ye candidates hain, trade signal nahi.</p><div class="grid g2">' + card('Long candidates', 'Move + day-high proximity + VWAP', tb(d.long, 'up')) + card('Short candidates', 'Move + day-low proximity + VWAP', tb(d.short, 'dn')) + '</div>'; }); };

var OI = 'BANKNIFTY', OX = '';
P.options = function () { return api('/api/options?i=' + OI + (OX ? '&expiry=' + OX : '')).then(function (d) { if (d.error) return err(d);
  var head = '<h1 style="font-size:24px">Option Chain</h1><div class="chips">' + ['NIFTY', 'BANKNIFTY', 'FINNIFTY'].map(function (n) { return '<button class="chip ' + (n === OI ? 'on' : '') + '" data-oi="' + n + '">' + n + '</button>'; }).join('') + '</div>';
  if (d.unsupported) return head + card('Aapke broker ke saath abhi available nahi', '', '<p class="mute">Ready option-chain API Dhan, Fyers aur Upstox deti hain. ' + esc(BN[d.broker] || '') + ' ke saath ye abhi nahi hai. Koi data nahi banaya jata.</p>');
  var mx = Math.max.apply(0, d.rows.map(function (r) { return Math.max(r.ce.oi || 0, r.pe.oi || 0); })) || 1, k = function (n) { return n == null ? '\u2013' : n >= 1e5 ? (n / 1e5).toFixed(1) + 'L' : f(n, 0); };
  var rows = d.rows.map(function (r) { return '<tr' + (r.strike === d.atm ? ' style="background:var(--accent-soft)"' : '') + '><td class="n"><div class="bar c" style="width:' + (r.ce.oi || 0) / mx * 100 + '%"></div>' + k(r.ce.oi) + '</td><td class="n ' + cls(r.ce.chg) + '">' + k(r.ce.chg) + '</td><td class="n"><b>' + f(r.strike, 0) + '</b></td><td class="n ' + cls(r.pe.chg) + '">' + k(r.pe.chg) + '</td><td class="n"><div class="bar" style="width:' + (r.pe.oi || 0) / mx * 100 + '%"></div>' + k(r.pe.oi) + '</td></tr>'; }).join('');
  var ex = (d.expiries || []).length ? '<select id="ex" style="max-width:220px;margin-bottom:12px">' + d.expiries.map(function (e) { return '<option ' + (e === d.expiry ? 'selected' : '') + '>' + esc(e) + '</option>'; }).join('') + '</select>' : '';
  return banner(d) + head + (d.beta ? '<div class="banner">Fyers option-chain parsing beta hai. Pehle apne account se verify karo.</div>' : '') + ex + '<div class="grid g4">' + [['PCR (OI)', f(d.pcr, 2)], ['Max pain', f(d.maxPain, 0)], ['Call OI wall', f(d.callWall, 0)], ['Put OI wall', f(d.putWall, 0)]].map(function (x) { return '<div class="card"><div class="eyebrow">' + x[0].toUpperCase() + '</div><div class="big" style="font-size:22px">' + x[1] + '</div></div>'; }).join('') + '</div><div style="margin-top:14px">' + card('Strike ladder', 'Spot ' + f(d.spot, 1) + ' \xB7 ATM ' + f(d.atm, 0) + ' \xB7 OI aur OI change', '<div class="sc"><table><tr><th class="n">CE OI</th><th class="n">CE CHG</th><th class="n">STRIKE</th><th class="n">PE CHG</th><th class="n">PE OI</th></tr>' + rows + '</table></div>') + '</div>'; }); };

function lsGet() { try { return JSON.parse(localStorage.getItem('tsai_conn') || '{}') || {}; } catch (e) { return {}; } }
var PRIV = '<div class="card" style="border-color:var(--accent-line);margin:12px 0"><b>Your account, your permission.</b> <span class="mute">Live prices aapke apne broker account se aate hain aur sirf aapko dikhte hain. <b style="color:var(--ink)">Read-only:</b> sirf market quotes aur candles maange jaate hain, orders kabhi place, change ya cancel nahi hote. PIN, TOTP, token aur secret hum save ya log nahi karte. Broker session token aapke session ke liye hamare server par rehta hai (auto journal ke liye) aur logout karte hi ya roz expire hone par delete ho jata hai. Platform free hai, API fee agar ho to aapka broker leta hai. Broker connect nahi to dashboards DEMO data dikhate hain.</span></div>';
function grp(t, sub, g) { return '<div class="eyebrow" style="margin:20px 0 8px">' + t + (sub ? ' <span style="color:var(--mute);letter-spacing:0">\xB7 ' + sub + '</span>' : '') + '</div><div class="grid g3">' + Object.keys(BR).filter(function (k) { return BR[k].g === g; }).map(function (k) { return '<button class="bk" data-b="' + k + '"' + (g === 'soon' ? ' disabled' : '') + '><b>' + BR[k].n + '</b>' + (g === 'free' ? '<span class="pill up">FREE API</span>' : g === 'paid' ? '<span class="pill am">PAID DATA</span>' : '<span class="pill">COMING SOON</span>') + '<small>' + (BR[k].d || '') + '</small></button>'; }).join('') + '</div>'; }
function stp(n) { return '<div class="stp">' + ['Broker chuno', 'Taiyari', 'Connect', 'Test'].map(function (t, i) { return '<span class="' + (i + 1 === n ? 'on' : '') + '">' + (i + 1) + ' \xB7 ' + t + '</span>'; }).join('') + '</div>'; }
P.connect = function () {
  var cur = S.sess, now = cur.connected ? '<div class="banner ok">Connected: <b>' + esc(BN[cur.broker] || cur.broker) + '</b> \xB7 ' + esc(cur.label || '') + (cur.demo ? ' (DEMO DATA)' : '') + ' <button class="btn ghost" id="lo" style="margin-left:10px">Logout</button> <button class="btn ghost" id="dg" style="margin-left:6px">Run connection test</button></div><div id="dgr"></div>' : '', h;
  if (!CUR) {
    h = now + '<h1>Broker connect karo</h1>' + stp(cur.connected ? 4 : 1) + PRIV + grp('FREE API BROKERS', 'no data fee', 'free') + grp('PAID API BROKERS', 'broker may charge you for data', 'paid') + grp('COMING SOON', '', 'soon')
      + '<div class="card" style="margin-top:20px"><h3>Pehle demo se dekho</h3><p class="sub">Synthetic DEMO DATA, kisi broker ki zaroorat nahi. Hamesha DEMO label ke saath.</p><div style="display:flex;gap:10px;flex-wrap:wrap"><select id="sc" style="max-width:260px"><option value="bull">Bullish breakout</option><option value="bear">Bearish breakdown</option><option value="range">Range day</option><option value="wait">Waiting for confirmation</option></select><button class="btn ghost" id="dm">Try demo \u2192</button></div></div>';
  } else {
    var b = BR[CUR], mem = lsGet()[CUR] || {};
    var fields = b.f.map(function (x, i) { return '<label class="f" for="f' + i + '">' + x[1] + '</label><input id="f' + i + '" type="' + (x[2] ? 'password' : 'text') + '" autocomplete="off" value="' + esc(mem[x[0]] || '') + '"' + (x[4] ? ' inputmode="' + x[4] + '"' : '') + (x[5] ? ' maxlength="' + x[5] + '"' : '') + '>'; }).join('');
    h = now + '<button class="btn ghost" id="back">\u2190 All brokers</button><h1 style="margin-top:14px">' + b.n + (b.g === 'free' ? ' <span class="pill up">FREE API</span>' : ' <span class="pill am">PAID DATA</span>') + '</h1>' + stp(2) + '<div class="grid g2"><div class="card"><h3>Pehle ye taiyar rakho</h3><div class="eyebrow" style="margin-top:10px">AAPKO CHAHIYE</div><ul class="need">' + b.need.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><div class="eyebrow">KAISE KARNA HAI</div><ol class="need">' + b.steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol><p class="sub">' + esc(b.h || '') + ' Broker portal ke menu ke naam badal sakte hain, jo option milta-julta dikhe wahi lo.</p></div>'
      + '<div class="card"><h3>Details daalo</h3>' + (b.rd ? '<label class="f" for="ru">Redirect URL for your broker app</label><div style="display:flex;gap:8px"><input id="ru" readonly value="' + location.origin + '/broker/callback/"><button class="btn ghost" id="cpy">Copy</button></div><p class="sub" style="margin-top:6px">Sirf app banate waqt broker ko chahiye. Login ke baad broker yahin wapas bhejta hai.</p>' : '') + fields
      + '<label style="display:flex;gap:8px;margin-top:14px;font-size:13px"><input type="checkbox" id="rm" style="width:auto"' + (lsGet()[CUR] ? ' checked' : '') + '> Is browser mein sirf non-secret details yaad rakho (API key / ID). PIN, TOTP, token aur secret kabhi nahi.</label><p style="margin-top:14px"><button class="btn" id="go">' + (b.m === 'o' ? 'Login with ' : 'Connect ') + b.n + '</button></p><div class="er" id="er" role="alert"></div></div></div>';
  }
  return Promise.resolve(h).then(function (x) { setTimeout(bindConnect, 0); return x; });
};
function bindConnect() {
  document.querySelectorAll('[data-b]').forEach(function (c) { c.onclick = function () { CUR = c.dataset.b; draw(); }; });
  var dg = $('#dg'); if (dg) { var runDiag = function () { dg.disabled = true; $('#dgr').innerHTML = '<p class="mute">Testing\u2026</p>'; api('/api/diag').then(function (d) { dg.disabled = false; $('#dgr').innerHTML = d.error ? '<div class="banner">' + esc(d.error) + '</div>' : '<div class="card" style="margin-bottom:14px"><h3>Connection test \xB7 ' + esc(BN[d.broker] || d.broker) + '</h3>' + d.steps.map(function (x) { return '<div class="ck"><i class="' + (x.ok ? 'up' : 'dn') + '">' + (x.ok ? '\u2713' : '\u2717') + '</i><span>' + esc(x.step) + ' \xB7 ' + x.ms + 'ms \xB7 ' + esc(x.detail) + '</span></div>'; }).join('') + (d.steps.some(function (x) { return !x.ok && /Invalid API Key/i.test(x.detail); }) ? '<p class="sub" style="margin-top:10px">Angel aapki key ko in calls ke liye accept nahi kar raha. SmartAPI portal mein My Apps kholo: app ka type aur status (Active) dekho, aur agar Static IP set hai to wo bhi. Is poori list ka screenshot bhej do.</p>' : '') + '<p style="margin-top:10px"><a class="btn" href="#/overview" style="text-decoration:none;display:inline-block">Open dashboard \u2192</a></p></div>'; }); }; dg.onclick = runDiag; var jc = null; try { jc = localStorage.getItem('tsai_jc'); localStorage.removeItem('tsai_jc'); } catch (e) { } if (jc && !S.sess.demo) runDiag(); }
  var bk = $('#back'); if (bk) bk.onclick = function () { CUR = null; draw(); };
  var lo = $('#lo'); if (lo) lo.onclick = function () { api('/api/session', { method: 'DELETE' }).then(function () { S.sess = { connected: false }; refreshTop(); draw(); }); };
  var cp = $('#cpy'); if (cp) cp.onclick = function () { try { navigator.clipboard.writeText($('#ru').value); cp.textContent = 'Copied'; } catch (e) { $('#ru').select(); } };
  var dm = $('#dm'); if (dm) dm.onclick = function () { post({ broker: 'demo', scenario: $('#sc').value }); };
  var go = $('#go'); if (go) go.onclick = function () { var b = BR[CUR], v = { broker: CUR }, er = $('#er'); for (var i = 0; i < b.f.length; i++) { v[b.f[i][0]] = $('#f' + i).value.trim(); if (!v[b.f[i][0]] && !b.f[i][6]) { er.textContent = 'Saari zaroori fields bharo.'; return; } } if (b.m === 'o') v.redirect = location.origin + '/broker/callback/'; go.disabled = true; er.textContent = 'Connecting\u2026';
    api('/api/session', { method: 'POST', body: JSON.stringify(v) }).then(function (j) { go.disabled = false; if (j.error) { er.textContent = j.error; return; } var m = lsGet(), rm = $('#rm'); if (rm && rm.checked) { m[CUR] = {}; b.f.forEach(function (x) { if (x[3]) m[CUR][x[0]] = v[x[0]]; }); } else delete m[CUR]; try { localStorage.setItem('tsai_conn', JSON.stringify(m)); } catch (e) { } if (j.loginUrl) { location.href = j.loginUrl; return; } try { localStorage.setItem('tsai_jc', '1'); } catch (e) { } S.sess = j; refreshTop(); location.hash = '#/connect'; draw(); }).catch(function (x) { go.disabled = false; er.textContent = 'Server error: ' + x.message; }); };
}
function post(b) { api('/api/session', { method: 'POST', body: JSON.stringify(b) }).then(function (j) { if (j.error) { alert(j.error); return; } S.sess = j; refreshTop(); location.hash = '#/overview'; }); }

P.settings = function () { return Promise.resolve('<h1 style="font-size:24px">Settings</h1><div class="grid g2">' + card('Project principles', 'Building better habits', '<ol style="padding-left:18px;margin:0"><li>We never sell guaranteed profits.</li><li>We never hide losing trades or negative results.</li><li>We never force a trading decision when evidence is insufficient.</li></ol>') + card('Safety & data', '', kv('Broker access', 'Read-only') + kv('Order placement', 'Never') + kv('Passwords / PIN / TOTP', 'Not stored') + kv('Data labels', 'LIVE / DEMO / UNAVAILABLE') + '<p class="sub" style="margin-top:8px">Index volume brokers se nahi aata, isliye volume filter aur asli VWAP band hain (session average proxy use hota hai). Confluence count sirf rules ka hai, jeet ki probability nahi.</p>') + '</div>' + card('Account', '', kv('Connected broker', esc(BN[S.sess.broker] || 'Not connected')) + '<p style="margin-top:10px"><a class="btn ghost" href="#/connect" style="text-decoration:none;display:inline-block">Manage connection</a></p>')); };

function err(d) { if (d.needsLogin) { var generic = /^Broker connect karo/.test(d.error || ''); return '<h1 style="font-size:24px">' + (generic ? 'Welcome' : 'Broker session khatam') + '</h1>' + (generic ? '<p class="mute">Decisions over predictions. Risk before reward.</p>' : '<div class="banner">' + esc(d.error) + '</div>') + connectCta(); } return card('Kuch gadbad hui', '', '<p class="dn">' + esc(d.error || 'Unknown error') + '</p><p class="mute">Thodi der baad dobara try karo, ya Connection test chalao.</p><a class="btn ghost" href="#/connect" style="text-decoration:none">Connect page \u2197</a>'); }
function refreshTop() { var s = S.sess, p = $('#st'), b = $('#cbtn'); if (s.connected) { p.className = 'pill ' + (s.demo ? 'am' : 'up'); p.textContent = s.demo ? 'DEMO DATA' : 'LIVE \xB7 ' + (BN[s.broker] || s.broker).toUpperCase(); b.textContent = 'Manage'; } else { p.className = 'pill'; p.textContent = 'NOT CONNECTED'; b.textContent = 'Connect broker \u2197'; } }
function buildNav() { $('#sb').innerHTML = '<div class="logo"><i>TS</i><div><b>TRADERSURVIVALAI</b><small>DECISION INTELLIGENCE</small></div></div><div class="ws"><b>Trader workspace</b><small>Your broker, your data</small></div>' + NAV.map(function (s) { return '<div class="sec">' + s[0] + '</div>' + s[1].map(function (n) { return '<a class="nv" data-r="' + n[0] + '" href="#/' + n[0] + '"><span>' + n[2] + '</span>' + n[1] + '</a>'; }).join(''); }).join('') + '<div class="principle"><b>Building better habits</b>Decisions over predictions. Risk before reward.</div>'; }
function draw() { var my = ++tok, m = $('#m'); document.querySelectorAll('.nv').forEach(function (a) { a.classList.toggle('on', a.dataset.r === route); }); $('#crumb').innerHTML = 'Workspace <b>/ ' + (TITLE[route] || 'Overview') + '</b>'; document.body.classList.remove('nav-open');
  var needs = ['connect', 'settings'].indexOf(route) < 0 && !S.sess.connected;
  var p = needs ? Promise.resolve('<h1 style="font-size:24px">' + (TITLE[route] || '') + '</h1>' + connectCta()) : P[route]();
  p.then(function (h) { if (my !== tok) return; m.innerHTML = h; if (route === 'options') { document.querySelectorAll('[data-oi]').forEach(function (b) { b.onclick = function () { OI = b.dataset.oi; OX = ''; draw(); }; }); var ex = $('#ex'); if (ex) ex.onchange = function () { OX = ex.value; draw(); }; } }).catch(function (e) { if (my === tok) m.innerHTML = card('Error', '', '<p class="dn">' + esc(e.message) + '</p>'); }); }
function go() { var r = (location.hash.replace(/^#\\/?/, '') || 'overview'); route = P[r] ? r : 'overview'; draw(); clearInterval(timer); if (['connect', 'settings'].indexOf(route) < 0) timer = setInterval(function () { if (!document.hidden && S.sess.connected && (S.open !== false || S.sess.demo)) draw(); }, 60000); }
window.addEventListener('hashchange', go); $('#ham').onclick = function () { document.body.classList.toggle('nav-open'); }; $('#cbtn').onclick = function () { location.hash = '#/connect'; };
buildNav(); api('/api/session').then(function (j) { S.sess = j.error ? { connected: false } : j; refreshTop(); go(); }).catch(function () { go(); });
})();
`, "/broker/callback/index.html": '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Broker connect</title>\n<body style="font-family:system-ui,sans-serif;background:#070b16;color:#e9eefc;padding:24px"><p id="m">Broker se connect ho raha hai\u2026</p><p><a style="color:#ffb020" href="/">Dashboard</a></p>\n<script src="/callback.js"></script></body>\n', "/callback.js": '(function(){var q=new URLSearchParams(location.search),code=q.get("auth_code")||q.get("request_token")||(q.get("s")?null:q.get("code")),sid=null,m=document.getElementById("m");\ntry{sid=localStorage.getItem("tsai_sid")}catch(e){}\nif(!code){m.textContent="Ye page sirf broker login ke redirect ke liye hai. Dashboard par jao: /";return}\nif(!sid){m.textContent="Browser session nahi mila. Dashboard khol kar dobara connect karo.";return}\nfetch("/api/session",{method:"POST",headers:{"X-Sid":sid,"Content-Type":"application/json"},body:JSON.stringify({code:code})}).then(function(r){return r.json()}).then(function(j){if(j.error){m.textContent=j.error+" Dashboard par jaakar dobara try karo.";return}try{localStorage.setItem("tsai_jc","1")}catch(e){}location.replace("/#/connect")}).catch(function(e){m.textContent="Server error: "+e.message})})();\n', "/index.html": '<!DOCTYPE html>\n<html lang="en"><head>\n<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<title>TRADERSURVIVALAI | Decision Intelligence</title>\n<meta name="description" content="Evidence-led trading decision support for retail traders.">\n<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&display=swap" rel="stylesheet">\n<link rel="stylesheet" href="/style.css">\n</head><body>\n<div class="app">\n  <aside id="sb"></aside>\n  <div class="main">\n    <header class="top"><button class="ham" id="ham" aria-label="Menu">\u2630</button><div class="crumb" id="crumb"></div><div class="tr"><span class="pill" id="st">\u2026</span><button class="btn" id="cbtn">Connect broker \u2197</button></div></header>\n    <main id="m"><p class="mute">Loading\u2026</p></main>\n    <footer class="foot"><b>TRADERSURVIVALAI</b> Built around evidence, discipline and capital protection. Decision-support only. Not investment advice. No guaranteed profits. Read-only broker access, no orders are ever placed.</footer>\n  </div>\n</div>\n<script src="/app.js"></script>\n</body></html>\n', "/style.css": ':root{--bg:#faf9f5;--panel:#fff;--panel2:#f3f1ea;--line:#e6e2d8;--ink:#1f1d1a;--mute:#6b665c;--accent:#c4553a;--accent-soft:rgba(196,85,58,.09);--accent-line:rgba(196,85,58,.4);--up:#0f8f6c;--dn:#c9364b;--am:#a86f0f;--mono:"JetBrains Mono",ui-monospace,monospace;--serif:"Newsreader",Georgia,serif;padding-top:env(safe-area-inset-top,0)}\n@media(prefers-color-scheme:dark){:root{--bg:#1b1a18;--panel:#262522;--panel2:#2e2c28;--line:#3b3934;--ink:#f3f1ea;--mute:#a19d92;--accent:#e07a5f;--accent-soft:rgba(224,122,95,.12);--accent-line:rgba(224,122,95,.45);--up:#3ecf9f;--dn:#ff7a8a;--am:#f0b429}}\n*{box-sizing:border-box}html{scroll-padding-top:env(safe-area-inset-top,0)}\nbody{margin:0;background:var(--bg);color:var(--ink);font:14px/1.55 Inter,system-ui,sans-serif;min-height:100vh}\n.app{display:grid;grid-template-columns:262px minmax(0,1fr);min-height:100vh}\naside{border-right:1px solid var(--line);padding:20px 14px;position:sticky;top:0;height:100vh;overflow:auto;background:var(--bg)}\n.logo{display:flex;gap:10px;align-items:center;margin-bottom:18px}.logo i{width:38px;height:38px;border-radius:12px;background:var(--accent);color:#fff;display:grid;place-items:center;font:600 14px var(--serif);font-style:normal}\n.logo b{display:block;font:600 15px var(--serif);letter-spacing:.01em}.logo small{color:var(--mute);font-size:10px;letter-spacing:.12em}\n.ws{border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:12px;background:var(--panel)}.ws small{color:var(--mute);display:block;font-size:11px}\n.sec{font-size:10px;letter-spacing:.14em;color:var(--mute);margin:18px 8px 6px;font-weight:600}\n.nv{display:flex;gap:10px;align-items:center;padding:8px 10px;border-radius:10px;color:var(--ink);text-decoration:none;font-weight:500;border:1px solid transparent}\n.nv:hover{background:var(--panel2)}.nv.on{background:var(--panel);border-color:var(--line);box-shadow:0 1px 2px rgba(0,0,0,.05);color:var(--accent)}.nv span{width:18px;text-align:center;color:var(--mute)}.nv.on span{color:var(--accent)}\n.principle{margin-top:20px;border-radius:12px;padding:12px;font-size:12px;color:var(--mute);background:var(--accent-soft)}.principle b{color:var(--ink);display:block;font:600 14px var(--serif)}\n.top{display:flex;align-items:center;gap:10px;padding:14px 24px;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:20;background:var(--bg)}\n.crumb{color:var(--mute)}.crumb b{color:var(--ink);font-weight:600}.tr{margin-left:auto;display:flex;gap:10px;align-items:center}.ham{display:none;background:none;border:1px solid var(--line);color:var(--ink);border-radius:8px;padding:6px 10px;font-size:16px}\n.pill{font:600 10px var(--mono);letter-spacing:.08em;padding:4px 10px;border-radius:99px;border:1px solid var(--line);color:var(--mute);white-space:nowrap;background:var(--panel)}.pill.up{color:var(--up);border-color:var(--up)}.pill.am{color:var(--am);border-color:var(--am)}.pill.dn{color:var(--dn);border-color:var(--dn)}\n.btn{background:var(--accent);color:#fff;border:0;border-radius:10px;padding:9px 16px;font:600 13px Inter,sans-serif;cursor:pointer}.btn.ghost{background:var(--panel);border:1px solid var(--line);color:var(--ink)}.btn:disabled{opacity:.5}\nmain{padding:26px 24px;max-width:1160px;width:100%}.foot{padding:22px 24px;color:var(--mute);font-size:12px;border-top:1px solid var(--line);margin-top:20px;padding-bottom:calc(22px + env(safe-area-inset-bottom,0))}\nh1{font:600 32px/1.2 var(--serif);margin:4px 0 6px;letter-spacing:-.01em}h2{font:600 20px var(--serif);margin:26px 0 12px}h3{font:600 17px var(--serif);margin:0 0 2px}.eyebrow{font:600 10px var(--mono);letter-spacing:.14em;color:var(--mute)}.mute{color:var(--mute)}.sub{color:var(--mute);font-size:12.5px;margin:0 0 12px}\n.grid{display:grid;gap:16px}.g2{grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))}.g3{grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr))}.g4{grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr))}\n.card{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:18px;min-width:0;box-shadow:0 1px 2px rgba(0,0,0,.03)}\n.brief{border-color:var(--accent-line);background:var(--accent-soft)}.brief .lead{font:500 21px/1.35 var(--serif);margin:6px 0 12px}\n.banner{border:1px solid var(--am);background:rgba(217,154,27,.12);border-radius:12px;padding:12px 14px;margin:14px 0;color:var(--ink);font-size:13px}.banner.ok{border-color:var(--up);background:rgba(15,143,108,.1)}\n.big{font:600 28px var(--mono);letter-spacing:-.02em}.state{font:700 30px var(--mono)}.up{color:var(--up)}.dn{color:var(--dn)}.am{color:var(--am)}.mu{color:var(--mute)}\n.kv{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)}.kv:last-child{border:0}.kv span:last-child{font-family:var(--mono);text-align:right}\n.tag{font:600 9px var(--mono);letter-spacing:.1em;color:var(--accent);border:1px solid var(--accent);border-radius:6px;padding:1px 5px;margin-left:6px}\n.ck{display:flex;gap:8px;padding:5px 0;font-size:13px}.ck i{font-style:normal;width:16px;font-weight:700}\ntable{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:9px 6px;border-bottom:1px solid var(--line);text-align:left}th{color:var(--mute);font-weight:600;font-size:11px;letter-spacing:.06em}td.n,th.n{text-align:right;font-family:var(--mono)}.sc{overflow-x:auto}\n.meter{height:10px;background:var(--panel2);border-radius:6px;overflow:hidden}.meter i{display:block;height:100%;background:var(--up)}.meter.warn i{background:var(--am)}.meter.bad i{background:var(--dn)}\nsvg{display:block;width:100%;height:auto}.chips{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 14px}.chip{border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:99px;padding:7px 14px;cursor:pointer;font:500 13px Inter,sans-serif}.chip.on{background:var(--accent);border-color:var(--accent);color:#fff}\nlabel.f{display:block;font-weight:600;font-size:12px;margin:12px 0 4px}input,select{width:100%;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:inherit}input:focus,select:focus,button:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:1px}\n.er{color:var(--dn);font-size:13px;min-height:20px;margin-top:8px}.bar{height:6px;border-radius:4px;background:var(--dn);opacity:.7}.bar.c{background:var(--up)}\n.bk{display:flex;flex-direction:column;gap:6px;align-items:flex-start;text-align:left;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px;color:var(--ink);cursor:pointer;font:inherit}.bk:hover:not(:disabled){border-color:var(--accent);background:var(--accent-soft)}.bk b{font:600 16px var(--serif)}.bk small{color:var(--mute);font-size:12px}.bk:disabled{opacity:.5;cursor:not-allowed}\n.stp{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 14px}.stp span{padding:4px 12px;border-radius:99px;border:1px solid var(--line);color:var(--mute);font-size:12px;background:var(--panel)}.stp span.on{background:var(--accent);color:#fff;border-color:var(--accent)}\nol.need,ul.need{margin:8px 0 14px;padding-left:20px}ol.need li,ul.need li{margin:5px 0}\n@media(max-width:900px){.app{grid-template-columns:minmax(0,1fr)}aside{position:fixed;inset:0 auto 0 0;width:276px;z-index:40;transform:translateX(-102%);transition:transform .2s;background:var(--bg)}body.nav-open aside{transform:none;box-shadow:0 0 0 100vmax rgba(0,0,0,.45)}.ham{display:block}main{padding:16px}.top{padding:12px 14px}h1{font-size:26px}}\n' };

// src/recorder.js
var B = 3e5;
var pad = (n) => String(n).padStart(2, "0");
var isoIST = (ms2) => new Date(ms2 + 198e5).toISOString().slice(0, 19) + "+05:30";
var ext = (c, q) => {
  if (c.dh != null && q.high > c.dh) c.h = Math.max(c.h, q.high);
  if (c.dl != null && q.low > 0 && q.low < c.dl) c.l = Math.min(c.l, q.low);
  if (q.high > 0) c.dh = q.high;
  if (q.low > 0) c.dl = q.low;
};
async function record(st, acct, name, q, now) {
  if (!marketOpen(now) || !(q.ltp > 0)) return false;
  const T = istNow(now), k5 = "r5:" + acct + ":" + name, kd = "rd:" + acct + ":" + name, t = isoIST(Math.floor(now / B) * B);
  const list = await st.get(k5) || [], last = list[list.length - 1];
  let c = last && last.t === t ? last : null;
  if (!c) {
    const same = !!last && last.t.slice(0, 10) === T.day, o = same ? last.c : q.open > 0 ? q.open : q.ltp;
    c = { t, o, h: Math.max(o, q.ltp), l: Math.min(o, q.ltp), c: q.ltp, dh: same ? last.dh : null, dl: same ? last.dl : null };
    list.push(c);
    if (!same) {
      c.h = Math.max(c.h, q.high || 0);
      if (q.low > 0) c.l = Math.min(c.l, q.low);
    }
  } else {
    c.h = Math.max(c.h, q.ltp);
    c.l = Math.min(c.l, q.ltp);
    c.c = q.ltp;
  }
  ext(c, q);
  if (list.length > 700) list.splice(0, list.length - 700);
  await st.put(k5, list);
  const d = await st.get(kd) || [], dl = d[d.length - 1];
  if (!dl || dl.date !== T.day) d.push({ date: T.day, o: q.open > 0 ? q.open : q.ltp, h: Math.max(q.high || 0, q.ltp), l: Math.min(q.low > 0 ? q.low : q.ltp, q.ltp), c: q.ltp });
  else {
    dl.h = Math.max(dl.h, q.high || 0, q.ltp);
    dl.l = Math.min(dl.l, q.low > 0 ? q.low : dl.l, q.ltp);
    dl.c = q.ltp;
  }
  if (d.length > 15) d.splice(0, d.length - 15);
  await st.put(kd, d);
  return true;
}
async function build2(st, acct, name, q) {
  const l5 = await st.get("r5:" + acct + ":" + name) || [], rd = await st.get("rd:" + acct + ":" + name) || [], g = {};
  for (const c of l5) {
    const k = c.t.slice(0, 13) + ":" + pad(Math.floor(+c.t.slice(14, 16) / 15) * 15);
    (g[k] = g[k] || []).push(c);
  }
  const c15 = Object.keys(g).sort().filter((k) => g[k].length === 3).map((k) => {
    const a = g[k];
    return [k + ":00+05:30", a[0].o, Math.max(...a.map((x) => x.h)), Math.min(...a.map((x) => x.l)), a[2].c, 0];
  });
  return { c5: l5.map((c) => [c.t, c.o, c.h, c.l, c.c, 0]), c15, daily: rd.map((x) => [x.date + "T00:00:00+05:30", x.o, x.h, x.l, x.c, 0]), q };
}

// src/data.js
var cache = /* @__PURE__ */ new Map();
async function memo(k, ttl, fn) {
  const c = cache.get(k);
  if (c && Date.now() - c.at < ttl) return c.v;
  const v = await fn();
  cache.set(k, { at: Date.now(), v });
  return v;
}
var G = [["S&P 500", "%5EGSPC"], ["Nasdaq", "%5EIXIC"], ["Dow Jones", "%5EDJI"], ["Nikkei 225", "%5EN225"], ["Hang Seng", "%5EHSI"], ["Brent crude", "BZ%3DF"], ["US dollar index", "DX-Y.NYB"], ["USD/INR", "INR%3DX"], ["US 10Y yield", "%5ETNX"]];
async function yahoo(sym) {
  const r = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/" + sym + "?interval=1d&range=1d", { headers: { "User-Agent": "Mozilla/5.0" } });
  const m = (await r.json()).chart.result[0].meta;
  return { price: m.regularMarketPrice, prev: m.chartPreviousClose, time: m.regularMarketTime * 1e3 };
}
var globalCues = () => memo("g", 3e5, async () => {
  const res = await Promise.allSettled(G.map(([, s]) => yahoo(s)));
  return G.map(([name], i) => {
    const r = res[i];
    return r.status === "fulfilled" && r.value.price ? { name, price: r.value.price, chg: r.value.prev ? (r.value.price - r.value.prev) / r.value.prev * 100 : null, time: r.value.time } : { name, unavailable: true };
  });
});
var fiiDii = () => memo("f", 6e5, async () => {
  try {
    const h = { "User-Agent": "Mozilla/5.0", Accept: "application/json", Referer: "https://www.nseindia.com/" }, r1 = await fetch("https://www.nseindia.com/", { headers: h });
    const ck = (r1.headers.getSetCookie ? r1.headers.getSetCookie() : []).map((c) => c.split(";")[0]).join("; ");
    const j = await (await fetch("https://www.nseindia.com/api/fiidiiTradeReact", { headers: { ...h, Cookie: ck } })).json();
    if (!Array.isArray(j) || !j.length) throw new Error("empty");
    return j.map((x) => ({ category: x.category, date: x.date, buy: +x.buyValue, sell: +x.sellValue, net: +x.netValue }));
  } catch (e) {
    return null;
  }
});
function summarizeChain(c) {
  const rows = c.rows.filter((r) => r.strike > 0);
  if (!rows.length) return { ...c, rows: [] };
  const spot = c.spot || rows[Math.floor(rows.length / 2)].strike;
  const atmI = rows.reduce((b, r, i) => Math.abs(r.strike - spot) < Math.abs(rows[b].strike - spot) ? i : b, 0);
  const win = rows.slice(Math.max(0, atmI - 8), atmI + 9), S = (k, f) => rows.reduce((a, r) => a + (r[k][f] || 0), 0);
  const pcr = S("ce", "oi") ? S("pe", "oi") / S("ce", "oi") : null;
  let best = null;
  for (const k of rows) {
    let p = 0;
    for (const r of rows) {
      p += (r.ce.oi || 0) * Math.max(0, k.strike - r.strike) + (r.pe.oi || 0) * Math.max(0, r.strike - k.strike);
    }
    if (!best || p < best.p) best = { strike: k.strike, p };
  }
  const top = (k) => rows.reduce((b, r) => (r[k].oi || 0) > (b && b[k].oi || 0) ? r : b, null);
  return { expiries: c.expiries, expiry: c.expiry, spot, beta: c.beta, atm: rows[atmI].strike, rows: win, pcr, maxPain: best && best.strike, callWall: top("ce") && top("ce").strike, putWall: top("pe") && top("pe").strike, totals: { ceOI: S("ce", "oi"), peOI: S("pe", "oi") } };
}
function scoreScan(list) {
  const rows = list.filter((x) => x.prev > 0 && x.high >= x.low).map((x) => {
    const chg = (x.ltp - x.prev) / x.prev * 100, pos = (x.ltp - x.low) / (x.high - x.low || 1), gap = (x.open - x.prev) / x.prev * 100, vw = x.vwap > 0 ? x.ltp > x.vwap : null;
    return { ...x, chg, pos, gap, aboveVwap: vw };
  });
  const mk = (long) => rows.map((x) => {
    const d = long ? 1 : -1, c = x.chg * d, p = long ? x.pos : 1 - x.pos, why = [];
    if (c >= 0.4) why.push((long ? "+" : "") + x.chg.toFixed(2) + "% move");
    if (p >= 0.65) why.push(long ? "near day high" : "near day low");
    if (x.aboveVwap === long) why.push(long ? "above VWAP" : "below VWAP");
    if (x.gap * d > 0.2) why.push("gap in direction");
    const ok = c >= 0.4 && p >= 0.65 && (x.aboveVwap === null || x.aboveVwap === long);
    return { ...x, score: +(c * (0.5 + p)).toFixed(2), why, ok };
  }).filter((x) => x.ok).sort((a, b) => b.score - a.score).slice(0, 8);
  return { long: mk(true), short: mk(false), covered: rows.length };
}

// src/index.js
var Store = class extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT NOT NULL)");
  }
  get(k) {
    const r = this.sql.exec("SELECT v FROM kv WHERE k=?", k).toArray();
    return r.length ? JSON.parse(r[0].v) : null;
  }
  put(k, v) {
    this.sql.exec("INSERT OR REPLACE INTO kv(k,v) VALUES(?,?)", k, JSON.stringify(v));
    return true;
  }
  del(k) {
    this.sql.exec("DELETE FROM kv WHERE k=?", k);
    return true;
  }
  list(p) {
    return this.sql.exec("SELECT v FROM kv WHERE k>=? AND k<?", p, p + "\uFFFF").toArray().map((r) => JSON.parse(r.v));
  }
};
var MIME = { html: "text/html; charset=utf-8", js: "application/javascript; charset=utf-8", css: "text/css; charset=utf-8" };
var CSP = "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
function serve(path) {
  let p = path === "/" ? "/index.html" : path;
  if (p === "/broker/callback" || p === "/broker/callback/") p = "/broker/callback/index.html";
  const body = assets_default[p];
  if (body == null) return new Response("Not found", { status: 404 });
  const ext2 = p.split(".").pop();
  return new Response(body, { headers: { "Content-Type": MIME[ext2] || "text/plain", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", ...ext2 === "html" ? { "Content-Security-Policy": CSP } : {} } });
}
var J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
var NEED = { error: "Broker connect karo (login required).", needsLogin: true, state: "DATA_NOT_READY" };
var store = (env) => env.STORE.get(env.STORE.idFromName("main"));
var today = () => istNow(Date.now()).day;
var memo2 = /* @__PURE__ */ new Map();
var cached = async (k, ttl, fn) => {
  const c = memo2.get(k);
  if (c && Date.now() - c.at < ttl) return c.v;
  const v = await fn();
  if (memo2.size > 400) memo2.clear();
  memo2.set(k, { at: Date.now(), v });
  return v;
};
var info = (s) => ({ connected: true, broker: s.broker, label: s.label, demo: s.broker === "demo", scenario: s.scenario, lite: !!s.rec });
var ENV = null;
var clock = () => globalThis.__NOW || Date.now();
var slow = (s, name, key, ttl) => cached("P" + s.acct + name + key, ttl, async () => (await fetchAll(s, name, { [key]: 1 }))[key]);
async function liveData(s, name, ttl = 6e4) {
  return cached("L" + s.sid + s.at + name, ttl, async () => {
    if (s.broker === "demo") {
      const d = demoRaw(name, s.scenario || "bull");
      return { raw: d.raw, a: analyze(d.raw, d.now) };
    }
    if (s.rec) {
      const st = store(ENV), now = clock(), q = await quote(s, name);
      await record(st, s.acct, name, q, now);
      const raw2 = await build2(st, s.acct, name, q);
      return { raw: raw2, a: analyze(raw2, now) };
    }
    const daily = await slow(s, name, "daily", 6 * 36e5), c15 = await slow(s, name, "c15", 18e4), fast = await fetchAll(s, name, { c5: 1, q: 1 });
    const raw = { c5: fast.c5, c15, daily, q: fast.q };
    return { raw, a: analyze(raw, clock()) };
  });
}
var acctSignals = (st, s) => s.broker === "demo" ? demoSignals() : st.list("g:" + s.acct + ":");
function applyGate(a, g) {
  const an = { ...a };
  if (!g.ok && (an.state === "LONG" || an.state === "SHORT")) {
    an.reasons = [...an.reasons, g.why];
    an.blockedBy = g.why;
    an.state = "WAIT";
  }
  return an;
}
async function api(req, env, u) {
  const path = u.pathname, sid = req.headers.get("x-sid") || "";
  if (!/^[a-f0-9]{32}$/.test(sid)) return J({ error: "Browser session id missing. Page reload karo.", needsLogin: true }, 400);
  const st = store(env);
  if (path === "/api/session") {
    try {
      if (req.method === "DELETE") {
        await st.del("s:" + sid);
        await st.del("p:" + sid);
        return J({ connected: false });
      }
      const save = async (x) => {
        const { acctId, ...r } = x;
        r.acct = x.broker === "demo" ? "demo" : (await sha(x.broker + ":" + acctId)).slice(0, 24);
        r.sid = sid;
        r.at = Date.now();
        await st.put("s:" + sid, r);
        return J(info(r));
      };
      if (req.method === "POST") {
        const b = await req.json();
        if (b.code) {
          const p = await st.get("p:" + sid);
          if (!p) throw new Error("Login session nahi mila. Dashboard se dobara connect karo.");
          const s3 = await finishOauth(p, String(b.code));
          await st.del("p:" + sid);
          return save(s3);
        }
        if (b.broker === "demo") return save({ broker: "demo", label: "Demo", scenario: SCEN[b.scenario] ? b.scenario : "bull" });
        const r = await connectBroker(b);
        if (r.loginUrl) {
          await st.put("p:" + sid, r.pending);
          return J({ loginUrl: r.loginUrl });
        }
        return save(r.session);
      }
      const s2 = await st.get("s:" + sid);
      return J(s2 ? info(s2) : { connected: false });
    } catch (e) {
      return J({ error: e.message }, 400);
    }
  }
  const s = await st.get("s:" + sid);
  if (!s) return J(NEED, 401);
  try {
    const q = u.searchParams, name = (q.get("i") || "NIFTY").toUpperCase(), demo = s.broker === "demo";
    if (path === "/api/diag") {
      if (demo) return J({ broker: "demo", label: s.label, steps: [{ step: "Demo mode", ok: true, ms: 0, detail: "Synthetic DEMO DATA, koi broker call nahi" }] });
      const extra = s.broker === "angel" ? await angelDiag(s) : [];
      if (s.rec) {
        const steps2 = [], st2 = store(ENV);
        try {
          const x = await quote(s, "NIFTY");
          steps2.push({ step: "Live quote NIFTY (Angel)", ok: true, ms: 0, detail: "LTP " + x.ltp + ", day high " + x.high + ", day low " + x.low });
        } catch (e) {
          steps2.push({ step: "Live quote NIFTY (Angel)", ok: false, ms: 0, detail: String(e.message).slice(0, 300) });
        }
        const l5 = await st2.get("r5:" + s.acct + ":NIFTY") || [];
        steps2.push({ step: "Lite mode recorder", ok: true, ms: 0, detail: "Is key se candles nahi milte, isliye khud record ho rahe hain. Abhi " + l5.length + " candles jama (indicators ke liye 42 chahiye)." });
        return J({ broker: s.broker, label: s.label, steps: steps2.concat(extra) });
      }
      const steps = [], run = async (name2, fn) => {
        const t = Date.now();
        try {
          const d = String(await fn());
          steps.push({ step: name2, ok: true, ms: Date.now() - t, detail: d });
        } catch (e) {
          steps.push({ step: name2, ok: false, ms: Date.now() - t, detail: String(e.message).slice(0, 300) });
        }
      };
      const last = (a) => a && a.length ? a.length + " candles, last " + a[a.length - 1][0] : "0 candles";
      await run("Quote NIFTY", async () => {
        const x = await quote(s, "NIFTY");
        return "LTP " + x.ltp + ", prev close " + x.close;
      });
      await run("5-minute candles", async () => last((await fetchAll(s, "NIFTY", { c5: 1 })).c5));
      await run("15-minute candles", async () => last((await fetchAll(s, "NIFTY", { c15: 1 })).c15));
      await run("Daily candles", async () => last((await fetchAll(s, "NIFTY", { daily: 1 })).daily));
      return J({ broker: s.broker, label: s.label, steps: steps.concat(extra) });
    }
    if (path === "/api/analysis") {
      if (!NAMES.includes(name)) return J({ error: "Unknown instrument" }, 400);
      const { a } = await liveData(s, name), sigs = await acctSignals(st, s), todays = sigs.filter((x) => x.date === today()), g = gate(todays);
      return J({ instrument: name, analysis: applyGate(a, g), gate: g, todaySignals: todays, source: s.broker, demo, lite: !!s.rec, cfg: CFG });
    }
    if (path === "/api/overview") {
      const cards = [], sigs = await acctSignals(st, s), g = gate(sigs.filter((x) => x.date === today()));
      let focus = null;
      for (const n of NAMES) {
        const { a } = await liveData(s, n), an = applyGate(a, g);
        cards.push({ name: n, ltp: a.ltp, prevClose: a.prevClose, state: an.state, context: a.context, reason: (an.reasons || [])[0], spark: a.chart.map((c) => c.c) });
        if (n === "NIFTY") focus = an;
      }
      let vix = null;
      try {
        vix = demo ? demoQuote("VIX") : await cached("V" + s.sid, 3e4, () => quote(s, "VIX"));
      } catch (e) {
      }
      return J({ cards, focus, vix, gate: g, source: s.broker, demo, lite: !!s.rec });
    }
    if (path === "/api/journal") {
      const sigs = (await acctSignals(st, s)).sort((a, b) => a.candle < b.candle ? 1 : -1);
      return J({ signals: sigs, stats: stats(sigs), gate: gate(sigs.filter((x) => x.date === today())), demo, cfg: CFG });
    }
    if (path === "/api/intel") {
      const [cues, fii] = await Promise.all([globalCues(), fiiDii()]), ctx = [];
      let vix = null;
      for (const n of NAMES) {
        const { a } = await liveData(s, n);
        ctx.push({ name: n, state: a.state, context: a.context });
      }
      try {
        vix = demo ? demoQuote("VIX") : await cached("V" + s.sid, 3e4, () => quote(s, "VIX"));
      } catch (e) {
      }
      return J({ vix, cues, fii, ctx, demo });
    }
    if (path === "/api/scan") {
      const raw = demo ? demoScan() : await cached("S" + s.sid, 2e4, () => scanQuotes(s));
      return J({ ...scoreScan(raw), universe: raw.length, time: (/* @__PURE__ */ new Date()).toISOString(), demo, source: s.broker });
    }
    if (path === "/api/options") {
      if (!NAMES.includes(name)) return J({ error: "Unknown instrument" }, 400);
      const ex = q.get("expiry") || "", c = demo ? demoChain(name) : await cached("O" + s.sid + name + ex, 3e4, () => optionChain(s, name, ex));
      return J({ ...summarizeChain(c), demo, instrument: name });
    }
    return J({ error: "Not found" }, 404);
  } catch (e) {
    if (e.code === "AUTH") {
      await st.del("s:" + sid);
      return J({ ...NEED, error: e.message }, 401);
    }
    if (e.message === "UNSUPPORTED") return J({ unsupported: true, broker: s.broker });
    return J({ error: e.message }, 502);
  }
}
async function tickOne(st, s) {
  const now = Date.now();
  let all = await st.list("g:" + s.acct + ":");
  for (const name of NAMES) {
    try {
      const { raw, a } = await liveData(s, name, 0);
      for (const g of all.filter((x) => x.date === today() && x.inst === name && x.status === "OPEN")) {
        const n = evalSignal(g, raw.c5, now);
        if (n.status !== "OPEN" || n.t1hit !== g.t1hit) {
          await st.put("g:" + s.acct + ":" + g.id, n);
          Object.assign(g, n);
        }
      }
      if ((a.state === "LONG" || a.state === "SHORT") && marketOpen(now) && gate(all.filter((x) => x.date === today())).ok) {
        const p = a.plan, id = today() + "_" + name + "_" + p.side + "_" + p.signalCandle.slice(11, 16).replace(":", "");
        if (!all.some((x) => x.id === id)) {
          const sig = { id, date: today(), inst: name, side: p.side, candle: p.signalCandle, entry: p.trigger, sl: p.sl, t1: p.t1, t2: p.t2, risk: p.risk, confluence: a.confluence[p.side.toLowerCase()], reasons: a.reasons, status: "OPEN", r: null, rule: "v0.3" };
          await st.put("g:" + s.acct + ":" + id, sig);
          all.push(sig);
        }
      }
    } catch (e) {
      console.error(s.acct.slice(0, 6), name, e.message);
      if (e.code === "AUTH") {
        await st.del("s:" + s.sid);
        return;
      }
    }
  }
}
async function tickAll(env) {
  const now = Date.now(), t = istNow(now);
  if (t.dow < 1 || t.dow > 5 || t.hm < "09:15" || t.hm > "15:35") return;
  const st = store(env), seen = /* @__PURE__ */ new Set(), uniq = [];
  for (const s of await st.list("s:")) {
    if (s.broker === "demo") continue;
    if (now - s.at > 30 * 36e5) {
      await st.del("s:" + s.sid);
      continue;
    }
    if (!seen.has(s.acct)) {
      seen.add(s.acct);
      uniq.push(s);
    }
  }
  const list = uniq.slice(0, 40);
  for (let i = 0; i < list.length; i += 5) await Promise.all(list.slice(i, i + 5).map((s) => tickOne(st, s).catch((e) => console.error(e.message))));
}
async function recordAll(env, now = Date.now(), only = null) {
  ENV = env;
  if (!marketOpen(now)) return;
  const st = store(env), seen = /* @__PURE__ */ new Set(), list = [];
  for (const s of await st.list("s:")) {
    if (s.broker === "demo" || !s.rec || seen.has(s.acct) || only && s.sid !== only) continue;
    seen.add(s.acct);
    list.push(s);
  }
  for (let i = 0; i < list.length; i += 5) await Promise.all(list.slice(i, i + 5).map(async (s) => {
    for (const n of NAMES) {
      try {
        await record(st, s.acct, n, await quote(s, n), now);
      } catch (e) {
        if (e.code === "AUTH") {
          await st.del("s:" + s.sid);
          return;
        }
        console.error("rec", n, e.message);
      }
    }
  }));
}
var index_default = {
  async fetch(req, env) {
    ENV = env;
    const u = new URL(req.url);
    if (!u.pathname.startsWith("/api/")) return serve(u.pathname);
    try {
      return await api(req, env, u);
    } catch (e) {
      return J({ error: e.message }, 500);
    }
  },
  async scheduled(ev, env, ctx) {
    ENV = env;
    const m = new Date(ev.scheduledTime).getUTCMinutes();
    ctx.waitUntil((async () => {
      await recordAll(env, ev.scheduledTime);
      if (m % 5 === 0) await tickAll(env);
    })());
  }
};
export {
  Store,
  index_default as default,
  recordAll
};
