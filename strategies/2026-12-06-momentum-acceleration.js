/**
 * =============================================================================
 * Strategy: Momentum Acceleration 14d (buy a speeding-up rise, leave when 14d turns negative)
 *                                                        — tried on 2026-12-06
 * =============================================================================
 * THE IDEA (look at the second derivative: not just "up", but "speeding up"):
 *   - The lab's momentum rules ask whether price is above where it was N days
 *     ago (Absolute Momentum 90d, Drift t-stat...). That only says the trend
 *     is positive, not whether it is strengthening or fading.
 *   - Here we measure the 14-day return ("ROC14" = close / close 14 days ago
 *     minus 1) and compare it with the same 14-day return as of 7 days ago.
 *       acceleration = ROC14 today - ROC14 seven days ago
 *     A positive acceleration means the last two weeks were stronger than the
 *     two weeks that ended a week ago: the rise is gathering pace.
 *   - Rules (declared before running, nothing tuned):
 *       BUY  when ROC14 > 0 AND acceleration > 0   (rising, and rising faster)
 *       SELL when ROC14 < 0                        (the trend itself has turned)
 *       otherwise hold what we hold
 *   - Entries therefore need a strengthening move, but exits only need the
 *     simple 14-day trend to go negative: we don't sell just because a rally
 *     slows down, which would cost fees on every pause.
 *
 * WHY IT MIGHT WORK: strengthening moves tend to continue for a while, and the
 *   exit is quick (a 14-day window turns negative within a couple of weeks of a
 *   peak), faster than most average-based exits in the lab.
 * WHY IT MIGHT FAIL: acceleration is the noisiest quantity here (a difference of
 *   two noisy returns), so entries can be near local tops; and a 14-day return
 *   turns negative only after a real part of a fall has happened.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-06-momentum-acceleration.js
 *   - ROC_DAYS: window of the return being measured (14)
 *   - LAG_DAYS: how many days back the comparison return is taken (7)
 * =============================================================================
 */

const ROC_DAYS = 14;  // window of the return measured
const LAG_DAYS = 7;   // compare with the same return this many days earlier

/** Return over `ROC_DAYS` days ending at day `end` (needs end >= ROC_DAYS). */
function rocAt(candles, end) {
  return candles[end].close / candles[end - ROC_DAYS].close - 1;
}

module.exports = {
  name: "Momentum Acceleration 14d/7d",
  description:
    "Buy when the 14-day return is positive and higher than it was 7 days ago (a rise that is speeding up); sell when the 14-day return turns negative",

  decide({ candles, index, position }) {
    // Need ROC_DAYS closes behind the comparison day too.
    if (index < ROC_DAYS + LAG_DAYS) return "hold";

    const roc = rocAt(candles, index);
    const accel = roc - rocAt(candles, index - LAG_DAYS);

    if (position === "cash" && roc > 0 && accel > 0) return "buy";
    if (position === "btc" && roc < 0) return "sell";
    return "hold";
  },
};
