import { useState } from 'react'
import { ChevronLeft, PiggyBank, TrendingUp } from 'lucide-react'
import { evalAmount } from '../engine/expr'
import { computeInvested, computeSavings } from '../engine/savings'
import { fmt } from '../lib/format'
import { latestMonth, saveFund, saveSavings } from '../store/actions'
import { useApp } from '../store/AppContext'
import { Row, Section } from '../ui/Bits'
import { AmountInput } from '../ui/Pickers'
import { PrimaryButton, SecondaryButton, Sheet } from '../ui/Sheet'

type Form = { kind: 'savings' | 'fund'; id?: string; name: string; amount: string; had: string; keywords: string; first: boolean }
const toNum = (s: string) => (s.trim() === '' ? 0 : evalAmount(s))

export function SavingsScreen({ onBack }: { onBack: () => void }) {
  const { data, update, computed } = useApp()
  const [form, setForm] = useState<Form | null>(null)
  const m = latestMonth(data)
  const accounts = [...(data.savingsAccounts ?? [])].sort((a, b) => a.order - b.order)
  const state = computeSavings(data, computed.months.map((r) => r.month))[m.id]
  const invested = computeInvested(data)

  const openSavings = (id?: string) => {
    const a = accounts.find((x) => x.id === id)
    const earlier = data.months.some((x) => x.seq < m.seq && id !== undefined && x.savings?.[id] !== undefined)
    setForm({ kind: 'savings', id, name: a?.name ?? '', amount: a ? String(state.balances[a.id] ?? 0) : '', had: a ? String(a.alreadyHad) : '', keywords: '', first: !earlier })
  }
  const openFund = (id?: string) => {
    const f = data.funds?.find((x) => x.id === id)
    setForm({ kind: 'fund', id, name: f?.name ?? '', amount: f ? String(f.unlogged) : '', had: '', keywords: f?.keywords.join(', ') ?? '', first: false })
  }
  const valid = !!form && form.name.trim() !== '' && Number.isFinite(toNum(form.amount)) && Number.isFinite(toNum(form.had))
  const save = () => {
    if (!form || !valid) return
    if (form.kind === 'savings') update((d) => saveSavings(d, m.id, { id: form.id, name: form.name, balance: toNum(form.amount), alreadyHad: toNum(form.had) }))
    else update((d) => saveFund(d, { id: form.id, name: form.name, keywords: (form.keywords.trim() || form.name).split(','), unlogged: toNum(form.amount) }))
    setForm(null)
  }
  const field = 'w-full rounded-xl border border-line-strong bg-transparent px-3 py-2.5 text-[16px] outline-none'

  return (
    <div className="pt-safe px-4 pb-28">
      <button onClick={onBack} className="-ml-2 mt-1 flex items-center gap-1 rounded-lg px-2 py-1 text-[15px] text-accent active:bg-soft"><ChevronLeft size={18} />More</button>
      <h1 className="mt-1 text-[24px] font-extrabold">Savings and investments</h1>
      <p className="mt-1 text-[13px] text-muted">Kept apart from your spending money, so none of it is in "Money you have".</p>

      <Section title={`Savings · ${m.label}`} icon={<PiggyBank size={16} />}>
        {accounts.length === 0 && <p className="py-2 text-[14px] text-muted">No savings accounts yet.</p>}
        {accounts.map((a) => <Row key={a.id} label={a.name} value={state.balances[a.id] ?? 0} input onTap={() => openSavings(a.id)} />)}
        {accounts.length > 0 && <Row label="Total savings" value={state.total} total />}
        {state.moved !== 0 && <Row label={state.moved > 0 ? 'Moved from bank this month' : 'Taken back out this month'} value={Math.abs(state.moved)} />}
      </Section>
      <SecondaryButton className="mt-2 w-full" onClick={() => openSavings()}>Add savings account</SecondaryButton>

      <Section title="Invested so far" icon={<TrendingUp size={16} />}>
        {invested.funds.map((f) => (
          <Row key={f.id} label={f.name} value={f.total} hint={f.unlogged !== 0 ? `${fmt(f.logged)} logged + ${fmt(f.unlogged)} not logged` : undefined} onTap={() => openFund(f.id)} />
        ))}
        {invested.other !== 0 && <Row label="Other investments" value={invested.other} />}
        <Row label="Total invested" value={invested.total} total />
        <p className="py-2 text-[12px] text-muted">What you've put in, not what it's worth today. Expenses in the Investments category are added automatically.</p>
      </Section>
      <SecondaryButton className="mt-2 w-full" onClick={() => openFund()}>Add fund</SecondaryButton>

      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? form.name : form?.kind === 'fund' ? 'Add fund' : 'Add savings account'}
        footer={<PrimaryButton className="w-full" disabled={!valid} onClick={save}>Save</PrimaryButton>}>
        {form && (
          <div className="flex flex-col gap-4 text-[14px] font-semibold">
            <label className="block">Name<input className={`${field} mt-1`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <div>{form.kind === 'savings' ? `Balance in ${m.label}` : 'Put in but never logged as an expense'}
              <div className="mt-1"><AmountInput value={form.amount} onChange={(amount) => setForm({ ...form, amount })} /></div></div>
            {form.kind === 'savings' && form.first && (
              <div>How much of it did you have before {m.label}?
                <div className="mt-1"><AmountInput value={form.had} onChange={(had) => setForm({ ...form, had })} /></div>
                <p className="mt-1 text-[12px] text-muted">The rest is treated as moved out of your bank this month.</p></div>
            )}
            {form.kind === 'fund' && (
              <label className="block">Words to look for in expense names<input className={`${field} mt-1`} value={form.keywords} placeholder="Separate with commas" onChange={(e) => setForm({ ...form, keywords: e.target.value })} /></label>
            )}
          </div>
        )}
      </Sheet>
    </div>
  )
}
