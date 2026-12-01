/**
 * =============================================================================
 * Strategy: KAMA Trend 10/2/30 (adaptive moving average, 2% band)
 *                                                        — tried on 2026-12-01
 * =============================================================================
 * THE IDEA (a moving average that changes its own speed):
 *   - Ordinary moving averages have one fixed speed: fast ones whipsaw in
 *     choppy markets, slow ones are late in real trends. Perry Kaufman's
 *     Adaptive Moving Average (KAMA) fixes the speed on the fly using the
 *     "efficiency ratio" (ER) of the last 10 days:
 *         ER = |close now - close 10 days ago| / sum of the 10 daily |changes|
 *     ER near 1 = price moved in a straight line (a trend), ER near 0 = it
 *     wandered and came back (chop).
 *   - The average then uses a smoothing weight that slides between "fast" (as
 *     a 2-day average) when ER is high and "slow" (a 30-day average) when ER
 *     is low:
 *         sc   = (ER * (fastWeight - slowWeight) + slowWeight) ^ 2
 *         KAMA = KAMA + sc * (close - KAMA)
 *   - Trading rule (declared before running, nothing tuned):
 *       BUY  when the close is more than 2% ABOVE the KAMA
 *       SELL when the close is more than 2% BELOW the KAMA
 *       in between = hold (the 2% band stops a flat average being crossed
 *       back and forth, which would cost 0.6% in fees on each side)
 *   - The lab has tried fixed-speed averages (SMA crossover, 200-day line,
 *     golden cross) and used the efficiency ratio only as an on/off GATE on
 *     momentum; this is the first rule where the average itself adapts.
 *
 * WHY IT MIGHT WORK: in a clean trend the KAMA hugs price (quick, small exits)
 *   and in chop it goes nearly flat, so it should whipsaw less than an SMA of
 *   the same average speed.
 * WHY IT MIGHT FAIL: crash days come out of nowhere; one big drop makes ER
 *   jump to 1 and the KAMA then races DOWN with price, but the 2% band means
 *   the exit still comes after a real part of the fall. And like every
 *   average rule here it has to overcome the lab's repeated finding that
 *   trend filters trail simply holding in the rising eras.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-01-kama-trend.js
 *   - ER_DAYS: look-back for the efficiency ratio
 *   - FAST_DAYS / SLOW_DAYS: the two extreme averaging speeds
 *   - BAND: how far (as a fraction) price must be from the KAMA to trade
 * =============================================================================
 */

const ER_DAYS = 10;    // days used to judge how "trendy" the market is
const FAST_DAYS = 2;   // averaging speed when the market is perfectly trending
const SLOW_DAYS = 30;  // averaging speed when the market is pure chop
const BAND = 0.02;     // trade only when the close is this far from the KAMA

const FAST_W = 2 / (FAST_DAYS + 1);
const SLOW_W = 2 / (SLOW_DAYS + 1);

// Module-level state (fine for this engine: one sequential pass).
let kama = null;
let lastIndexSeen = -1;

/** Efficiency ratio over the ER_DAYS days ending at `index` (today included). */
function efficiencyRatio(candles, index) {
  const net = Math.abs(candles[index].close - candles[index - ER_DAYS].close);
  let path = 0;
  for (let i = index - ER_DAYS + 1; i <= index; i++) {
    path += Math.abs(candles[i].close - candles[i - 1].close);
  }
  return path === 0 ? 0 : net / path;
}

module.exports = {
  name: "KAMA Trend 10/2/30 2% band",
  description:
    "Kaufman adaptive moving average: it speeds up in clean trends and slows in chop; buy when the close is 2% above it, sell when 2% below, hold in between",

  decide({ candles, index, position }) {
    // Fresh pass detection (engine re-run on same module) -> reset the average.
    if (index <= lastIndexSeen) kama = null;
    lastIndexSeen = index;

    // Not enough history for an efficiency ratio yet.
    if (index < ER_DAYS) return "hold";

    const close = candles[index].close;

    // Seed the average with the first close we can measure, then update daily.
    if (kama === null) {
      kama = close;
    } else {
      const er = efficiencyRatio(candles, index);
      const sc = Math.pow(er * (FAST_W - SLOW_W) + SLOW_W, 2); // today's smoothing weight
      kama = kama + sc * (close - kama);
    }

    if (position === "cash" && close > kama * (1 + BAND)) return "buy";
    if (position === "btc" && close < kama * (1 - BAND)) return "sell";
    return "hold";
  },
};
