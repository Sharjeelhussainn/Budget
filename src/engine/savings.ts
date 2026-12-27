// Savings balances per month, and running totals of what has been invested.
import type { AppData, Month } from './types'

export interface SavingsState {
  balances: Record<string, number>
  total: number
  /** Last month's total, or what was already there for accounts first tracked this month. */
  lastTotal: number
  /** Net amount moved from the bank into savings this month (negative = taken back out). */
  moved: number
}

/** `months` must be in order. Balances carry forward until a new one is entered. */
export function computeSavings(data: AppData, months: Month[]): Record<string, SavingsState> {
  const accounts = data.savingsAccounts ?? []
  const last: Record<string, number> = {}
  const out: Record<string, SavingsState> = {}
  for (const m of months) {
    let total = 0
    let lastTotal = 0
    const balances: Record<string, number> = {}
    for (const a of accounts) {
      const now = m.savings?.[a.id] ?? last[a.id]
      if (now === undefined) continue // not tracked yet
      lastTotal += last[a.id] ?? a.alreadyHad
      last[a.id] = balances[a.id] = now
      total += now
    }
    out[m.id] = { balances, total, lastTotal, moved: total - lastTotal }
  }
  return out
}

export interface InvestTotals {
  funds: { id: string; name: string; logged: number; unlogged: number; total: number }[]
  other: number // opening amount + investment expenses that match no fund
  total: number
}

/** Every expense in the Investments category up to and including a month (default: all), grouped by fund (first match wins). Kameti is not included. */
export function computeInvested(data: AppData, uptoMonthId?: string): InvestTotals {
  const catId = data.categories.find((c) => c.role === 'investments')?.id
  const funds = [...(data.funds ?? [])].sort((a, b) => a.order - b.order)
    .map((f) => ({ id: f.id, name: f.name, keys: f.keywords.map((k) => k.trim().toLowerCase()).filter(Boolean), logged: 0, unlogged: f.unlogged }))
  let other = data.otherInvestedOpening ?? 0
  const seqOf = new Map(data.months.map((m) => [m.id, m.seq]))
  const upto = uptoMonthId ? (seqOf.get(uptoMonthId) ?? Infinity) : Infinity
  for (const e of data.entries) {
    if (e.categoryId !== catId || (seqOf.get(e.monthId) ?? 0) > upto) continue
    const item = e.item.toLowerCase()
    const f = funds.find((x) => x.keys.some((k) => item.includes(k)))
    if (f) f.logged += e.amount
    else other += e.amount
  }
  const rows = funds.map(({ id, name, logged, unlogged }) => ({ id, name, logged, unlogged, total: logged + unlogged }))
  return { funds: rows, other, total: other + rows.reduce((s, f) => s + f.total, 0) }
}
