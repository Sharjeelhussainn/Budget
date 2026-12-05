// Add / edit an expense: amount first on a keypad, then item, category tile and how it was paid.
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, Delete, MoreHorizontal, Trash2 } from 'lucide-react'
import { evalAmount } from '../engine/expr'
import { PAID_BY_LABEL, type AppData, type Entry, type PaidBy } from '../engine/types'
import { shortName } from '../lib/categories'
import { fuelMonthFor } from '../lib/dates'
import { fmt, monthLabel, todayISO } from '../lib/format'
import { addEntry, addSadqaGiven, deleteEntry, moveEntry, recentItems, updateEntry, type EntryInput } from '../store/actions'
import { useApp } from '../store/AppContext'
import { CatIcon } from './Bits'
import { PickerSheet, type PickGroup } from './Pickers'
import { PrimaryButton, Sheet } from './Sheet'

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

export function QuickAddSheet({ open, onClose, monthId, editing }: { open: boolean; onClose: () => void; monthId: string; editing?: Entry }) {
  return (
    <Sheet open={open} onClose={onClose} full title={`${editing ? 'Edit expense' : 'Add expense'} · ${monthLabel(monthId)}`}>
      {open && <AddBody key={editing?.id ?? 'new'} onClose={onClose} monthId={monthId} editing={editing} />}
    </Sheet>
  )
}

const KEYS: { label: string; ch: string; op?: boolean }[] = [
  { label: '1', ch: '1' }, { label: '2', ch: '2' }, { label: '3', ch: '3' }, { label: '+', ch: '+', op: true },
  { label: '4', ch: '4' }, { label: '5', ch: '5' }, { label: '6', ch: '6' }, { label: '−', ch: '-', op: true },
  { label: '7', ch: '7' }, { label: '8', ch: '8' }, { label: '9', ch: '9' }, { label: '×', ch: '*', op: true },
  { label: '.', ch: '.' }, { label: '0', ch: '0' }, { label: 'del', ch: '' }, { label: '÷', ch: '/', op: true },
]

function AddBody({ onClose, monthId, editing }: { onClose: () => void; monthId: string; editing?: Entry }) {
  const { data, update, computed } = useApp()
  const [f, setF] = useState<EntryInput>(editing
    ? { item: editing.item, amountExpr: editing.amountExpr, categoryId: editing.categoryId, paidBy: editing.paidBy, date: editing.date }
    : { item: '', amountExpr: '', categoryId: '', paidBy: 'cash' })
  const [picker, setPicker] = useState<'category' | null>(null)
  const [error, setError] = useState('')
  const [savedCount, setSavedCount] = useState(0)
  const [isSadqa, setIsSadqa] = useState(false)
  const set = (patch: Partial<EntryInput>) => { setF((x) => ({ ...x, ...patch })); setError('') }

  const suggestions = useMemo(() => recentItems(data), [data])
  const q = f.item.trim().toLowerCase()
  const chips = (q ? suggestions.filter((s) => s.item.toLowerCase().includes(q) && s.item.toLowerCase() !== q) : suggestions).slice(0, 6)

  // most-used categories over the last ~3 months, for the tiles
  const tileIds = useMemo(() => {
    const ms = [...data.months].sort((a, b) => b.seq - a.seq).slice(0, 3).map((m) => m.id)
    const count = new Map<string, number>()
    for (const e of data.entries) if (ms.includes(e.monthId) && data.categories.some((c) => c.id === e.categoryId && !c.archived))
      count.set(e.categoryId, (count.get(e.categoryId) ?? 0) + 1)
    const top = [...count].sort((a, b) => b[1] - a[1]).map(([id]) => id)
    for (const id of ['food-eating-out', 'fuel', 'home-family', 'subscriptions', 'personal-expenses', 'gifts-occasions', 'car-maintenance'])
      if (!top.includes(id) && data.categories.some((c) => c.id === id)) top.push(id)
    return top.slice(0, 7)
  }, [data])
  const tiles = f.categoryId && !tileIds.includes(f.categoryId) ? [...tileIds.slice(0, 6), f.categoryId] : tileIds
  const cat = data.categories.find((c) => c.id === f.categoryId)

  const value = evalAmount(f.amountExpr)
  const hasOps = /[+\-*/]/.test(f.amountExpr.replace(/^-/, ''))
  const pretty = f.amountExpr.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\+/g, ' + ').replace(/(.)-/g, '$1 − ')

  const isCharity = cat?.name.toLowerCase().startsWith('charity') ?? false
  const sadqaMode = !editing && isCharity && isSadqa
  const saveMonthId = !editing && f.paidBy === 'fuel' ? fuelMonthFor(data, monthId, todayISO()) : monthId

  const press = (k: (typeof KEYS)[number]) => {
    if (k.label === 'del') return set({ amountExpr: f.amountExpr.slice(0, -1) })
    if (k.op && (f.amountExpr === '' || /[+\-*/]$/.test(f.amountExpr))) return set({ amountExpr: f.amountExpr === '' && k.ch === '-' ? '-' : f.amountExpr.replace(/[+\-*/]$/, '') + (f.amountExpr ? k.ch : '') })
    set({ amountExpr: f.amountExpr + k.ch })
  }

  const save = (another: boolean) => {
    if (!Number.isFinite(value) || f.amountExpr.trim() === '') return setError('Type the amount on the keypad')
    if (!f.item.trim()) return setError('Add what it was for')
    if (!f.categoryId) return setError('Pick a category')
    if (sadqaMode) update((d) => addSadqaGiven(d, monthId, value))
    else update((d) => (editing ? updateEntry(d, editing.id, f) : addEntry(d, saveMonthId, f)))
    if (another) { setF({ item: '', amountExpr: '', categoryId: '', paidBy: f.paidBy }); setSavedCount((n) => n + 1) }
    else onClose()
  }

  const cardStatus = editing && editing.paidBy === 'card' ? (computed.cardPaid[editing.id] ? 'Covered by a card payment' : 'Still on the card bill') : null

  return (
    <div className="flex min-h-full flex-col gap-3 pb-2">
      {savedCount > 0 && <div className="rounded-xl bg-card px-3 py-2 text-[13px] font-bold text-good">Saved {savedCount}. Add the next one.</div>}

      {/* amount */}
      <div className="text-center">
        <div className="h-[18px] text-[13px] font-bold text-muted">{hasOps ? `${pretty} =` : ''}</div>
        <div className="tnum text-[46px] font-extrabold leading-tight" aria-live="polite">
          <span className="mr-1.5 text-[18px] font-bold text-muted">Rs</span>
          {f.amountExpr === '' ? <span className="text-faint">0</span> : Number.isFinite(value) ? fmt(value) : <span className="text-bad">?</span>}
        </div>
      </div>

      {/* item + suggestions */}
      <input value={f.item} onChange={(e) => set({ item: e.target.value })} placeholder="What for? e.g. KFC I-10" aria-label="What for"
        className="w-full rounded-2xl bg-card px-4 py-3 font-bold outline-none placeholder:font-semibold placeholder:text-faint focus:ring-2 focus:ring-accent" />
      {chips.length > 0 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {chips.map((s) => (
            <button key={s.item} onClick={() => set({ item: s.item, categoryId: s.categoryId, paidBy: s.paidBy })}
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-card py-1.5 pl-1.5 pr-3 text-[13px] font-bold active:bg-soft">
              <CatIcon id={s.categoryId} size={22} />{s.item}
            </button>
          ))}
        </div>
      )}

      {/* category tiles */}
      <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Category">
        {tiles.map((id) => {
          const c = data.categories.find((x) => x.id === id)
          if (!c) return null
          const on = f.categoryId === id
          return (
            <button key={id} role="radio" aria-checked={on} onClick={() => set({ categoryId: id })}
              className={`flex flex-col items-center gap-1 rounded-2xl border-2 bg-card px-1 pb-1.5 pt-2 text-[12px] font-extrabold ${on ? 'border-accent' : 'border-transparent'}`}>
              <CatIcon id={id} size={34} /><span className="max-w-full truncate">{shortName(c.name)}</span>
            </button>
          )
        })}
        <button onClick={() => setPicker('category')} className="flex flex-col items-center gap-1 rounded-2xl bg-card px-1 pb-1.5 pt-2 text-[12px] font-extrabold text-muted">
          <span className="flex h-[34px] w-[34px] items-center justify-center rounded-xl bg-card2"><MoreHorizontal size={18} /></span>All
        </button>
      </div>

      {/* paid by */}
      {!sadqaMode && (
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Paid by">
          {(Object.keys(PAID_BY_LABEL) as PaidBy[]).map((k) => (
            <button key={k} role="radio" aria-checked={f.paidBy === k} onClick={() => set({ paidBy: k })}
              className={`min-h-[42px] rounded-full text-[13px] font-extrabold ${f.paidBy === k ? 'bg-brand text-white' : 'bg-card text-muted'}`}>{PAID_BY_LABEL[k]}</button>
          ))}
        </div>
      )}
      {f.paidBy === 'card' && !sadqaMode && (
        <label className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 text-[13px] font-bold text-muted">
          Date (optional)
          <input type="date" value={f.date ?? ''} onChange={(e) => set({ date: e.target.value || undefined })} className="bg-transparent text-right text-[15px] font-bold text-ink outline-none" />
        </label>
      )}
      {saveMonthId !== monthId && (
        <p className="rounded-2xl bg-warn-bg px-4 py-2.5 text-[12px] font-bold text-warn-ink">Your fuel card refills on the 1st, so this comes from {monthLabel(saveMonthId)}'s fuel balance and is saved there.</p>
      )}
      {!editing && isCharity && (
        <button onClick={() => setIsSadqa((v) => !v)} className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 text-left">
          <span className="pr-3 text-[13px] font-bold">Is this Sadqa from your Sadqa pot?<span className="block text-[11px] font-semibold text-muted">{isSadqa ? 'Saved as Sadqa given, not spending' : 'No: a normal Charity expense (Fitrana, Qurbani)'}</span></span>
          <span className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${isSadqa ? 'bg-brand' : 'bg-line-strong'}`}><span className={`h-5 w-5 rounded-full bg-white transition ${isSadqa ? 'translate-x-5' : ''}`} /></span>
        </button>
      )}
      {cardStatus && <p className="text-[12px] font-bold text-muted">{cardStatus}</p>}

      {/* keypad + save stay pinned to the bottom */}
      <div className="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 bg-bg px-4 pb-1 pt-2">
      <div className="grid grid-cols-4 gap-2">
        {KEYS.map((k) => (
          <button key={k.label} onClick={() => press(k)} aria-label={k.label === 'del' ? 'Delete digit' : k.label}
            className={`flex h-[44px] items-center justify-center rounded-2xl text-[21px] font-extrabold active:opacity-70 ${k.op ? 'bg-soft text-accent' : 'bg-card'}`}>
            {k.label === 'del' ? <Delete size={20} /> : k.label}
          </button>
        ))}
      </div>

      {error && <p className="text-center text-[13px] font-bold text-bad" role="alert">{error}</p>}
      <div className="flex gap-2">
        {editing ? (
          <>
            <button aria-label="Delete expense" onClick={() => { update((d) => deleteEntry(d, editing.id)); onClose() }} className="w-12 rounded-2xl bg-card text-bad active:bg-bad-bg"><Trash2 size={19} className="mx-auto" /></button>
            <button aria-label="Move up" onClick={() => update((d) => moveEntry(d, editing.id, -1))} className="w-12 rounded-2xl bg-card text-accent"><ArrowUp size={19} className="mx-auto" /></button>
            <button aria-label="Move down" onClick={() => update((d) => moveEntry(d, editing.id, 1))} className="w-12 rounded-2xl bg-card text-accent"><ArrowDown size={19} className="mx-auto" /></button>
            <PrimaryButton className="flex-1" onClick={() => save(false)}>Save changes</PrimaryButton>
          </>
        ) : (
          <>
            <button onClick={() => save(true)} className="min-h-[50px] rounded-2xl bg-card px-4 text-[14px] font-extrabold text-accent">Save + next</button>
            <PrimaryButton className="flex-1" onClick={() => save(false)}>
              {sadqaMode ? `Give ${Number.isFinite(value) && f.amountExpr ? fmt(value) : ''} Sadqa` : `Add ${Number.isFinite(value) && f.amountExpr ? fmt(value) : ''}${cat ? ` to ${shortName(cat.name)}` : ''}`}
            </PrimaryButton>
          </>
        )}
      </div>
      </div>

      <PickerSheet open={picker === 'category'} onClose={() => setPicker(null)} title="Category" searchable
        groups={categoryGroups(data, tileIds)} value={f.categoryId} onPick={(v) => set({ categoryId: v })} />
    </div>
  )
}

export function ChoiceRow({ label, value, onClick, placeholder }: { label: string; value: string; onClick: () => void; placeholder?: boolean }) {
  return (
    <button type="button" onClick={onClick} className="mb-2 flex w-full items-center justify-between rounded-2xl bg-card px-4 py-3 text-left active:bg-soft">
      <span className="text-[13px] font-bold text-muted">{label}</span>
      <span className={`flex items-center gap-1 text-[15px] font-bold ${placeholder ? 'text-accent' : ''}`}>{value}<ChevronRight size={16} className="text-muted" /></span>
    </button>
  )
}
