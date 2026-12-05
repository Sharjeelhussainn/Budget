// Sections 7–10 vs the Excel sheet. The sheet now uses the app's rules (closed months, cash view from Dec '26),
// then checks what the app's 'closed' rule changes.
import { expect, it } from 'vitest'
import { computeAll } from './month'
import { computeAdvisor, computeDashboard, computeDebts, computePlan } from './summary'
import { describeSheet, loadExpected, loadSeed, loadSpot } from './testdata'

describeSheet('dashboard, plan, debts, advisor vs Budget_Sheet_Final.xlsx', () => {
  const data = loadSeed()
  const exp = loadExpected()
  const c = computeAll(data)
  const dash0 = computeDashboard(data, c, 'closed')
  const plan = computePlan(data, dash0)
  const dash = computeDashboard(data, c, 'closed', plan.planByCat)
  const debts = computeDebts(data.debts, '2026-11-28')
  const nameToId = Object.fromEntries(data.categories.map((x) => [x.name, x.id]))

  const LABEL_TO_ROW: Record<string, string> = {
    Income: 'income', 'Sadqa set aside (2%)': 'sadqa', 'Money to use': 'moneyToUse', 'Total spending': 'totalSpending',
    'Cash left this month': 'cashLeft', 'Card bill to pay (end of month)': 'cardDue', 'Card bill paid this month': 'cardPaid',
    'Bank balances (end of month)': 'bank', 'Free money (banks − card bill to pay)': 'freeMoney',
    'Sadqa pot (still to give)': 'sadqaPot',
  }

  it('dashboard totals and averages match every row', () => {
    expect(dash.countedCount).toBe(data.months.filter((m) => m.closed && m.id >= data.settings.countedFromMonthId).length)
    let compared = 0
    for (const [label, v] of Object.entries(exp.dashboard) as [string, { total: number | null; avg: number | null }][]) {
      const key = LABEL_TO_ROW[label] ?? (nameToId[label] ? `cat:${nameToId[label]}` : undefined)
      if (!key) continue
      compared++
      const row = dash.rows[key]
      if (typeof v.total === 'number') expect(row.total, `${label} total`).toBeCloseTo(v.total, 2)
      if (typeof v.avg === 'number') expect(row.avg, `${label} avg`).toBeCloseTo(v.avg, 2)
    }
    expect(compared).toBe(31)
    const sr = exp.dashboard['Savings rate (invest + Kameti + cash left ÷ income)']
    expect(dash.savingsRate.total).toBeCloseTo(sr.total, 6)
    expect(dash.savingsRate.avg).toBeCloseTo(sr.avg, 6)
    expect(dash.kfc.visitsTotal).toBe(exp.dashboard['KFC visits'].total)
    expect(dash.kfc.spendTotal).toBeCloseTo(exp.dashboard['KFC spend'].total, 2)
    expect(dash.kfc.spendAvg).toBeCloseTo(exp.dashboard['KFC spend'].avg, 2)
  })

  it('budget plan: budgets, scale factors, plan, 3-month average and glide path match', () => {
    for (const k of ['needs', 'fun', 'invest', 'savings'] as const) expect(plan.budgets[k]).toBeCloseTo(exp.plan.budgets[k], 4)
    expect(plan.yourTotals.needs).toBeCloseTo(exp.plan.yourTotals.needs, 4)
    expect(plan.yourTotals.fun).toBeCloseTo(exp.plan.yourTotals.fun, 4)
    expect(plan.factors.needs).toBeCloseTo(exp.plan.factors.needs, 8)
    expect(plan.factors.fun).toBeCloseTo(exp.plan.factors.fun, 8)
    for (const l of plan.lines) {
      const e = exp.plan.lines[l.categoryId]
      expect(l.plan, `${l.categoryId} plan`).toBeCloseTo(e.plan, 4)
      expect(l.avg3, `${l.categoryId} avg3`).toBeCloseTo(e.avg3, 4)
      expect(l.step1, `${l.categoryId} step1`).toBeCloseTo(e.step1, 4)
      expect(l.step2, `${l.categoryId} step2`).toBeCloseTo(e.step2, 4)
    }
    expect(plan.savings.plan).toBeCloseTo(exp.plan.lines.savings.plan, 4)
  })

  it("each month's Plan column matches the plan", () => {
    for (const m of data.months)
      for (const [cat, v] of Object.entries(exp.months[m.id].categoryPlans))
        expect(plan.planByCat[cat] ?? 0, `${m.label} ${cat}`).toBeCloseTo(v as number, 4)
  })

  it('debt tracker per person and totals match', () => {
    expect(debts.owedToMe).toBe(exp.debts.owedToMe)
    expect(debts.iOwe).toBe(exp.debts.iOwe)
    expect(debts.net).toBe(exp.debts.net)
    for (const p of debts.people) {
      const e = exp.debts.people[p.person]
      expect([p.lent, p.gotBack, p.borrowed, p.iRepaid, p.status], p.person).toEqual([e.lent, e.gotBack, e.borrowed, e.iRepaid, e.status])
    }
  })

  it('advisor numbers match (sheet D9 still points at Nov; the app uses the latest month)', () => {
    const adv = computeAdvisor(data, dash, plan, debts, c.byId['2026-11'].totalCardDue)
    const A = exp.advisor
    const pairs: [string, number][] = [
      ['D5', adv.youGet], ['D6', adv.youSpend], ['D7', adv.youInvest], ['D8', adv.youEndWith], ['D9', adv.cardBillDue],
      ['D12', adv.food], ['D13', adv.foodPlan], ['D14', adv.foodTimesPlan], ['D15', adv.kfcSpend],
      ['D16', adv.oneOffYear], ['D17', adv.oneOffPerMonth],
      ['D22', adv.cuts[0].saves], ['D23', adv.cuts[1].saves], ['D24', adv.cuts[2].saves], ['D25', adv.cuts[3].saves],
      ['D26', adv.cuts[4].saves], ['D27', adv.totalSaves], ['D32', adv.afterChanges], ['D33', adv.debtPayback],
      ['D34', adv.leftover],
      ['D38', adv.salaryDay.sadqa], ['D41', adv.salaryDay.funFund], ['D42', adv.salaryDay.debt], ['D43', adv.salaryDay.spendingMoney],
    ]
    for (const [cell, v] of pairs) expect(v, cell).toBeCloseTo(A[cell], 4)
    // D35 is a number of months, or the text "not yet" when the changes aren't enough
    if (typeof A.D35 === 'number') expect(adv.monthsToClearCard as number).toBeCloseTo(A.D35, 4)
    else expect(adv.monthsToClearCard).toBe('not yet')
    expect(adv.kfcVisits).toBe(A.C15)
  })

  it("the app's 'closed' rule leaves out the unfinished Dec '26", () => {
    const d = computeDashboard(data, c, 'closed')
    expect(d.countedCount).toBe(11)
    expect(Math.round(d.rows.cashLeft.avg)).toBe(loadSpot().closedAvg.left)
    expect(Math.round(d.rows.totalSpending.avg)).toBe(loadSpot().closedAvg.spending)
  })
})
