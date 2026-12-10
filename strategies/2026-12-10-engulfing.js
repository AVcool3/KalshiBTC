/**
 * =============================================================================
 * Strategy: Engulfing Candles (buy a bullish engulfing, sell a bearish one)
 *                                                        — tried on 2026-12-10
 * =============================================================================
 * THE IDEA (a two-candle reversal pattern, the sibling of the Hammer test):
 *   - A "bullish engulfing" is a red day followed by a green day whose body
 *     completely covers the red day's body: sellers pushed price down, then
 *     buyers took back everything and more. A "bearish engulfing" is the mirror:
 *     a green day followed by a red day that covers it.
 *   - Technical analysts treat these as turning-point signals. The lab tested a
 *     one-candle pattern (Hammer Reversal: a 52% coin flip) but never a
 *     two-candle one.
 *   - Rules (declared before running, nothing tuned):
 *       BULLISH ENGULFING: yesterday close < open (red), today close > open
 *         (green), today's close >= yesterday's open and today's open <=
 *         yesterday's close  -> BUY
 *       BEARISH ENGULFING: yesterday green, today red, today's close <=
 *         yesterday's open and today's open >= yesterday's close  -> SELL
 *       otherwise hold what we hold
 *   - Note for crypto: it trades 24/7, so a day's open is almost the previous
 *     close; the "gap" conditions are nearly always true and the pattern reduces
 *     to "the body covers the previous body".
 *
 * WHY IT MIGHT WORK: a full reversal inside two days can mark short-term
 *   exhaustion of the previous move.
 * WHY IT MIGHT FAIL: such patterns are common (many signals) and carry little
 *   information on their own; with 0.6% fees per side the pattern has to be very
 *   good to pay for the trades.
 *
 * HOW TO CHANGE THINGS: edit decide() below; run
 *   node backtest/run.js strategies/2026-12-10-engulfing.js
 * =============================================================================
 */

module.exports = {
  name: "Engulfing Candles",
  description:
    "Two-candle reversal pattern: buy on a bullish engulfing (a green day whose body covers the previous red day's body), sell on a bearish engulfing",

  decide({ candles, index, position }) {
    if (index < 1) return "hold";

    const today = candles[index];
    const prev = candles[index - 1];
    const todayGreen = today.close > today.open;
    const todayRed = today.close < today.open;
    const prevGreen = prev.close > prev.open;
    const prevRed = prev.close < prev.open;

    const bullish = prevRed && todayGreen && today.close >= prev.open && today.open <= prev.close;
    const bearish = prevGreen && todayRed && today.close <= prev.open && today.open >= prev.close;

    if (position === "cash" && bullish) return "buy";
    if (position === "btc" && bearish) return "sell";
    return "hold";
  },
};
