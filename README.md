# TRADERSURVIVALAI v0.4 (Cloudflare Worker)

## GitHub par SIRF ye 5 files upload karo (repo ke top par, koi folder nahi):
worker.js, wrangler.jsonc, package.json, package-lock.json, .gitignore
(`source-code/` folder sirf future changes ke liye hai. Upload karna zaroori nahi.)

## Cloudflare
Project `tradersurvivalai-v3` (wrangler.jsonc ka naam bhi wahi hai). Upload ke baad Cloudflare apne aap build/deploy karta hai.
Storage aur 5-minute schedule wrangler.jsonc se apne aap bante hain. URL: https://tradersurvivalai-v3.<your-subdomain>.workers.dev

## Brokers
FREE API: Fyers, Upstox, Angel One. PAID DATA: Zerodha Kite, Dhan. COMING SOON: ICICI Direct Breeze, Shoonya, Alice Blue ANT, 5paisa Xstream.
Fyers / Upstox / Kite app console mein Redirect URL: https://<your-site>/broker/callback/

## Tested vs untested
Tested locally: saare routes, storage, cron handler, 4 demo scenarios, saare 13 pages, broker picker, 5 broker adapters (stubbed responses).
NOT tested live: asli Angel/Upstox/Fyers/Kite/Dhan responses, Yahoo/NSE feeds. Pehle din ke errors page par saaf dikhte hain.
