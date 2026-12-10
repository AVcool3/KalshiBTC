# KalshiBTC — Daily Strategy Lab 

Automated systems that live in this repo:

1. **Daily Strategy Lab** — every day, Claude invents a new BTC trading
   strategy (or several on busy days), backtests it against ~2 years of real
   daily price data, and adds the strategy + its results to this repo
2. **Hourly price log** — records the BTC price every hour
3. **Paper traders** — pretend-money daily traders in `live/`, run by
   `.github/workflows/breaker-daily.yml`; they never place real orders:
   the original circuit-breaker rule (`live/breaker-daily.js`) and the
   drawdown-breaker family (`live/drawdown-daily.js`: 15%, 10% and a 2-of-3
   vote, each with its own fake $10,000, journaled in `live/drawdown-journal.jsonl`)
4. **Dashboard and Excel exports** — see "Dashboard and exports" below

## Daily Strategy Lab

```
Daily schedule (Claude session, 13:00 UTC)
        │
        ▼
Reads RESULTS.md to see what's been tried already
        │
        ▼
strategies/YYYY-MM-DD-<name>.js    ← writes ONE new strategy (commented!)
        │
        ▼
node backtest/run.js strategies/<file>
        │
        ▼
RESULTS.md gets a new scoreboard row  →  saved to the repo
```

| File | What it does |
| --- | --- |
| `backtest/fetch-data.js` | Downloads ~2 years of daily BTC-USD candles from Coinbase (public API, cached in `backtest/data/`). |
| `backtest/engine.js` | The simulator: $10,000 start, all-in/all-out trades at daily close, 0.6% fee per trade. Reports return, win rate, max drawdown, and the buy-and-hold benchmark. |
| `backtest/run.js` | The command you run: `node backtest/run.js strategies/<file>`. Prints a report and appends a row to `RESULTS.md`. |
| `strategies/` | One file per strategy, date-prefixed. Each is heavily commented — read them to learn the idea behind each one. |
| `RESULTS.md` | The scoreboard: every strategy ever tried, with its numbers, in one table. |

Try any strategy yourself (needs Node 18+, no npm installs):

```bash
node backtest/run.js strategies/2026-09-17-sma-crossover.js
```

## Dashboard and exports

| File | What it does |
| --- | --- |
| `dashboard.html` | A single-file React dashboard (React 18 + Babel from a CDN, no build step): risk/return scatter, a five-era grid, a "luck check" against random-alarm controls, edge-over-hold bars, and a sortable table of every strategy. Open it in a browser or publish it as an artifact. The comments in the file explain each component. |
| `backtest/build-dashboard.js` | Regenerates the `DATA` block inside `dashboard.html` from `RESULTS.md`, re-runs every strategy on five fixed BTC eras, and runs the luck check: `node backtest/build-dashboard.js` |
| `dashboard-notes.json` | The hand-written family and one-line note shown for each strategy. Add a line here for every new strategy (the builder stops and tells you if one is missing). |
| `backtest/run-capture.js` | The luck check itself: scores rules by how much of buy & hold's rises they keep versus how much of its falls they take, and ranks them against random-alarm controls. |
| `exports/*.xlsx` | Excel workbooks (price history, strategy results on five eras, paper-trader journal), built by `python3 backtest/build-workbooks.py` (needs `openpyxl`). |

Reading the results honestly: the original champion (Circuit Breaker Hold) did
not hold up against luck on coins it was never tuned on. The best-supported
family so far is the drawdown breaker (sell when price falls far enough below
its 30-day peak, wait out a fixed clock). Even that is suggestive, not proven,
and no rule here is trading advice.

A caution on the scoreboard itself: with around 90 rules tried, several will
land above the 95th percentile of the luck check by chance alone, and the
rules that did best were mostly chosen *because* they did well on this data.
The paper traders in `live/` are the honest test, since they trade days the
rules were never tuned on.

## Hourly price log

```
GitHub schedule (every hour, UTC)
        │
        ▼
.github/workflows/price-log.yml      ← the workflow (when + how to save)
        │
        ▼
scripts/log-price.js                ← the script (what actually changes)
        │
        ▼
data/btc-price-log.json            ← the file that gets updated
        │
        ▼
saved back to the repo by the workflow
```

| File | What it does |
| --- | --- |
| `.github/workflows/price-log.yml` | Scheduled workflow. Controls **when** it runs and saves the result. |
| `scripts/log-price.js` | Node.js script. Controls **what** gets changed each run (currently: log the BTC price). |
| `data/btc-price-log.json` | The growing price history: `[{ "timestamp": "...", "priceUsd": 12345.67 }, ...]` |

## Common changes you might want to make

- **Run more/less often** — edit the `cron` line in
  `.github/workflows/price-log.yml`. The comments in that file include
  ready-to-paste examples (every 30 min, every 6 hours, daily).
- **Log different data** — edit `fetchBtcPrice()` or the `entry` object in
  `scripts/log-price.js`. For example, you could add Kalshi market data or
  other coins as extra fields.
- **Change the commit message** — edit the `git commit -m "..."` line at the
  bottom of the workflow file.
- **Trigger a run manually** — go to the repo's **Actions** tab on GitHub,
  pick "Log BTC Price", and click **Run workflow**.

## Testing the script locally

The script is plain Node.js (v18+ for the built-in `fetch`), so you can run
it on your machine without GitHub:

```bash
node scripts/log-price.js
```

It will create/update `data/btc-price-log.json`. Nothing gets committed when
you run it locally — the commit/push step only happens inside the GitHub
Action.

## Using the data in a React app

Since the log is plain JSON in the repo, a React frontend can fetch it
straight from GitHub's raw URL and, for example, chart the price history:

```jsx
// Example: load the price history inside a React component
useEffect(() => {
  fetch(
    "https://raw.githubusercontent.com/AVcool3/KalshiBTC/main/data/btc-price-log.json"
  )
    .then((res) => res.json())
    .then((entries) => setPrices(entries)); // entries = [{ timestamp, priceUsd }, ...]
}, []);
```

## Notes / gotchas

- Scheduled workflows run in **UTC** and can be delayed a few minutes during
  GitHub's busy periods — that's normal.
- GitHub automatically **disables schedules after ~60 days of no repo
  activity**; since this workflow commits on every run, it keeps itself alive.
- The commit message includes `[skip ci]` so a price-log run doesn't trigger
  other CI workflows in a loop.
- The log is capped at the most recent **8760 entries** (~1 year at hourly
  runs). Change `MAX_ENTRIES` in `scripts/log-price.js` to adjust.
