/**
 * =============================================================================
 * Strategy: Supertrend 10/3 (an ATR-band trend line that flips)
 *                                                        — tried on 2026-12-09
 * =============================================================================
 * THE IDEA (a trailing stop that is also the signal):
 *   - Supertrend is a popular chart indicator built from the Average True Range
 *     (ATR, the typical daily high-low swing). It draws one line that sits BELOW
 *     price in an uptrend and ABOVE price in a downtrend:
 *         upper band = (high + low) / 2 + 3 x ATR
 *         lower band = (high + low) / 2 - 3 x ATR
 *     In an uptrend the line is the lower band, and it can only RISE (it ratchets
 *     up under price, never down). In a downtrend it is the upper band and can
 *     only FALL. When the close crosses the line, the trend "flips" and the line
 *     jumps to the other side.
 *   - The lab has a Chandelier Exit (a one-way trailing stop that only exits)
 *     and Keltner/Donchian channels, but not a rule where the same ratcheting
 *     ATR line both exits AND re-enters when price crosses back over it.
 *   - Rules (declared before running, nothing tuned; 10 days and 3x are the
 *     textbook settings):
 *       trend UP   -> be invested
 *       trend DOWN -> be in cash
 *       the trend flips when the close crosses the ratcheting band
 *
 * WHY IT MIGHT WORK: the band is scaled to recent volatility, so in wild markets
 *   it gives price more room (fewer false exits) and in quiet markets it hugs
 *   price (tighter protection).
 * WHY IT MIGHT FAIL: it has no dead band beyond the ATR distance, so in choppy
 *   markets it flips back and forth (fees, 0.6% per side); and a 3x ATR stop is
 *   a wide stop, so a sharp crash gives back a good part before it triggers.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-09-supertrend.js
 *   - ATR_DAYS: how many days of true range are averaged (Wilder smoothing)
 *   - MULT: how many ATRs away the bands sit (bigger = wider stop, fewer flips)
 * =============================================================================
 */

const ATR_DAYS = 10;  // days of true range averaged
const MULT = 3;       // distance of the bands from the mid price, in ATRs

/**
 * Supertrend direction at `index`: +1 (uptrend) or -1 (downtrend), by replaying the
 * indicator from the start of the data using only candles up to `index`.
 */
function trendAt(candles, index) {
  // Wilder-smoothed ATR seeded with the plain average of the first ATR_DAYS true ranges.
  const tr = (i) =>
    Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close)
    );
  let atr = 0;
  for (let i = 1; i <= ATR_DAYS; i++) atr += tr(i);
  atr /= ATR_DAYS;

  let dir = 1;                       // start in an uptrend (the lab's default posture)
  let upper = Infinity, lower = -Infinity; // final (ratcheted) bands
  for (let i = ATR_DAYS; i <= index; i++) {
    if (i > ATR_DAYS) atr = (atr * (ATR_DAYS - 1) + tr(i)) / ATR_DAYS;
    const mid = (candles[i].high + candles[i].low) / 2;
    const basicUpper = mid + MULT * atr;
    const basicLower = mid - MULT * atr;
    const prevClose = candles[i - 1].close;
    // Ratchet: a band may only move toward price, unless price already broke through it.
    upper = basicUpper < upper || prevClose > upper ? basicUpper : upper;
    lower = basicLower > lower || prevClose < lower ? basicLower : lower;
    const close = candles[i].close;
    if (dir === 1 && close < lower) dir = -1;       // fell through the lower band: downtrend
    else if (dir === -1 && close > upper) dir = 1;  // rose through the upper band: uptrend
  }
  return dir;
}

module.exports = {
  name: "Supertrend 10/3",
  description:
    "ATR-band trend line: invested while the close stays above the ratcheting lower band (mid price - 3 x ATR over 10 days), in cash after it crosses below, back in when it crosses the upper band",

  decide({ candles, index, position }) {
    // Need ATR_DAYS true ranges (ATR_DAYS + 1 closes) before the indicator exists.
    if (index < ATR_DAYS) return position === "cash" ? "buy" : "hold";

    const dir = trendAt(candles, index);
    if (position === "cash" && dir === 1) return "buy";
    if (position === "btc" && dir === -1) return "sell";
    return "hold";
  },
};
