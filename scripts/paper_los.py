"""Paper trader for the Lock-or-Scratch strategy.

ZERO ORDERS — pure forward test. At T-5 each quarter-hour it enters the
favorite (paper) when the ask is in the 61-79c band AND the spot/vol model
agrees by >=5%. Then exactly two exits exist:

  lock    : the opposite ask reaches 1 - (entry + 8c) -> pair locked for a
            guaranteed positive pnl (the only component that has ever been
            profitable in backtest, live and paper)
  scratch : not locked by T-2 -> exit at our side's bid, whatever it is.
            No position is ever carried into the last 2 minutes, so the
            -$7-8 flipped-ride settlement losses cannot happen.

Every decision is journaled to live/paper_los.jsonl. The open question this
test answers is the average scratch cost during fast flips.

Usage: PYTHONPATH=. python scripts/paper_los.py  (runs forever)
"""

from __future__ import annotations

import json
import math
import time
from datetime import datetime, timezone
from statistics import NormalDist

import requests

from kbt.kalshi import KalshiClient, parse_market

N = NormalDist()
CONTRACTS = 10
EDGE = 0.05            # model must agree with the entry by at least this
FLOOR_C, CAP_C = 61, 79  # the band the 30d backtests showed real edge in
LOCK_MARGIN = 0.08     # lock when the pair nets at least 8c/contract
SCRATCH_AT_S = 120     # not locked by close-120s -> exit at bid
JOURNAL = "live/paper_los.jsonl"


def fee(n, p):
    return math.ceil(0.07 * n * p * (1 - p) * 100) / 100.0


def log(entry):
    entry["ts"] = datetime.now(timezone.utc).isoformat()
    with open(JOURNAL, "a") as fh:
        fh.write(json.dumps(entry) + "\n")
    print(f"[{entry['ts'][11:19]}] los {entry.get('action')}: {entry.get('detail','')}", flush=True)


class Paper:
    def __init__(self):
        # public market data only — never signed, so a stray key in the
        # container env can't break (or authenticate) anything
        self.client = KalshiClient(signer=None, cache_dir=None)
        self.spot_hist: dict[int, float] = {}

    def spot(self):
        now = int(time.time())
        if not self.spot_hist or max(self.spot_hist) < now - 120:
            from kbt.spot import fetch_spot
            try:
                self.spot_hist = dict(fetch_spot(now - 2400, now, source="coinbase").prices)
            except Exception:
                pass
        r = requests.get("https://api.exchange.coinbase.com/products/BTC-USD/ticker",
                         timeout=10, headers={"User-Agent": "kbt/0.1"})
        r.raise_for_status()
        px = float(r.json()["price"])
        self.spot_hist[now // 60 * 60] = px
        cutoff = now - 3600
        self.spot_hist = {t: p for t, p in self.spot_hist.items() if t > cutoff}
        return px

    def vol1m_bps(self):
        ts = sorted(self.spot_hist)
        rets = [(self.spot_hist[b] / self.spot_hist[a] - 1) * 10_000
                for a, b in zip(ts, ts[1:]) if b - a == 60]
        if len(rets) < 10:
            return None
        mu = sum(rets) / len(rets)
        return (sum((r - mu) ** 2 for r in rets) / len(rets)) ** 0.5

    def market(self):
        now = int(time.time())
        raw = self.client.markets(min_close_ts=now, max_close_ts=now + 1800, status="open")
        best = None
        for r in raw:
            m = parse_market(r)
            if m and abs(m.duration_min - 15.0) <= 3.0:
                if best is None or m.close_ts < best[0].close_ts:
                    best = (m, r)
        return best

    def p_yes(self, spot, strike, mins_left):
        v = self.vol1m_bps()
        if v is None or v <= 0:
            return None
        z = ((spot - strike) / strike * 10_000) / (v * math.sqrt(max(mins_left, 0.5)))
        return N.cdf(z)

    def tick(self):
        found = self.market()
        if not found:
            log({"action": "skip", "detail": "no open market"})
            return
        m, raw = found
        spot = self.spot()
        mins_left = (m.close_ts - time.time()) / 60
        pm = self.p_yes(spot, m.strike, mins_left)
        if pm is None:
            log({"action": "skip", "detail": "vol history warming up", "ticker": m.ticker})
            return
        for side, p_model in (("yes", pm), ("no", 1 - pm)):
            ask_s = raw.get(f"{side}_ask_dollars") or ""
            try:
                ask = float(ask_s) * 100
            except ValueError:
                continue
            if not FLOOR_C <= ask <= CAP_C:
                continue
            edge = p_model - ask / 100.0
            if edge < EDGE:
                continue
            log({"action": "enter", "ticker": m.ticker, "side": side, "price": ask,
                 "contracts": CONTRACTS, "model_p": round(p_model, 3), "edge": round(edge, 3),
                 "detail": f"{CONTRACTS}x {side.upper()} at {ask:.1f}c (model {p_model:.0%}, edge {edge:+.0%})"})
            self.follow(m, side, ask / 100.0)
            return
        log({"action": "skip", "ticker": m.ticker,
             "detail": f"no entry (model yes={pm:.0%}, yes_ask={raw.get('yes_ask_dollars')}, no_ask={raw.get('no_ask_dollars')})"})

    def follow(self, m, side, e_px):
        """Lock before T-2, else scratch at the bid. Never ride to settlement."""
        opp = "no" if side == "yes" else "yes"
        lock_px = e_px + LOCK_MARGIN
        scratch_ts = m.close_ts - SCRATCH_AT_S
        while True:
            now = time.time()
            if now >= scratch_ts:
                break
            time.sleep(min(10, max(1, scratch_ts - now)))
            try:
                mk = self.client.get(f"/markets/{m.ticker}").get("market", {})
            except Exception:
                continue
            try:
                opp_ask = float(mk.get(f"{opp}_ask_dollars") or "nan")
            except ValueError:
                continue
            if opp_ask == opp_ask and opp_ask <= 1.0 - lock_px:
                pnl = CONTRACTS * (1 - e_px - opp_ask) - fee(CONTRACTS, e_px) - fee(CONTRACTS, opp_ask)
                log({"action": "lock", "ticker": m.ticker, "side": opp, "price": opp_ask * 100,
                     "contracts": CONTRACTS, "pnl": round(pnl, 2),
                     "detail": f"locked at {opp_ask*100:.1f}c -> {pnl:+.2f}"})
                return
        # T-2 reached unlocked: scratch at the first readable bid
        for _ in range(10):
            try:
                mk = self.client.get(f"/markets/{m.ticker}").get("market", {})
                bid = float(mk.get(f"{side}_bid_dollars") or "nan")
            except Exception:
                bid = float("nan")
            if bid == bid and bid > 0:
                pnl = CONTRACTS * (bid - e_px) - fee(CONTRACTS, e_px) - fee(CONTRACTS, bid)
                log({"action": "scratch", "ticker": m.ticker, "side": side, "price": bid * 100,
                     "contracts": CONTRACTS, "pnl": round(pnl, 2),
                     "detail": f"scratched at {bid*100:.1f}c -> {pnl:+.2f}"})
                return
            time.sleep(5)
        # no bid at all (empty book) — record the ride as a worst case so the
        # test never understates scratch risk
        for _ in range(20):
            time.sleep(30)
            try:
                mk = self.client.get(f"/markets/{m.ticker}").get("market", {})
            except Exception:
                continue
            res = (mk.get("result") or "").strip().lower()
            if res in ("yes", "no"):
                won = res == side
                pnl = (CONTRACTS * (1 - e_px) if won else -CONTRACTS * e_px) - fee(CONTRACTS, e_px)
                log({"action": "settle", "ticker": m.ticker, "won": won, "pnl": round(pnl, 2),
                     "detail": f"NO BID TO SCRATCH, settled {res.upper()} -> {pnl:+.2f}"})
                return
        log({"action": "settle", "ticker": m.ticker, "detail": "result never posted"})

    def run(self):
        print("paper lock-or-scratch (NO ORDERS): 61-79c, model edge>=5%, lock entry+8c, scratch at T-2", flush=True)
        while True:
            now = time.time()
            next_close = (int(now) // 900 + 1) * 900
            target = next_close - 300 + 20
            if target <= now:
                target += 900
            time.sleep(max(1.0, target - now))
            try:
                self.tick()
            except Exception as exc:  # noqa: BLE001
                log({"action": "error", "detail": str(exc)[:200]})
            time.sleep(2)


if __name__ == "__main__":
    Paper().run()
