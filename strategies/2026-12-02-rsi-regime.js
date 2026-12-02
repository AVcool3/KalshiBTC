/**
 * =============================================================================
 * Strategy: RSI Regime 14d (hold while RSI >= 55, leave at RSI <= 45)
 *                                                        — tried on 2026-12-02
 * =============================================================================
 * THE IDEA (use RSI the way trend traders do, not the way dip buyers do):
 *   - The lab's only RSI rule so far (RSI Mean Reversion 30/55) treats RSI as
 *     a PANIC meter: buy when RSI < 30, sell the bounce. That lost to holding.
 *   - There is an opposite school: RSI is a REGIME gauge. In a real uptrend RSI
 *     lives in the 40-80 zone and rarely drops below 40; in a downtrend it
 *     lives in 20-60 and rarely rises above 60. So "RSI above its middle"
 *     simply means "gains have outweighed losses lately".
 *   - Rules (declared before running, nothing tuned):
 *       RSI = Wilder's 14-day RSI (the textbook version, smoothed from the
 *             start of the data, using only closes up to today)
 *       BUY  when RSI >= 55   (gains clearly dominate)
 *       SELL when RSI <= 45   (losses clearly dominate)
 *       in between = hold what we hold (a 10-point dead band to limit trades,
 *                    each round trip costs 1.2% in fees)
 *   - Unlike "Up-Day Share" (which counts days) RSI weighs the SIZE of the up
 *     moves against the down moves, so big crash days push it down hard.
 *
 * WHY IT MIGHT WORK: RSI reacts to large down days within a few days, so exits
 *   could come sooner than a 30- or 50-day average; the dead band keeps trades
 *   modest.
 * WHY IT MIGHT FAIL: after a crash RSI is slow to recover, so the rule can sit
 *   in cash through the rebound; and a 14-day window is short enough that
 *   ordinary corrections trip it. Trend rules have mostly trailed holding in
 *   rising eras throughout this lab.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-02-rsi-regime.js
 *   - RSI_DAYS: Wilder smoothing length (14 is the textbook setting)
 *   - BUY_LEVEL / SELL_LEVEL: the two thresholds (keep BUY > SELL)
 * =============================================================================
 */

const RSI_DAYS = 14;      // Wilder's classic length
const BUY_LEVEL = 55;     // go (or stay) invested at or above this RSI
const SELL_LEVEL = 45;    // go to cash at or below this RSI

/** Wilder's RSI at `index`, using only closes from day 0 through `index`. */
function rsiAt(candles, index) {
  // Seed with the plain average gain/loss of the first RSI_DAYS changes.
  let gain = 0, loss = 0;
  for (let i = 1; i <= RSI_DAYS; i++) {
    const change = candles[i].close - candles[i - 1].close;
    if (change > 0) gain += change; else loss -= change;
  }
  gain /= RSI_DAYS;
  loss /= RSI_DAYS;
  // Then Wilder smoothing: each new day is 1/RSI_DAYS of the weight.
  for (let i = RSI_DAYS + 1; i <= index; i++) {
    const change = candles[i].close - candles[i - 1].close;
    gain = (gain * (RSI_DAYS - 1) + Math.max(change, 0)) / RSI_DAYS;
    loss = (loss * (RSI_DAYS - 1) + Math.max(-change, 0)) / RSI_DAYS;
  }
  if (loss === 0) return 100;
  return 100 - 100 / (1 + gain / loss);
}

module.exports = {
  name: "RSI Regime 14d 55/45",
  description:
    "RSI as a trend gauge instead of a dip meter: hold while Wilder's 14-day RSI is at least 55, go to cash at 45 or below, hold in between",

  decide({ candles, index, position }) {
    // Need RSI_DAYS changes (RSI_DAYS + 1 closes) before RSI exists.
    if (index < RSI_DAYS) return "hold";

    const rsi = rsiAt(candles, index);

    if (position === "cash" && rsi >= BUY_LEVEL) return "buy";
    if (position === "btc" && rsi <= SELL_LEVEL) return "sell";
    return "hold";
  },
};
