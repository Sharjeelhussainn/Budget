"""Applies credit card statement amounts (from SMS) to a backup JSON.

statements.json maps a month id ('2026-06') to the statement issued in that month (due on the 25th).
Each statement goes in that month's "New statement (4th)", ticked as paid; the bill paid in the NEXT month then
follows from it (the app's normal rule), so any typed-in "bill paid" overrides from those months are removed.
Usage: python3 -I tools/apply_statements.py <in.json> <statements.json> <out.json>
"""
import json, sys
src, st_path, out = sys.argv[1:4]
d = json.load(open(src)); st = json.load(open(st_path))
months = sorted(d["months"], key=lambda m: m["seq"])
ids = [m["id"] for m in months]
for mid, amount in st.items():
    if mid.startswith("_") or mid not in ids: continue
    m = months[ids.index(mid)]
    m["card"]["statement"] = amount
    m["card"]["statementPaid"] = True
    if ids.index(mid) + 1 < len(months):
        nxt = months[ids.index(mid) + 1]
        nxt["card"].pop("billPaidOverride", None)
json.dump(d, open(out, "w"), indent=1, ensure_ascii=False)
print("applied", len([k for k in st if not k.startswith('_')]), "statements")
