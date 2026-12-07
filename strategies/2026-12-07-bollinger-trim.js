/**
 * =============================================================================
 * Strategy: Bollinger Trim 20d/2sd (invested; step aside when stretched, back at the mean)
 *                                                        — tried on 2026-12-07
 * =============================================================================
 * THE IDEA (sell STRETCHED prices, not falling ones):
 *   - Almost every exit in the lab reacts to a fall: a -5% day, a drawdown from
 *     the peak, a price under an average. The one rule that sold STRENGTH (the
 *     Euphoria Breaker: sell after a +5% day) was tested on single-day jumps.
 *     This one measures how far price is stretched above its own recent range
 *     using Bollinger Bands: the 20-day average +/- 2 standard deviations.
 *   - About 95% of days fall inside the bands, so a close ABOVE the upper band
 *     is an unusual stretch. The classic "mean reversion" reading is that such
 *     a stretch tends to be followed by a pullback toward the average.
 *   - Rules (declared before running, nothing tuned):
 *       default posture = INVESTED (the lab's repeated lesson)
 *       SELL when the close is above the upper band (average + 2 std devs)
 *       BUY  back when the close is at or below the 20-day average (the stretch
 *            has been fully unwound)
 *       otherwise hold what we hold
 *
 * WHY IT MIGHT WORK: it trims the euphoric spikes that tend to precede sharp
 *   pullbacks, and re-enters once price has come back to normal.
 * WHY IT MIGHT FAIL: in strong trends price rides the upper band for weeks, so
 *   the rule sells early and sits in cash while price keeps rising (the exact
 *   failure of the Euphoria Breaker), then buys back higher. It also does
 *   nothing against a crash that starts from an ordinary level.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-07-bollinger-trim.js
 *   - BAND_DAYS: the window for the average and standard deviation
 *   - BAND_SD: how many standard deviations above the average counts as stretched
 * =============================================================================
 */

const BAND_DAYS = 20;  // window for the average and standard deviation
const BAND_SD = 2;     // standard deviations above the average = "stretched"

/** Average and population standard deviation of the last BAND_DAYS closes ending at `index`. */
function bands(candles, index) {
  let sum = 0;
  for (let i = index - BAND_DAYS + 1; i <= index; i++) sum += candles[i].close;
  const mean = sum / BAND_DAYS;
  let sq = 0;
  for (let i = index - BAND_DAYS + 1; i <= index; i++) sq += (candles[i].close - mean) ** 2;
  return { mean, sd: Math.sqrt(sq / BAND_DAYS) };
}

module.exports = {
  name: "Bollinger Trim 20d/2sd",
  description:
    "Invested by default; sell when the close is above the upper Bollinger band (20-day average + 2 standard deviations), buy back when it returns to the 20-day average",

  decide({ candles, index, position }) {
    // Before the bands exist, just be invested (the default posture).
    if (index + 1 < BAND_DAYS) return position === "cash" ? "buy" : "hold";

    const close = candles[index].close;
    const { mean, sd } = bands(candles, index);

    if (position === "btc" && close > mean + BAND_SD * sd) return "sell";
    if (position === "cash" && close <= mean) return "buy";
    return "hold";
  },
};
