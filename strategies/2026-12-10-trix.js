/**
 * =============================================================================
 * Strategy: TRIX 15d (the slope of a triple-smoothed average, zero line)
 *                                                        — tried on 2026-12-10
 * =============================================================================
 * THE IDEA (smooth so hard that only the real trend is left):
 *   - TRIX takes an exponential moving average (EMA) of the close, then an EMA
 *     OF THAT EMA, then an EMA of THAT, each over 15 days, and reports the
 *     one-day percentage change of the triple-smoothed line:
 *         TRIX = 100 x (EMA3 today / EMA3 yesterday - 1)
 *     Triple smoothing removes cycles shorter than about 15 days, so TRIX above
 *     zero means the filtered trend is rising and below zero means falling.
 *   - The lab's averages are all single or simple (SMA, KAMA, Hull). None used
 *     repeated smoothing, which gives a very smooth line at the price of lag.
 *   - Rules (declared before running, nothing tuned; 15 is the textbook length):
 *       BUY  when TRIX turns positive (> 0)
 *       SELL when TRIX turns negative (< 0)
 *
 * WHY IT MIGHT WORK: very few whipsaws, since short wiggles are smoothed away.
 * WHY IT MIGHT FAIL: heavy smoothing means heavy lag, so it likely sells well
 *   after a crash has begun and buys well after a rebound has begun, which is
 *   the cost every smoothing rule in the lab has paid.
 *
 * HOW TO CHANGE THINGS: tweak the constant below and re-run:
 *   node backtest/run.js strategies/2026-12-10-trix.js
 *   - TRIX_DAYS: the EMA length used three times
 * =============================================================================
 */

const TRIX_DAYS = 15;
const K = 2 / (TRIX_DAYS + 1); // EMA smoothing weight

/** TRIX (in %) at `index`, computed by replaying the three EMAs from day 0. */
function trixAt(candles, index) {
  let e1 = candles[0].close, e2 = e1, e3 = e1;
  let prevE3 = e3;
  for (let i = 1; i <= index; i++) {
    prevE3 = e3;
    e1 = e1 + K * (candles[i].close - e1);
    e2 = e2 + K * (e1 - e2);
    e3 = e3 + K * (e2 - e3);
  }
  return 100 * (e3 / prevE3 - 1);
}

module.exports = {
  name: "TRIX 15d",
  description:
    "Slope of a triple-smoothed 15-day EMA: buy when the one-day change of the triple EMA turns positive, sell when it turns negative",

  decide({ candles, index, position }) {
    // The triple EMA needs time to settle before its slope means anything.
    if (index < 3 * TRIX_DAYS) return "hold";

    const trix = trixAt(candles, index);
    if (position === "cash" && trix > 0) return "buy";
    if (position === "btc" && trix < 0) return "sell";
    return "hold";
  },
};
