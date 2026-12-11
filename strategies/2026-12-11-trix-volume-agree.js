/**
 * =============================================================================
 * Strategy: TRIX + Volume Share Agreement (both must say "invested")
 *                                                        — tried on 2026-12-11
 * =============================================================================
 * THE IDEA (does agreement between two different gauges help?):
 *   - On 2026-12-10 two rules from different families scored well on the lab's
 *     luck check without being breaker-shaped: TRIX 15d (a triple-smoothed price
 *     slope, 90th percentile) and the Volume-Weighted Up-Day Share (the share of
 *     30 days' volume that traded on up days, 88th). One reads PRICE, the other
 *     reads where the MONEY traded.
 *   - Earlier votes in the lab used breakers or trend followers that look at the
 *     same thing. This is a 2-of-2 AND of two gauges that look at different
 *     data, declared BEFORE running:
 *       invested only while BOTH are invested; cash if either is in cash
 *     Each member is replayed with its own shadow position (as in the paper
 *     trader), so a member's own decisions never depend on this rule's position.
 *   - Honest caveat: both members were chosen BECAUSE they scored well on this
 *     same data, so this is a test of whether agreement adds anything, not an
 *     out-of-sample test of the pair.
 *
 * WHY IT MIGHT WORK: two independent-ish confirmations should filter out each
 *   member's false signals.
 * WHY IT MIGHT FAIL: an AND rule trades less often AND stays out longer, so it
 *   gives up some of each rally; if both lag, the AND lags too.
 *
 * HOW TO CHANGE THINGS: edit MEMBER_FILES below and re-run:
 *   node backtest/run.js strategies/2026-12-11-trix-volume-agree.js
 * =============================================================================
 */

const path = require("path");

const MEMBER_FILES = ["2026-12-10-trix.js", "2026-12-10-volume-up-share.js"];
const members = MEMBER_FILES.map((f) => require(path.join(__dirname, f)));

// Module-level state: each member's own shadow position, reset on a fresh pass.
let shadow = members.map(() => "cash");
let lastIndexSeen = -1;

module.exports = {
  name: "TRIX + Volume Share Agreement",
  description:
    "Invested only while both TRIX 15d and the volume-weighted up-day share 30d are invested; cash if either is in cash",

  decide({ candles, index, position }) {
    // Fresh pass detection (engine re-run on same module) -> restart all shadows.
    if (index <= lastIndexSeen) shadow = members.map(() => "cash");
    lastIndexSeen = index;

    members.forEach((m, k) => {
      const action = m.decide({ candles, index, position: shadow[k] });
      if (action === "buy" && shadow[k] === "cash") shadow[k] = "btc";
      else if (action === "sell" && shadow[k] === "btc") shadow[k] = "cash";
    });

    const wantInvested = shadow.every((p) => p === "btc");
    if (position === "cash" && wantInvested) return "buy";
    if (position === "btc" && !wantInvested) return "sell";
    return "hold";
  },
};
