/**
 * =============================================================================
 * Strategy: Hull MA Slope 30d/3d (a low-lag average that turns up or down)
 *                                                        — tried on 2026-12-07
 * =============================================================================
 * THE IDEA (cut the lag, which is the cost of every average rule in this lab):
 *   - Every average-based rule here (SMA cross, 200-day line, golden cross, MA
 *     ribbon, KAMA...) shares one weakness: averages lag, so entries and exits
 *     come late. Alan Hull's Moving Average (HMA) is a known attempt to cut
 *     that lag without becoming jumpy. For a length n:
 *         raw  = 2 * WMA(n/2) - WMA(n)       (extrapolates past the lag)
 *         HMA  = WMA(raw, sqrt(n))           (smooths the extrapolation)
 *     where WMA is a weighted average giving the newest day the biggest weight.
 *   - We use n = 30 (so n/2 = 15 and sqrt(n) rounds to 5), the lab's usual
 *     "about a month". Rather than price versus the line, we trade the line's
 *     DIRECTION, which is what the Hull is designed for:
 *       BUY  when today's HMA is above the HMA 3 days ago (turning/rising)
 *       SELL when today's HMA is below the HMA 3 days ago (turning/falling)
 *   - Nothing tuned; every number is a textbook default declared before running.
 *
 * WHY IT MIGHT WORK: the HMA turns within days of a price reversal, so exits
 *   should come earlier than 30- or 50-day simple averages, with fewer false
 *   alarms than a raw momentum rule.
 * WHY IT MIGHT FAIL: with no band between buy and sell, any wobble in the line
 *   flips the position: this is likely to trade a lot, and each round trip costs
 *   1.2% in fees. Fast averages also get whipsawed by the clustered crash days.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-07-hull-slope.js
 *   - HULL_DAYS: the Hull length n (half-length and sqrt length are derived)
 *   - SLOPE_DAYS: how many days back the line is compared with itself
 * =============================================================================
 */

const HULL_DAYS = 30;                                   // Hull length n
const HALF_DAYS = Math.round(HULL_DAYS / 2);            // n/2
const ROOT_DAYS = Math.round(Math.sqrt(HULL_DAYS));     // sqrt(n)
const SLOPE_DAYS = 3;                                   // compare the line with itself this many days back

/** Weighted moving average of `values` (oldest first): weights 1..len, newest weighted most. */
function wma(values) {
  let num = 0, den = 0;
  for (let i = 0; i < values.length; i++) {
    num += values[i] * (i + 1);
    den += i + 1;
  }
  return num / den;
}

/** WMA of the closes over `days` days ending at day `end` (inclusive). */
function wmaClose(candles, end, days) {
  const vals = [];
  for (let i = end - days + 1; i <= end; i++) vals.push(candles[i].close);
  return wma(vals);
}

/** Hull MA at day `end`: WMA over ROOT_DAYS of the "raw" series 2*WMA(n/2) - WMA(n). */
function hullAt(candles, end) {
  const raw = [];
  for (let i = end - ROOT_DAYS + 1; i <= end; i++) {
    raw.push(2 * wmaClose(candles, i, HALF_DAYS) - wmaClose(candles, i, HULL_DAYS));
  }
  return wma(raw);
}

module.exports = {
  name: "Hull MA Slope 30d/3d",
  description:
    "Trade the direction of Hull's low-lag moving average (length 30): buy when it is above its value 3 days ago, sell when below",

  decide({ candles, index, position }) {
    // Longest look-back: the Hull needs HULL_DAYS + ROOT_DAYS - 1 closes, plus SLOPE_DAYS more.
    if (index < HULL_DAYS + ROOT_DAYS + SLOPE_DAYS) return "hold";

    const now = hullAt(candles, index);
    const before = hullAt(candles, index - SLOPE_DAYS);

    if (position === "cash" && now > before) return "buy";
    if (position === "btc" && now < before) return "sell";
    return "hold";
  },
};
