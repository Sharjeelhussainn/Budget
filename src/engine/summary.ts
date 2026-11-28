// Dashboard, Budget Plan, Debt Tracker and Advisor calculations (sections 7–10).
import type { Computed, MonthResult } from './month'
import type { AppData, Category, DebtEntry } from './types'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const avg = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0)

/** 'closed' = the app's rule (decided 28 Nov). 'salaryEntered' = the Excel sheet's rule (used to check against it). */
export type CountingRule = 'closed' | 'salaryEntered'

export function isCounted(r: MonthResult, data: AppData, rule: CountingRule): boolean {
  if (r.month.id < data.settings.countedFromMonthId) return false
  return rule === 'closed' ? r.month.closed : r.month.income.salary > 0
}

// ---------------- Dashboard ----------------

export interface DashboardRow {
  key: string
  label: string
  values: number[] // one per month (ordered)
  total: number
  avg: number
}

export interface Dashboard {
  monthIds: string[]
  counted: boolean[]
  countedCount: number
  rows: Record<string, DashboardRow>
  savingsRate: { values: number[]; total: number; avg: number }
  kfc: { visits: number[]; spend: number[]; visitsTotal: number; spendTotal: number; visitsAvg: number; spendAvg: number }
  funBucket: { avg: number }
  planVsActual: { categoryId: string; plan: number; actual: number; diff: number }[]
}

export function computeDashboard(data: AppData, c: Computed, rule: CountingRule = 'closed', planByCat?: Record<string, number>): Dashboard {
  const ms = c.months
  const counted = ms.map((r) => isCounted(r, data, rule))
  const countedCount = counted.filter(Boolean).length
  const mk = (key: string, label: string, f: (r: MonthResult) => number): DashboardRow => {
    const values = ms.map(f)
    return { key, label, values, total: sum(values), avg: avg(values.filter((_, i) => counted[i])) }
  }
  const rows: Record<string, DashboardRow> = {}
  const add = (row: DashboardRow) => (rows[row.key] = row)
  add(mk('income', 'Income', (r) => r.totalIncome))
  add(mk('sadqa', 'Sadqa set aside', (r) => r.sadqa))
  add(mk('moneyToUse', 'Money to use', (r) => r.moneyToUse))
  const cats = [...data.categories].sort((a, b) => a.order - b.order)
  for (const cat of cats) add(mk(`cat:${cat.id}`, cat.name, (r) => r.categoryTotals[cat.id] ?? 0))
  add(mk('totalSpending', 'Total spending', (r) => r.totalSpending))
  add(mk('cashLeft', 'Cash left this month', (r) => r.left))
  add(mk('spentNow', 'Spent from salary', (r) => r.spentNow))
  add(mk('cardDue', 'Card bill to pay', (r) => r.totalCardDue))
  add(mk('cardPaid', 'Card bill paid this month', (r) => r.billPaid))
  add(mk('bank', 'Bank balances', (r) => r.bankTotal))
  add(mk('freeMoney', 'Free money', (r) => r.freeMoney))
  add(mk('sadqaPot', 'Sadqa pot', (r) => r.potNow))

  const investOf = (r: MonthResult) => r.investGroup
  const rate = (inv: number, cash: number, inc: number) => (inc ? (inv + cash) / inc : 0)
  const savingsRate = {
    values: ms.map((r) => rate(investOf(r), r.cashLeft, r.totalIncome)),
    total: rate(sum(ms.map(investOf)), rows.cashLeft.total, rows.income.total),
    avg: rate(avg(ms.filter((_, i) => counted[i]).map(investOf)), rows.cashLeft.avg, rows.income.avg),
  }

  const isKfc = (s: string) => s.trim().toLowerCase().startsWith('kfc')
  const visits = ms.map((r) => (c.entriesByMonth[r.month.id] ?? []).filter((e) => isKfc(e.item)).length)
  const spend = ms.map((r) => sum((c.entriesByMonth[r.month.id] ?? []).filter((e) => isKfc(e.item)).map((e) => e.amount)))
  const visitsTotal = sum(visits.filter((_, i) => counted[i]))
  const spendTotal = sum(spend.filter((_, i) => counted[i]))
  const kfc = {
    visits, spend, visitsTotal, spendTotal,
    visitsAvg: countedCount ? visitsTotal / countedCount : 0,
    spendAvg: countedCount ? spendTotal / countedCount : 0,
  }

  const funAvg = sum(cats.map((cat) => {
    const a = rows[`cat:${cat.id}`].avg
    return cat.bucket === 'Fun' ? a : cat.bucket === 'NeedsFun' ? a / 2 : 0
  }))

  const planVsActual = cats
    .filter((cat) => cat.group !== 'Loan')
    .map((cat) => {
      const plan = planByCat?.[cat.id] ?? 0
      const actual = rows[`cat:${cat.id}`].avg
      return { categoryId: cat.id, plan, actual, diff: actual - plan }
    })

  return { monthIds: ms.map((r) => r.month.id), counted, countedCount, rows, savingsRate, kfc, funBucket: { avg: funAvg }, planVsActual }
}

// ---------------- Budget Plan ----------------

export interface PlanLineResult {
  categoryId: string
  bucket: Category['bucket'] | 'Savings'
  yourAmount: number
  plan: number
  pctOfBase: number
  avg3: number
  step1: number
  step2: number
  target: number
}

export interface PlanResult {
  base: number
  budgets: { needs: number; fun: number; invest: number; savings: number }
  yourTotals: { needs: number; fun: number; invest: number }
  factors: { needs: number; fun: number }
  lines: PlanLineResult[]
  savings: PlanLineResult
  planByCat: Record<string, number>
}

export function computePlan(data: AppData, dash: Dashboard): PlanResult {
  const p = data.plan
  const base = p.baseSalary + p.baseFuel
  const budgets = { needs: base * p.pct.needs, fun: base * p.pct.fun, invest: base * p.pct.invest, savings: base * p.pct.savings }
  const catById = new Map(data.categories.map((c) => [c.id, c]))
  const lines = p.lines.filter((l) => catById.has(l.categoryId))
  const bucketOf = (id: string) => catById.get(id)!.bucket
  const amt = (b: string) => sum(lines.filter((l) => bucketOf(l.categoryId) === b).map((l) => l.yourAmount))
  const yourTotals = {
    needs: amt('Needs') + amt('NeedsFun') / 2,
    fun: amt('Fun') + amt('NeedsFun') / 2,
    invest: amt('Investment'),
  }
  const factors = {
    needs: yourTotals.needs ? budgets.needs / yourTotals.needs : 0,
    fun: yourTotals.fun ? budgets.fun / yourTotals.fun : 0,
  }

  // last 3 counted months' average per category
  const countedIdx = dash.counted.map((v, i) => (v ? i : -1)).filter((i) => i >= 0)
  const avg3 = (catId: string) => {
    const row = dash.rows[`cat:${catId}`]
    if (!row) return 0
    return avg(countedIdx.slice(-3).map((i) => row.values[i]))
  }

  const planFor = (catId: string, your: number): number => {
    const cat = catById.get(catId)!
    if (cat.bucket === 'Needs') return your * factors.needs
    if (cat.bucket === 'Fun') return your * factors.fun
    if (cat.bucket === 'NeedsFun') return (your / 2) * factors.needs + (your / 2) * factors.fun
    return your // Investment-group lines except the "investments" role are fixed amounts (e.g. Kameti)
  }
  const fixedInvest = sum(lines.filter((l) => bucketOf(l.categoryId) === 'Investment' && catById.get(l.categoryId)!.role !== 'investments').map((l) => l.yourAmount))

  const mkLine = (categoryId: string, bucket: PlanLineResult['bucket'], yourAmount: number, plan: number, a3: number): PlanLineResult => ({
    categoryId, bucket, yourAmount, plan, pctOfBase: base ? plan / base : 0, avg3: a3,
    step1: a3 + (plan - a3) / 3, step2: a3 + ((plan - a3) * 2) / 3, target: plan,
  })

  const out = lines.map((l) => {
    const cat = catById.get(l.categoryId)!
    const plan = cat.role === 'investments' ? budgets.invest - fixedInvest : planFor(l.categoryId, l.yourAmount)
    return mkLine(l.categoryId, cat.bucket, l.yourAmount, plan, avg3(l.categoryId))
  })
  const savings = mkLine('savings', 'Savings', 0, budgets.savings, 0)
  return { base, budgets, yourTotals, factors, lines: out, savings, planByCat: Object.fromEntries(out.map((l) => [l.categoryId, l.plan])) }
}

// ---------------- Debt Tracker ----------------

export type DebtStatus = 'Settled' | 'Owes me — overdue' | 'Owes me' | 'I owe'

export interface PersonDebt {
  person: string
  lent: number
  gotBack: number
  borrowed: number
  iRepaid: number
  theyOwe: number
  iOwe: number
  latestDue?: string
  status: DebtStatus
}

export function computeDebts(debts: DebtEntry[], today: string) {
  const people: PersonDebt[] = []
  const idx = new Map<string, PersonDebt>()
  for (const d of debts) {
    const name = d.person.trim()
    if (!name) continue
    let p = idx.get(name)
    if (!p) {
      p = { person: name, lent: 0, gotBack: 0, borrowed: 0, iRepaid: 0, theyOwe: 0, iOwe: 0, status: 'Settled' }
      idx.set(name, p)
      people.push(p)
    }
    if (d.type === 'Lent') p.lent += d.amount
    else if (d.type === 'Got back') p.gotBack += d.amount
    else if (d.type === 'Borrowed') p.borrowed += d.amount
    else p.iRepaid += d.amount
    if (d.dueBy && (!p.latestDue || d.dueBy > p.latestDue)) p.latestDue = d.dueBy
  }
  for (const p of people) {
    p.theyOwe = p.lent - p.gotBack
    p.iOwe = p.borrowed - p.iRepaid
    const net = p.theyOwe - p.iOwe
    p.status = net === 0 ? 'Settled' : net > 0 ? (p.latestDue && p.latestDue < today ? 'Owes me — overdue' : 'Owes me') : 'I owe'
  }
  const owedToMe = sum(people.map((p) => p.theyOwe))
  const iOwe = sum(people.map((p) => p.iOwe))
  return { people, owedToMe, iOwe, net: owedToMe - iOwe }
}

// ---------------- Advisor ----------------

export function computeAdvisor(
  data: AppData,
  dash: Dashboard,
  plan: PlanResult,
  debts: ReturnType<typeof computeDebts>,
  cardBillDue: number,
) {
  const a = (k: string) => dash.rows[k]?.avg ?? 0
  const catAvg = (id: string) => a(`cat:${id}`)
  const investCats = data.categories.filter((c) => c.group === 'Investment').map((c) => c.id)
  const foodId = data.categories.find((c) => c.name.toLowerCase().startsWith('food'))?.id ?? ''

  const youGet = a('moneyToUse')
  const youSpend = a('totalSpending')
  const youInvest = investCats.reduce((s, id) => s + catAvg(id), 0)
  const youEndWith = a('cashLeft')

  const food = catAvg(foodId)
  const foodPlan = plan.planByCat[foodId] ?? 0
  const oneOffIds = ['shopping', 'gifts-occasions', 'travel'].filter((id) => dash.rows[`cat:${id}`])
  const countedIdx = dash.counted.map((v, i) => (v ? i : -1)).filter((i) => i >= 0)
  const oneOffYear = sum(oneOffIds.map((id) => sum(countedIdx.map((i) => dash.rows[`cat:${id}`].values[i]))))
  const oneOffPerMonth = dash.countedCount ? oneOffYear / dash.countedCount : 0

  const cuts = data.advisor.cuts.map((cut) => {
    const baseAmount = sum(cut.categoryIds.map(catAvg))
    return { ...cut, baseAmount, saves: baseAmount * cut.pct }
  })
  const totalSaves = sum(cuts.map((c) => c.saves))

  const afterChanges = youEndWith + totalSaves
  const debtPayback = -Math.max(debts.iOwe - debts.owedToMe, 0) / data.advisor.debtPaybackMonths
  const leftover = afterChanges + debtPayback
  const monthsToClearCard: number | 'not yet' = leftover > 0 ? cardBillDue / leftover : 'not yet'

  const funFund = plan.budgets.fun
  const spendingMoney = youGet - (cardBillDue + youInvest + funFund + -debtPayback)

  return {
    youGet, youSpend, youInvest, youEndWith, cardBillDue,
    food, foodPlan, foodTimesPlan: foodPlan ? food / foodPlan : 0,
    kfcVisits: dash.kfc.visitsTotal, kfcSpend: dash.kfc.spendTotal,
    oneOffYear, oneOffPerMonth,
    cuts, totalSaves, afterChanges, debtPayback, leftover, monthsToClearCard,
    salaryDay: { sadqa: a('sadqa'), card: cardBillDue, invest: youInvest, funFund, debt: -debtPayback, spendingMoney },
  }
}
