/**
 * =============================================================================
 * Strategy: Force Index 13d (price change x volume, smoothed)
 *                                                        — tried on 2026-12-14
 * =============================================================================
 * THE IDEA (how much weight is behind each day's move?):
 *   - Alexander Elder's Force Index measures the "force" of each day by
 *     multiplying the price change by the volume traded:
 *         force = (today's close - yesterday's close) x today's volume
 *     A big rise on big volume is a big positive force; a small drift on thin
 *     volume is near zero. Because single days are noisy, Elder smooths it with
 *     a 13-day exponential moving average (EMA):
 *         FI13 = EMA13 of daily force
 *     FI13 above zero means the volume-weighted push over the last couple of
 *     weeks has been upward; below zero, downward.
 *   - Unlike OBV (which adds up only the SIGN of each day's move) and Chaikin
 *     (which looks at where the close sat inside the day's range), Force Index
 *     scales each day by how FAR it moved as well as how heavy the volume was.
 *   - Rules (declared before running, nothing tuned; 13 is Elder's setting):
 *       BUY  when FI13 turns positive (> 0)
 *       SELL when FI13 turns negative (< 0)
 *
 * WHY IT MIGHT WORK: large, heavily traded moves are the ones that stick;
 *   crash days (huge negative force) should flip the sign quickly.
 * WHY IT MIGHT FAIL: one or two giant days dominate the 13-day average, so the
 *   sign can be decided by a single event; with no dead band around zero, a
 *   drifting market makes it flip often and pay 0.6% per side in fees.
 *
 * HOW TO CHANGE THINGS: tweak the constant below and re-run:
 *   node backtest/run.js strategies/2026-12-14-force-index.js
 *   - FORCE_DAYS: the EMA length (13 is Elder's default)
 * =============================================================================
 */

const FORCE_DAYS = 13;
const K = 2 / (FORCE_DAYS + 1); // EMA smoothing weight

/** EMA of the daily force, replayed from day 1 up to `index`. */
function forceIndexAt(candles, index) {
  let ema = (candles[1].close - candles[0].close) * candles[1].volume; // seed
  for (let i = 2; i <= index; i++) {
    const force = (candles[i].close - candles[i - 1].close) * candles[i].volume;
    ema = ema + K * (force - ema);
  }
  return ema;
}

module.exports = {
  name: "Force Index 13d",
  description:
    "Elder's Force Index: 13-day EMA of (price change x volume); buy when it turns positive, sell when it turns negative",

  decide({ candles, index, position }) {
    // Let the EMA settle for a couple of lengths before trusting its sign.
    if (index < 2 * FORCE_DAYS) return "hold";

    const fi = forceIndexAt(candles, index);
    if (position === "cash" && fi > 0) return "buy";
    if (position === "btc" && fi < 0) return "sell";
    return "hold";
  },
};
