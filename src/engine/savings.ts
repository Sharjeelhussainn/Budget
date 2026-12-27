// Savings balances per month, and running totals of what has been invested.
import type { AppData, Month } from './types'

export interface SavingsState {
  balances: Record<string, number>
  total: number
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
    let moved = 0
    const balances: Record<string, number> = {}
    for (const a of accounts) {
      const now = m.savings?.[a.id] ?? last[a.id]
      if (now === undefined) continue // not tracked yet
      moved += now - (last[a.id] ?? a.alreadyHad)
      last[a.id] = balances[a.id] = now
      total += now
    }
    out[m.id] = { balances, total, moved }
  }
  return out
}

export interface InvestTotals {
  funds: { id: string; name: string; logged: number; unlogged: number; total: number }[]
  other: number // investment expenses that match no fund
  total: number
}

/** Every expense in the Investments category, grouped by fund (first match wins). Kameti is not included. */
export function computeInvested(data: AppData): InvestTotals {
  const catId = data.categories.find((c) => c.role === 'investments')?.id
  const funds = [...(data.funds ?? [])].sort((a, b) => a.order - b.order)
    .map((f) => ({ id: f.id, name: f.name, keys: f.keywords.map((k) => k.trim().toLowerCase()).filter(Boolean), logged: 0, unlogged: f.unlogged }))
  let other = 0
  for (const e of data.entries) {
    if (e.categoryId !== catId) continue
    const item = e.item.toLowerCase()
    const f = funds.find((x) => x.keys.some((k) => item.includes(k)))
    if (f) f.logged += e.amount
    else other += e.amount
  }
  const rows = funds.map(({ id, name, logged, unlogged }) => ({ id, name, logged, unlogged, total: logged + unlogged }))
  return { funds: rows, other, total: other + rows.reduce((s, f) => s + f.total, 0) }
}
