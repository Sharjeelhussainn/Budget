#!/usr/bin/env bash
# Rebuilds the personal history backup from the private sources (nothing here goes to git).
#   private/Budget_Sheet_Final.xlsx  -> main import
#   private/Budget_Sheet_first.xlsx  -> card owed at month end (May–Nov '26)
#   private/statements_2026.json     -> card statements from SMS (always paid in full)
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -I tools/import_xlsx.py private/Budget_Sheet_Final.xlsx private
python3 -I tools/import_first_sheet_card_owed.py private/Budget_Sheet_first.xlsx private/seed.json
python3 -I tools/apply_statements.py private/seed.json private/statements_2026.json private/history.json
echo "history: private/history.json"
