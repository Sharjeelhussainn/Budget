"""One-off importer: Budget_Sheet_Final.xlsx -> app backup JSON + expected values for tests.

Usage: python3 -I tools/import_xlsx.py <xlsx> <out_dir>
Writes <out_dir>/seed.json (app data, importable backup) and <out_dir>/expected.json
(the sheet's own cached results, used by the unit tests).
Personal data: keep <out_dir> out of git and out of the deployed app.
"""
import json, re, sys, datetime
import openpyxl
from openpyxl.worksheet.formula import ArrayFormula

SRC, OUT = sys.argv[1], sys.argv[2]
wf = openpyxl.load_workbook(SRC)                   # formulas
wv = openpyxl.load_workbook(SRC, data_only=True)   # cached values

MONTH_ABBR = {m: i for i, m in enumerate(
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], 1)}
month_sheets = [s for s in wf.sheetnames if re.fullmatch(r"[A-Z][a-z]{2} '\d\d", s)]


def month_id(label):
    mon, yy = label.split(" '")
    return f"20{yy}-{MONTH_ABBR[mon]:02d}"


def ftext(v):
    if isinstance(v, ArrayFormula):
        return v.text
    return v if isinstance(v, str) and v.startswith("=") else None


def num(v):
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0.0


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


# ---------- Categories (order = month-sheet rows; buckets per decisions) ----------
lists_v = wv["Lists"]
lists_rows = {}
for r in range(4, 31):
    name = lists_v[f"B{r}"].value
    if name:
        lists_rows[name] = (lists_v[f"C{r}"].value, lists_v[f"D{r}"].value)

bp_f, bp_v = wf["Budget Plan"], wv["Budget Plan"]
bp_bucket = {bp_v[f"B{r}"].value: bp_v[f"C{r}"].value for r in range(14, 34) if bp_v[f"B{r}"].value}
BUCKET_MAP = {"Needs": "Needs", "Fun": "Fun", "Needs + Fun": "NeedsFun", "Investment": "Investment",
              "Loan": "Loan", "Savings": "Savings"}
ROLES = {"Fuel": "fuel", "Investments": "investments", "Kameti": "kameti", "Lent": "lent",
         "Repaid (by me)": "repaid"}

dec = wv["Dec '26"]
cat_order = [dec[f"B{r}"].value for r in list(range(18, 35)) + list(range(37, 41))]
categories = []
for i, name in enumerate(cat_order):
    group, lbucket = lists_rows[name]
    bucket = BUCKET_MAP[bp_bucket.get(name, lbucket)]  # Budget Plan bucket wins (decision D6/D7)
    c = {"id": slug(name), "name": name, "group": group, "bucket": bucket, "order": i, "archived": False}
    if name in ROLES:
        c["role"] = ROLES[name]
    categories.append(c)
cat_id = {c["name"]: c["id"] for c in categories}

# ---------- Accounts ----------
accounts = [{"id": slug(dec[f"O{r}"].value), "name": dec[f"O{r}"].value, "order": i, "archived": False}
            for i, r in enumerate(range(26, 33))]
acc_by_row = {r: slug(dec[f"O{r}"].value) for r in range(26, 33)}

PAID = {"Cash/Bank": "cash", "Credit card": "card", "Fuel card": "fuel"}

# ---------- Months + entries ----------
months, entries, expected_months = [], [], {}
CARD_QUEUE_START = "Oct '26"
for seq, label in enumerate(month_sheets):
    f, v = wf[label], wv[label]
    mid = month_id(label)
    table = list(f.tables.values())[0]
    r1, r2 = [int(re.sub(r"\D", "", x)) for x in table.ref.split(":")]

    # Oct '26 queue = only the cells summed in AC4 (others were on the earlier statement)
    oct_queue_rows = set()
    if label == CARD_QUEUE_START:
        oct_queue_rows = {int(x) for x in re.findall(r"G(\d+)", f["AC4"].value)}

    m_entries = []
    for r in range(r1 + 1, r2 + 1):
        item, amt_raw = f[f"F{r}"].value, f[f"G{r}"].value
        if item is None and amt_raw is None:
            continue
        expr = ftext(amt_raw)
        amount = num(v[f"G{r}"].value)
        paid_by = PAID.get(v[f"I{r}"].value, "cash")
        e = {
            "id": f"{mid}-{r}", "monthId": mid, "seq": len(m_entries),
            "item": (item or "").strip() if isinstance(item, str) else str(item or ""),
            "amountExpr": expr[1:] if expr else (repr(amt_raw) if isinstance(amt_raw, float) else str(amt_raw) if isinstance(amt_raw, int) else "0"),
            "amount": amount,
            "categoryId": cat_id.get(v[f"H{r}"].value, ""),
            "paidBy": paid_by,
        }
        j_formula = ftext(f[f"J{r}"].value)
        if paid_by == "card" and not j_formula:
            in_queue = label == CARD_QUEUE_START and r in oct_queue_rows
            if not in_queue:
                e["cardSettledBeforeTracking"] = True
        m_entries.append((r, e))
    entries.extend(e for _, e in m_entries)

    # overrides where the sheet typed a number instead of the standard formula
    month = {
        "id": mid, "label": label, "seq": seq,
        "closed": label != month_sheets[-1],
        "income": {k: num(v[c].value) for k, c in
                   [("salary", "C5"), ("bonus", "C6"), ("carpool", "C7"), ("borrowed", "C9"), ("other", "C10")]},
        "fuelAllowance": num(v["P13"].value),
        "fuelCashedOut": num(v["P16"].value),
        "sadqaGiven": num(v["P21"].value),
        "card": {"statementPaid": bool(v["P9"].value)},
        "balances": {acc_by_row[r]: num(v[f"P{r}"].value) for r in range(26, 33) if v[f"P{r}"].value is not None},
    }
    if v["P8"].value is not None:
        month["card"]["statement"] = num(v["P8"].value)
    if not (ftext(f["P7"].value) or "").startswith("=IF("):
        month["card"]["billPaidOverride"] = num(v["P7"].value)
    if "SadqaRate" not in (ftext(f["C12"].value) or ""):
        month["sadqaOverride"] = num(v["C12"].value)
    if not ftext(f["P19"].value):
        month["sadqaPotOpeningOverride"] = num(v["P19"].value)
    if not ftext(f["C53"].value):
        month["bankLastMonthOverride"] = num(v["C53"].value)
    months.append(month)

    # expected (cached) values
    cells = {k: v[k].value for k in
             ["C11", "C12", "C13", "C35", "C41", "C42", "C47", "C50", "C53", "C54", "C55", "C56", "C57", "C58",
              "C59", "P5", "P6", "P7", "P10", "P13", "P14", "P15", "P19", "P20", "P22", "P33", "P35"]}
    cells = {k: (num(x) if not isinstance(x, str) else 0.0) for k, x in cells.items()}
    cat_totals = {cat_id[v[f"B{r}"].value]: num(v[f"C{r}"].value) for r in list(range(18, 35)) + list(range(37, 41))}
    cat_plans = {cat_id[v[f"B{r}"].value]: num(v[f"D{r}"].value) for r in list(range(18, 35)) + list(range(37, 41))}
    flags = {e["id"]: bool(v[f"J{r}"].value) for r, e in m_entries}
    expected_months[mid] = {"cells": cells, "categoryTotals": cat_totals, "categoryPlans": cat_plans,
                            "cardPaid": flags}

# ---------- Budget plan ----------
plan_lines = []
for r in range(14, 33):
    name = bp_v[f"B{r}"].value
    if name in cat_id:
        plan_lines.append({"categoryId": cat_id[name], "yourAmount": num(bp_v[f"D{r}"].value)})
# Budget Plan D3 is "=<salary>+<fuel>"; read both parts from the sheet
_parts = [float(x) for x in re.findall(r"[\d.]+", str(bp_f["D3"].value))]
_base_salary, _base_fuel = (_parts + [0, 0])[:2] if len(_parts) >= 2 else (num(bp_v["D3"].value), 0.0)
plan = {"baseSalary": _base_salary, "baseFuel": _base_fuel,
        "pct": {"needs": num(bp_v["C6"].value), "fun": num(bp_v["C7"].value),
                "invest": num(bp_v["C8"].value), "savings": num(bp_v["C9"].value)},
        "lines": plan_lines}

# ---------- Debts ----------
dt = wv["Debt Tracker"]
debts = []
for r in range(7, 41):
    if dt[f"C{r}"].value is None:
        continue
    d = {"id": f"debt-{r}", "date": dt[f"B{r}"].value.date().isoformat(), "person": dt[f"C{r}"].value,
         "type": dt[f"D{r}"].value, "amount": num(dt[f"E{r}"].value)}
    if isinstance(dt[f"F{r}"].value, datetime.datetime):
        d["dueBy"] = dt[f"F{r}"].value.date().isoformat()
    if dt[f"G{r}"].value:
        d["note"] = dt[f"G{r}"].value
    debts.append(d)

settings = {
    "sadqaRate": num(lists_v["K4"].value), "defaultFuelAllowance": num(lists_v["K5"].value),
    "cardTolerance": 1, "cardPoolStartMonthId": "2026-12", "cardOpeningCredit": 0,
    "countedFromMonthId": "2026-01", "reconStartMonthId": "2026-06", "reconTolerance": 2000,
    "statementDay": 4, "cashViewFromMonthId": "2026-12",
}
advisor = {"debtPaybackMonths": 6, "cuts": [
    {"key": "fuel", "label": "Fuel: carpool one more day a week, cash out unused fuel card", "categoryIds": ["fuel"], "pct": 0.10},
    {"key": "food", "label": "Skip 1 in 5 restaurant / KFC visits", "categoryIds": ["food-eating-out"], "pct": 0.20},
    {"key": "oneoff", "label": "Fixed monthly amount for gifts, Eid and trips", "categoryIds": ["shopping", "gifts-occasions", "travel"], "pct": 0.15},
    {"key": "shopping", "label": "Wait 30 days before non-essential buys", "categoryIds": ["shopping"], "pct": 0.25},
    {"key": "personal", "label": "Trim personal expenses a little", "categoryIds": ["personal-expenses"], "pct": 0.10},
]}

seed = {"schemaVersion": 1, "exportedAt": datetime.datetime.now().isoformat(timespec="seconds"),
        "settings": settings, "categories": categories, "accounts": accounts, "months": months,
        "entries": entries, "debts": debts, "plan": plan, "advisor": advisor}

# ---------- Expected: dashboard, plan, debts, advisor ----------
dv = wv["Dashboard"]
dash_rows = {dv[f"B{r}"].value: r for r in range(5, 48) if dv[f"B{r}"].value}
expected_dash = {lbl: {"total": dv[f"R{r}"].value, "avg": dv[f"S{r}"].value} for lbl, r in dash_rows.items()}
expected_plan = {
    "budgets": {k: num(bp_v[c].value) for k, c in [("needs", "D6"), ("fun", "D7"), ("invest", "D8"), ("savings", "D9")]},
    "yourTotals": {"needs": num(bp_v["E6"].value), "fun": num(bp_v["E7"].value)},
    "factors": {"needs": num(bp_v["F6"].value), "fun": num(bp_v["F7"].value)},
    "lines": {(cat_id.get(bp_v[f"B{r}"].value) or "savings"): {
        "plan": num(bp_v[f"E{r}"].value), "avg3": num(bp_v[f"G{r}"].value),
        "step1": num(bp_v[f"H{r}"].value), "step2": num(bp_v[f"I{r}"].value)} for r in range(14, 34)},
}
expected_debts = {"owedToMe": num(dt["K3"].value), "iOwe": num(dt["N3"].value), "net": num(dt["Q3"].value),
                  "people": {dt[f"J{r}"].value: {"lent": num(dt[f"K{r}"].value), "gotBack": num(dt[f"L{r}"].value),
                                                 "borrowed": num(dt[f"M{r}"].value), "iRepaid": num(dt[f"N{r}"].value),
                                                 "status": dt[f"Q{r}"].value}
                             for r in range(7, 41) if dt[f"J{r}"].value}}
av = wv["Advisor"]
expected_advisor = {f"D{r}": av[f"D{r}"].value for r in range(5, 44)
                    if isinstance(av[f"D{r}"].value, (int, float))}
expected_advisor["C15"] = av["C15"].value

json.dump(seed, open(f"{OUT}/seed.json", "w"), indent=1, ensure_ascii=False)
json.dump({"months": expected_months, "dashboard": expected_dash, "plan": expected_plan,
           "debts": expected_debts, "advisor": expected_advisor},
          open(f"{OUT}/expected.json", "w"), indent=1, ensure_ascii=False, default=str)
print(f"months={len(months)} entries={len(entries)} debts={len(debts)} categories={len(categories)}")
print("card entries in queue:", sum(1 for e in entries if e["paidBy"] == "card" and not e.get("cardSettledBeforeTracking")))
