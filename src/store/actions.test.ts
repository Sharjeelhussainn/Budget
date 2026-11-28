import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { computeAll } from '../engine/month'
import { addEntry, addSadqaGiven, deleteEntry, exportJSON, freshData, moveEntry, parseBackup, recentItems, startNewMonth, updateEntry } from './actions'
import { loadData, saveData } from './storage'

describe('entry actions', () => {
  const d0 = freshData()
  const mid = d0.months[0].id
  const d1 = addEntry(addEntry(d0, mid, { item: 'KFC I-10', amountExpr: '540+100', categoryId: 'food-eating-out', paidBy: 'card', date: '2026-12-02' }),
    mid, { item: 'Petrol', amountExpr: '5000', categoryId: 'fuel', paidBy: 'fuel', date: '2026-12-02' })

  it('adds entries in order, evaluating maths; dates only kept for card', () => {
    expect(d1.entries.map((e) => [e.item, e.amount, e.seq, e.date])).toEqual([['KFC I-10', 640, 0, '2026-12-02'], ['Petrol', 5000, 1, undefined]])
  })
  it('edits, reorders and deletes', () => {
    const [a, b] = d1.entries
    const d2 = updateEntry(d1, a.id, { item: 'KFC', amountExpr: '700', categoryId: 'food-eating-out', paidBy: 'cash', date: '2026-12-02' })
    expect(d2.entries[0]).toMatchObject({ item: 'KFC', amount: 700, paidBy: 'cash', date: undefined })
    const d3 = moveEntry(d2, b.id, -1)
    expect(d3.entries.find((e) => e.id === b.id)!.seq).toBe(0)
    expect(deleteEntry(d3, a.id).entries).toHaveLength(1)
  })
  it('suggests recent items with their last category and paid-by', () => {
    expect(recentItems(d1)[0]).toMatchObject({ item: 'Petrol', categoryId: 'fuel', paidBy: 'fuel' })
  })
})

describe('start new month', () => {
  it('closes the latest month, creates the next and carries card / sadqa / bank forward', () => {
    let d = freshData()
    const first = d.months[0].id
    d = { ...d, months: d.months.map((m) => ({ ...m, income: { ...m.income, salary: 100000 }, balances: { 'meezan-bank': 50000 } })) }
    d = addEntry(d, first, { item: 'Dinner', amountExpr: '3000', categoryId: 'food-eating-out', paidBy: 'card' })
    const { data, monthId } = startNewMonth(d)
    const c = computeAll(data)
    expect(data.months.find((m) => m.id === first)!.closed).toBe(true)
    expect(c.byId[monthId].unpaidFromLast).toBe(3000)
    expect(c.byId[monthId].potFromLast).toBe(2000)
    expect(c.byId[monthId].bankLastMonth).toBe(50000)
    expect(data.months.find((m) => m.id === monthId)!.fuelAllowance).toBe(28500)
    // card still owed at month end is recorded on the closed month
    expect(data.months.find((m) => m.id === first)!.cardOwedAtEnd).toBe(3000)
    expect(c.byId[first].endPosition).toMatchObject({ source: 'recorded', cardOwed: 3000, value: 50000 - 3000 })
  })
})

describe('backup', () => {
  it('export then import gives back the same data', () => {
    const d = addEntry(freshData(), freshData().months[0].id, { item: 'x', amountExpr: '1', categoryId: 'misc', paidBy: 'cash' })
    const back = parseBackup(exportJSON(d))
    expect(back.entries).toEqual(d.entries)
    expect(back.months).toEqual(d.months)
  })
  it('rejects files that are not backups', () => {
    expect(() => parseBackup('hello')).toThrow(/not JSON/)
    expect(() => parseBackup('{"a":1}')).toThrow(/doesn't look like/)
  })
  it('saves to and loads from IndexedDB', async () => {
    const d = freshData()
    await saveData(d)
    expect(await loadData()).toEqual(d)
  })
})

describe('sadqa from the pot', () => {
  it('reduces the pot and is not spending', () => {
    const d0 = freshData()
    const mid = d0.months[0].id
    const d = { ...d0, months: d0.months.map((m) => ({ ...m, income: { ...m.income, salary: 100000 } })) }
    const c = computeAll(addSadqaGiven(addSadqaGiven(d, mid, 500), mid, 250))
    expect(c.byId[mid].month.sadqaGiven).toBe(750)
    expect(c.byId[mid].potNow).toBe(2000 - 750)
    expect(c.byId[mid].totalSpending).toBe(0)
  })
})
