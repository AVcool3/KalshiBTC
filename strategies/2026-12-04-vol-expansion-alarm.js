/**
 * =============================================================================
 * Strategy: Vol Expansion Alarm 14d (leave when volatility jumps 25% in 14 days)
 *                                                        — tried on 2026-12-04
 * =============================================================================
 * THE IDEA (an alarm built from the TREND of volatility, not its level or the
 * size of a price drop):
 *   - The lab's volatility rules so far use LEVELS: "Quiet Market Hold" asked
 *     whether volatility is under 4%; the Vol-Scaled Breakers scale a price-drop
 *     trip line by volatility. None asks the simpler question: is the market
 *     getting wilder right now?
 *   - Volatility = standard deviation of the last 14 daily percentage changes.
 *     Compare today's number with the same measure 14 days ago:
 *       ratio = vol now / vol 14 days ago
 *     A ratio well above 1 means the market just woke up (crashes and blow-off
 *     tops both start that way); a ratio at or below 1 means the storm is not
 *     growing.
 *   - Rules (declared before running, nothing tuned):
 *       default posture = INVESTED (the lab's repeated lesson: be in by default)
 *       SELL when the ratio is above 1.25 (volatility up 25% in two weeks)
 *       BUY  when the ratio is back at or below 1.0 (no longer expanding)
 *       in between = hold what we hold
 *   - No price level or price drop is looked at; direction does not matter, only
 *     that the market is getting wilder.
 *
 * WHY IT MIGHT WORK: big down moves usually come with a jump in volatility, so
 *   the alarm may step aside before the worst of a slide without needing a
 *   large price drop first.
 * WHY IT MIGHT FAIL: volatility also jumps in strong rallies (the alarm sells
 *   them too), and by the time a 14-day measure has risen 25% the first crash
 *   days are already behind us. The ratio compares two noisy numbers, so it can
 *   flicker and cost fees.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-04-vol-expansion-alarm.js
 *   - VOL_DAYS: window for each volatility reading (and the gap between them)
 *   - SELL_RATIO / BUY_RATIO: the two thresholds (keep SELL_RATIO > BUY_RATIO)
 * =============================================================================
 */

const VOL_DAYS = 14;       // window for each volatility reading, also how far back we compare
const SELL_RATIO = 1.25;   // sell when volatility is more than this multiple of 14 days ago
const BUY_RATIO = 1.0;     // buy back when the multiple falls to this or below

/** Standard deviation of the VOL_DAYS daily percentage changes ending at `end` (inclusive). */
function volAt(candles, end) {
  const rets = [];
  for (let i = end - VOL_DAYS + 1; i <= end; i++) {
    rets.push(candles[i].close / candles[i - 1].close - 1);
  }
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, r) => a + (r - mean) ** 2, 0) / rets.length;
  return Math.sqrt(variance);
}

module.exports = {
  name: "Vol Expansion Alarm 14d 1.25x",
  description:
    "Invested by default; sell when 14-day volatility is more than 1.25x what it was 14 days earlier, buy back when it is no longer above that earlier level",

  decide({ candles, index, position }) {
    // Need two readings of VOL_DAYS changes each, 14 days apart.
    if (index < 2 * VOL_DAYS) {
      // Before there is enough history, just be invested (the default posture).
      return position === "cash" ? "buy" : "hold";
    }

    const earlier = volAt(candles, index - VOL_DAYS);
    if (earlier === 0) return "hold"; // flat prices: ratio undefined
    const ratio = volAt(candles, index) / earlier;

    if (position === "btc" && ratio > SELL_RATIO) return "sell";
    if (position === "cash" && ratio <= BUY_RATIO) return "buy";
    return "hold";
  },
};
