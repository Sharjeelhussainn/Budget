// Hand-made cases for sections 2–6 (no personal data needed).
import { describe, expect, it } from 'vitest'
import { computeCardQueue, statementMonthFor } from './card'
import { evalAmount } from './expr'
import { computeAll } from './month'
import { computeDebts } from './summary'
import type { AppData, Entry, Month } from './types'

function month(id: string, seq: number, over: Partial<Month> = {}): Month {
  return {
    id, label: id, seq, closed: true,
    income: { salary: 100000, bonus: 0, carpool: 0, borrowed: 0, other: 0 },
    fuelAllowance: 28500, fuelCashedOut: 0, sadqaGiven: 0,
    card: { statementPaid: false }, balances: {}, ...over,
  }
}
let n = 0
function entry(monthId: string, amount: number, categoryId: string, paidBy: Entry['paidBy'] = 'cash', extra: Partial<Entry> = {}): Entry {
  n++
  return { id: `e${n}`, monthId, seq: n, item: `item ${n}`, amountExpr: String(amount), amount, categoryId, paidBy, ...extra }
}
function app(months: Month[], entries: Entry[]): AppData {
  return {
    schemaVersion: 1,
    settings: {
      sadqaRate: 0.02, defaultFuelAllowance: 28500, cardTolerance: 1, cardPoolStartMonthId: months[0].id,
      cardOpeningCredit: 0, countedFromMonthId: months[0].id, reconStartMonthId: months[0].id, reconTolerance: 2000,
    },
    categories: [
      { id: 'fuel', name: 'Fuel', group: 'Spending', bucket: 'Needs', role: 'fuel', order: 0, archived: false },
      { id: 'food', name: 'Food & Eating Out', group: 'Spending', bucket: 'NeedsFun', order: 1, archived: false },
      { id: 'investments', name: 'Investments', group: 'Investment', bucket: 'Investment', role: 'investments', order: 2, archived: false },
      { id: 'kameti', name: 'Kameti', group: 'Investment', bucket: 'Investment', role: 'kameti', order: 3, archived: false },
      { id: 'lent', name: 'Lent', group: 'Loan', bucket: 'Loan', role: 'lent', order: 4, archived: false },
    ],
    accounts: [], months, entries, debts: [],
    plan: { baseSalary: 0, baseFuel: 0, pct: { needs: 0.5, fun: 0.1, invest: 0.3, savings: 0.1 }, lines: [] },
    advisor: { cuts: [], debtPaybackMonths: 6 },
  }
}

describe('amount maths', () => {
  it.each([['540+100', 640], ['-(890)', -890], ['1550-500-500', 550], ['2*3+1', 7], ['1,200', 1200], ['10/4', 2.5], ['=397+3+2', 402]])(
    '%s = %d', (s, v) => expect(evalAmount(s)).toBe(v))
  it.each(['', 'abc', '5+', '(5', '5)', '2**3'])('rejects %j', (s) => expect(evalAmount(s)).toBeNaN())
})

describe('income, sadqa and category totals (section 2)', () => {
  const m = month('2026-01', 0, { income: { salary: 100000, bonus: 10000, carpool: 5000, borrowed: 2000, other: 1000 } })
  const r = computeAll(app([m], [entry('2026-01', 12000, 'fuel'), entry('2026-01', 3000, 'food'), entry('2026-01', 10000, 'kameti'), entry('2026-01', 4000, 'lent')])).byId['2026-01']
  it('total income leaves out carpool', () => expect(r.totalIncome).toBe(100000 + 10000 + 28500 + 2000 + 1000))
  it('sadqa is 2% of salary + bonus only', () => expect(r.sadqa).toBe(2200))
  it('fuel actual is netted by carpool', () => expect(r.categoryTotals.fuel).toBe(7000))
  it('summary', () => {
    expect(r.totalSpending).toBe(10000)
    expect(r.totalSavedLoans).toBe(14000)
    expect(r.leftAfterSpending).toBe(r.moneyToUse - 10000)
    expect(r.cashLeft).toBe(r.moneyToUse - 10000 - 10000 - 4000)
    expect(r.check).toBe(0)
  })
  it('an entry with an unknown category makes the check non-zero and warns', () => {
    const r2 = computeAll(app([month('2026-01', 0)], [entry('2026-01', 500, 'nope')])).byId['2026-01']
    expect(r2.check).toBe(500)
    expect(r2.warnings.some((w) => w.kind === 'validation')).toBe(true)
  })
})

describe('credit card FIFO (section 3)', () => {
  const months = [month('2026-11', 0, { card: { statementPaid: true, statement: 10000 } }), month('2026-12', 1)]
  it('pays entries in order while the running total fits the pool (+1 tolerance), then stops', () => {
    const es = [entry('2026-11', 6000, 'food', 'card'), entry('2026-11', 4001, 'food', 'card'), entry('2026-11', 500, 'food', 'card'), entry('2026-12', 100, 'food', 'card')]
    const c = computeAll(app(months, es))
    expect(es.map((e) => c.cardPaid[e.id])).toEqual([true, true, false, false])
    expect(c.byId['2026-11'].cardSpend).toBe(500)
    expect(c.byId['2026-12'].unpaidFromLast).toBe(500)
    expect(c.byId['2026-12'].billPaid).toBe(10000)
    expect(c.byId['2026-12'].totalCardDue).toBe(600)
  })
  it('a refund (negative amount) frees room for later entries', () => {
    const es = [entry('2026-11', 9000, 'food', 'card'), entry('2026-11', 2000, 'food', 'card'), entry('2026-11', -2000, 'food', 'card'), entry('2026-11', 1000, 'food', 'card')]
    const c = computeAll(app(months, es))
    expect(es.map((e) => c.cardPaid[e.id])).toEqual([true, false, true, true])
  })
  it('settled-before-tracking entries are paid and do not use the pool', () => {
    const es = [entry('2026-11', 50000, 'food', 'card', { cardSettledBeforeTracking: true }), entry('2026-11', 9000, 'food', 'card')]
    const c = computeAll(app(months, es))
    expect(es.map((e) => c.cardPaid[e.id])).toEqual([true, true])
  })
  it('non-card entries are never marked paid', () => {
    const e = entry('2026-11', 100, 'food', 'cash')
    expect(computeAll(app(months, [e])).cardPaid[e.id]).toBeUndefined()
  })
  it('override for bill paid wins over the formula', () => {
    const ms = [month('2026-11', 0, { card: { statementPaid: true, statement: 10000 } }), month('2026-12', 1, { card: { statementPaid: false, billPaidOverride: 123 } })]
    expect(computeCardQueue(ms, [], app(ms, []).settings).billPaidByMonth['2026-12']).toBe(123)
  })
})

describe('optional purchase dates', () => {
  it('statement on the 4th covers the 5th of last month to the 4th', () => {
    expect(statementMonthFor('2026-11-04')).toBe('2026-11')
    expect(statementMonthFor('2026-11-05')).toBe('2026-12')
    expect(statementMonthFor('2026-12-20')).toBe('2027-01')
  })
  it('a dated purchase is paid once its statement is ticked, and uses up pool before undated ones', () => {
    const ms = [month('2026-11', 0, { card: { statementPaid: true, statement: 5000 } }), month('2026-12', 1)]
    const dated = entry('2026-11', 4500, 'food', 'card', { date: '2026-11-02' })
    const undated = entry('2026-11', 1000, 'food', 'card')
    const laterDated = entry('2026-11', 300, 'food', 'card', { date: '2026-11-10' }) // on the Dec statement, not ticked
    const c = computeAll(app(ms, [undated, dated, laterDated]))
    expect(c.cardPaid[dated.id]).toBe(true)
    expect(c.cardPaid[undated.id]).toBe(false) // only 500 (+1) left in the pool
    expect(c.cardPaid[laterDated.id]).toBe(false)
  })
})

describe('fuel card, sadqa pot and bank (sections 4–6)', () => {
  const ms = [
    month('2026-11', 0, { sadqaGiven: 500, balances: { a: 50000, b: 10000 }, fuelCashedOut: 1000 }),
    month('2026-12', 1, { balances: {} }),
    month('2027-01', 2, { balances: { a: 1 } }),
  ]
  const es = [entry('2026-11', 20000, 'fuel', 'fuel'), entry('2026-11', 30000, 'fuel', 'fuel')]
  const c = computeAll(app(ms, es))
  const nov = c.byId['2026-11']
  it('fuel card used / left (never below 0)', () => {
    expect(nov.fuelUsed).toBe(50000)
    expect(nov.fuelLeft).toBe(0)
  })
  it('sadqa pot carries forward', () => {
    expect(nov.potNow).toBe(2000 - 500)
    expect(c.byId['2026-12'].potFromLast).toBe(1500)
    expect(c.byId['2026-12'].potNow).toBe(3500)
  })
  it('bank totals and reconciliation', () => {
    expect(nov.bankTotal).toBe(60000)
    expect(nov.moneyIn).toBe(nov.moneyToUse + nov.sadqa - 500 - 0 + 1000)
    expect(nov.expectedInBank).toBe(nov.bankLastMonth + nov.moneyIn + nov.paidFromBank + nov.lastCardBill)
    expect(nov.difference).toBe(60000 - nov.expectedInBank)
  })
  it('bank last month falls back to expected when last month has no balances', () => {
    expect(c.byId['2027-01'].bankLastMonth).toBe(c.byId['2026-12'].expectedInBank)
  })
  it('warns only when the difference is over ±2,000', () => {
    expect(nov.warnings.some((w) => w.kind === 'reconciliation')).toBe(Math.abs(nov.difference) > 2000)
  })
})

describe('debt status (section 9)', () => {
  it('settled / owes me / overdue / I owe', () => {
    const d = computeDebts([
      { id: '1', date: '2026-01-01', person: 'A', type: 'Lent', amount: 100 },
      { id: '2', date: '2026-01-02', person: 'A', type: 'Got back', amount: 100 },
      { id: '3', date: '2026-01-01', person: 'B', type: 'Lent', amount: 50, dueBy: '2026-12-31' },
      { id: '4', date: '2026-01-01', person: 'C', type: 'Lent', amount: 50, dueBy: '2026-07-01' },
      { id: '5', date: '2026-01-01', person: 'D', type: 'Borrowed', amount: 70 },
    ], '2026-11-28')
    expect(d.people.map((p) => p.status)).toEqual(['Settled', 'Owes me', 'Owes me — overdue', 'I owe'])
    expect([d.owedToMe, d.iOwe, d.net]).toEqual([100, 70, 30])
  })
})

describe('cash view (decided 29 Nov): card bill comes out of money to use', () => {
  const ms = [
    month('2026-11', 0, { card: { statementPaid: true, statement: 5000 } }),
    month('2026-12', 1, { card: { statementPaid: false } }),
  ]
  const nov = [entry('2026-11', 5000, 'food', 'card'), entry('2026-11', 2000, 'food', 'cash')]
  const dec = [entry('2026-12', 1500, 'food', 'card'), entry('2026-12', 1000, 'food', 'cash'), entry('2026-12', 3000, 'kameti', 'cash')]
  const data = app(ms, [...nov, ...dec])
  data.settings.cashViewFromMonthId = '2026-11'
  const c = computeAll(data)
  const n = c.byId['2026-11']
  const d = c.byId['2026-12']
  it('card purchases count when the bill is paid, not when bought', () => {
    expect(n.moneyAfterCard).toBe(n.moneyToUse) // nothing paid in Nov
    expect(n.spentNow).toBe(2000)
    expect(n.left).toBe(n.moneyToUse - 2000)
    expect(d.moneyAfterCard).toBe(d.moneyToUse - 5000) // Nov statement paid from Dec salary
    expect(d.spentNow).toBe(1000)
    expect(d.left).toBe(d.moneyToUse - 5000 - 1000 - 3000)
  })
  it('every rupee is counted exactly once across the two months', () => {
    const spentTotal = 5000 + 2000 + 1500 + 1000 + 3000
    const unpaidOnCard = 1500 // Dec card purchase, still on the card
    expect(n.moneyToUse + d.moneyToUse - n.left - d.left).toBe(spentTotal - unpaidOnCard)
  })
  it('category totals still include card purchases (for plan bars)', () => {
    expect(d.categoryTotals.food).toBe(2500)
  })
  it('months before the switch keep the sheet figure', () => {
    const d2 = { ...data, settings: { ...data.settings, cashViewFromMonthId: '2026-12' } }
    expect(computeAll(d2).byId['2026-11'].left).toBe(computeAll(d2).byId['2026-11'].cashLeft)
  })
})

describe('received early, counting later (parked)', () => {
  it('explains the extra bank money now, and counts it as income next month without double counting', () => {
    const ms = [
      month('2026-12', 0, { balances: { a: 0 } }),
      month('2027-01', 1),
    ]
    const base = app(ms, [])
    const c0 = computeAll(base).byId['2026-12']
    const extra = 4000 // carpool + dividend landed after the 25th
    const dec = { ...ms[0], balances: { a: c0.expectedInBank + extra } }
    // without parking: bank looks off by 4,000
    expect(computeAll(app([dec, ms[1]], [])).byId['2026-12'].difference).toBeCloseTo(extra, 6)
    // parked in Dec: difference 0 and not counted in money you have
    const decParked = { ...dec, parked: extra }
    const c1 = computeAll(app([decParked, ms[1]], []))
    expect(c1.byId['2026-12'].difference).toBeCloseTo(0, 6)
    expect(c1.byId['2026-12'].haveNow).toBeCloseTo(dec.balances.a - extra, 6)
    // Jan: the 4,000 was already in the bank in Dec. Jan's real balance = Dec balance + Jan's salary flows only.
    const janPlain = computeAll(app([decParked, ms[1]], [])).byId['2027-01']
    const realJanBank = dec.balances.a + (janPlain.moneyIn + janPlain.paidFromBank + janPlain.lastCardBill)
    const jan = { ...ms[1], income: { ...ms[1].income, other: extra }, balances: { a: realJanBank } }
    const c2 = computeAll(app([decParked, jan], [])).byId['2027-01']
    expect(c2.parkedFromLast).toBe(extra)
    expect(c2.difference).toBeCloseTo(0, 6) // counted once as Jan income, bank still balances
    expect(c2.totalIncome).toBe(100000 + 28500 + extra)
  })
})
