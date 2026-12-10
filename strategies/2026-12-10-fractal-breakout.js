/**
 * =============================================================================
 * Strategy: Fractal Breakout (swing highs and lows of Bill Williams)
 *                                                        — tried on 2026-12-10
 * =============================================================================
 * THE IDEA (trade the market's own swing structure, not a fixed look-back):
 *   - A "fractal high" is a day whose HIGH is higher than the highs of the two
 *     days before AND the two days after: a local peak. A "fractal low" is the
 *     mirror image. They mark real swing points in the chart.
 *   - Donchian rules in the lab break the highest/lowest of a FIXED window (20
 *     days, 55 days). A fractal level is different: it is the most recent
 *     swing point, however old, so the breakout level adapts to how the market
 *     has actually been moving.
 *   - NO LOOK-AHEAD: a fractal needs two days AFTER it to be confirmed, so on
 *     day t the latest usable fractal is the one centred on day t - 2 or
 *     earlier. We only ever read candles up to `index`.
 *   - Rules (declared before running, nothing tuned):
 *       BUY  when the close is above the most recent confirmed fractal HIGH
 *       SELL when the close is below the most recent confirmed fractal LOW
 *       otherwise hold what we hold
 *
 * WHY IT MIGHT WORK: breaking the last swing high is the textbook definition of
 *   an uptrend continuing, and the last swing low is a natural stop.
 * WHY IT MIGHT FAIL: swing lows can sit close to price, so exits come quickly
 *   (many whipsaws in a range); swing highs can be far above, so entries come
 *   late. A V-shaped crash and rebound is the worst case for it.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-10-fractal-breakout.js
 *   - WING: days on each side that must be lower/higher (2 is Williams' default)
 *   - SCAN_DAYS: how far back to look for the latest fractal
 * =============================================================================
 */

const WING = 2;         // days on each side of a swing point
const SCAN_DAYS = 90;   // how far back we search for the latest confirmed fractal

/** Most recent confirmed fractal level of `kind` ("high" or "low") as of `index`, or null. */
function lastFractal(candles, index, kind) {
  // A fractal centred on day j is confirmed once day j + WING has closed.
  for (let j = index - WING; j >= Math.max(WING, index - SCAN_DAYS); j--) {
    const v = kind === "high" ? candles[j].high : candles[j].low;
    let isFractal = true;
    for (let k = 1; k <= WING && isFractal; k++) {
      const a = kind === "high" ? candles[j - k].high : candles[j - k].low;
      const b = kind === "high" ? candles[j + k].high : candles[j + k].low;
      isFractal = kind === "high" ? v > a && v > b : v < a && v < b;
    }
    if (isFractal) return v;
  }
  return null;
}

module.exports = {
  name: "Fractal Breakout",
  description:
    "Swing-structure breakout: buy when the close is above the latest confirmed fractal high (a local peak), sell when it is below the latest fractal low",

  decide({ candles, index, position }) {
    if (index < 2 * WING + 1) return "hold";

    const close = candles[index].close;
    const high = lastFractal(candles, index, "high");
    const low = lastFractal(candles, index, "low");

    if (position === "cash" && high !== null && close > high) return "buy";
    if (position === "btc" && low !== null && close < low) return "sell";
    return "hold";
  },
};
