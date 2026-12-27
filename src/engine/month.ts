import { computeCardQueue } from './card'
import { computeSavings } from './savings'
import type { AppData, Entry, Month } from './types'

export interface Warning {
  kind: 'validation' | 'reconciliation' | 'statement' | 'overdue'
  message: string
}

export interface MonthResult {
  month: Month
  // income
  fuelCard: number
  totalIncome: number
  sadqa: number
  moneyToUse: number
  // categories
  categoryTotals: Record<string, number>
  totalSpending: number
  investGroup: number // Investments + Kameti (all Investment-group categories)
  loanGroup: number // Lent + Repaid (all Loan-group categories)
  totalSavedLoans: number
  check: number
  // summary
  leftAfterSpending: number
  cashLeft: number // the sheet's figure (card purchases count when bought)
  // cash view (the app's headline): card bill paid comes out of money to use; card purchases count when paid
  cashView: boolean
  moneyAfterCard: number // money to use − card bill paid (cash view) or money to use
  spentNow: number // spending not on the card (cash view) or all spending
  left: number // what's left this month: the app's headline number
  // credit card
  unpaidFromLast: number
  cardSpend: number
  billPaid: number
  totalCardDue: number
  cardEntriesTotal: number
  // fuel card
  fuelUsed: number
  fuelLeft: number
  // sadqa pot
  potFromLast: number
  potAdded: number
  potNow: number
  // bank
  bankTotal: number
  freeMoney: number
  /** Headline: money you actually have = bank balances (or the expected figure if not entered) − card bill still owed. */
  haveNow: number
  haveNowFromBalances: boolean
  /** Past months: where you stood at month end = bank balance − card bill paid from the next salary. */
  endPosition?: { bank: number; cardOwed: number; source: 'recorded' | 'nextBill'; nextLabel?: string; value: number }
  bankLastMonth: number
  moneyIn: number
  paidFromBank: number
  lastCardBill: number
  expectedInBank: number
  difference: number
  savingsBalances: Record<string, number>
  savingsTotal: number
  savingsLastMonth: number
  movedToSavings: number // already taken out of expectedInBank
  parked: number // in the bank but counted later
  parkedFromLast: number // parked last month, to be counted this month
  warnings: Warning[]
}

export interface Computed {
  months: MonthResult[] // ordered by seq
  byId: Record<string, MonthResult>
  cardPaid: Record<string, boolean>
  cardPool: number
  entriesByMonth: Record<string, Entry[]>
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const fmtN = (n: number) => { const r = Math.round(n); return (r < 0 ? '−' : '') + Math.abs(r).toLocaleString('en-US') }

export function computeAll(data: AppData): Computed {
  const { settings, categories } = data
  const months = [...data.months].sort((a, b) => a.seq - b.seq)
  const entriesByMonth: Record<string, Entry[]> = {}
  for (const m of months) entriesByMonth[m.id] = []
  for (const e of data.entries) (entriesByMonth[e.monthId] ??= []).push(e)
  for (const k in entriesByMonth) entriesByMonth[k].sort((a, b) => a.seq - b.seq)

  const card = computeCardQueue(months, data.entries, settings)
  const savings = computeSavings(data, months)
  const catById = new Map(categories.map((c) => [c.id, c]))
  const fuelCat = categories.find((c) => c.role === 'fuel')?.id
  const reconStart = months.find((m) => m.id === settings.reconStartMonthId)?.seq ?? 0
  const poolStart = months.find((m) => m.id === settings.cardPoolStartMonthId)?.seq ?? Infinity
  const cashViewStart = settings.cashViewFromMonthId ? (months.find((m) => m.id === settings.cashViewFromMonthId)?.seq ?? Infinity) : Infinity

  const results: MonthResult[] = []
  months.forEach((month, idx) => {
    const prev = results[idx - 1]
    const prevMonth = months[idx - 1]
    const es = entriesByMonth[month.id] ?? []
    const inc = month.income

    const fuelCard = month.fuelAllowance
    const totalIncome = inc.salary + inc.bonus + fuelCard + inc.borrowed + inc.other
    const sadqa = month.sadqaOverride ?? (inc.salary + inc.bonus) * settings.sadqaRate
    const moneyToUse = totalIncome - sadqa

    const categoryTotals: Record<string, number> = {}
    for (const c of categories) categoryTotals[c.id] = 0
    for (const e of es) if (catById.has(e.categoryId)) categoryTotals[e.categoryId] += e.amount
    if (fuelCat) categoryTotals[fuelCat] -= inc.carpool

    const groupSum = (g: string) => sum(categories.filter((c) => c.group === g).map((c) => categoryTotals[c.id]))
    const totalSpending = groupSum('Spending')
    const investGroup = groupSum('Investment')
    const loanGroup = groupSum('Loan')
    const totalSavedLoans = investGroup + loanGroup
    const check = sum(es.map((e) => e.amount)) - totalSpending - inc.carpool - totalSavedLoans

    const leftAfterSpending = moneyToUse - totalSpending
    const cashLeft = leftAfterSpending - investGroup - loanGroup

    const cardEntries = es.filter((e) => e.paidBy === 'card')
    const unpaidFromLast = prev?.totalCardDue ?? 0
    const cardSpend = sum(cardEntries.filter((e) => !card.cardPaid[e.id]).map((e) => e.amount))
    const billPaid = card.billPaidByMonth[month.id] ?? 0
    const totalCardDue = unpaidFromLast + cardSpend
    const cardEntriesTotal = sum(cardEntries.map((e) => e.amount))

    const cashView = month.seq >= cashViewStart
    const moneyAfterCard = cashView ? moneyToUse - billPaid : moneyToUse
    const cardSpendingEntries = sum(cardEntries.filter((e) => catById.get(e.categoryId)?.group === 'Spending').map((e) => e.amount))
    const cardOtherEntries = cardEntriesTotal - cardSpendingEntries
    const spentNow = cashView ? totalSpending - cardSpendingEntries : totalSpending
    const left = cashView ? moneyAfterCard - spentNow - (investGroup + loanGroup - cardOtherEntries) : cashLeft

    const fuelUsed = sum(es.filter((e) => e.paidBy === 'fuel').map((e) => e.amount))
    const fuelLeft = Math.max(month.fuelAllowance - fuelUsed, 0)

    const potFromLast = month.sadqaPotOpeningOverride ?? prev?.potNow ?? 0
    const potAdded = sadqa
    const potNow = potFromLast + potAdded - month.sadqaGiven

    const bankTotal = sum(Object.values(month.balances))
    const freeMoney = bankTotal - totalCardDue
    const bankLastMonth =
      month.bankLastMonthOverride ?? (prev ? (prev.bankTotal !== 0 ? prev.bankTotal : prev.expectedInBank) : 0)
    const moneyIn = moneyToUse + sadqa - month.sadqaGiven - fuelLeft + month.fuelCashedOut
    const paidFromBank = -(totalSpending - cardEntriesTotal + investGroup + loanGroup)
    const lastCardBill = -billPaid
    const parked = month.parked ?? 0
    const parkedFromLast = prevMonth?.parked ?? 0
    const { balances: savingsBalances, total: savingsTotal, lastTotal: savingsLastMonth, moved: movedToSavings } = savings[month.id]
    // parked money is already in the bank: add it while parked, take it back out of last month's balance once released
    const expectedInBank = bankLastMonth + moneyIn + paidFromBank + lastCardBill + parked - parkedFromLast - movedToSavings
    const difference = bankTotal - expectedInBank

    const haveNowFromBalances = bankTotal !== 0
    const haveNow = (haveNowFromBalances ? bankTotal : expectedInBank) - totalCardDue - parked

    const warnings: Warning[] = []
    if (Math.round(check) !== 0)
      warnings.push({ kind: 'validation', message: `Items with no valid category: ${fmtN(check)}` })
    if (month.seq >= reconStart && bankTotal !== 0 && Math.abs(difference) > settings.reconTolerance)
      warnings.push({ kind: 'reconciliation', message: `Bank is off by ${fmtN(difference)} (more than ±${fmtN(settings.reconTolerance)})` })
    if (prevMonth && prevMonth.seq >= poolStart - 1 && !prevMonth.card.statementPaid)
      warnings.push({ kind: 'statement', message: `${prevMonth.label} statement not ticked as paid` })

    results.push({
      month, fuelCard, totalIncome, sadqa, moneyToUse, categoryTotals, totalSpending, investGroup, loanGroup,
      totalSavedLoans, check, leftAfterSpending, cashLeft, cashView, moneyAfterCard, spentNow, left, unpaidFromLast, cardSpend, billPaid, totalCardDue,
      cardEntriesTotal, fuelUsed, fuelLeft, potFromLast, potAdded, potNow, bankTotal, freeMoney, bankLastMonth,
      moneyIn, paidFromBank, lastCardBill, expectedInBank, difference, savingsBalances, savingsTotal, savingsLastMonth, movedToSavings, parked, parkedFromLast, haveNow, haveNowFromBalances, warnings,
    })
  })

  // past months: bank at month end minus the card bill that came out of the next salary
  // past months: bank at month end minus the card bill owed at month end (recorded when the month was closed),
  // or, if nothing was recorded, the card bill paid from the next salary
  results.forEach((r, i) => {
    const next = results[i + 1]
    if (!next || r.bankTotal === 0) return
    const recorded = r.month.cardOwedAtEnd
    const cardOwed = recorded ?? next.billPaid
    r.endPosition = { bank: r.bankTotal, cardOwed, source: recorded !== undefined ? 'recorded' : 'nextBill', nextLabel: next.month.label, value: r.bankTotal - cardOwed - r.parked }
  })

  return {
    months: results,
    byId: Object.fromEntries(results.map((r) => [r.month.id, r])),
    cardPaid: card.cardPaid,
    cardPool: card.pool,
    entriesByMonth,
  }
}
