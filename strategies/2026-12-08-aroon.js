/**
 * =============================================================================
 * Strategy: Aroon 25d (how RECENT was the high versus the low?)
 *                                                        — tried on 2026-12-08
 * =============================================================================
 * THE IDEA (trend measured by time since extremes, not by price distance):
 *   - Tushar Chande's Aroon indicator asks two questions over the last 25 days:
 *       "How many days ago was the highest high?"  -> Aroon Up
 *       "How many days ago was the lowest low?"    -> Aroon Down
 *     scaled to 0-100: Aroon Up = 100 * (25 - days since the 25-day high) / 25.
 *     A value near 100 means the extreme happened today or very recently; near
 *     0 means it was a full 25 days ago.
 *   - In a healthy uptrend the HIGH keeps being renewed (Aroon Up near 100) and
 *     the low is stale (Aroon Down low). In a downtrend it is the other way
 *     round. The indicator therefore reads trend through TIMING, not through the
 *     size of any move, so it is not directly affected by one huge day.
 *   - The lab has not tried it: Donchian breakouts react to a NEW high, and the
 *     "higher lows" rule looks at a rising floor, but nothing weighs how long
 *     ago the extremes were set.
 *   - Rules (declared before running, nothing tuned; 70 / 30 are Chande's
 *     textbook levels):
 *       BUY  when Aroon Up >= 70 AND Aroon Down <= 30 (recent highs, stale lows)
 *       SELL when Aroon Down >= 70 (the lows are being renewed: a downtrend)
 *       otherwise hold what we hold
 *
 * WHY IT MIGHT WORK: it needs both a fresh high and an old low to enter, which
 *   filters out choppy ranges, and it leaves as soon as new lows start piling up.
 * WHY IT MIGHT FAIL: after a V-shaped crash the 25-day low is brand new for
 *   weeks, so the rule stays out through the rebound; and entries only come
 *   once a high is already a few days old, so they are late.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-08-aroon.js
 *   - AROON_DAYS: the look-back window (25 is Chande's default)
 *   - STRONG / WEAK: the 70 and 30 thresholds
 * =============================================================================
 */

const AROON_DAYS = 25;  // look-back window
const STRONG = 70;      // "recent" extreme: at or above this
const WEAK = 30;        // "stale" extreme: at or below this

/**
 * Aroon Up and Down at `index`, over the AROON_DAYS + 1 days ending today
 * (today included, so "0 days ago" means today). Ties go to the most recent day.
 */
function aroon(candles, index) {
  let daysSinceHigh = 0, daysSinceLow = 0;
  let hi = -Infinity, lo = Infinity;
  for (let back = AROON_DAYS; back >= 0; back--) { // oldest to newest
    const c = candles[index - back];
    if (c.high >= hi) { hi = c.high; daysSinceHigh = back; }
    if (c.low <= lo) { lo = c.low; daysSinceLow = back; }
  }
  return {
    up: (100 * (AROON_DAYS - daysSinceHigh)) / AROON_DAYS,
    down: (100 * (AROON_DAYS - daysSinceLow)) / AROON_DAYS,
  };
}

module.exports = {
  name: "Aroon 25d 70/30",
  description:
    "Chande's Aroon: buy when the 25-day high is recent (Up >= 70) and the 25-day low is stale (Down <= 30); sell when the low is recent (Down >= 70)",

  decide({ candles, index, position }) {
    if (index < AROON_DAYS) return "hold";

    const { up, down } = aroon(candles, index);

    if (position === "cash" && up >= STRONG && down <= WEAK) return "buy";
    if (position === "btc" && down >= STRONG) return "sell";
    return "hold";
  },
};
