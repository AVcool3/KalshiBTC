/**
 * =============================================================================
 * Strategy: Heikin-Ashi Trend (two same-colour smoothed candles in a row)
 *                                                        — tried on 2026-12-10
 * =============================================================================
 * THE IDEA (smooth the candles first, then read the colour):
 *   - Heikin-Ashi ("average bar" in Japanese) candles are ordinary candles that
 *     have been averaged to hide noise:
 *         HA close = (open + high + low + close) / 4
 *         HA open  = (previous HA open + previous HA close) / 2
 *     Because each HA candle leans on the one before it, colours flip less often
 *     than real candles: a run of green HA candles is a smooth uptrend, a run of
 *     red ones a smooth downtrend.
 *   - Rules (declared before running, nothing tuned):
 *       BUY  after TWO consecutive green HA candles (HA close > HA open)
 *       SELL after TWO consecutive red HA candles
 *       otherwise hold what we hold
 *     Requiring two in a row is the usual way chartists filter a one-candle
 *     flicker.
 *   - The lab has a raw candle pattern test (Hammer Reversal) and a streak test
 *     of real days (Red/Green Streak), but not trend-reading on smoothed candles.
 *
 * WHY IT MIGHT WORK: the smoothing keeps you in a trend through shallow
 *   pullbacks that a raw-candle rule would sell.
 * WHY IT MIGHT FAIL: the same smoothing makes it late: by the time two red HA
 *   candles appear, a sharp crash is well under way, and the colour flips back
 *   slowly in a V-shaped rebound.
 *
 * HOW TO CHANGE THINGS: tweak the constant below and re-run:
 *   node backtest/run.js strategies/2026-12-10-heikin-ashi.js
 *   - CONFIRM_DAYS: how many same-colour HA candles in a row are required
 * =============================================================================
 */

const CONFIRM_DAYS = 2;

/** Heikin-Ashi colour ("green" or "red") of every day up to and including `index`. */
function haColours(candles, index) {
  const colours = [];
  let haOpen = (candles[0].open + candles[0].close) / 2; // seed
  let haClose = (candles[0].open + candles[0].high + candles[0].low + candles[0].close) / 4;
  colours.push(haClose >= haOpen ? "green" : "red");
  for (let i = 1; i <= index; i++) {
    haOpen = (haOpen + haClose) / 2; // uses the PREVIOUS HA candle
    haClose = (candles[i].open + candles[i].high + candles[i].low + candles[i].close) / 4;
    colours.push(haClose >= haOpen ? "green" : "red");
  }
  return colours;
}

module.exports = {
  name: "Heikin-Ashi Trend 2-in-a-row",
  description:
    "Trend on smoothed 'average bar' candles: buy after two consecutive green Heikin-Ashi candles, sell after two consecutive red ones",

  decide({ candles, index, position }) {
    if (index < CONFIRM_DAYS) return "hold";

    const colours = haColours(candles, index);
    const recent = colours.slice(-CONFIRM_DAYS);

    if (position === "cash" && recent.every((c) => c === "green")) return "buy";
    if (position === "btc" && recent.every((c) => c === "red")) return "sell";
    return "hold";
  },
};
