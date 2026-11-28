import { describe, expect, it } from 'vitest'
import { computeAll } from '../engine/month'
import { freshData, newMonth } from '../store/actions'
import { dateReminders, fuelCardToday, fuelMonthFor } from './dates'

function twoMonths() {
  const d = freshData()
  const nov = { ...newMonth('2026-11', 0, 28500), closed: true }
  const dec = newMonth('2026-12', 1, 28500)
  return { ...d, months: [nov, dec], entries: [{ id: 'f', monthId: '2026-11', seq: 0, item: 'PSO', amountExpr: '28491', amount: 28491, categoryId: 'fuel', paidBy: 'fuel' as const }] }
}

describe('fuel card refills on the 1st', () => {
  const d = twoMonths()
  it('fuel bought 25–30 Nov goes into Nov (old balance); from 1 Dec into Dec', () => {
    expect(fuelMonthFor(d, '2026-12', '2026-11-29')).toBe('2026-11')
    expect(fuelMonthFor(d, '2026-12', '2026-12-01')).toBe('2026-12')
  })
  it('before the 1st the card shows what is left of Nov, with Dec arriving on 1 Dec', () => {
    const c = computeAll(d)
    expect(fuelCardToday(d, c, '2026-12', '2026-11-29')).toEqual({ balance: 9, arriving: 28500, arrivesOn: '1 Dec' })
    expect(fuelCardToday(d, c, '2026-12', '2026-12-02')).toEqual({ balance: 28500, arriving: 0, arrivesOn: '' })
  })
})

describe('statement on the 4th, due on the 25th, salary on the 25th', () => {
  const d = twoMonths()
  const withStatement = (paid: boolean) => ({ ...d, months: d.months.map((m) => (m.id === '2026-12' ? { ...m, card: { statement: 30000, statementPaid: paid } } : m)) })
  it('nothing before the 4th', () => expect(dateReminders(d, computeAll(d), '2026-12', '2026-12-03')).toEqual([]))
  it('asks for the statement from the 4th', () => {
    expect(dateReminders(d, computeAll(d), '2026-12', '2026-12-04')[0].message).toMatch(/statement from 4 Dec/)
  })
  it('reminds the due date from the 20th, warns after the 25th, quiet once ticked', () => {
    const x = withStatement(false)
    expect(dateReminders(x, computeAll(x), '2026-12', '2026-12-20')[0]).toMatchObject({ tone: 'info', message: expect.stringMatching(/due on 25 Dec/) })
    expect(dateReminders(x, computeAll(x), '2026-12', '2026-12-26')[0]).toMatchObject({ tone: 'warn' })
    const y = withStatement(true)
    expect(dateReminders(y, computeAll(y), '2026-12', '2026-12-20')).toEqual([])
  })
  it('suggests starting the next month from salary day', () => {
    const y = withStatement(true)
    expect(dateReminders(y, computeAll(y), '2026-12', '2026-12-25')).toEqual([{ tone: 'info', message: "Salary day has passed. Start Jan '27 when your salary lands.", action: 'startMonth' }])
  })
  it('only on the latest month', () => expect(dateReminders(d, computeAll(d), '2026-11', '2026-12-26')).toEqual([]))
})
