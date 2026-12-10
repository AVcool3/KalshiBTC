/**
 * =============================================================================
 * Strategy: Volume-Weighted Up-Day Share 30d (55 / 45)
 *                                                        — tried on 2026-12-10
 * =============================================================================
 * THE IDEA (does the MONEY go up on up days, not just the day count?):
 *   - On 2026-11-30 the lab tried "Up-Day Share": the share of the last 30 days
 *     that closed up. It treats a quiet up day and a huge-volume up day alike.
 *   - This version weights each day by its VOLUME: of all the volume traded in
 *     the last 30 days, what share traded on days that closed up?
 *         share = sum(volume on up days) / sum(volume on all days)
 *     Above 50% means the bulk of the trading happened while price rose
 *     (accumulation); below 50% means the bulk happened on falling days
 *     (distribution). It is a simpler cousin of OBV, with the 30-day window and
 *     dead band the Up-Day Share rule used so the two can be compared directly.
 *   - Rules (declared before running, nothing tuned; identical thresholds to the
 *     earlier test):
 *       BUY  when the volume-weighted share >= 55%
 *       SELL when it is <= 45%
 *       in between = hold what we hold
 *
 * WHY IT MIGHT WORK: big volume on up days is evidence the buying is real.
 * WHY IT MIGHT FAIL: crypto panics produce the biggest volume of all on DOWN days
 *   (so the share falls only after a crash has started), and rallies can run on
 *   thin volume. It also reads a full month, so it is slow.
 *
 * HOW TO CHANGE THINGS: tweak the constants below and re-run:
 *   node backtest/run.js strategies/2026-12-10-volume-up-share.js
 *   - WINDOW_DAYS / BUY_SHARE / SELL_SHARE
 * =============================================================================
 */

const WINDOW_DAYS = 30;
const BUY_SHARE = 0.55;
const SELL_SHARE = 0.45;

/** Share of the last WINDOW_DAYS days' volume that traded on up-close days. */
function upVolumeShare(candles, index) {
  let up = 0, total = 0;
  for (let i = index - WINDOW_DAYS + 1; i <= index; i++) {
    total += candles[i].volume;
    if (candles[i].close > candles[i - 1].close) up += candles[i].volume;
  }
  return total === 0 ? 0.5 : up / total;
}

module.exports = {
  name: "Volume-Weighted Up-Day Share 30d 55/45",
  description:
    "Buy when at least 55% of the last 30 days' volume traded on up-close days, sell when 45% or less did, hold in between",

  decide({ candles, index, position }) {
    if (index < WINDOW_DAYS) return "hold";

    const share = upVolumeShare(candles, index);
    if (position === "cash" && share >= BUY_SHARE) return "buy";
    if (position === "btc" && share <= SELL_SHARE) return "sell";
    return "hold";
  },
};
