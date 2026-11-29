/**
 * Runs EVERY strategy file in strategies/ on the five fixed BTC eras and writes
 * one JSON table (used by backtest/build-workbooks.py for the Excel export).
 *
 *   node backtest/run-all-eras.js out.json
 *
 * Eras: 2015-07 to 2016-12, 2017 to 2019, 2020 to 2022, 2023 to 2024-11-16 (all in
 * backtest/data/eras/), plus the rolling 2-year window (backtest/data/btc-daily.json).
 * Same engine, fees and rules as run.js; nothing is written to RESULTS.md.
 */

const fs = require("fs");
const path = require("path");
const { runBacktest } = require("./engine");

const DATA = path.join(__dirname, "data");
const load = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));
const rolling = load("btc-daily.json");

const ERAS = [
  ["2015-07 to 2016-12", load("eras/btc-2015-2016.json")],
  ["2017 to 2019", load("eras/btc-2017-2019.json")],
  ["2020 to 2022", load("eras/btc-2020-2022.json")],
  ["2023 to 2024-11", load("eras/btc-2023-2024.json")],
  [`Rolling 2 years (to ${rolling[rolling.length - 1].date})`, rolling],
].map(([name, candles]) => ({ name, candles }));

const dir = path.join(__dirname, "..", "strategies");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".js")).sort();
const rows = [];
for (const f of files) {
  for (const era of ERAS) {
    // Fresh require each run: several strategies keep module-level state/caches.
    const p = path.join(dir, f);
    delete require.cache[require.resolve(p)];
    const strat = require(p);
    let r = null, err = null;
    try {
      r = runBacktest(era.candles, strat);
    } catch (e) {
      err = e.message;
    }
    rows.push({
      file: f,
      name: strat.name,
      era: era.name,
      days: era.candles.length,
      returnPct: r ? r.totalReturnPct : null,
      buyHoldPct: r ? r.buyHoldReturnPct : null,
      maxDdPct: r ? r.maxDrawdownPct : null,
      trades: r ? r.numTrades : null,
      winRatePct: r ? r.winRatePct : null,
      error: err,
    });
  }
}
fs.writeFileSync(process.argv[2], JSON.stringify(rows));
const bad = rows.filter((r) => r.error);
console.log(`strategies: ${files.length}, runs: ${rows.length}, errors: ${bad.length}`);
bad.forEach((b) => console.log("  ERROR", b.file, b.era, b.error));
