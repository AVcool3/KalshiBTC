/**
 * =============================================================================
 * Strategy: Drawdown Breaker 12%/20d + 5d clock — tried on 2026-12-19
 * =============================================================================
 * THE IDEA (a settings-robustness test of the lab's best-supported family):
 *   - The drawdown breaker (strategies/2026-11-22-drawdown-breaker.js) sells when
 *     the close is more than 15% below its 30-day peak, then sits out a fixed
 *     10-day clock that restarts while the trip condition holds. Its luck-check
 *     score is high, but a rule picked for scoring well can be a narrow peak on
 *     its settings (the original champion was).
 *   - This file is the same rule with other settings, declared before running:
 *       peak window 20 days, trip line 12% below the peak, clock 5 days.
 *     A quicker, tighter version: more exits, each one earlier and shorter.
 *   - If the family is real, neighbours should look broadly like the parent
 *     (similar protection, similar giving-up of rallies). If this one collapses,
 *     the parent's score owes something to its exact numbers.
 *
 * WHY IT MIGHT WORK: the mechanism (leave after a deep fall, wait a fixed time)
 *   does not depend on a particular number.
 * WHY IT MIGHT FAIL: a looser trip line exits later in a crash; a tighter one
 *   exits on ordinary shakeouts and misses rebounds.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-19-drawdown-breaker-12-20.js
 *   - PEAK_DAYS / EXIT_DROP / COOLDOWN_DAYS
 * =============================================================================
 */

const PEAK_DAYS = 20;      // the peak is the highest close in this many days
const EXIT_DROP = 0.12;    // trip when the close is more than 12% below the peak
const COOLDOWN_DAYS = 5;  // fixed sit-out; restarts while the trip condition holds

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

module.exports = {
  name: "Drawdown Breaker 12%/20d + 5d clock",
  description:
    "The drawdown breaker with tighter, faster settings: sell when the close is more than 12% below its 20-day peak, sit out a 5-day clock, then buy back",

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

    // ---- Clear: be invested (the default state) ----------------------------------
    if (position === "cash") return "buy";
    return "hold";
  },
};
