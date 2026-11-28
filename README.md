# Budget

A personal PKR budgeting app that works offline on iPhone (add it to the Home Screen from Safari).
It replicates a personal Excel budget sheet: monthly income and expenses, credit card FIFO matching,
fuel card, Sadqa pot, bank reconciliation, budget plan, dashboard, debt tracker and advisor.

**Privacy:** all data is stored only on the device (IndexedDB). This repository contains code only;
no personal data. Back up from More → Save backup file.

## Develop

```bash
npm install
npm test          # calculation tests (sheet-comparison tests run only when private/ fixtures exist)
npm run dev       # local dev server
npm run build     # production build in dist/ (deployed to GitHub Pages by .github/workflows/deploy.yml)
```
