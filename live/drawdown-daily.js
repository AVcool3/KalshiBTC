/**
 * =============================================================================
 * Drawdown Breaker family - daily PAPER trader
 * =============================================================================
 * Paper-trades three members of the "drawdown breaker" family side by side, each
 * with its own fake $10,000, at real daily closing prices. No keys, no real
 * orders, zero risk. (The lab's backtests call this family the best-supported
 * one - suggestive, not proven - so this is the test that matters: how do the
 * rules do on days they were never tuned on?)
 *
 *   dd15  Drawdown Breaker 15%/30d + 10d clock   (strategies/2026-11-22-...)
 *   dd10  Tight Drawdown Breaker 10%/30d         (strategies/2026-11-23-...)
 *   vote  Drawdown Alarm Vote 2-of-3             (strategies/2026-11-28-...)
 *
 * HOW IT WORKS (so you can change it):
 *   1. Download ~150 recent completed daily candles from Coinbase (public).
 *   2. Replay each strategy over that window with the SAME decide() function the
 *      backtests use. That gives the strategy's own posture (invested or cash)
 *      on every day, with its cooldown clock handled by the strategy itself.
 *      Nothing about the paper account is needed for this, so no strategy
 *      state has to be stored between runs.
 *   3. For every completed day AFTER the last one we already paper-traded,
 *      move the paper account to that day's posture at that day's close
 *      (0.6% fee per trade, same as the backtests). Missed days are caught up
 *      in order, so skipping a day (a rest day, an outage) loses nothing.
 *   4. Save live/drawdown-state.json and append one line per variant per day to
 *      live/drawdown-journal.jsonl.
 *
 * The first run starts every variant in cash with $10,000 and enters at that
 * day's close if the strategy is invested that day.
 *
 * HOW TO CHANGE THINGS:
 *   - VARIANTS: add/remove strategies (any file in strategies/ works)
 *   - FEE_RATE / START_CASH: the paper account's rules
 *   - HISTORY_DAYS: how many days are replayed (must exceed the longest
 *     look-back of any strategy; 150 covers the 60-day volatility estimate)
 * =============================================================================
 */

const fs = require("fs");
const path = require("path");

const VARIANTS = [
  { id: "dd15", name: "Drawdown Breaker 15%/30d", file: "2026-11-22-drawdown-breaker.js" },
  { id: "dd10", name: "Tight Drawdown Breaker 10%/30d", file: "2026-11-23-tight-drawdown-breaker.js" },
  { id: "vote", name: "Drawdown Alarm Vote 2-of-3", file: "2026-11-28-drawdown-alarm-vote.js" },
];
const FEE_RATE = 0.006;
const START_CASH = 10000;
const HISTORY_DAYS = 150;

const STATE_FILE = path.join(__dirname, "drawdown-state.json");
const JOURNAL_FILE = path.join(__dirname, "drawdown-journal.jsonl");

// ---- data: recent completed daily candles from Coinbase (public) ------------
async function fetchCandles() {
  const end = new Date();
  const start = new Date(end.getTime() - (HISTORY_DAYS + 5) * 86400 * 1000);
  const url =
    "https://api.exchange.coinbase.com/products/BTC-USD/candles" +
    `?granularity=86400&start=${start.toISOString()}&end=${end.toISOString()}`;
  const res = await fetch(url, { headers: { "User-Agent": "KalshiBTC-live" } });
  if (!res.ok) throw new Error(`Coinbase API HTTP ${res.status}`);
  const rows = await res.json();
  const today = new Date().toISOString().slice(0, 10);
  return rows
    .map(([time, low, high, open, close, volume]) => ({
      date: new Date(time * 1000).toISOString().slice(0, 10), time, open, high, low, close, volume,
    }))
    .sort((a, b) => a.time - b.time)
    .filter((c) => c.date !== today); // today's candle is still partial
}

// ---- replay a strategy to get its posture after every day -------------------
function postures(candles, strategyFile) {
  const strat = require(path.join(__dirname, "..", "strategies", strategyFile));
  let position = "cash"; // the strategy's own shadow position (not the paper account)
  const out = [];
  for (let i = 0; i < candles.length; i++) {
    const action = strat.decide({ candles, index: i, position });
    if (action === "buy" && position === "cash") position = "btc";
    else if (action === "sell" && position === "btc") position = "cash";
    out.push(position);
  }
  return out;
}

// ---- peak drop, for the journal (context only; the strategies decide) -------
function dropFromPeak(candles, i) {
  let peak = -Infinity;
  for (let k = Math.max(0, i - 29); k <= i; k++) peak = Math.max(peak, candles[k].close);
  return +(((candles[i].close - peak) / peak) * 100).toFixed(2);
}

async function main() {
  const candles = await fetchCandles();
  const lastIdx = candles.length - 1;
  const lastDate = candles[lastIdx].date;

  const state = fs.existsSync(STATE_FILE)
    ? JSON.parse(fs.readFileSync(STATE_FILE, "utf8"))
    : { mode: "paper", startDate: lastDate, variants: {} };

  // Hard safety stop, same as the champion's runner: paper only.
  if (state.mode !== "paper") {
    console.error(`mode is "${state.mode}" but live execution is not wired - refusing to run.`);
    process.exit(1);
  }

  const lines = [];
  for (const v of VARIANTS) {
    const acct = (state.variants[v.id] ||= { position: "cash", cash: START_CASH, btc: 0, lastDate: null });
    const shadow = postures(candles, v.file);

    // Days still to process: every completed day after the last one done.
    // On the very first run only the latest day is processed (that is day 0).
    const first = acct.lastDate === null
      ? lastIdx
      : candles.findIndex((c) => c.date > acct.lastDate);
    if (first < 0) continue; // already up to date

    for (let i = first; i <= lastIdx; i++) {
      const close = candles[i].close;
      let action = "hold";
      if (shadow[i] === "btc" && acct.position === "cash") {
        acct.btc = (acct.cash * (1 - FEE_RATE)) / close; acct.cash = 0; acct.position = "btc"; action = "buy";
      } else if (shadow[i] === "cash" && acct.position === "btc") {
        acct.cash = acct.btc * close * (1 - FEE_RATE); acct.btc = 0; acct.position = "cash"; action = "sell";
      }
      acct.lastDate = candles[i].date;
      const equity = acct.cash + acct.btc * close;
      lines.push(JSON.stringify({
        date: candles[i].date, variant: v.id, close, action, position: acct.position,
        dropFrom30dPeakPct: dropFromPeak(candles, i), paperEquity: +equity.toFixed(2),
      }));
      console.log(`${candles[i].date}  ${v.id.padEnd(4)}  ${action.toUpperCase().padEnd(4)}  ${acct.position.padEnd(4)}  equity $${equity.toFixed(2)}`);
    }
  }

  if (lines.length === 0) { console.log(`up to date through ${lastDate} - nothing to do`); return; }
  fs.appendFileSync(JOURNAL_FILE, lines.join("\n") + "\n");
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + "\n");
}

main().catch((err) => { console.error("drawdown paper run failed:", err); process.exit(1); });
