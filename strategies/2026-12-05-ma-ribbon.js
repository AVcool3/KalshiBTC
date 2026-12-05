/**
 * =============================================================================
 * Strategy: MA Ribbon Stack 10/20/50 (buy a full bullish stack, leave when broken)
 *                                                        — tried on 2026-12-05
 * =============================================================================
 * THE IDEA (a trend must show up on three speeds at once):
 *   - The lab's average rules compare PRICE to one line (200-day line, 50-day
 *     lines) or two lines to each other (SMA 10/30 cross, golden cross 50/200).
 *     Chartists also read a "ribbon" of several averages: in a healthy uptrend
 *     they fan out in order, fastest on top: 10-day > 20-day > 50-day. In a
 *     downtrend the order flips; in chop the lines tangle and the order breaks.
 *   - So "all three lines stacked in order" is a stricter test of a clean trend
 *     than one crossover, and "the stack has collapsed" is a stricter test of a
 *     real breakdown than one price dip.
 *   - Rules (declared before running, nothing tuned):
 *       BUY  when SMA10 > SMA20 > SMA50 (a fully bullish stack)
 *       SELL when SMA10 < SMA50 (the fastest line has fallen below the slowest:
 *            the ribbon has collapsed, not merely tangled)
 *       otherwise hold what we hold. The gap between "buy" (full stack) and
 *       "sell" (fast under slow) is a built-in dead band that limits whipsaw.
 *
 * WHY IT MIGHT WORK: it enters only after three speeds agree and does not exit
 *   on a single shallow pullback, so it might trade less than a plain crossover.
 * WHY IT MIGHT FAIL: it is the slowest kind of signal: entries come late (after
 *   a rally is well under way) and exits come late (after a 50-day line has
 *   been crossed by the 10-day), so a sharp crash gets mostly absorbed. Every
 *   moving-average rule in this lab has trailed holding in the strong eras.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-05-ma-ribbon.js
 *   - FAST_DAYS / MID_DAYS / SLOW_DAYS: the three averages (keep FAST < MID < SLOW)
 * =============================================================================
 */

const FAST_DAYS = 10;
const MID_DAYS = 20;
const SLOW_DAYS = 50;

/** Simple average of the last `days` closes ending at `index` (today included). */
function sma(candles, index, days) {
  let sum = 0;
  for (let i = index - days + 1; i <= index; i++) sum += candles[i].close;
  return sum / days;
}

module.exports = {
  name: "MA Ribbon Stack 10/20/50",
  description:
    "Buy when the 10-, 20- and 50-day averages are stacked in bullish order (10 > 20 > 50); sell when the 10-day falls below the 50-day; hold in between",

  decide({ candles, index, position }) {
    // Need the slowest average (50 closes) before the ribbon exists.
    if (index + 1 < SLOW_DAYS) return "hold";

    const fast = sma(candles, index, FAST_DAYS);
    const mid = sma(candles, index, MID_DAYS);
    const slow = sma(candles, index, SLOW_DAYS);

    if (position === "cash" && fast > mid && mid > slow) return "buy";
    if (position === "btc" && fast < slow) return "sell";
    return "hold";
  },
};
