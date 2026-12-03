/**
 * =============================================================================
 * Strategy: Participation Trend (50d line + rising volume 20d vs 60d)
 *                                                        — tried on 2026-12-03
 * =============================================================================
 * THE IDEA (only trust a trend that more people are joining):
 *   - The lab's trend rules (SMA crossover, 200-day line, golden cross...) look
 *     only at PRICE. Its volume rules (Volume Surge, OBV, Chaikin, volume-
 *     confirmed breakout) judge single days or running totals. None of them
 *     uses the oldest volume idea in the book: a rise on GROWING participation
 *     is healthier than one on shrinking participation.
 *   - Participation here = average daily volume over the last 20 days versus the
 *     last 60 days. If the 20-day average is higher, trading activity is
 *     expanding; if lower, interest is fading.
 *   - Rules (declared before running, nothing tuned):
 *       BUY  when the close is above its 50-day average AND the 20-day average
 *            volume is above the 60-day average volume
 *       SELL when the close falls below its 50-day average (volume is NOT
 *            needed to leave: a falling price is reason enough)
 *       otherwise hold what we hold
 *   - So volume only acts as an ENTRY filter: it decides whether we are willing
 *     to buy a price uptrend, never whether we stay in one.
 *
 * WHY IT MIGHT WORK: it avoids buying "thin" rallies that bounce on fading
 *   interest, and it enters trends that come with growing activity.
 * WHY IT MIGHT FAIL: crypto volume spikes in crashes, so "rising volume" is
 *   also a sign of panic; the entry filter can delay re-entry through the early
 *   recovery, and the 50-day line exits late on sudden crashes (the lab's
 *   repeated finding that average-based exits give back a big part of a fall).
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-03-participation-trend.js
 *   - PRICE_DAYS: the price average that defines the trend
 *   - SHORT_VOL_DAYS / LONG_VOL_DAYS: the two volume averages being compared
 * =============================================================================
 */

const PRICE_DAYS = 50;      // price average that defines the trend
const SHORT_VOL_DAYS = 20;  // recent participation
const LONG_VOL_DAYS = 60;   // longer-run participation to compare against

/** Average of `field` over the `days` days ending at `index` (today included). */
function average(candles, index, days, field) {
  let sum = 0;
  for (let i = index - days + 1; i <= index; i++) sum += candles[i][field];
  return sum / days;
}

module.exports = {
  name: "Participation Trend 50d + vol 20/60",
  description:
    "Buy a price uptrend (close above 50-day average) only when 20-day average volume exceeds 60-day average volume; sell when the close drops below the 50-day average",

  decide({ candles, index, position }) {
    // Need the longest look-back (60 days of volume) before deciding anything.
    if (index + 1 < LONG_VOL_DAYS) return "hold";

    const close = candles[index].close;
    const priceAvg = average(candles, index, PRICE_DAYS, "close");

    if (position === "btc" && close < priceAvg) return "sell";

    if (position === "cash" && close > priceAvg) {
      const volRising =
        average(candles, index, SHORT_VOL_DAYS, "volume") > average(candles, index, LONG_VOL_DAYS, "volume");
      if (volRising) return "buy";
    }
    return "hold";
  },
};
