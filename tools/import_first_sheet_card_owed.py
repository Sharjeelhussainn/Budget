"""Adds 'card owed at month end' for May–Nov '26 from the first budget sheet (Budget_Sheet.xlsx).

The first sheet's month tabs have a Bank Balances block whose 'Balance' = bank total − card purchases still owed.
So card owed at month end = bank total − Balance. Usage:
  python3 -I tools/import_first_sheet_card_owed.py <first.xlsx> <seed.json>   (updates seed.json in place)
"""
import json, sys
import openpyxl

FIRST, SEED = sys.argv[1], sys.argv[2]
wv = openpyxl.load_workbook(FIRST, data_only=True)
TABS = {"May '26": "2026-05", "June '26": "2026-06", "July '26 ": "2026-07", "August '26": "2026-08",
        "September '26": "2026-09", "October '26": "2026-10", "November '26": "2026-11"}
seed = json.load(open(SEED))
months = {m["id"]: m for m in seed["months"]}
for tab, mid in TABS.items():
    ws = wv[tab]
    total = balance = None
    for r in range(30, 46):
        label = str(ws[f"N{r}"].value or "").strip()
        if label.startswith("Total"): total = ws[f"P{r}"].value
        if label == "Balance": balance = ws[f"P{r}"].value
    owed = round(total - balance, 2)
    months[mid]["cardOwedAtEnd"] = owed
    print(f"{mid}: card owed at month end {owed}")
json.dump(seed, open(SEED, "w"), indent=1, ensure_ascii=False)
