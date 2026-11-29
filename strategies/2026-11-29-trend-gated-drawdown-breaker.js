/**
 * =============================================================================
 * Strategy: Trend-Gated Drawdown Breaker (15%/30d, 10d clock, close > 20d avg)
 *                                                        — tried on 2026-11-29
 * =============================================================================
 * THE IDEA (fix the drawdown-breaker family's main failure mode):
 *   - The best-supported rule family in the lab is the drawdown breaker: be
 *     invested; when the close is more than 15% below its 30-day peak, sell
 *     and sit out a fixed 10-day clock; then buy back unconditionally. Across
 *     27 coins never used to pick it, it kept ~83% of buy & hold's log growth
 *     in rising eras and took ~10% of the loss in falling ones (95th
 *     percentile of random breakers).
 *   - Its weak spot is visible in the way it works: the clock expires on a
 *     calendar, not on the market. In a slow grinding bear the 10 days run out
 *     while price is still sliding, the rule buys back in, and the next leg down
 *     takes another bite.
 *   - Fix, one condition only: after the clock has run out, buy back only if
 *     the close is ABOVE its own 20-day average (price has stopped falling
 *     for the moment). Otherwise stay in cash and check again the next day.
 *     Everything else is identical to the parent: the same 15% trip line,
 *     30-day peak, and a 10-day clock that restarts while the trip condition
 *     holds.
 *   - Nothing tuned: 20 days is two parent clocks (a month of trading days is
 *     the lab's usual short average); everything else is copied. Declared
 *     before running; the commit scores it against the parent on BTC, nine
 *     coins and the 27 pooled fresh coins.
 *
 * WHY IT MIGHT WORK: it keeps the parent's fast, event-driven exit and only
 *   delays re-entry in the situation the clock handles worst (falling price).
 * WHY IT MIGHT FAIL: in V-shaped crashes the 20-day average lags far behind,
 *   so the gate can hold us out through most of the rebound; the cost shows
 *   up as lower up-capture. An earlier rule that re-entered on a price level
 *   (the Fast Trailing Stop) did not do better than the clock.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-11-29-trend-gated-drawdown-breaker.js
 *   - EXIT_DROP / PEAK_DAYS / COOLDOWN_DAYS: the parent's trip line and clock
 *   - GATE_DAYS: the average the close must be above to re-enter
 * =============================================================================
 */

const PEAK_DAYS = 30;      // the peak is the highest close in this many days
const EXIT_DROP = 0.15;    // trip when the close is more than 15% below the peak
const COOLDOWN_DAYS = 10;  // fixed sit-out; restarts while the trip condition holds
const GATE_DAYS = 20;      // after the clock, re-enter only above this many days' average

// Module-level state (fine for this engine: one sequential pass).
let cooldownLeft = 0;
let lastIndexSeen = -1;

/** Highest close over the PEAK_DAYS days ending at `index` (today included). */
function recentPeak(candles, index) {
  let peak = -Infinity;
  for (let i = Math.max(0, index - PEAK_DAYS + 1); i <= index; i++) {
    peak = Math.max(peak, candles[i].close);
  }
  return peak;
}

/** Average close of the GATE_DAYS days ending at `index`. */
function gateAverage(candles, index) {
  let sum = 0;
  for (let i = index - GATE_DAYS + 1; i <= index; i++) sum += candles[i].close;
  return sum / GATE_DAYS;
}

module.exports = {
  name: "Trend-Gated Drawdown Breaker 15%/30d",
  description:
    "The 15%/30-day drawdown breaker with a gate on re-entry: after the 10-day clock, buy back only while the close is above its 20-day average, else stay in cash",

  decide({ candles, index, position }) {
    // Fresh pass detection (engine re-run on same module) -> reset state.
    if (index <= lastIndexSeen) cooldownLeft = 0;
    lastIndexSeen = index;

    const close = candles[index].close;
    const peak = recentPeak(candles, index);
    const drop = (peak - close) / peak;

    // ---- Tripped: too far below the recent peak ---------------------------------
    if (drop > EXIT_DROP) {
      cooldownLeft = COOLDOWN_DAYS;
      if (position === "btc") return "sell";
      return "hold"; // already in cash; the clock restarts
    }

    // ---- Cooling down -----------------------------------------------------------
    if (cooldownLeft > 0) {
      cooldownLeft--;
      return "hold";
    }

    // ---- Clock has run out: re-enter only if the trend has stopped falling -------
    if (position === "cash") {
      const gateOpen = index + 1 < GATE_DAYS || close > gateAverage(candles, index);
      if (gateOpen) return "buy";
    }
    return "hold";
  },
};
