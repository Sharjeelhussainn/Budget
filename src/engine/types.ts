// Stored data. Everything else is calculated by the engine.

export type PaidBy = 'cash' | 'card' | 'fuel'
export type Group = 'Spending' | 'Investment' | 'Loan'
export type Bucket = 'Needs' | 'Fun' | 'NeedsFun' | 'Investment' | 'Loan'
export type Role = 'fuel' | 'investments' | 'kameti' | 'lent' | 'repaid'
export type DebtType = 'Lent' | 'Got back' | 'Borrowed' | 'I repaid'

export const PAID_BY_LABEL: Record<PaidBy, string> = {
  cash: 'Cash/Bank',
  card: 'Credit card',
  fuel: 'Fuel card',
}

export interface Settings {
  sadqaRate: number
  defaultFuelAllowance: number
  cardTolerance: number
  cardPoolStartMonthId: string
  cardOpeningCredit: number
  countedFromMonthId: string
  reconStartMonthId: string
  reconTolerance: number
  statementDay?: number // day of month the card statement closes (default 4)
  statementDueDay?: number // day the statement must be paid (default 25)
  salaryDay?: number // day salary lands; a month record starts that day in the previous calendar month (default 25)
  fuelRefillDay?: number // day of the calendar month the fuel card refills (default 1)
  /** From this month on, the card bill paid comes out of Money to use and card purchases count when the bill is paid. */
  cashViewFromMonthId?: string
  lastBackupAt?: string
}

export interface Category {
  id: string
  name: string
  group: Group
  bucket: Bucket
  role?: Role
  order: number
  archived: boolean
}

export interface Account {
  id: string
  name: string
  order: number
  archived: boolean
}

/** Money kept apart from spending money. Counted in the bank check, never in Money you have. */
export interface SavingsAccount {
  id: string
  name: string
  order: number
  /** Part of the first recorded balance that was there before tracking began, so it isn't treated as moved from the bank. */
  alreadyHad: number
  archived?: boolean
}

/** Running total of what has been put into a fund: matching Investments expenses + anything never logged. */
export interface InvestFund {
  id: string
  name: string
  order: number
  keywords: string[] // matched against expense names, any case
  /** Opening amount: put in before it was logged as an expense. */
  unlogged: number
}

export interface Month {
  id: string // '2026-12'
  label: string // "Dec '26"
  seq: number
  closed: boolean
  income: { salary: number; bonus: number; carpool: number; borrowed: number; other: number }
  fuelAllowance: number
  fuelCashedOut: number
  sadqaGiven: number
  sadqaOverride?: number
  sadqaPotOpeningOverride?: number
  card: { statement?: number; statementPaid: boolean; billPaidOverride?: number }
  balances: Record<string, number>
  /** Savings account balances. An account missing here keeps last month's balance. */
  savings?: Record<string, number>
  bankLastMonthOverride?: number
  /** Money already in the bank that you'll count later (e.g. carpool or a dividend received after the 25th). */
  parked?: number
  /** Card bill owed at the end of this month (recorded when the month is closed, or from an older sheet). */
  cardOwedAtEnd?: number
}

export interface Entry {
  id: string
  monthId: string
  seq: number
  item: string
  amountExpr: string
  amount: number
  categoryId: string
  paidBy: PaidBy
  date?: string // optional purchase date 'YYYY-MM-DD' (used for card matching)
  cardSettledBeforeTracking?: boolean
}

export interface DebtEntry {
  id: string
  date: string
  person: string
  type: DebtType
  amount: number
  dueBy?: string
  note?: string
}

export interface PlanLine {
  categoryId: string
  yourAmount: number
}

export interface BudgetPlan {
  baseSalary: number
  baseFuel: number
  pct: { needs: number; fun: number; invest: number; savings: number }
  lines: PlanLine[]
}

export interface AdvisorCut {
  key: string
  label: string
  categoryIds: string[]
  pct: number
}

export interface AdvisorConfig {
  cuts: AdvisorCut[]
  debtPaybackMonths: number
}

export interface AppData {
  schemaVersion: number
  exportedAt?: string
  settings: Settings
  categories: Category[]
  accounts: Account[]
  savingsAccounts?: SavingsAccount[]
  funds?: InvestFund[]
  /** Opening amount for investments that match no fund. */
  otherInvestedOpening?: number
  months: Month[]
  entries: Entry[]
  debts: DebtEntry[]
  plan: BudgetPlan
  advisor: AdvisorConfig
}
