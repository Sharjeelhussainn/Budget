// Pure data changes. Every function returns a new AppData (nothing is mutated).
import { evalAmount } from '../engine/expr'
import { computeAll } from '../engine/month'
import { computeSavings } from '../engine/savings'
import type { AppData, Category, DebtEntry, Entry, InvestFund, Month, PaidBy, SavingsAccount } from '../engine/types'
import { currentCycleMonthId, monthLabel, nextMonthId } from '../lib/format'

export const SCHEMA_VERSION = 1

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

const CATS: [string, Category['group'], Category['bucket'], Category['role']?][] = [
  ['Bills', 'Spending', 'Needs'], ['Fuel', 'Spending', 'Needs', 'fuel'], ['Car Maintenance', 'Spending', 'Needs'],
  ['Food & Eating Out', 'Spending', 'NeedsFun'], ['Home & Family', 'Spending', 'Needs'], ['Personal Expenses', 'Spending', 'Needs'],
  ['Subscriptions', 'Spending', 'Needs'], ['Sports & Gaming', 'Spending', 'Fun'], ['Education', 'Spending', 'Needs'],
  ['Shopping', 'Spending', 'Fun'], ['Gifts & Occasions', 'Spending', 'Fun'], ['Travel', 'Spending', 'Fun'],
  ['Charity & Fitrana', 'Spending', 'Needs'], ['Health & Medical', 'Spending', 'Needs'], ['Ride-hailing', 'Spending', 'Needs'],
  ['Taxes & Fees', 'Spending', 'Needs'], ['Misc', 'Spending', 'Needs'],
  ['Investments', 'Investment', 'Investment', 'investments'], ['Kameti', 'Investment', 'Investment', 'kameti'],
  ['Lent', 'Loan', 'Loan', 'lent'], ['Repaid (by me)', 'Loan', 'Loan', 'repaid'],
]
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function newMonth(id: string, seq: number, fuelAllowance: number): Month {
  return {
    id, label: monthLabel(id), seq, closed: false,
    income: { salary: 0, bonus: 0, carpool: 0, borrowed: 0, other: 0 },
    fuelAllowance, fuelCashedOut: 0, sadqaGiven: 0,
    card: { statementPaid: false }, balances: {},
  }
}

export function freshData(): AppData {
  const mid = currentCycleMonthId()
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: {
      sadqaRate: 0.02, defaultFuelAllowance: 28500, cardTolerance: 1, cardPoolStartMonthId: mid,
      cardOpeningCredit: 0, countedFromMonthId: mid, reconStartMonthId: mid, reconTolerance: 2000, statementDay: 4, cashViewFromMonthId: mid,
    },
    categories: CATS.map(([name, group, bucket, role], order) => ({ id: slug(name), name, group, bucket, order, archived: false, ...(role ? { role } : {}) })),
    accounts: ['Standard Chartered', 'Meezan Bank', 'Easypaisa', 'JazzCash', 'SadaPay', 'Cash']
      .map((name, order) => ({ id: slug(name), name, order, archived: false })),
    months: [newMonth(mid, 0, 28500)],
    entries: [], debts: [],
    plan: { baseSalary: 0, baseFuel: 28500, pct: { needs: 0.5, fun: 0.1, invest: 0.3, savings: 0.1 }, lines: CATS.filter(([, g]) => g !== 'Loan').map(([n]) => ({ categoryId: slug(n), yourAmount: 0 })) },
    advisor: {
      debtPaybackMonths: 6, cuts: [
        { key: 'fuel', label: 'Fuel: carpool one more day a week, cash out unused fuel card', categoryIds: ['fuel'], pct: 0.1 },
        { key: 'food', label: 'Skip 1 in 5 restaurant / KFC visits', categoryIds: ['food-eating-out'], pct: 0.2 },
        { key: 'oneoff', label: 'Fixed monthly amount for gifts, Eid and trips', categoryIds: ['shopping', 'gifts-occasions', 'travel'], pct: 0.15 },
        { key: 'shopping', label: 'Wait 30 days before non-essential buys', categoryIds: ['shopping'], pct: 0.25 },
        { key: 'personal', label: 'Trim personal expenses a little', categoryIds: ['personal-expenses'], pct: 0.1 },
      ],
    },
  }
}

// ---------- entries ----------

export interface EntryInput {
  item: string
  amountExpr: string
  categoryId: string
  paidBy: PaidBy
  date?: string
}

export function addEntry(d: AppData, monthId: string, input: EntryInput): AppData {
  const seq = Math.max(-1, ...d.entries.filter((e) => e.monthId === monthId).map((e) => e.seq)) + 1
  const e: Entry = { id: uid(), monthId, seq, ...clean(input) }
  return { ...d, entries: [...d.entries, e] }
}

export function updateEntry(d: AppData, id: string, input: EntryInput): AppData {
  return { ...d, entries: d.entries.map((e) => (e.id === id ? { ...e, ...clean(input), date: (input.paidBy === 'card' && input.date) || undefined } : e)) }
}

export function deleteEntry(d: AppData, id: string): AppData {
  return { ...d, entries: d.entries.filter((e) => e.id !== id) }
}

/** Move an entry one place up (-1) or down (+1) within its month. Order matters for the card queue. */
export function moveEntry(d: AppData, id: string, dir: -1 | 1): AppData {
  const e = d.entries.find((x) => x.id === id)
  if (!e) return d
  const list = d.entries.filter((x) => x.monthId === e.monthId).sort((a, b) => a.seq - b.seq)
  const i = list.findIndex((x) => x.id === id)
  const j = i + dir
  if (j < 0 || j >= list.length) return d
  const other = list[j]
  return { ...d, entries: d.entries.map((x) => (x.id === e.id ? { ...x, seq: other.seq } : x.id === other.id ? { ...x, seq: e.seq } : x)) }
}

function clean(input: EntryInput) {
  const amount = evalAmount(input.amountExpr)
  return {
    item: input.item.trim(),
    amountExpr: input.amountExpr.trim().replace(/^=/, ''),
    amount: Number.isFinite(amount) ? amount : 0,
    categoryId: input.categoryId,
    paidBy: input.paidBy,
    ...(input.paidBy === 'card' && input.date ? { date: input.date } : {}),
  }
}

// ---------- months ----------

export function updateMonth(d: AppData, monthId: string, f: (m: Month) => Month): AppData {
  return { ...d, months: d.months.map((m) => (m.id === monthId ? f(m) : m)) }
}

export function latestMonth(d: AppData): Month {
  return d.months.reduce((a, b) => (b.seq > a.seq ? b : a))
}

/** Close the latest month and create the next one. Card unpaid, Sadqa pot and bank carry forward automatically. */
export function startNewMonth(d: AppData): { data: AppData; monthId: string } {
  const last = latestMonth(d)
  const id = nextMonthId(last.id)
  const m = newMonth(id, last.seq + 1, d.settings.defaultFuelAllowance)
  // snapshot what is still owed on the card at month end (before the next salary pays the statement)
  const cardOwedAtEnd = Math.round(computeAll(d).byId[last.id].totalCardDue * 100) / 100
  return { data: { ...d, months: [...d.months.map((x) => (x.id === last.id ? { ...x, closed: true, cardOwedAtEnd } : x)), m] }, monthId: id }
}

export function setClosed(d: AppData, monthId: string, closed: boolean): AppData {
  return updateMonth(d, monthId, (m) => ({ ...m, closed }))
}

// ---------- suggestions ----------

export interface Suggestion {
  item: string
  categoryId: string
  paidBy: PaidBy
  count: number
}

/** Recent distinct items, newest first, with the category / paid-by used last time. */
export function recentItems(d: AppData): Suggestion[] {
  const seqOf = new Map(d.months.map((m) => [m.id, m.seq]))
  const sorted = [...d.entries].sort((a, b) => (seqOf.get(b.monthId)! - seqOf.get(a.monthId)!) || b.seq - a.seq)
  const map = new Map<string, Suggestion>()
  for (const e of sorted) {
    const key = e.item.trim().toLowerCase()
    if (!key) continue
    const s = map.get(key)
    if (s) s.count++
    else map.set(key, { item: e.item.trim(), categoryId: e.categoryId, paidBy: e.paidBy, count: 1 })
  }
  return [...map.values()]
}

// ---------- backup ----------

export function exportJSON(d: AppData): string {
  return JSON.stringify({ ...d, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString() }, null, 1)
}

export function parseBackup(text: string): AppData {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error("That file isn't a valid backup (not JSON).")
  }
  const o = raw as Partial<AppData>
  const arrays = ['categories', 'accounts', 'months', 'entries', 'debts'] as const
  if (!o || typeof o !== 'object' || !o.settings || !o.plan || arrays.some((k) => !Array.isArray(o[k])))
    throw new Error("That file doesn't look like a budget backup.")
  if ((o.schemaVersion ?? 0) > SCHEMA_VERSION) throw new Error('This backup is from a newer version of the app.')
  if (o.months!.length === 0) throw new Error('This backup has no months.')
  return { ...(o as AppData), advisor: o.advisor ?? freshData().advisor }
}

// ---------- debts ----------

export type DebtInput = Omit<DebtEntry, 'id'>

export function addDebt(d: AppData, input: DebtInput): AppData {
  return { ...d, debts: [...d.debts, { id: uid(), ...cleanDebt(input) }] }
}

export function updateDebt(d: AppData, id: string, input: DebtInput): AppData {
  return { ...d, debts: d.debts.map((x) => (x.id === id ? { id, ...cleanDebt(input) } : x)) }
}

export function deleteDebt(d: AppData, id: string): AppData {
  return { ...d, debts: d.debts.filter((x) => x.id !== id) }
}

function cleanDebt(i: DebtInput): DebtInput {
  return {
    date: i.date, person: i.person.trim(), type: i.type, amount: i.amount,
    ...(i.dueBy ? { dueBy: i.dueBy } : {}), ...(i.note?.trim() ? { note: i.note.trim() } : {}),
  }
}

// ---------- plan and advisor ----------

export function setPlanAmount(d: AppData, categoryId: string, yourAmount: number): AppData {
  const has = d.plan.lines.some((l) => l.categoryId === categoryId)
  const lines = has ? d.plan.lines.map((l) => (l.categoryId === categoryId ? { ...l, yourAmount } : l)) : [...d.plan.lines, { categoryId, yourAmount }]
  return { ...d, plan: { ...d.plan, lines } }
}

export function setCutPct(d: AppData, key: string, pct: number): AppData {
  return { ...d, advisor: { ...d.advisor, cuts: d.advisor.cuts.map((c) => (c.key === key ? { ...c, pct } : c)) } }
}

/** Sadqa given out of the pot: reduces the pot, never counted as spending. */
export function addSadqaGiven(d: AppData, monthId: string, amount: number): AppData {
  return updateMonth(d, monthId, (m) => ({ ...m, sadqaGiven: Math.round((m.sadqaGiven + amount) * 100) / 100 }))
}

// ---------- savings and investments ----------

/** Adds or updates a savings account and its balance for one month. */
export function saveSavings(d: AppData, monthId: string, input: { id?: string; name: string; balance: number; alreadyHad: number }): AppData {
  const list = d.savingsAccounts ?? []
  const id = input.id ?? uid()
  const row = { id, name: input.name.trim(), alreadyHad: input.alreadyHad }
  const savingsAccounts: SavingsAccount[] = list.some((a) => a.id === id)
    ? list.map((a) => (a.id === id ? { ...a, ...row } : a))
    : [...list, { ...row, order: Math.max(-1, ...list.map((a) => a.order)) + 1 }]
  return updateMonth({ ...d, savingsAccounts }, monthId, (m) => ({ ...m, savings: { ...m.savings, [id]: input.balance } }))
}

export function saveFund(d: AppData, input: { id?: string; name: string; keywords: string[]; unlogged: number }): AppData {
  const list = d.funds ?? []
  const id = input.id ?? uid()
  const row = { id, name: input.name.trim(), keywords: input.keywords.map((k) => k.trim()).filter(Boolean), unlogged: input.unlogged }
  const funds: InvestFund[] = list.some((f) => f.id === id)
    ? list.map((f) => (f.id === id ? { ...f, ...row } : f))
    : [...list, { ...row, order: Math.max(-1, ...list.map((f) => f.order)) + 1 }]
  return { ...d, funds }
}

export type AccountGroup = 'spending' | 'savings'

/** Moves an account between spending and savings in every month, so its history goes with it. */
export function moveAccount(d: AppData, id: string, to: AccountGroup): AppData {
  if (to === 'savings') {
    const a = d.accounts.find((x) => x.id === id)
    if (!a) return d
    const list = d.savingsAccounts ?? []
    return {
      ...d,
      accounts: d.accounts.filter((x) => x.id !== id),
      savingsAccounts: list.some((x) => x.id === id) ? list : [...list, { id, name: a.name, order: list.length, alreadyHad: 0, archived: a.archived }],
      months: d.months.map((m) => {
        const { [id]: v, ...balances } = m.balances
        return v === undefined ? m : { ...m, balances, savings: { [id]: v, ...m.savings } }
      }),
    }
  }
  const s = d.savingsAccounts?.find((x) => x.id === id)
  if (!s) return d
  const state = computeSavings(d, [...d.months].sort((a, b) => a.seq - b.seq))
  return {
    ...d,
    savingsAccounts: d.savingsAccounts!.filter((x) => x.id !== id),
    accounts: [...d.accounts, { id, name: s.name, order: Math.max(-1, ...d.accounts.map((a) => a.order)) + 1, archived: !!s.archived }],
    months: d.months.map((m) => {
      const v = state[m.id].balances[id]
      if (v === undefined) return m
      const { [id]: _gone, ...savings } = m.savings ?? {}
      return { ...m, savings, balances: { ...m.balances, [id]: v } }
    }),
  }
}

export function saveAccount(d: AppData, input: { id?: string; name: string; group: AccountGroup; archived: boolean }): AppData {
  const name = input.name.trim()
  if (!input.id) {
    const id = uid()
    return input.group === 'spending'
      ? { ...d, accounts: [...d.accounts, { id, name, order: Math.max(-1, ...d.accounts.map((a) => a.order)) + 1, archived: input.archived }] }
      : { ...d, savingsAccounts: [...(d.savingsAccounts ?? []), { id, name, order: Math.max(-1, ...(d.savingsAccounts ?? []).map((a) => a.order)) + 1, alreadyHad: 0, archived: input.archived }] }
  }
  const was: AccountGroup = d.accounts.some((a) => a.id === input.id) ? 'spending' : 'savings'
  const next = was === input.group ? d : moveAccount(d, input.id, input.group)
  const set = <T extends { id: string }>(l: T[]) => l.map((a) => (a.id === input.id ? { ...a, name, archived: input.archived } : a))
  return { ...next, accounts: set(next.accounts), savingsAccounts: next.savingsAccounts && set(next.savingsAccounts) }
}

/** Hidden accounts still show in months where they held money. */
export function visibleAccounts<T extends { id: string; order: number; archived?: boolean }>(list: T[] | undefined, balances: Record<string, number>): T[] {
  return [...(list ?? [])].filter((a) => !a.archived || !!balances[a.id]).sort((a, b) => a.order - b.order)
}

/** A small file that adds savings and funds to the data on the phone, leaving everything else alone. */
export interface SavingsAddOn {
  kind: 'budget-savings'
  savingsAccounts: SavingsAccount[]
  funds: InvestFund[]
  savings: Record<string, Record<string, number>> // monthId -> accountId -> balance
}

export function parseAddOn(text: string): SavingsAddOn | null {
  try {
    const o = JSON.parse(text) as SavingsAddOn
    return o?.kind === 'budget-savings' && Array.isArray(o.savingsAccounts) && Array.isArray(o.funds) && !!o.savings ? o : null
  } catch {
    return null
  }
}

export function applyAddOn(data: AppData, a: SavingsAddOn): AppData {
  // an account the file calls savings may still be a spending account on this phone
  const d = a.savingsAccounts.reduce((x, s) => moveAccount(x, s.id, 'savings'), data)
  const merge = <T extends { id: string }>(old: T[] | undefined, add: T[]) => [...(old ?? []).filter((x) => !add.some((y) => y.id === x.id)), ...add]
  return {
    ...d,
    savingsAccounts: merge(d.savingsAccounts, a.savingsAccounts),
    funds: merge(d.funds, a.funds),
    months: d.months.map((m) => (a.savings[m.id] ? { ...m, savings: { ...m.savings, ...a.savings[m.id] } } : m)),
  }
}
