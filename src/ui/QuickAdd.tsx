// Add / edit an expense. Each choice (category, paid by) opens its own pop-up.
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, Trash2 } from 'lucide-react'
import { evalAmount } from '../engine/expr'
import { PAID_BY_LABEL, type AppData, type Entry, type PaidBy } from '../engine/types'
import { addEntry, addSadqaGiven, deleteEntry, moveEntry, recentItems, updateEntry, type EntryInput } from '../store/actions'
import { useApp } from '../store/AppContext'
import { monthLabel, todayISO } from '../lib/format'
import { fuelMonthFor } from '../lib/dates'
import { AmountInput, PickerSheet, type PickGroup } from './Pickers'
import { PrimaryButton, SecondaryButton, Sheet } from './Sheet'

export function categoryGroups(data: AppData, recentIds: string[] = []): PickGroup[] {
  const cats = data.categories.filter((c) => !c.archived).sort((a, b) => a.order - b.order)
  const opt = (c: (typeof cats)[number]) => ({ value: c.id, label: c.name, hint: c.bucket === 'NeedsFun' ? 'Needs + Fun' : undefined })
  const byId = new Map(cats.map((c) => [c.id, c]))
  const recent = recentIds.map((id) => byId.get(id)).filter((c) => !!c).slice(0, 4)
  return [
    ...(recent.length ? [{ title: 'Recent', options: recent.map(opt) }] : []),
    { title: 'Needs', options: cats.filter((c) => c.group === 'Spending' && (c.bucket === 'Needs' || c.bucket === 'NeedsFun')).map(opt) },
    { title: 'Fun', options: cats.filter((c) => c.group === 'Spending' && c.bucket === 'Fun').map(opt) },
    { title: 'Investment', options: cats.filter((c) => c.group === 'Investment').map(opt) },
    { title: 'Loan', options: cats.filter((c) => c.group === 'Loan').map(opt) },
  ]
}

const PAID_GROUPS: PickGroup[] = [{ title: '', options: (Object.keys(PAID_BY_LABEL) as PaidBy[]).map((k) => ({ value: k, label: PAID_BY_LABEL[k] })) }]

export function QuickAddSheet({ open, onClose, monthId, editing }: { open: boolean; onClose: () => void; monthId: string; editing?: Entry }) {
  return (
    <Sheet open={open} onClose={onClose} title={`${editing ? 'Edit expense' : 'Add expense'} · ${monthLabel(monthId)}`}>
      {open && <QuickAddBody key={editing?.id ?? 'new'} onClose={onClose} monthId={monthId} editing={editing} />}
    </Sheet>
  )
}

function QuickAddBody({ onClose, monthId, editing }: { onClose: () => void; monthId: string; editing?: Entry }) {
  const { data, update, computed } = useApp()
  const empty: EntryInput = { item: '', amountExpr: '', categoryId: '', paidBy: 'cash' }
  const [f, setF] = useState<EntryInput>(editing ? { item: editing.item, amountExpr: editing.amountExpr, categoryId: editing.categoryId, paidBy: editing.paidBy, date: editing.date } : empty)
  const [picker, setPicker] = useState<'category' | 'paid' | null>(null)
  const [itemFocus, setItemFocus] = useState(false)
  const [error, setError] = useState('')
  const [savedCount, setSavedCount] = useState(0)
  const [isSadqa, setIsSadqa] = useState(false)

  const suggestions = useMemo(() => recentItems(data), [data])
  const q = f.item.trim().toLowerCase()
  const matches = (q ? suggestions.filter((s) => s.item.toLowerCase().includes(q) && s.item.toLowerCase() !== q) : suggestions).slice(0, 5)
  const recentCats = useMemo(() => [...new Set(suggestions.slice(0, 30).map((s) => s.categoryId))], [suggestions])
  const catName = data.categories.find((c) => c.id === f.categoryId)?.name

  const set = (patch: Partial<EntryInput>) => {
    setF((x) => ({ ...x, ...patch }))
    setError('')
  }

  const save = (another: boolean) => {
    if (!f.item.trim()) return setError('Enter what it was for')
    if (!Number.isFinite(evalAmount(f.amountExpr))) return setError('Enter a valid amount, like 540 or 540+100')
    if (!f.categoryId) return setError('Choose a category')
    if (sadqaMode) update((d) => addSadqaGiven(d, monthId, evalAmount(f.amountExpr)))
    else update((d) => (editing ? updateEntry(d, editing.id, f) : addEntry(d, saveMonthId, f)))
    if (another) {
      setF({ ...empty, paidBy: f.paidBy })
      setSavedCount((n) => n + 1)
    } else onClose()
  }

  // fuel bought before the card refills (e.g. 25–30 Nov) is paid from last month's fuel balance
  const saveMonthId = !editing && f.paidBy === 'fuel' ? fuelMonthFor(data, monthId, todayISO()) : monthId
  const refillDay = data.settings.fuelRefillDay ?? 1
  const refillLabel = `${refillDay} ${monthLabel(monthId).split(' ')[0]}`

  const isCharity = data.categories.find((c) => c.id === f.categoryId)?.name.toLowerCase().startsWith('charity') ?? false
  const sadqaMode = !editing && isCharity && isSadqa

  const cardStatus = editing && editing.paidBy === 'card' ? (computed.cardPaid[editing.id] ? 'Covered by a card payment' : 'Still on the card bill') : null

  return (
    <div>
      {savedCount > 0 && <div className="mb-2 rounded-lg bg-total px-3 py-2 text-[13px] text-good">Saved {savedCount}. Add the next one.</div>}

      <Field label="Item">
        <input value={f.item} onChange={(e) => set({ item: e.target.value })} onFocus={() => setItemFocus(true)} onBlur={() => setTimeout(() => setItemFocus(false), 150)}
          placeholder="KFC I-10" className="w-full rounded-xl border border-band-strong px-3 py-2.5 outline-none focus:border-plum" autoFocus={!editing} />
        {itemFocus && matches.length > 0 && (
          <div className="mt-1 overflow-hidden rounded-xl border border-band">
            {matches.map((s) => (
              <button key={s.item} type="button" onMouseDown={(e) => e.preventDefault()}
                onClick={() => { set({ item: s.item, categoryId: s.categoryId, paidBy: s.paidBy }); setItemFocus(false) }}
                className="flex w-full items-center justify-between border-b border-total px-3 py-2 text-left text-[14px] last:border-0 active:bg-total">
                <span>{s.item}</span>
                <span className="text-[12px] text-muted">{data.categories.find((c) => c.id === s.categoryId)?.name} · {PAID_BY_LABEL[s.paidBy]}</span>
              </button>
            ))}
          </div>
        )}
      </Field>

      <Field label="Amount (PKR)">
        <AmountInput value={f.amountExpr} onChange={(s) => set({ amountExpr: s })} />
      </Field>

      <ChoiceRow label="Category" value={catName ?? 'Choose'} placeholder={!catName} onClick={() => setPicker('category')} />
      {!editing && isCharity && (
        <button type="button" onClick={() => setIsSadqa((v) => !v)} className="mb-2 flex w-full items-center justify-between rounded-xl border border-band-strong px-3 py-2.5 text-left">
          <span className="pr-3 text-[13px]">Is this Sadqa from your Sadqa pot?<span className="block text-[11px] text-muted">{isSadqa ? 'Saved as Sadqa given (reduces the pot, not spending)' : 'No: saved as a normal Charity expense (e.g. Fitrana, Qurbani)'}</span></span>
          <span className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${isSadqa ? 'bg-plum' : 'bg-band-strong'}`}>
            <span className={`h-5 w-5 rounded-full bg-white transition ${isSadqa ? 'translate-x-5' : ''}`} />
          </span>
        </button>
      )}
      {!sadqaMode && <ChoiceRow label="Paid by" value={PAID_BY_LABEL[f.paidBy]} onClick={() => setPicker('paid')} />}
      {saveMonthId !== monthId && (
        <p className="mb-2 rounded-lg bg-band px-3 py-2 text-[12px] text-plum">
          Your fuel card refills on {refillLabel}, so this is paid from {monthLabel(saveMonthId)}'s fuel balance and will be saved in {monthLabel(saveMonthId)}.
        </p>
      )}
      {f.paidBy === 'card' && (
        <label className="mb-2 flex items-center justify-between rounded-xl border border-band-strong px-3 py-2.5">
          <span className="text-[13px] text-muted">Date (optional)</span>
          <input type="date" value={f.date ?? ''} onChange={(e) => set({ date: e.target.value || undefined })} className="bg-transparent text-right text-[15px] outline-none" />
        </label>
      )}
      {cardStatus && <p className="mb-2 text-[12px] text-muted">{cardStatus}</p>}

      {error && <p className="mb-2 text-[13px] text-bad" role="alert">{error}</p>}

      <div className="mt-3 flex gap-2">
        {editing ? (
          <>
            <button aria-label="Delete" onClick={() => { update((d) => deleteEntry(d, editing.id)); onClose() }} className="rounded-xl border border-band-strong px-3 text-bad active:bg-bad-bg"><Trash2 size={18} /></button>
            <button aria-label="Move up" onClick={() => update((d) => moveEntry(d, editing.id, -1))} className="rounded-xl border border-band-strong px-3 text-plum active:bg-band"><ArrowUp size={18} /></button>
            <button aria-label="Move down" onClick={() => update((d) => moveEntry(d, editing.id, 1))} className="rounded-xl border border-band-strong px-3 text-plum active:bg-band"><ArrowDown size={18} /></button>
            <PrimaryButton className="flex-1" onClick={() => save(false)}>Save</PrimaryButton>
          </>
        ) : (
          <>
            <SecondaryButton className="flex-1" onClick={() => save(true)}>Save and add</SecondaryButton>
            <PrimaryButton className="flex-1" onClick={() => save(false)}>Save</PrimaryButton>
          </>
        )}
      </div>

      <PickerSheet open={picker === 'category'} onClose={() => setPicker(null)} title="Category" searchable
        groups={categoryGroups(data, recentCats)} value={f.categoryId} onPick={(v) => set({ categoryId: v })} />
      <PickerSheet open={picker === 'paid'} onClose={() => setPicker(null)} title="Paid by"
        groups={PAID_GROUPS} value={f.paidBy} onPick={(v) => set({ paidBy: v as PaidBy })} />
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <div className="mb-1 text-[13px] text-muted">{label}</div>
      {children}
    </div>
  )
}

export function ChoiceRow({ label, value, onClick, placeholder }: { label: string; value: string; onClick: () => void; placeholder?: boolean }) {
  return (
    <button type="button" onClick={onClick} className="mb-2 flex w-full items-center justify-between rounded-xl border border-band-strong px-3 py-2.5 text-left active:bg-total">
      <span className="text-[13px] text-muted">{label}</span>
      <span className={`flex items-center gap-1 text-[15px] ${placeholder ? 'text-plum' : ''}`}>{value}<ChevronRight size={16} className="text-muted" /></span>
    </button>
  )
}
