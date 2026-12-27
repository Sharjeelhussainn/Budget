"""One-off importer: Budget_Sheet_Final.xlsx -> app backup JSON + expected values for tests.

Usage: python3 -I tools/import_xlsx.py <xlsx> <out_dir>
Writes <out_dir>/seed.json (app data, importable backup) and <out_dir>/expected.json
(the sheet's own cached results, used by the unit tests).
Personal data: keep <out_dir> out of git and out of the deployed app.
"""
import json, os, re, sys, datetime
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


def label_rows(ws, col, first_row=1, last_row=120):
    """Map each label in a column to its row (first occurrence), so the importer survives inserted rows."""
    out = {}
    for r in range(first_row, last_row + 1):
        v = ws[f"{col}{r}"].value
        if isinstance(v, str) and v.strip() and v.strip() not in out:
            out[v.strip()] = r
    return out


def find(rows, *names, startswith=False):
    for n in names:
        for k, r in rows.items():
            if (k.startswith(n) if startswith else k == n):
                return r
    raise KeyError(f"label not found: {names}")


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

dec = wv[month_sheets[-1]]
_B = label_rows(dec, "B")
_spend_rows = list(range(find(_B, "Category") + 1, find(_B, "Total spending")))
_saved_rows = list(range(find(_B, "Total spending") + 1, find(_B, "Total saved / loans")))
_saved_rows = [r for r in _saved_rows if dec[f"B{r}"].value]
cat_order = [dec[f"B{r}"].value for r in _spend_rows + _saved_rows]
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
_O = label_rows(dec, "O")
_acc_rows = list(range(find(_O, "Bank") + 1, find(_O, "Total")))
accounts = [{"id": slug(dec[f"O{r}"].value), "name": dec[f"O{r}"].value, "order": i, "archived": False}
            for i, r in enumerate(_acc_rows)]

# accounts that older months used but the latest month no longer lists: keep them, archived, so history still shows them
for _lbl in month_sheets:
    _o = label_rows(wv[_lbl], "O")
    for r in range(find(_o, "Bank") + 1, find(_o, "Total")):
        _n = wv[_lbl][f"O{r}"].value
        if _n and slug(_n) not in {a["id"] for a in accounts}:
            accounts.append({"id": slug(_n), "name": _n, "order": len(accounts), "archived": True})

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

    # find every row by its label (the sheet's layout can change)
    B, O = label_rows(f, "B"), label_rows(f, "O")
    cB = lambda *n, **k: f"C{find(B, *n, **k)}"
    cO = lambda *n, **k: f"P{find(O, *n, **k)}"
    acc_rows = list(range(find(O, "Bank") + 1, find(O, "Total")))
    closed_cell = v["E1"].value if f["D1"].value == "Closed" else None

    month = {
        "id": mid, "label": label, "seq": seq,
        "closed": bool(closed_cell) if closed_cell is not None else label != month_sheets[-1],
        "income": {k: num(v[cB(n)].value) for k, n in
                   [("salary", "Salary"), ("bonus", "Bonus"), ("carpool", "Carpool"), ("borrowed", "Borrowed"), ("other", "Other")]},
        "fuelAllowance": num(v[cO("Allowance")].value),
        "fuelCashedOut": num(v[cO("Cashed out")].value),
        "sadqaGiven": num(v[cO("Given")].value),
        "card": {"statementPaid": bool(v[cO("Statement paid")].value)},
        "balances": {slug(f[f"O{r}"].value): num(v[f"P{r}"].value) for r in acc_rows if f[f"O{r}"].value and v[f"P{r}"].value is not None},
    }
    if v[cO("New statement (4th)")].value is not None:
        month["card"]["statement"] = num(v[cO("New statement (4th)")].value)
    if not (ftext(f[cO("Bill paid this month")].value) or "").startswith("=IF("):
        month["card"]["billPaidOverride"] = num(v[cO("Bill paid this month")].value)
    if "SadqaRate" not in (ftext(f[cB("Sadqa", startswith=True)].value) or ""):
        month["sadqaOverride"] = num(v[cB("Sadqa", startswith=True)].value)
    if not ftext(f[cO("From last month")].value):
        month["sadqaPotOpeningOverride"] = num(v[cO("From last month")].value)
    if not ftext(f[cB("Bank last month")].value):
        month["bankLastMonthOverride"] = num(v[cB("Bank last month")].value)
    if "Received, counting later" in O and num(v[cO("Received, counting later")].value):
        month["parked"] = num(v[cO("Received, counting later")].value)
    if "Card owed at month end" in O and v[cO("Card owed at month end")].value is not None:
        month["cardOwedAtEnd"] = num(v[cO("Card owed at month end")].value)
    if any(k.startswith("Savings Accounts") for k in O):
        month["savings"] = {slug(f[f"O{r}"].value): num(v[f"P{r}"].value)
                            for r in range(find(O, "Account") + 1, find(O, "Total savings")) if f[f"O{r}"].value}
    months.append(month)

    # expected (cached) values, keyed by the original cell names the tests use
    where = {
        "C11": cB("Total income"), "C12": cB("Sadqa", startswith=True), "C13": cB("Money to use"),
        "C35": cB("Total spending"), "C41": cB("Total saved / loans"), "C42": cB("Check", startswith=True),
        "C47": cB("Left after spending"), "C50": cB("Cash left"),
        "C53": cB("Bank last month"), "C54": cB("Money in"), "C55": cB("− Paid from bank"), "C56": cB("− Last card bill"),
        "C57": cB("Expected in bank"), "C58": cB("Actual in bank", startswith=True), "C59": cB("Difference"),
        "P5": cO("Unpaid from last months"), "P6": cO("Card spend this month"), "P7": cO("Bill paid this month"),
        "P10": cO("Total card bill due"), "P13": cO("Allowance"), "P14": cO("Used"), "P15": cO("Left on card"),
        "P19": cO("From last month"), "P20": cO("Added"), "P22": cO("Pot now"), "P33": cO("Total"), "P35": cO("Free money"),
    }
    cells = {k: (num(v[c].value) if not isinstance(v[c].value, str) else 0.0) for k, c in where.items()}
    cat_rows = list(range(find(B, "Category") + 1, find(B, "Total spending"))) + \
        [r for r in range(find(B, "Total spending") + 1, find(B, "Total saved / loans")) if f[f"B{r}"].value]
    cat_totals = {cat_id[v[f"B{r}"].value]: num(v[f"C{r}"].value) for r in cat_rows}
    cat_plans = {cat_id[v[f"B{r}"].value]: num(v[f"D{r}"].value) for r in cat_rows}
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

# ---------- Savings accounts and funds (sheet layout from Jan '27) ----------
# <out_dir>/already_had.json (optional): {account id: amount held before the first recorded month}
savings_accounts, funds = [], []
if months[-1].get("savings"):
    _hp = os.path.join(OUT, "already_had.json")
    _had = json.load(open(_hp)) if os.path.exists(_hp) else {}
    for i, r in enumerate(range(find(_O, "Account") + 1, find(_O, "Total savings"))):
        savings_accounts.append({"id": slug(dec[f"O{r}"].value), "name": dec[f"O{r}"].value, "order": i,
                                 "alreadyHad": _had.get(slug(dec[f"O{r}"].value), 0)})
    for i, r in enumerate(range(find(_O, "Fund") + 1, find(_O, "Total invested"))):
        keys = [str(dec[f"{c}{r}"].value) for c in ("AC", "AD") if dec[f"{c}{r}"].value]
        if not keys:
            continue  # "Other" = whatever matches no fund
        logged = sum(e["amount"] for e in entries if e["categoryId"] == "investments"
                     and any(k.lower() in e["item"].lower() for k in keys))
        funds.append({"id": slug(dec[f"O{r}"].value), "name": dec[f"O{r}"].value, "order": i, "keywords": keys,
                      "unlogged": round(num(dec[f"P{r}"].value) - logged, 2)})
    # an account that is savings now is savings in every month
    _sids = {a["id"] for a in savings_accounts}
    accounts = [a for a in accounts if a["id"] not in _sids]
    _addon = {m["id"]: dict(m["savings"]) for m in months if m.get("savings")}
    for m in months:
        for k in _sids & set(m["balances"]):
            m.setdefault("savings", {})[k] = m["balances"].pop(k)
    json.dump({"kind": "budget-savings", "savingsAccounts": savings_accounts, "funds": funds,
               "savings": _addon},
              open(f"{OUT}/savings_addon.json", "w"), indent=1, ensure_ascii=False)

seed = {"schemaVersion": 1, "exportedAt": datetime.datetime.now().isoformat(timespec="seconds"),
        "settings": settings, "categories": categories, "accounts": accounts, "savingsAccounts": savings_accounts, "funds": funds, "months": months,
        "entries": entries, "debts": debts, "plan": plan, "advisor": advisor}

# ---------- Expected: dashboard, plan, debts, advisor ----------
dv = wv["Dashboard"]
dash_rows = {dv[f"B{r}"].value: r for r in range(5, 48) if dv[f"B{r}"].value}
_tc, _ac = [next(c.column_letter for c in dv[4] if c.value == h) for h in ("Total", "Avg per month")]
expected_dash = {lbl: {"total": dv[f"{_tc}{r}"].value, "avg": dv[f"{_ac}{r}"].value} for lbl, r in dash_rows.items()}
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
