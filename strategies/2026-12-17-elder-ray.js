/**
 * =============================================================================
 * Strategy: Elder Ray 13d (bull and bear power around an EMA)
 *                                                        — tried on 2026-12-17
 * =============================================================================
 * THE IDEA (use the day's high and low to measure who is winning each day):
 *   - Alexander Elder's Elder Ray indicator starts from a 13-day exponential
 *     moving average (EMA) of the close, the "consensus of value". Then it asks
 *     how far each day's extremes pushed away from that consensus:
 *         Bull Power = today's HIGH - EMA13   (how high did the bulls reach?)
 *         Bear Power = today's LOW  - EMA13   (how low did the bears reach?)
 *     In an uptrend Bear Power is usually negative (dips below the EMA) but each
 *     dip is shallower than the last: buyers step in earlier. In a downtrend Bull
 *     Power is usually positive (rallies above the EMA) but each rally is weaker.
 *   - The lab's pullback buyers (Dip in Uptrend, Rubber Band) used closes and
 *     RSI; none read the intraday highs and lows against a trend line.
 *   - Rules (Elder's textbook entries, declared before running, nothing tuned):
 *       BUY  when the EMA is rising AND Bear Power is negative AND rising
 *            (a dip inside an uptrend that is getting shallower)
 *       SELL when the EMA is falling AND Bull Power is positive AND falling
 *            (a rally inside a downtrend that is getting weaker)
 *       otherwise hold what we hold
 *
 * WHY IT MIGHT WORK: it buys pullbacks only inside a rising trend and sells
 *   rallies only inside a falling one, so it is selective about entries.
 * WHY IT MIGHT FAIL: the exit needs a rally ABOVE a falling EMA, and in a real
 *   crash price may never rally above it, so the rule can stay invested through
 *   a long slide (the rule's most visible weakness). Entries are also rare.
 *
 * HOW TO CHANGE THINGS: tweak the constant below and re-run:
 *   node backtest/run.js strategies/2026-12-17-elder-ray.js
 *   - EMA_DAYS: the EMA length (13 is Elder's setting)
 * =============================================================================
 */

const EMA_DAYS = 13;
const K = 2 / (EMA_DAYS + 1);

/** EMA13 of the close, replayed from day 0 to `index`; returns [ema yesterday, ema today]. */
function emaPair(candles, index) {
  let ema = candles[0].close, prev = ema;
  for (let i = 1; i <= index; i++) {
    prev = ema;
    ema = ema + K * (candles[i].close - ema);
  }
  return [prev, ema];
}

module.exports = {
  name: "Elder Ray 13d",
  description:
    "Elder's bull/bear power around a 13-day EMA: buy a shallowing dip (EMA rising, Bear Power negative and rising), sell a weakening rally (EMA falling, Bull Power positive and falling)",

  decide({ candles, index, position }) {
    // The EMA needs a couple of lengths to settle, and we compare with yesterday.
    if (index < 2 * EMA_DAYS) return "hold";

    const [emaPrev, emaNow] = emaPair(candles, index);
    // Yesterday's EMA is the one *as of yesterday*, so yesterday's powers use emaPrev.
    const bearNow = candles[index].low - emaNow;
    const bearPrev = candles[index - 1].low - emaPrev;
    const bullNow = candles[index].high - emaNow;
    const bullPrev = candles[index - 1].high - emaPrev;

    const buySignal = emaNow > emaPrev && bearNow < 0 && bearNow > bearPrev;
    const sellSignal = emaNow < emaPrev && bullNow > 0 && bullNow < bullPrev;

    if (position === "cash" && buySignal) return "buy";
    if (position === "btc" && sellSignal) return "sell";
    return "hold";
  },
};
