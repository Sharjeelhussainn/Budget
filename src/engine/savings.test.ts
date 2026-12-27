import { describe, expect, it } from 'vitest'
import { addEntry, applyAddOn, freshData, parseAddOn, saveSavings, startNewMonth, updateMonth } from '../store/actions'
import { computeAll } from './month'
import { computeInvested } from './savings'

const base = () => {
  const d = freshData()
  const id = d.months[0].id
  return { id, d: updateMonth(d, id, (m) => ({ ...m, fuelAllowance: 0, sadqaOverride: 0, income: { ...m.income, salary: 1000 }, balances: { cash: 700 } })) }
}
const res = (d: ReturnType<typeof base>['d'], id: string) => computeAll(d).byId[id]

describe('savings', () => {
  it('money moved to savings is not missing, and stays out of Money you have', () => {
    const { d, id } = base()
    expect(res(d, id).difference).toBe(-300)
    const r = res(saveSavings(d, id, { name: 'S', balance: 300, alreadyHad: 0 }), id)
    expect([r.difference, r.haveNow, r.savingsTotal]).toEqual([0, 700, 300])
  })
  it('money already in savings does not change the check', () => {
    const { d, id } = base()
    expect(res(saveSavings(d, id, { name: 'S', balance: 5000, alreadyHad: 5000 }), id).difference).toBe(-300)
  })
  it('carries forward, and taking money out raises the expected bank balance', () => {
    const { d, id } = base()
    const s = saveSavings(d, id, { id: 's', name: 'S', balance: 300, alreadyHad: 0 })
    const n = startNewMonth(s)
    expect([res(n.data, n.monthId).savingsTotal, res(n.data, n.monthId).movedToSavings]).toEqual([300, 0])
    const out = saveSavings(n.data, n.monthId, { id: 's', name: 'S', balance: 100, alreadyHad: 0 })
    expect(res(out, n.monthId).expectedInBank - res(n.data, n.monthId).expectedInBank).toBe(200)
  })
  it('add-on keeps existing entries; funds match by word and unmatched goes to other', () => {
    const { d, id } = base()
    let x = addEntry(d, id, { item: 'ABC shares', amountExpr: '100', categoryId: 'investments', paidBy: 'cash' })
    x = addEntry(x, id, { item: 'Gold', amountExpr: '40', categoryId: 'investments', paidBy: 'cash' })
    const a = parseAddOn(JSON.stringify({ kind: 'budget-savings', savingsAccounts: [{ id: 's', name: 'S', order: 0, alreadyHad: 0 }], funds: [{ id: 'f', name: 'F', order: 0, keywords: ['abc'], unlogged: 10 }], savings: { [id]: { s: 5 } } }))!
    const y = applyAddOn(applyAddOn(x, a), a)
    expect(y.entries).toEqual(x.entries)
    expect([y.savingsAccounts!.length, y.funds!.length, res(y, id).savingsTotal]).toEqual([1, 1, 5])
    const t = computeInvested(y)
    expect([t.funds[0].total, t.other, t.total]).toEqual([110, 40, 150])
    expect(parseAddOn(JSON.stringify(x))).toBeNull()
  })
})
