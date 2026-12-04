import { build, rawAt, BASE, PARAM } from '../src/demo.js';
import { analyze } from '../src/engine.js';
import fs from 'node:fs';
const day = new Date(Date.now() + 19800000).toISOString().slice(0, 10), want = { bull: s => s.state === 'LONG', bear: s => s.state === 'SHORT', range: s => s.state === 'NO_TRADE', wait: s => s.state === 'WAIT' && s.context === 'bullish' };
const times = []; for (let m = 630; m <= 840; m += 5) times.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
const found = {};
for (const scen of Object.keys(PARAM)) { found[scen] = {}; for (const name of ['NIFTY', 'BANKNIFTY', 'FINNIFTY']) {
  outer: for (let seed = 1 + (name === 'BANKNIFTY' ? 1000 : name === 'FINNIFTY' ? 2000 : 0); seed < 20000; seed++) { const all = build(name, scen, seed, day);
    for (const t of times) { const { now, raw } = rawAt(all, day, t); if (want[scen](analyze(raw, now))) { found[scen][name] = { seed, t }; break outer; } } }
  console.log(scen, name, JSON.stringify(found[scen][name] || 'NOT FOUND')); } }
fs.writeFileSync('/tmp/seeds.json', JSON.stringify(found));
