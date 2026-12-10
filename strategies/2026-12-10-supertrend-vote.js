/**
 * =============================================================================
 * Strategy: Supertrend + Aroon + Drawdown Breaker, 2-of-3 vote
 *                                                        — tried on 2026-12-10
 * =============================================================================
 * THE IDEA (vote across three different KINDS of alarm):
 *   - Earlier committees in the lab voted among SIMILAR rules (three trend
 *     followers, three breaker thresholds) and inherited their shared blind
 *     spot. This vote mixes three different designs, each already on the board:
 *       A. Drawdown Breaker 15%/30d (strategies/2026-11-22-...): price-drop alarm
 *          with a fixed 10-day clock
 *       B. Supertrend 10/3 (2026-12-09): ATR-band trend line
 *       C. Aroon 25d 70/30 (2026-12-08): timing of the latest high and low
 *   - Rule (declared before running, nothing tuned): be INVESTED while at least
 *     TWO of the three members are invested, otherwise cash. Each member is
 *     replayed with its own shadow position, exactly as the paper trader does,
 *     so a member's decisions never depend on the vote's position.
 *
 * WHY IT MIGHT WORK: a drop alarm, a volatility-scaled trend line and a swing-
 *   timing gauge look at different things, so it takes real agreement to move.
 * WHY IT MIGHT FAIL: voting can only average its members; if all three are late
 *   to the same crash, so is the vote, and it can sit out a rebound that only one
 *   member would have caught. Ensembles in this lab so far removed setting luck
 *   rather than adding edge.
 *
 * HOW TO CHANGE THINGS: edit MEMBERS or VOTES_NEEDED below and re-run:
 *   node backtest/run.js strategies/2026-12-10-supertrend-vote.js
 *   - MEMBERS: any strategy files from strategies/ can vote
 *   - VOTES_NEEDED: how many must be invested for the vote to be invested
 * =============================================================================
 */

const path = require("path");

const MEMBER_FILES = [
  "2026-11-22-drawdown-breaker.js",
  "2026-12-09-supertrend.js",
  "2026-12-08-aroon.js",
];
const VOTES_NEEDED = 2;

const members = MEMBER_FILES.map((f) => require(path.join(__dirname, f)));

// Module-level state: each member's own shadow position, reset on a fresh pass.
let shadow = members.map(() => "cash");
let lastIndexSeen = -1;

module.exports = {
  name: "Supertrend/Aroon/Breaker Vote 2-of-3",
  description:
    "Mixed-design vote: be invested while at least two of the drawdown breaker 15%, Supertrend 10/3 and Aroon 25d are invested, otherwise cash",

  decide({ candles, index, position }) {
    // Fresh pass detection (engine re-run on same module) -> restart all shadows.
    if (index <= lastIndexSeen) shadow = members.map(() => "cash");
    lastIndexSeen = index;

    // Advance every member one day with ITS shadow position.
    members.forEach((m, k) => {
      const action = m.decide({ candles, index, position: shadow[k] });
      if (action === "buy" && shadow[k] === "cash") shadow[k] = "btc";
      else if (action === "sell" && shadow[k] === "btc") shadow[k] = "cash";
    });

    const invested = shadow.filter((p) => p === "btc").length;
    const wantInvested = invested >= VOTES_NEEDED;
    if (position === "cash" && wantInvested) return "buy";
    if (position === "btc" && !wantInvested) return "sell";
    return "hold";
  },
};
