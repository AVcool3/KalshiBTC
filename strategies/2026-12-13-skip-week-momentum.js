/**
 * =============================================================================
 * Strategy: Skip-Week Momentum 60/7 (the "12-1 momentum" idea at crypto speed)
 *                                                        — tried on 2026-12-13
 * =============================================================================
 * THE IDEA (measure momentum while ignoring the most recent week):
 *   - Academic stock research finds that the best momentum signal is the return
 *     over the past 12 months SKIPPING the latest month: the most recent weeks
 *     tend to partly reverse (short-term bounce-back), which muddies the signal.
 *     Practitioners call it "12-1 momentum".
 *   - The lab's momentum rules (Absolute Momentum 90d, Momentum Acceleration, the
 *     drift rules) all include today's price. Here the signal deliberately
 *     leaves out the last WEEK. Crypto moves faster than stocks, so we scale the
 *     idea down: 60 days of history, skipping the most recent 7.
 *         signal = close 7 days ago / close 60 days ago - 1
 *   - Rules (declared before running, nothing tuned):
 *       BUY  when the signal is above +2%  (a clear positive trend in the window)
 *       SELL when the signal is below -2%  (a clear negative trend)
 *       in between = hold what we hold (a 2% dead band to avoid flipping)
 *
 * WHY IT MIGHT WORK: ignoring the latest week should keep it from reacting to a
 *   single sharp bounce or dip, so it might hold trends through noisy weeks.
 * WHY IT MIGHT FAIL: it is BLIND to the last 7 days, which is exactly when a
 *   crash happens: it can ride a collapse for a week before it even notices.
 *   Crypto's biggest losses come in a few clustered days.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-13-skip-week-momentum.js
 *   - LOOKBACK_DAYS: how far back the window starts (60)
 *   - SKIP_DAYS: how many recent days are ignored (7)
 *   - BAND: the dead band around zero
 * =============================================================================
 */

const LOOKBACK_DAYS = 60;
const SKIP_DAYS = 7;
const BAND = 0.02;

module.exports = {
  name: "Skip-Week Momentum 60/7",
  description:
    "Momentum that ignores the latest week: buy when the return from 60 days ago to 7 days ago is above +2%, sell when below -2%, hold in between",

  decide({ candles, index, position }) {
    if (index < LOOKBACK_DAYS) return "hold";

    const signal = candles[index - SKIP_DAYS].close / candles[index - LOOKBACK_DAYS].close - 1;

    if (position === "cash" && signal > BAND) return "buy";
    if (position === "btc" && signal < -BAND) return "sell";
    return "hold";
  },
};
