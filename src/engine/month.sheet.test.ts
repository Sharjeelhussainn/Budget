// Sections 2–6: every month's results must match the Excel sheet's own cached values.
import { describe, expect, it } from 'vitest'
import { computeAll, type MonthResult } from './month'
import { evalAmount } from './expr'
import { describeSheet, loadExpected, loadSeed, loadSpot } from './testdata'

const CELL_MAP: Record<string, keyof MonthResult> = {
  C11: 'totalIncome', C12: 'sadqa', C13: 'moneyToUse', C35: 'totalSpending', C41: 'totalSavedLoans',
  C42: 'check', C47: 'leftAfterSpending', C50: 'cashLeft',
  C53: 'bankLastMonth', C54: 'moneyIn', C55: 'paidFromBank', C56: 'lastCardBill', C57: 'expectedInBank',
  C58: 'bankTotal', C59: 'difference',
  P5: 'unpaidFromLast', P6: 'cardSpend', P7: 'billPaid', P10: 'totalCardDue',
  P13: 'fuelCard', P14: 'fuelUsed', P15: 'fuelLeft',
  P19: 'potFromLast', P20: 'potAdded', P22: 'potNow', P33: 'bankTotal', P35: 'freeMoney',
}

describeSheet('month calculations vs Budget_Sheet_Final.xlsx', () => {
  const data = loadSeed()
  const exp = loadExpected()
  const out = computeAll(data)

  it('imports all months and entries', () => {
    expect(out.months).toHaveLength(15)
    expect(data.entries).toHaveLength(loadSpot().entries)
  })

  it('every typed maths amount evaluates to the sheet value', () => {
    for (const e of data.entries) expect(evalAmount(e.amountExpr), `${e.id} ${e.amountExpr}`).toBeCloseTo(e.amount, 6)
  })

  for (const m of data.months) {
    describe(m.label, () => {
      const r = out.byId[m.id]
      const e = exp.months[m.id]

      it('income, categories, summary, card, fuel, sadqa and bank cells match', () => {
        for (const [cell, key] of Object.entries(CELL_MAP)) {
          expect(r[key] as number, `${m.label} ${cell} (${key})`).toBeCloseTo(e.cells[cell], 2)
        }
      })

      it('category totals match', () => {
        for (const [cat, v] of Object.entries(e.categoryTotals))
          expect(r.categoryTotals[cat], `${m.label} ${cat}`).toBeCloseTo(v as number, 2)
      })

      it('card paid flags match entry by entry', () => {
        for (const [id, v] of Object.entries(e.cardPaid)) expect(out.cardPaid[id] ?? false, id).toBe(v)
      })
    })
  }
})

describeSheet("cash view and headline on the real Dec '26 (figures kept in private/spot.json)", () => {
  const S = loadSpot()
  const r = computeAll(loadSeed()).byId['2026-12']
  it('cash view: money to use after the card bill, spent from salary, left', () => {
    expect(Math.round(r.billPaid)).toBe(S.dec.billPaid)
    expect(Math.round(r.moneyAfterCard)).toBe(S.dec.moneyAfterCard)
    expect(Math.round(r.spentNow)).toBe(S.dec.spentNow)
    expect(Math.round(r.left)).toBe(S.dec.left)
  })
  it('headline: money you have = bank balances − card still owed', () => {
    expect(r.haveNowFromBalances).toBe(true)
    expect(Math.round(r.haveNow)).toBe(S.dec.haveNow)
    expect(Math.round(r.haveNow)).toBe(Math.round(r.freeMoney))
    expect(r.fuelLeft).toBe(S.dec.fuelLeft)
  })
})

describeSheet('past months: where you stood at month end', () => {
  it("bank minus card owed at month end (from the first sheet), matching that sheet's own Balance row", () => {
    const S = loadSpot()
    const c = computeAll(loadSeed())
    for (const [id, v] of Object.entries(S.endPosition)) expect(Math.round(c.byId[id].endPosition!.value), id).toBe(v)
    expect(c.byId['2026-11'].endPosition!.source).toBe('recorded')
    expect(c.byId['2026-04'].endPosition).toBeUndefined() // no bank balances recorded
    expect(c.byId['2026-12'].endPosition).toBeUndefined() // current month uses Money you have
  })
})
