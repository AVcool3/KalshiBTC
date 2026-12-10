/**
 * =============================================================================
 * Strategy: Vortex Indicator 14d (which direction's movement is stronger?)
 *                                                        — tried on 2026-12-10
 * =============================================================================
 * THE IDEA (compare upward and downward "movement" using the day-to-day ranges):
 *   - The Vortex Indicator (Botes and Siepman, 2010) measures two things over the
 *     last 14 days:
 *       upward movement   VM+ = |today's high - yesterday's low|
 *       downward movement VM- = |today's low  - yesterday's high|
 *     (how far today's range reaches beyond yesterday's opposite extreme),
 *     each summed over 14 days and divided by the sum of the "true range" (the
 *     day's full swing including gaps) to give two lines:
 *         VI+ = sum(VM+) / sum(TR)      VI- = sum(VM-) / sum(TR)
 *   - When VI+ is above VI-, upward movement dominates: an uptrend. When VI- is
 *     above VI+, a downtrend. A crossing is the signal.
 *   - It is a different trend gauge from the lab's price-versus-average rules,
 *     because it uses the intraday HIGH/LOW reach of each day.
 *   - Rules (declared before running, nothing tuned; 14 is the textbook length):
 *       BUY  when VI+ > VI-
 *       SELL when VI+ < VI-
 *
 * WHY IT MIGHT WORK: a clean trend shows up as one side's reach consistently
 *   beating the other's, and the crossing is mechanical.
 * WHY IT MIGHT FAIL: the two lines are close together most of the time in a
 *   range, so there is no dead band: expect frequent crossings and fees.
 *
 * HOW TO CHANGE THINGS: tweak the constant below and re-run:
 *   node backtest/run.js strategies/2026-12-10-vortex.js
 *   - VI_DAYS: the sum window (14 is the textbook setting)
 * =============================================================================
 */

const VI_DAYS = 14;

/** Returns { plus, minus }: VI+ and VI- over the VI_DAYS days ending at `index`. */
function vortex(candles, index) {
  let vmPlus = 0, vmMinus = 0, tr = 0;
  for (let i = index - VI_DAYS + 1; i <= index; i++) {
    const c = candles[i], p = candles[i - 1];
    vmPlus += Math.abs(c.high - p.low);
    vmMinus += Math.abs(c.low - p.high);
    tr += Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
  }
  return { plus: vmPlus / tr, minus: vmMinus / tr };
}

module.exports = {
  name: "Vortex 14d",
  description:
    "Vortex Indicator: buy when upward movement (VI+) exceeds downward movement (VI-) over 14 days, sell when it falls below",

  decide({ candles, index, position }) {
    if (index < VI_DAYS) return "hold";

    const { plus, minus } = vortex(candles, index);
    if (position === "cash" && plus > minus) return "buy";
    if (position === "btc" && plus < minus) return "sell";
    return "hold";
  },
};
