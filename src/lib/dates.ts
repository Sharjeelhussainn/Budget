// Date-aware helpers. A month record like '2026-12' is a salary cycle: it starts on the salary day (25 Nov)
// and runs to the day before the next salary (24 Dec). The fuel card refills on the 1st of the calendar month,
// the card statement arrives on the 4th and is due on the 25th.
import type { Computed } from '../engine/month'
import type { AppData } from '../engine/types'
import { fmt, monthLabel, nextMonthId } from './format'

const pad = (n: number) => String(n).padStart(2, '0')
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayLabel = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`
const on = (monthId: string, day: number) => `${monthId}-${pad(day)}`

function prevMonthOf(data: AppData, monthId: string) {
  const m = data.months.find((x) => x.id === monthId)
  if (!m) return undefined
  return data.months.filter((x) => x.seq < m.seq).sort((a, b) => b.seq - a.seq)[0]
}

/**
 * Fuel-card purchases made before this record's fuel refill (e.g. 25–30 Nov for "Dec '26")
 * are paid from last month's fuel balance, so they belong to the previous month record.
 */
export function fuelMonthFor(data: AppData, monthId: string, today: string): string {
  const refill = on(monthId, data.settings.fuelRefillDay ?? 1)
  if (today >= refill) return monthId
  return prevMonthOf(data, monthId)?.id ?? monthId
}

/** What is on the fuel card today, as seen from a month record. */
export function fuelCardToday(data: AppData, c: Computed, monthId: string, today: string) {
  const r = c.byId[monthId]
  const refill = on(monthId, data.settings.fuelRefillDay ?? 1)
  const prev = prevMonthOf(data, monthId)
  if (today < refill && prev) {
    return { balance: c.byId[prev.id].fuelLeft, arriving: r.month.fuelAllowance, arrivesOn: dayLabel(refill) }
  }
  return { balance: r.fuelLeft, arriving: 0, arrivesOn: '' }
}

export interface Reminder {
  tone: 'warn' | 'info'
  message: string
  action?: 'startMonth'
}

/** Reminders that depend on today's date (shown on the latest month). */
export function dateReminders(data: AppData, _c: Computed, monthId: string, today: string): Reminder[] {
  const s = data.settings
  const latest = [...data.months].sort((a, b) => b.seq - a.seq)[0]
  if (!latest || latest.id !== monthId) return []
  const m = latest
  const out: Reminder[] = []
  const statementOn = on(m.id, s.statementDay ?? 4)
  const dueOn = on(m.id, s.statementDueDay ?? 25)
  const nextId = nextMonthId(m.id)
  const salaryOn = on(m.id, s.salaryDay ?? 25) // salary for the next record lands on the 25th of this record's month

  if (today >= statementOn && m.card.statement === undefined)
    out.push({ tone: 'warn', message: `Enter your card statement from ${dayLabel(statementOn)} (Credit card section).` })
  if (m.card.statement !== undefined && !m.card.statementPaid && today >= on(m.id, (s.statementDueDay ?? 25) - 5)) {
    out.push({ tone: today > dueOn ? 'warn' : 'info', message: today > dueOn
      ? `Card statement of ${fmt(m.card.statement)} was due on ${dayLabel(dueOn)}. Tick it as paid once you pay.`
      : `Card statement of ${fmt(m.card.statement)} is due on ${dayLabel(dueOn)}.` })
  }
  if (today >= salaryOn)
    out.push({ tone: 'info', message: `Salary day has passed. Start ${monthLabel(nextId)} when your salary lands.`, action: 'startMonth' })
  return out
}
