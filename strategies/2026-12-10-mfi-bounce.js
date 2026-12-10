/**
 * =============================================================================
 * Strategy: Money Flow Index Bounce 14d (buy MFI <= 20, sell MFI >= 55)
 *                                                        — tried on 2026-12-10
 * =============================================================================
 * THE IDEA (RSI with volume in it):
 *   - The Money Flow Index (MFI) is an RSI built from MONEY flow instead of price
 *     change. For each day:
 *         typical price = (high + low + close) / 3
 *         money flow    = typical price x volume
 *     A day's flow is "positive" if its typical price is above the previous
 *     day's, "negative" if below. Over the last 14 days:
 *         MFI = 100 - 100 / (1 + positive flow / negative flow)
 *     So a low MFI means money has been flowing OUT hard, high means flowing in.
 *   - The lab's RSI Mean Reversion (buy RSI < 30, sell at 55) lost to holding,
 *     and its volume rules (volume surge, OBV, Chaikin) never tried this
 *     volume-weighted oscillator. The thought: a panic that comes WITH heavy
 *     volume (capitulation) may be a better bounce signal than price alone.
 *   - Rules (declared before running, nothing tuned; 20 and 55 mirror the lab's
 *     RSI test's "deeply oversold in, normal out" shape):
 *       BUY  when MFI <= 20 (money pouring out: oversold)
 *       SELL when MFI >= 55 (the flow has recovered)
 *       otherwise hold; cash is the default posture while waiting
 *
 * WHY IT MIGHT WORK: volume-weighted selling climaxes are a classic bottom
 *   signature.
 * WHY IT MIGHT FAIL: like every cash-by-default dip buyer here, it sits out the
 *   rallies, and a falling market keeps the MFI low for weeks, so "oversold" can
 *   be an early entry into a long slide.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-10-mfi-bounce.js
 *   - MFI_DAYS / BUY_LEVEL / SELL_LEVEL
 * =============================================================================
 */

const MFI_DAYS = 14;
const BUY_LEVEL = 20;
const SELL_LEVEL = 55;

const typical = (c) => (c.high + c.low + c.close) / 3;

/** Money Flow Index over the MFI_DAYS days ending at `index` (today included). */
function mfiAt(candles, index) {
  let pos = 0, neg = 0;
  for (let i = index - MFI_DAYS + 1; i <= index; i++) {
    const flow = typical(candles[i]) * candles[i].volume;
    if (typical(candles[i]) > typical(candles[i - 1])) pos += flow;
    else if (typical(candles[i]) < typical(candles[i - 1])) neg += flow;
  }
  if (neg === 0) return 100;
  return 100 - 100 / (1 + pos / neg);
}

module.exports = {
  name: "MFI Bounce 14d 20/55",
  description:
    "Volume-weighted RSI (Money Flow Index, 14 days): buy when it falls to 20 or below (money flowing out hard), sell when it recovers to 55",

  decide({ candles, index, position }) {
    if (index < MFI_DAYS) return "hold";

    const mfi = mfiAt(candles, index);
    if (position === "cash" && mfi <= BUY_LEVEL) return "buy";
    if (position === "btc" && mfi >= SELL_LEVEL) return "sell";
    return "hold";
  },
};
