/**
 * =============================================================================
 * Strategy: Range Midpoint 50d (above or below the middle of the 50-day range)
 *                                                        — tried on 2026-12-11
 * =============================================================================
 * THE IDEA (a trend line made from the range itself, not from an average):
 *   - Moving averages smooth every close. A channel MIDPOINT does something
 *     different: it only cares about the two extremes. Over the last 50 days:
 *         midpoint = (highest high + lowest low) / 2
 *     When price is above the midpoint it is in the upper half of its recent
 *     range (strength); below it, the lower half (weakness). The midpoint also
 *     jumps whenever a new extreme is made, so it reacts to breakouts faster than
 *     an average of 50 closes does.
 *   - The lab has Donchian breakouts (act only when price makes a NEW extreme)
 *     and several average-based lines, but has not used the range's middle as a
 *     single dividing line. It is the centre line of the Donchian channel and
 *     the "base line" of the Ichimoku system's cousin.
 *   - Rules (declared before running, nothing tuned; 50 days is the lab's usual
 *     intermediate trend length):
 *       BUY  when the close is above the 50-day range midpoint by more than 2%
 *       SELL when the close is below the midpoint by more than 2%
 *       in between = hold (the 2% band avoids flipping on every touch of the line)
 *
 * WHY IT MIGHT WORK: the midpoint adapts quickly to range expansions and the 2%
 *   band cuts down on whipsaw.
 * WHY IT MIGHT FAIL: in a one-way slide the midpoint falls with price, so the
 *   exit comes late; and in a range it is crossed back and forth.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-11-range-midpoint.js
 *   - RANGE_DAYS: the window; BAND: the distance from the midpoint to act
 * =============================================================================
 */

const RANGE_DAYS = 50;
const BAND = 0.02;

/** Midpoint of the highest high and lowest low of the RANGE_DAYS days ending at `index`. */
function midpoint(candles, index) {
  let hi = -Infinity, lo = Infinity;
  for (let i = index - RANGE_DAYS + 1; i <= index; i++) {
    hi = Math.max(hi, candles[i].high);
    lo = Math.min(lo, candles[i].low);
  }
  return (hi + lo) / 2;
}

module.exports = {
  name: "Range Midpoint 50d 2% band",
  description:
    "Buy when the close is more than 2% above the midpoint of the 50-day high-low range, sell when more than 2% below, hold in between",

  decide({ candles, index, position }) {
    if (index + 1 < RANGE_DAYS) return "hold";

    const close = candles[index].close;
    const mid = midpoint(candles, index);

    if (position === "cash" && close > mid * (1 + BAND)) return "buy";
    if (position === "btc" && close < mid * (1 - BAND)) return "sell";
    return "hold";
  },
};
