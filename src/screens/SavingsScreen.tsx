import { useState } from 'react'
import { ChevronLeft, PiggyBank, TrendingUp, Wallet } from 'lucide-react'
import { evalAmount } from '../engine/expr'
import { computeInvested } from '../engine/savings'
import { fmt } from '../lib/format'
import { latestMonth, saveAccount, saveFund, saveSavings, visibleAccounts, type AccountGroup } from '../store/actions'
import { useApp } from '../store/AppContext'
import { Row, Section } from '../ui/Bits'
import { AmountInput } from '../ui/Pickers'
import { PrimaryButton, SecondaryButton, Sheet } from '../ui/Sheet'

type Form = { kind: 'savings' | 'fund' | 'other' | 'account'; id?: string; name: string; amount: string; had: string; keywords: string; first: boolean; group: AccountGroup; archived: boolean }
const blank = { amount: '', had: '', keywords: '', first: false, group: 'spending' as AccountGroup, archived: false }
const toNum = (s: string) => (s.trim() === '' ? 0 : evalAmount(s))

/** Running total of money put in, up to and including a month. */
export function InvestedBox({ monthId, onFund, onOther }: { monthId: string; onFund?: (id: string) => void; onOther?: () => void }) {
  const { data } = useApp()
  const t = computeInvested(data, monthId)
  if (!onFund && t.total === 0) return null
  const opening = data.otherInvestedOpening ?? 0
  const hint = (logged: number, open: number) => (open !== 0 ? `${fmt(logged)} logged + ${fmt(open)} opening amount` : undefined)
  return (
    <Section title="Invested so far" icon={<TrendingUp size={16} />}>
      {t.funds.map((f) => <Row key={f.id} label={f.name} value={f.total} hint={hint(f.logged, f.unlogged)} onTap={onFund && (() => onFund(f.id))} />)}
      <Row label="Other" value={t.other} hint={hint(t.other - opening, opening)} onTap={onOther} />
      <Row label="Total invested" value={t.total} total />
      <p className="py-2 text-[12px] text-muted">Money put in up to this month, not what it's worth today.</p>
    </Section>
  )
}

export function SavingsScreen({ onBack }: { onBack: () => void }) {
  const { data, update, computed } = useApp()
  const [form, setForm] = useState<Form | null>(null)
  const m = latestMonth(data)
  const r = computed.byId[m.id]
  const accounts = visibleAccounts(data.savingsAccounts, r.savingsBalances)
  const all = [...data.accounts.map((a) => ({ ...a, group: 'spending' as AccountGroup })), ...(data.savingsAccounts ?? []).map((a) => ({ ...a, archived: !!a.archived, group: 'savings' as AccountGroup }))]

  const openSavings = (id: string) => {
    const a = accounts.find((x) => x.id === id)
    const earlier = data.months.some((x) => x.seq < m.seq && x.savings?.[id] !== undefined)
    setForm({ ...blank, kind: 'savings', id, name: a?.name ?? '', amount: a ? String(r.savingsBalances[a.id] ?? 0) : '', had: a ? String(a.alreadyHad) : '', keywords: '', first: !earlier })
  }
  const openFund = (id?: string) => {
    const f = data.funds?.find((x) => x.id === id)
    setForm({ ...blank, kind: 'fund', id, name: f?.name ?? '', amount: f ? String(f.unlogged) : '', had: '', keywords: f?.keywords.join(', ') ?? '', first: false })
  }
  const valid = !!form && form.name.trim() !== '' && Number.isFinite(toNum(form.amount)) && Number.isFinite(toNum(form.had))
  const save = () => {
    if (!form || !valid) return
    if (form.kind === 'savings') update((d) => saveSavings(d, m.id, { id: form.id, name: form.name, balance: toNum(form.amount), alreadyHad: toNum(form.had) }))
    else if (form.kind === 'account') update((d) => saveAccount(d, { id: form.id, name: form.name, group: form.group, archived: form.archived }))
    else if (form.kind === 'other') update((d) => ({ ...d, otherInvestedOpening: toNum(form.amount) }))
    else update((d) => saveFund(d, { id: form.id, name: form.name, keywords: (form.keywords.trim() || form.name).split(','), unlogged: toNum(form.amount) }))
    setForm(null)
  }
  const field = 'w-full rounded-xl border border-line-strong bg-transparent px-3 py-2.5 text-[16px] outline-none'

  return (
    <div className="pt-safe px-4 pb-28">
      <button onClick={onBack} className="-ml-2 mt-1 flex items-center gap-1 rounded-lg px-2 py-1 text-[15px] text-accent active:bg-soft"><ChevronLeft size={18} />More</button>
      <h1 className="mt-1 text-[24px] font-extrabold">Accounts, savings and investments</h1>
      <p className="mt-1 text-[13px] text-muted">Savings and investments are never counted in "Money you have".</p>

      <Section title={`Savings · ${m.label}`} icon={<PiggyBank size={16} />}>
        {accounts.length === 0 && <p className="py-2 text-[14px] text-muted">No savings accounts yet.</p>}
        {accounts.map((a) => <Row key={a.id} label={a.name} value={r.savingsBalances[a.id] ?? 0} input onTap={() => openSavings(a.id)} />)}
        {accounts.length > 0 && <Row label="Total savings" value={r.savingsTotal} total />}
        {accounts.length > 0 && <Row label="Last month's savings" value={r.savingsLastMonth} />}
        {accounts.length > 0 && <Row label="Moved to savings this month" value={r.movedToSavings} />}
      </Section>

      <InvestedBox monthId={m.id} onFund={openFund} onOther={() => setForm({ ...blank, kind: 'other', name: 'Other', amount: String(data.otherInvestedOpening ?? 0) })} />
      <SecondaryButton className="mt-2 w-full" onClick={() => openFund()}>Add fund</SecondaryButton>

      <Section title="Manage accounts" icon={<Wallet size={16} />}>
        <p className="py-1 text-[12px] text-muted">Tap one to rename it, hide it, or switch it between spending and savings.</p>
        {all.map((a) => (
          <button key={a.id} onClick={() => setForm({ ...blank, kind: 'account', id: a.id, name: a.name, group: a.group, archived: a.archived })}
            className="flex w-full items-center justify-between border-b border-line px-1 py-2.5 text-[14px] font-semibold last:border-0 active:bg-soft">
            <span className={a.archived ? 'text-muted' : ''}>{a.name}</span><span className="text-[12px] text-muted">{a.group === 'spending' ? 'Spending' : 'Savings'}{a.archived ? ' · hidden' : ''}</span>
          </button>
        ))}
      </Section>
      <SecondaryButton className="mt-2 w-full" onClick={() => setForm({ ...blank, kind: 'account', name: '' })}>Add account</SecondaryButton>

      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.kind === 'other' ? 'Other investments' : form?.id ? 'Edit' : form?.kind === 'fund' ? 'Add fund' : 'Add account'}
        footer={<PrimaryButton className="w-full" disabled={!valid} onClick={save}>Save</PrimaryButton>}>
        {form && (
          <div className="flex flex-col gap-4 text-[14px] font-semibold">
            {form.kind !== 'other' && <label className="block">Name<input className={`${field} mt-1`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>}
            {form.kind !== 'account' && <div>{form.kind === 'savings' ? `Balance in ${m.label}` : 'Opening amount (put in before you logged it)'}
              <div className="mt-1"><AmountInput value={form.amount} onChange={(amount) => setForm({ ...form, amount })} /></div></div>}
            {form.kind === 'savings' && form.first && (
              <div>How much of it did you have before {m.label}?
                <div className="mt-1"><AmountInput value={form.had} onChange={(had) => setForm({ ...form, had })} /></div>
                <p className="mt-1 text-[12px] text-muted">The rest is treated as moved out of your bank this month.</p></div>
            )}
            {form.kind === 'account' && (
              <>
                <div>Group
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    {(['spending', 'savings'] as const).map((g) => (
                      <button key={g} type="button" aria-pressed={form.group === g} onClick={() => setForm({ ...form, group: g })}
                        className={`min-h-[44px] rounded-xl font-extrabold ${form.group === g ? 'bg-brand text-white' : 'bg-card2 text-muted'}`}>{g === 'spending' ? 'Spending' : 'Savings'}</button>
                    ))}
                  </div>
                  <p className="mt-1 text-[12px] text-muted">Changing the group applies to every month, past ones included.</p>
                </div>
                <label className="flex min-h-[44px] items-center justify-between">Hide this account
                  <input type="checkbox" className="h-5 w-5" checked={form.archived} onChange={(e) => setForm({ ...form, archived: e.target.checked })} /></label>
                <p className="-mt-3 text-[12px] text-muted">Its history stays. It still shows in any month where it holds money.</p>
              </>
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
