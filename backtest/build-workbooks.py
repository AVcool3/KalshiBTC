"""Builds the three KalshiBTC Excel workbooks in exports/ from the repo's data.

    python3 backtest/build-workbooks.py      # needs openpyxl (pip install openpyxl) and node

  exports/btc-price-history.xlsx     daily candles 2015-07 to the last full day, yearly summary, spot-price log
  exports/strategy-lab-results.xlsx  scoreboard (RESULTS.md) + every strategy on five fixed eras
  exports/paper-trader-journal.xlsx  live/journal.jsonl + state

All values are written as data; every total/summary is a live Excel formula.
After building, recalculate so cached values exist (LibreOffice: see the xlsx skill's recalc.py).
"""
import json
import re
import subprocess
import tempfile
import datetime as dt
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.formatting.rule import FormulaRule
from openpyxl.utils import get_column_letter

REPO = Path(__file__).resolve().parent.parent
TMP = Path(tempfile.mkdtemp())
OUT = REPO / "exports"
OUT.mkdir(exist_ok=True)

TODAY = dt.datetime.now(dt.timezone.utc).date()
PULLED = TODAY.isoformat()

# ---------------------------------------------------------------- styling
FONT = "Arial"
HEADER_FILL = PatternFill("solid", fgColor="1F3864")
INPUT_FILL = PatternFill("solid", fgColor="FFFF00")
GOOD_FILL = PatternFill("solid", fgColor="E2F0D9")
BAD_FILL = PatternFill("solid", fgColor="FBE5E5")
THIN = Side(style="thin", color="BFBFBF")

USD = '$#,##0.00'
USD0 = '$#,##0'
PCT = '0.00%'
PCT1 = '0.0%'
VOL = '#,##0.00'
DATE = 'yyyy-mm-dd'
DATETIME = 'yyyy-mm-dd hh:mm'


def put(ws, ref, value, fmt=None, bold=False, color=None, fill=None, wrap=False, align=None, italic=False, size=10):
    c = ws[ref]
    c.value = value
    c.font = Font(name=FONT, size=size, bold=bold, italic=italic, color=color)
    if fmt:
        c.number_format = fmt
    if fill:
        c.fill = fill
    if wrap or align:
        c.alignment = Alignment(wrap_text=wrap, vertical="top", horizontal=align)
    return c


def header_row(ws, row, labels, widths=None):
    for i, text in enumerate(labels, start=1):
        c = ws.cell(row=row, column=i, value=text)
        c.font = Font(name=FONT, size=10, bold=True, color="FFFFFF")
        c.fill = HEADER_FILL
        c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
    ws.row_dimensions[row].height = 32
    if widths:
        for i, w in enumerate(widths, start=1):
            ws.column_dimensions[get_column_letter(i)].width = w


def style_body(ws, first_row, last_row, ncols):
    """Arial 10 on every body cell that doesn't already carry a font."""
    for row in ws.iter_rows(min_row=first_row, max_row=last_row, max_col=ncols):
        for c in row:
            if c.font is None or c.font.name != FONT:
                c.font = Font(name=FONT, size=10)


def title(ws, text, sub=None):
    put(ws, "A1", text, bold=True, size=14)
    if sub:
        put(ws, "A2", sub, italic=True, color="595959")


# ================================================================== 1. PRICE HISTORY
def load(path):
    return json.loads(Path(path).read_text())


sources = [
    ("Coinbase fixed window 2015-07-20 to 2016-12-31", REPO / "backtest/data/eras/btc-2015-2016.json"),
    ("Coinbase fixed window 2017-01-01 to 2019-12-31", REPO / "backtest/data/eras/btc-2017-2019.json"),
    ("Coinbase fixed window 2020-01-01 to 2022-12-31", REPO / "backtest/data/eras/btc-2020-2022.json"),
    ("Coinbase pull 2023-01-01 to 2024-12-01 (bridges to the rolling cache)", REPO / "backtest/data/btc-fill-2023-2024.json"),
    ("Repo rolling 2-year cache (backtest/data/btc-daily.json)", REPO / "backtest/data/btc-daily.json"),
]
by_date = {}
src_rows = []
overlap_days = 0
for label, path in sources:
    data = load(path)
    for c in data:
        old = by_date.get(c["date"])
        if old is not None:
            overlap_days += 1
            assert abs(old["close"] - c["close"]) < 1e-6 and abs(old["volume"] - c["volume"]) < 1e-3, \
                f"sources disagree on {c['date']}"
        by_date[c["date"]] = c  # later sources win on overlap (checked identical)
    src_rows.append((label, data[0]["date"], data[-1]["date"], len(data)))

dropped_open_day = [d for d in by_date if d >= PULLED]
for d in dropped_open_day:
    del by_date[d]
dates = sorted(by_date)
candles = [by_date[d] for d in dates]

# integrity checks (printed, and asserted so a bad export never ships silently)
d0 = dt.date.fromisoformat(dates[0])
d1 = dt.date.fromisoformat(dates[-1])
assert (d1 - d0).days + 1 == len(dates), "gaps in daily series"
for c in candles:
    assert c["low"] <= min(c["open"], c["close"]) + 1e-9 and c["high"] >= max(c["open"], c["close"]) - 1e-9, c["date"]
    assert c["volume"] >= 0
print(f"price history: {len(candles)} days {dates[0]} -> {dates[-1]}, dropped in-progress: {dropped_open_day}")

wb = Workbook()
ws_sum = wb.active
ws_sum.title = "Summary"
ws = wb.create_sheet("Daily Candles")
N = len(candles) + 1  # last data row

header_row(ws, 1, ["Date (UTC)", "Open ($)", "High ($)", "Low ($)", "Close ($)", "Volume (BTC)",
                   "Daily return", "Intraday range (high/low - 1)", "Year"],
           [13, 13, 13, 13, 13, 16, 12, 18, 8])
for i, c in enumerate(candles, start=2):
    ws.cell(row=i, column=1, value=dt.date.fromisoformat(c["date"])).number_format = DATE
    for col, key in zip((2, 3, 4, 5), ("open", "high", "low", "close")):
        ws.cell(row=i, column=col, value=c[key]).number_format = USD
    ws.cell(row=i, column=6, value=c["volume"]).number_format = VOL
    if i > 2:
        ws.cell(row=i, column=7, value=f"=E{i}/E{i-1}-1").number_format = PCT
    ws.cell(row=i, column=8, value=f"=C{i}/D{i}-1").number_format = PCT
    ws.cell(row=i, column=9, value=f"=YEAR(A{i})").number_format = "0"
style_body(ws, 2, N, 9)
ws.freeze_panes = "B2"
ws.auto_filter.ref = f"A1:I{N}"

R = lambda col: f"'Daily Candles'!${col}$2:${col}${N}"  # bounded range helper

# ---- Summary
title(ws_sum, "BTC-USD daily price history", f"Pulled {PULLED} from the Coinbase Exchange public candles API. Every figure on this sheet is a formula over the 'Daily Candles' sheet.")
rows = [
    ("First day in data", f"=MIN({R('A')})", DATE),
    ("Last day in data (last complete UTC day)", f"=MAX({R('A')})", DATE),
    ("Days of data", f"=COUNT({R('A')})", "#,##0"),
    ("Missing calendar days (should be 0)", f"=(B5-B4+1)-B6", "#,##0"),
    ("First close", f"=INDEX({R('E')},1)", USD),
    ("Latest close", f"=INDEX({R('E')},MATCH(B5,{R('A')},0))", USD),
    ("Change since first day", "=B9/B8-1", PCT1),
    ("Highest close", f"=MAX({R('E')})", USD),
    ("  ...on", f"=INDEX({R('A')},MATCH(B11,{R('E')},0))", DATE),
    ("Lowest close", f"=MIN({R('E')})", USD),
    ("  ...on", f"=INDEX({R('A')},MATCH(B13,{R('E')},0))", DATE),
    ("Latest close vs highest close", "=B9/B11-1", PCT1),
    ("Average daily volume (BTC)", f"=AVERAGE({R('F')})", VOL),
    ("Days with a drop worse than -5%", f"=COUNTIF({R('G')},\"<-0.05\")", "#,##0"),
    ("  ...as a share of all days", "=B17/B6", PCT1),
    ("Largest one-day drop", f"=MIN({R('G')})", PCT),
    ("Largest one-day gain", f"=MAX({R('G')})", PCT),
]
r0 = 4
for i, (label, formula, fmt) in enumerate(rows):
    put(ws_sum, f"A{r0+i}", label, bold=not label.startswith("  "))
    put(ws_sum, f"B{r0+i}", formula, fmt=fmt)
ws_sum.column_dimensions["A"].width = 44
ws_sum.column_dimensions["B"].width = 18
ws_sum.column_dimensions["C"].width = 18
ws_sum.column_dimensions["D"].width = 14
ws_sum.column_dimensions["E"].width = 62

put(ws_sum, "A23", "Where the data came from", bold=True)
header_row(ws_sum, 24, ["Source", "First day", "Last day", "Rows"])
ws_sum.column_dimensions["A"].width = 52
for i, (label, a, b, n) in enumerate(src_rows, start=25):
    put(ws_sum, f"A{i}", label)
    put(ws_sum, f"B{i}", dt.date.fromisoformat(a), fmt=DATE)
    put(ws_sum, f"C{i}", dt.date.fromisoformat(b), fmt=DATE)
    put(ws_sum, f"D{i}", n, fmt="#,##0")
nr = 25 + len(src_rows)
notes = [
    "Notes",
    f"- Where sources overlap ({overlap_days} days) the values were compared: 0 differences. Rows are de-duplicated by date.",
    f"- The in-progress UTC day ({PULLED}) is excluded because its candle is still forming.",
    "- Volume is BTC traded on Coinbase Exchange only, not the whole market; Coinbase's share of BTC trading has changed a lot since 2015.",
    "- Candles are UTC days (00:00-24:00). Daily return = close / previous close - 1.",
    "- Coinbase Exchange began listing BTC-USD in July 2015, so nothing earlier is available from this source.",
]
for j, t in enumerate(notes):
    put(ws_sum, f"A{nr+1+j}", t, bold=(j == 0), wrap=False)

# ---- Yearly
wy = wb.create_sheet("Yearly", 1)
years = list(range(d0.year, d1.year + 1))
header_row(wy, 1, ["Year", "Days of data", "Start close ($)", "End close ($)", "Return", "High ($)", "Low ($)",
                   "Avg daily volume (BTC)", "Avg intraday range", "Largest 1-day drop", "Largest 1-day gain",
                   "Days with a drop worse than -5%"],
           [8, 12, 15, 15, 11, 14, 14, 18, 16, 15, 15, 20])
for i, y in enumerate(years, start=2):
    wy.cell(row=i, column=1, value=y).number_format = "0"
    wy.cell(row=i, column=2, value=f"=COUNTIFS({R('I')},A{i})").number_format = "#,##0"
    wy.cell(row=i, column=3, value=f"=IFERROR(INDEX({R('E')},MATCH(DATE(A{i},1,1)-1,{R('A')},1)),INDEX({R('E')},1))").number_format = USD
    wy.cell(row=i, column=4, value=f"=INDEX({R('E')},MATCH(DATE(A{i},12,31),{R('A')},1))").number_format = USD
    wy.cell(row=i, column=5, value=f"=D{i}/C{i}-1").number_format = PCT1
    wy.cell(row=i, column=6, value=f"=_xlfn.MAXIFS({R('C')},{R('I')},A{i})").number_format = USD
    wy.cell(row=i, column=7, value=f"=_xlfn.MINIFS({R('D')},{R('I')},A{i})").number_format = USD
    wy.cell(row=i, column=8, value=f"=AVERAGEIFS({R('F')},{R('I')},A{i})").number_format = VOL
    wy.cell(row=i, column=9, value=f"=AVERAGEIFS({R('H')},{R('I')},A{i})").number_format = PCT
    wy.cell(row=i, column=10, value=f"=_xlfn.MINIFS({R('G')},{R('I')},A{i})").number_format = PCT
    wy.cell(row=i, column=11, value=f"=_xlfn.MAXIFS({R('G')},{R('I')},A{i})").number_format = PCT
    wy.cell(row=i, column=12, value=f"=COUNTIFS({R('G')},\"<-0.05\",{R('I')},A{i})").number_format = "#,##0"
yl = 1 + len(years)
style_body(wy, 2, yl, 12)
wy.freeze_panes = "B2"
put(wy, f"A{yl+2}", f"Notes: {years[0]} starts on 2015-07-20, so its 'start close' is the first close and its return is partial-year; "
                    f"{years[-1]} runs to the last complete day, so its 'end close' is the latest close.", italic=True)

# ---- Price log (live logger)
wl = wb.create_sheet("Price Log")
log = sorted(load(REPO / "data/btc-price-log.json"), key=lambda r: r["timestamp"])
header_row(wl, 1, ["Timestamp (UTC)", "BTC price ($)", "Change vs previous entry"], [20, 16, 24])
for i, r in enumerate(log, start=2):
    ts = dt.datetime.fromisoformat(r["timestamp"].replace("Z", "+00:00")).replace(tzinfo=None)
    wl.cell(row=i, column=1, value=ts).number_format = DATETIME
    wl.cell(row=i, column=2, value=r["priceUsd"]).number_format = USD
    if i > 2:
        wl.cell(row=i, column=3, value=f"=B{i}/B{i-1}-1").number_format = PCT
style_body(wl, 2, 1 + len(log), 3)
wl.freeze_panes = "A2"
put(wl, "E1", "Spot price snapshots logged hourly by a scheduled workflow (data/btc-price-log.json). "
              "Entries are irregular early on (runs were skipped some days), roughly hourly later.", italic=True)
print(f"price log: {len(log)} entries {log[0]['timestamp']} -> {log[-1]['timestamp']}")

wb.save(OUT / "btc-price-history.xlsx")

# ================================================================== 2. STRATEGY LAB
wb2 = Workbook()
wsum = wb2.active
wsum.title = "Summary"
wsb = wb2.create_sheet("Scoreboard")

pat = re.compile(r"^\| (\d{4}-\d\d-\d\d) \| \[(.+?)\]\((.+?)\) \| ([+-][\d.]+)% \| ([+-][\d.]+)% \| (\d+) \| (\d+)% \| (-?[\d.]+)% \| (.*) \|$")
sb = []
for line in (REPO / "RESULTS.md").read_text().splitlines():
    m = pat.match(line)
    if m:
        sb.append(m.groups())
n_table = sum(1 for l in (REPO / "RESULTS.md").read_text().splitlines() if l.startswith("| 2026-"))
assert len(sb) == n_table, f"parsed {len(sb)} of {n_table} scoreboard rows"
print(f"scoreboard rows parsed: {len(sb)}")

header_row(wsb, 1, ["#", "Date run", "Strategy", "Source file", "Return", "Buy & hold (same window)", "Excess vs buy & hold",
                    "Beat buy & hold?", "Trades", "Win rate", "Max drawdown", "Idea"],
           [5, 12, 34, 44, 11, 14, 14, 11, 8, 9, 12, 110])
for i, (d, name, path, ret, bh, trades, win, dd, idea) in enumerate(sb, start=2):
    wsb.cell(row=i, column=1, value=i - 1)
    wsb.cell(row=i, column=2, value=dt.date.fromisoformat(d)).number_format = DATE
    c = wsb.cell(row=i, column=3, value=name)
    c.hyperlink = f"https://github.com/AVcool3/KalshiBTC/blob/main/{path}"
    c.font = Font(name=FONT, size=10, color="0563C1", underline="single")
    wsb.cell(row=i, column=4, value=path)
    wsb.cell(row=i, column=5, value=float(ret) / 100).number_format = PCT
    wsb.cell(row=i, column=6, value=float(bh) / 100).number_format = PCT
    wsb.cell(row=i, column=7, value=f"=E{i}-F{i}").number_format = PCT
    wsb.cell(row=i, column=8, value=f'=IF(E{i}>F{i},"Yes","No")')
    wsb.cell(row=i, column=9, value=int(trades))
    wsb.cell(row=i, column=10, value=int(win) / 100).number_format = "0%"
    wsb.cell(row=i, column=11, value=float(dd) / 100).number_format = PCT
    wsb.cell(row=i, column=12, value=idea)
SB_LAST = 1 + len(sb)
style_body(wsb, 2, SB_LAST, 12)
for i in range(2, SB_LAST + 1):
    wsb.cell(row=i, column=3).font = Font(name=FONT, size=10, color="0563C1", underline="single")
wsb.freeze_panes = "D2"
wsb.auto_filter.ref = f"A1:L{SB_LAST}"
wsb.conditional_formatting.add(f"H2:H{SB_LAST}", FormulaRule(formula=['H2="Yes"'], fill=GOOD_FILL))
wsb.conditional_formatting.add(f"H2:H{SB_LAST}", FormulaRule(formula=['H2="No"'], fill=BAD_FILL))

# ---- Era results (long table)
subprocess.run(["node", str(REPO / "backtest" / "run-all-eras.js"), str(TMP / "era-results.json")], check=True, cwd=REPO)
era_rows = json.loads((TMP / "era-results.json").read_text())
we = wb2.create_sheet("Era Results")
header_row(we, 1, ["Strategy", "Source file", "Era", "Days in era", "Strategy return", "Buy & hold", "Excess vs buy & hold",
                   "Beat buy & hold?", "Max drawdown", "Trades", "Win rate"],
           [36, 44, 32, 11, 14, 12, 14, 12, 13, 8, 10])
for i, r in enumerate(era_rows, start=2):
    we.cell(row=i, column=1, value=r["name"])
    we.cell(row=i, column=2, value="strategies/" + r["file"])
    we.cell(row=i, column=3, value=r["era"])
    we.cell(row=i, column=4, value=r["days"]).number_format = "#,##0"
    we.cell(row=i, column=5, value=r["returnPct"] / 100).number_format = PCT
    we.cell(row=i, column=6, value=r["buyHoldPct"] / 100).number_format = PCT
    we.cell(row=i, column=7, value=f"=E{i}-F{i}").number_format = PCT
    we.cell(row=i, column=8, value=f'=IF(E{i}>F{i},"Yes","No")')
    we.cell(row=i, column=9, value=-abs(r["maxDdPct"]) / 100).number_format = PCT
    we.cell(row=i, column=10, value=r["trades"])
    we.cell(row=i, column=11, value=r["winRatePct"] / 100).number_format = "0%"
ER_LAST = 1 + len(era_rows)
style_body(we, 2, ER_LAST, 11)
we.freeze_panes = "D2"
we.auto_filter.ref = f"A1:K{ER_LAST}"
we.conditional_formatting.add(f"H2:H{ER_LAST}", FormulaRule(formula=['H2="Yes"'], fill=GOOD_FILL))
we.conditional_formatting.add(f"H2:H{ER_LAST}", FormulaRule(formula=['H2="No"'], fill=BAD_FILL))

# ---- Era matrix (formulas over Era Results)
era_names = []
for r in era_rows:
    if r["era"] not in era_names:
        era_names.append(r["era"])
files = []
for r in era_rows:
    if r["file"] not in files:
        files.append(r["file"])
name_of = {r["file"]: r["name"] for r in era_rows}

wm = wb2.create_sheet("Era Matrix", 2)
N_ERAS = len(era_names)
COL_BEATS = get_column_letter(3 + N_ERAS)
COL_DD = get_column_letter(4 + N_ERAS)
header_row(wm, 1, ["Strategy", "Source file"] + era_names + [f"Eras beating buy & hold (of {N_ERAS})", "Worst-era max drawdown"],
           [36, 44, 20, 20, 20, 24, 20, 20])
put(wm, "A2", "Buy & hold (benchmark)", bold=True)
for k, era in enumerate(era_names):
    col = get_column_letter(3 + k)
    put(wm, f"{col}2", f"=AVERAGEIFS('Era Results'!$F$2:$F${ER_LAST},'Era Results'!$C$2:$C${ER_LAST},{col}$1)", fmt=PCT1, bold=True)
EC, EF, ER_, EB, EDD = ("'Era Results'!$C$2:$C$%d" % ER_LAST, "'Era Results'!$B$2:$B$%d" % ER_LAST,
                        "'Era Results'!$E$2:$E$%d" % ER_LAST, "'Era Results'!$H$2:$H$%d" % ER_LAST,
                        "'Era Results'!$I$2:$I$%d" % ER_LAST)
for i, f in enumerate(files, start=3):
    put(wm, f"A{i}", name_of[f])
    put(wm, f"B{i}", "strategies/" + f)
    for k in range(len(era_names)):
        col = get_column_letter(3 + k)
        put(wm, f"{col}{i}", f"=SUMIFS({ER_},{EF},$B{i},{EC},{col}$1)", fmt=PCT1)
    put(wm, f"{COL_BEATS}{i}", f'=COUNTIFS({EF},$B{i},{EB},"Yes")', fmt="0")
    put(wm, f"{COL_DD}{i}", f"=_xlfn.MINIFS({EDD},{EF},$B{i})", fmt=PCT1)
M_LAST = 2 + len(files)
wm.freeze_panes = "C3"
for k in range(len(era_names)):
    col = get_column_letter(3 + k)
    wm.conditional_formatting.add(f"{col}3:{col}{M_LAST}", FormulaRule(formula=[f"{col}3>{col}$2"], fill=GOOD_FILL))
put(wm, f"A{M_LAST+2}", "Green = the strategy beat buy & hold in that era. Each cell is looked up from 'Era Results' by source file and era name.", italic=True)

# ---- Summary
title(wsum, "Strategy lab: results to date", f"Exported {PULLED}. Source: RESULTS.md (scoreboard) plus every strategy file re-run on five historical eras.")
SBR = lambda col: f"Scoreboard!${col}$2:${col}${SB_LAST}"
srows = [
    ("Strategies on the scoreboard", f"=COUNTA({SBR('C')})", "0"),
    ("  beat buy & hold in their own window", f'=COUNTIF({SBR("H")},"Yes")', "0"),
    ("  share that beat buy & hold", "=B5/B4", PCT1),
    ("Average excess vs buy & hold (own window)", f"=AVERAGE({SBR('G')})", PCT),
    ("Best scoreboard return", f"=MAX({SBR('E')})", PCT),
    ("  strategy", f"=INDEX({SBR('C')},MATCH(B8,{SBR('E')},0))", None),
    ("Worst scoreboard return", f"=MIN({SBR('E')})", PCT),
    ("  strategy", f"=INDEX({SBR('C')},MATCH(B10,{SBR('E')},0))", None),
    ("Runs in the era table", f"=COUNTA('Era Results'!$A$2:$A${ER_LAST})", "0"),
    ("  beat buy & hold", f"=COUNTIF({EB},\"Yes\")", "0"),
    ("  share that beat buy & hold", "=B13/B12", PCT1),
]
for i, (label, formula, fmt) in enumerate(srows, start=4):
    put(wsum, f"A{i}", label, bold=not label.startswith("  "))
    put(wsum, f"B{i}", formula, fmt=fmt)
wsum.column_dimensions["A"].width = 46
wsum.column_dimensions["B"].width = 36
put(wsum, "A17", "How to read this workbook", bold=True)
guide = [
    "Scoreboard: one row per daily experiment, exactly as in RESULTS.md. Each row's 'buy & hold' is for the 2-year window ending the day it was run,",
    "   so buy & hold differs from row to row; compare strategy vs benchmark WITHIN a row only. The sheet adds Excess and Beat? as formulas.",
    "Era Results / Era Matrix: every strategy file re-run on five fixed eras (2015-07 to 2016-12, 2017 to 2019, 2020 to 2022, 2023 to 2024-11, rolling last 2 years).",
    "   Same engine and fees as the lab: $10,000 start, all-in/all-out at the daily close, 0.6% fee per trade side.",
    "Caution 1: in the rolling window buy & hold has recently been negative, so any strategy that sits in cash often shows 'Yes'. That is weak evidence.",
    "Caution 2: results with only a few trades per era are mostly timing luck; trust patterns that hold across several eras and neighbouring settings.",
    "Caution 3: past backtests, paper-trading only. Nothing here is trading advice. The live trader is paper-only by design.",
]
for j, t in enumerate(guide):
    put(wsum, f"A{18+j}", t)
wb2.save(OUT / "strategy-lab-results.xlsx")

# ================================================================== 3. PAPER TRADER
wb3 = Workbook()
ps = wb3.active
ps.title = "Summary"
pj = wb3.create_sheet("Journal")
journal = [json.loads(l) for l in (REPO / "live/journal.jsonl").read_text().splitlines() if l.strip()]
header_row(pj, 1, ["Date", "BTC close ($)", "Daily return", "10-day volatility", "Action", "Reason", "Position after",
                   "Cooldown days left", "Paper equity ($)", "Equity vs start"],
           [12, 14, 12, 15, 9, 44, 14, 15, 16, 14])
for i, r in enumerate(journal, start=2):
    pj.cell(row=i, column=1, value=dt.date.fromisoformat(r["date"])).number_format = DATE
    pj.cell(row=i, column=2, value=r["close"]).number_format = USD
    pj.cell(row=i, column=3, value=r["dailyReturnPct"] / 100).number_format = PCT
    pj.cell(row=i, column=4, value=r["vol10dPct"] / 100).number_format = PCT
    pj.cell(row=i, column=5, value=r["action"])
    pj.cell(row=i, column=6, value=r["reason"])
    pj.cell(row=i, column=7, value=r["position"])
    pj.cell(row=i, column=8, value=r["cooldownLeft"])
    pj.cell(row=i, column=9, value=r["paperEquity"]).number_format = USD
    pj.cell(row=i, column=10, value=f"=I{i}/Summary!$B$4-1").number_format = PCT
J_LAST = 1 + len(journal)
style_body(pj, 2, J_LAST, 10)
pj.freeze_panes = "B2"
pj.auto_filter.ref = f"A1:J{J_LAST}"
JR = lambda col: f"Journal!${col}$2:${col}${J_LAST}"

title(ps, "Paper trader: circuit-breaker journal", "Paper trading only: no real money, no exchange connection. Source: live/journal.jsonl and live/state.json.")
put(ps, "A4", "Starting paper capital ($)", bold=True)
put(ps, "B4", 10000, fmt=USD0, color="0000FF", fill=INPUT_FILL)
put(ps, "C4", "Source: initial paperCash in live/breaker-daily.js. Consistent with the first buy: equity $9,940 = $10,000 x (1 - 0.6% fee).", italic=True)
prow = [
    ("First day logged", f"=MIN({JR('A')})", DATE),
    ("Last day logged", f"=MAX({JR('A')})", DATE),
    ("Days logged", f"=COUNT({JR('A')})", "0"),
    ("Latest paper equity ($)", f"=INDEX({JR('I')},MATCH(B6,{JR('A')},0))", USD),
    ("Paper return since start", "=B8/B4-1", PCT),
    ("BTC change over the same days (first to last close)", f"=INDEX({JR('B')},MATCH(B6,{JR('A')},0))/INDEX({JR('B')},MATCH(B5,{JR('A')},0))-1", PCT),
    ("Days holding BTC", f'=COUNTIF({JR("G")},"btc")', "0"),
    ("Days in cash", f'=COUNTIF({JR("G")},"cash")', "0"),
    ("Buy actions", f'=COUNTIF({JR("E")},"buy")', "0"),
    ("Sell actions", f'=COUNTIF({JR("E")},"sell")', "0"),
    ("Latest position", f"=INDEX({JR('G')},MATCH(B6,{JR('A')},0))", None),
    ("Cooldown days left", f"=INDEX({JR('H')},MATCH(B6,{JR('A')},0))", "0"),
    ("Worst single-day BTC move logged", f"=MIN({JR('C')})", PCT),
]
for i, (label, formula, fmt) in enumerate(prow, start=5):
    put(ps, f"A{i}", label, bold=True)
    put(ps, f"B{i}", formula, fmt=fmt)
ps.column_dimensions["A"].width = 50
ps.column_dimensions["B"].width = 18
ps.column_dimensions["C"].width = 90
put(ps, "A19", "Rules the trader follows", bold=True)
for j, t in enumerate([
    "Long BTC by default. A close-to-close drop worse than 5% sells at that close, then it sits in cash for 10 days and buys back.",
    "A macro gate blocks ENTERING BTC while 10-day realized volatility is above 4%/day (it never forces a sale). The script refuses to run in any mode other than 'paper'.",
    "Fees of 0.6% per trade side are applied to paper trades, matching the backtests.",
]):
    put(ps, f"A{20+j}", t)

st = json.loads((REPO / "live/state.json").read_text())
pst = wb3.create_sheet("State")
header_row(pst, 1, ["Field", "Value"], [24, 24])
for i, (k, v) in enumerate(st.items(), start=2):
    put(pst, f"A{i}", k)
    put(pst, f"B{i}", v, fmt=(USD if k == "paperCash" else None))
put(pst, f"A{len(st)+3}", "Snapshot of live/state.json at export time. paperBtc is BTC units held (0 while in cash).", italic=True)
wb3.save(OUT / "paper-trader-journal.xlsx")
print("saved 3 workbooks to", OUT)
