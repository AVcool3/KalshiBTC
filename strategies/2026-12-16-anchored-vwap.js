/**
 * =============================================================================
 * Strategy: Anchored VWAP from the 90-day low (2% band)
 *                                                        — tried on 2026-12-16
 * =============================================================================
 * THE IDEA (the average price paid by everyone who bought since the bottom):
 *   - A volume-weighted average price (VWAP) is the average price at which a
 *     coin changed hands, weighting each day by its volume. "Anchored" VWAP starts
 *     the count at a chosen day instead of a rolling window. We anchor at the
 *     LOWEST LOW of the last 90 days: the day the market last "reset".
 *         typical price = (high + low + close) / 3
 *         AVWAP = sum(typical price x volume) / sum(volume), from the anchor to today
 *     That number is the average cost of everyone who bought after the low. When
 *     price is above it, the average buyer since the bottom is in profit (and
 *     tends to hold); below it, the average buyer is under water (and sells into
 *     rallies).
 *   - The lab has a rolling 90-day VWAP line (Cost-Basis Line); this one differs
 *     because its window is not fixed: it restarts from each new swing low, so it
 *     "forgets" the old downtrend the moment a new low is made.
 *   - Rules (declared before running, nothing tuned):
 *       BUY  when the close is more than 2% above the anchored VWAP
 *       SELL when the close is more than 2% below it
 *       in between = hold what we hold (the 2% band limits flipping)
 *
 * WHY IT MIGHT WORK: in recoveries price tends to stay above the average cost of
 *   the buyers who stepped in at the low; breaking below it marks failure.
 * WHY IT MIGHT FAIL: when the anchor day is only a few days old, the AVWAP hugs
 *   price and the band is the only thing separating the two; and a new lower low
 *   moves the anchor, which can flip the signal abruptly.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-16-anchored-vwap.js
 *   - ANCHOR_DAYS: how far back we look for the anchor low
 *   - BAND: the distance from AVWAP needed to act
 * =============================================================================
 */

const ANCHOR_DAYS = 90;
const BAND = 0.02;

/** Anchored VWAP at `index`, anchored at the lowest low of the last ANCHOR_DAYS days. */
function anchoredVwap(candles, index) {
  let anchor = index, lo = Infinity;
  for (let i = index - ANCHOR_DAYS + 1; i <= index; i++) {
    if (candles[i].low <= lo) { lo = candles[i].low; anchor = i; } // ties go to the latest day
  }
  let pv = 0, vol = 0;
  for (let i = anchor; i <= index; i++) {
    const typical = (candles[i].high + candles[i].low + candles[i].close) / 3;
    pv += typical * candles[i].volume;
    vol += candles[i].volume;
  }
  return pv / vol;
}

module.exports = {
  name: "Anchored VWAP 90d low 2% band",
  description:
    "Volume-weighted average price since the lowest low of the last 90 days: buy when the close is 2% above it, sell when 2% below, hold in between",

  decide({ candles, index, position }) {
    if (index + 1 < ANCHOR_DAYS) return "hold";

    const close = candles[index].close;
    const avwap = anchoredVwap(candles, index);

    if (position === "cash" && close > avwap * (1 + BAND)) return "buy";
    if (position === "btc" && close < avwap * (1 - BAND)) return "sell";
    return "hold";
  },
};
