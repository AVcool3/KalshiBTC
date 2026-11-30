/**
 * =============================================================================
 * Strategy: Up-Day Share 30d (buy at >= 55% up days, sell at <= 45%)
 *                                                        — tried on 2026-11-30
 * =============================================================================
 * THE IDEA (trend measured by HOW OFTEN price rises, not by how far):
 *   - Almost every trend rule in the lab (moving averages, Donchian, momentum,
 *     SAR...) measures the SIZE of the move: price versus an average or a past
 *     level. One or two huge days can swing those rules. This one ignores size
 *     completely and only counts days: of the last 30 daily closes, what share
 *     were up days (close above the previous close)?
 *   - A steady climb has many up days; a bear market has many down days; a
 *     crash that comes from one giant candle barely changes the count. So this
 *     is a "breadth of days" trend gauge, immune to a single outlier.
 *   - Rules (declared before running, nothing tuned):
 *       window       = the last 30 daily closes (about a month)
 *       BUY  when up-day share >= 55%   (clearly more up days than down days)
 *       SELL when up-day share <= 45%   (clearly more down days)
 *       in between   = hold whatever we hold (a 10-point dead band so a share
 *                      hovering around 50% does not whipsaw us with fees)
 *
 * WHY IT MIGHT WORK: it measures trend persistence without being fooled by a
 *   single spike, and the dead band keeps the trade count low.
 * WHY IT MIGHT FAIL: bear markets in crypto often contain many small up days
 *   and a few huge down days (the crash days cluster), so the count can stay
 *   "healthy" while price falls; and it reacts only after a month of evidence.
 *   Like every pure trend gauge in the lab it has to beat the fees (0.6% per
 *   side) and the champion family's crash exits.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-11-30-up-day-share.js
 *   - WINDOW_DAYS: how many days are counted
 *   - BUY_SHARE / SELL_SHARE: the two thresholds (keep BUY > SELL)
 * =============================================================================
 */

const WINDOW_DAYS = 30;    // how many recent daily closes are counted
const BUY_SHARE = 0.55;    // go (or stay) invested at or above this share of up days
const SELL_SHARE = 0.45;   // go to cash at or below this share of up days

/** Share of the last WINDOW_DAYS days (ending at `index`, today included) that closed up. */
function upDayShare(candles, index) {
  let up = 0;
  for (let i = index - WINDOW_DAYS + 1; i <= index; i++) {
    if (candles[i].close > candles[i - 1].close) up++;
  }
  return up / WINDOW_DAYS;
}

module.exports = {
  name: "Up-Day Share 30d 55/45",
  description:
    "Trend by day count, not size: buy when at least 55% of the last 30 days closed up, sell when 45% or fewer did, hold in between",

  decide({ candles, index, position }) {
    // Need WINDOW_DAYS day-over-day changes, which means WINDOW_DAYS + 1 closes.
    if (index < WINDOW_DAYS) return "hold";

    const share = upDayShare(candles, index);

    if (position === "cash" && share >= BUY_SHARE) return "buy";
    if (position === "btc" && share <= SELL_SHARE) return "sell";
    return "hold";
  },
};
