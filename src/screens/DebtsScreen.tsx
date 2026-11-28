import { useState } from 'react'
import { ChevronRight, Plus, Trash2 } from 'lucide-react'
import { evalAmount } from '../engine/expr'
import type { DebtEntry, DebtType } from '../engine/types'
import type { DebtStatus, PersonDebt } from '../engine/summary'
import { fmt, todayISO } from '../lib/format'
import { addDebt, deleteDebt, updateDebt, type DebtInput } from '../store/actions'
import { useApp } from '../store/AppContext'
import { Tile } from '../ui/Bits'
import { AmountInput, PickerSheet } from '../ui/Pickers'
import { ChoiceRow } from '../ui/QuickAdd'
import { PrimaryButton, Sheet } from '../ui/Sheet'

const STATUS_STYLE: Record<DebtStatus, string> = {
  Settled: 'bg-total text-muted',
  'Owes me': 'bg-band text-plum',
  'Owes me — overdue': 'bg-bad-bg text-bad',
  'I owe': 'bg-[#F6E6E3] text-over',
}
const TYPES: DebtType[] = ['Lent', 'Got back', 'Borrowed', 'I repaid']
const TYPE_HINT: Record<DebtType, string> = { Lent: 'You gave them money', 'Got back': 'They paid you back', Borrowed: 'They gave you money', 'I repaid': 'You paid them back' }

export function DebtsScreen() {
  const { data, debts } = useApp()
  const [person, setPerson] = useState<PersonDebt | null>(null)
  const [form, setForm] = useState<{ editing?: DebtEntry; person?: string } | null>(null)
  const open = debts.people.filter((p) => p.status !== 'Settled')
  const settled = debts.people.filter((p) => p.status === 'Settled')

  return (
    <div className="pt-safe px-4 pb-28">
      <div className="mt-2 flex items-center justify-between">
        <h1 className="text-[22px] font-semibold text-plum">Debts</h1>
        <button onClick={() => setForm({})} className="flex items-center gap-1 rounded-lg bg-plum px-3 py-1.5 text-[14px] font-semibold text-white active:bg-plum-dark"><Plus size={16} />Log</button>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Tile label="Owed to me" value={fmt(debts.owedToMe)} />
        <Tile label="I owe" value={fmt(debts.iOwe)} tone={debts.iOwe > 0 ? 'bad' : undefined} />
        <Tile label="Net" value={fmt(debts.net)} tone={debts.net < 0 ? 'bad' : 'good'} />
      </div>
      <p className="mt-1 text-[11px] text-muted">Net: + means in your favour.</p>

      {debts.people.length === 0 && <p className="mt-6 rounded-xl bg-total p-4 text-[14px] text-muted">No debts logged. Tap Log to add money you lent or borrowed.</p>}
      {[...open, ...settled].map((p) => (
        <button key={p.person} onClick={() => setPerson(p)} className="mt-2 flex w-full items-center justify-between rounded-xl border border-band-strong px-3 py-3 text-left active:bg-band">
          <div>
            <div className="text-[15px] font-semibold">{p.person}</div>
            <span className={`mt-1 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[p.status]}`}>{p.status}</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="tnum text-right text-[14px]">
              {p.theyOwe !== 0 && <div>Owes you <span className="font-semibold text-plum">{fmt(p.theyOwe)}</span></div>}
              {p.iOwe !== 0 && <div>You owe <span className="font-semibold text-over">{fmt(p.iOwe)}</span></div>}
              {p.status === 'Settled' && <div className="text-muted">0</div>}
              {p.latestDue && p.theyOwe > 0 && <div className="text-[11px] text-muted">Due {p.latestDue}</div>}
            </div>
            <ChevronRight size={16} className="text-muted" />
          </div>
        </button>
      ))}

      <Sheet open={!!person} onClose={() => setPerson(null)} title={person?.person ?? ''}
        footer={<PrimaryButton className="w-full" onClick={() => { setForm({ person: person!.person }); setPerson(null) }}>Log for {person?.person}</PrimaryButton>}>
        {person && (
          <div>
            <div className="tnum grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl bg-total p-3 text-[13px]">
              <span>Lent</span><span className="text-right">{fmt(person.lent)}</span>
              <span>Got back</span><span className="text-right">{fmt(person.gotBack)}</span>
              <span>Borrowed</span><span className="text-right">{fmt(person.borrowed)}</span>
              <span>I repaid</span><span className="text-right">{fmt(person.iRepaid)}</span>
            </div>
            {data.debts.filter((d) => d.person.trim() === person.person).sort((a, b) => b.date.localeCompare(a.date)).map((d) => (
              <button key={d.id} onClick={() => { setForm({ editing: d }); setPerson(null) }} className="flex w-full items-center justify-between border-b border-band px-1 py-2.5 text-left active:bg-band">
                <span><span className="block text-[14px]">{d.type}</span><span className="block text-[11px] text-muted">{d.date}{d.dueBy ? ` · due ${d.dueBy}` : ''}{d.note ? ` · ${d.note}` : ''}</span></span>
                <span className="tnum text-[14px]">{fmt(d.amount)}</span>
              </button>
            ))}
          </div>
        )}
      </Sheet>

      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.editing ? 'Edit debt entry' : 'Log debt'}>
        {form && <DebtForm key={form.editing?.id ?? form.person ?? 'new'} editing={form.editing} person={form.person} onDone={() => setForm(null)} />}
      </Sheet>
    </div>
  )
}

function DebtForm({ editing, person, onDone }: { editing?: DebtEntry; person?: string; onDone: () => void }) {
  const { data, update, debts } = useApp()
  const [f, setF] = useState<{ date: string; person: string; type: DebtType; amountExpr: string; dueBy: string; note: string }>({
    date: editing?.date ?? todayISO(), person: editing?.person ?? person ?? '', type: editing?.type ?? 'Lent',
    amountExpr: editing ? String(editing.amount) : '', dueBy: editing?.dueBy ?? '', note: editing?.note ?? '',
  })
  const [picker, setPicker] = useState<'person' | 'type' | null>(null)
  const [newName, setNewName] = useState(false)
  const [error, setError] = useState('')
  const set = (p: Partial<typeof f>) => { setF((x) => ({ ...x, ...p })); setError('') }

  const save = () => {
    const amount = evalAmount(f.amountExpr)
    if (!f.person.trim()) return setError('Choose or type a person')
    if (!Number.isFinite(amount) || amount <= 0) return setError('Enter an amount above 0')
    const input: DebtInput = { date: f.date || todayISO(), person: f.person, type: f.type, amount, dueBy: f.dueBy || undefined, note: f.note }
    update((d) => (editing ? updateDebt(d, editing.id, input) : addDebt(d, input)))
    onDone()
  }

  return (
    <div>
      {newName ? (
        <label className="mb-2 block">
          <span className="mb-1 block text-[13px] text-muted">New person</span>
          <input autoFocus value={f.person} onChange={(e) => set({ person: e.target.value })} placeholder="Name" className="w-full rounded-xl border border-band-strong px-3 py-2.5 outline-none focus:border-plum" />
        </label>
      ) : (
        <ChoiceRow label="Person" value={f.person || 'Choose'} placeholder={!f.person} onClick={() => setPicker('person')} />
      )}
      <ChoiceRow label="Type" value={f.type} onClick={() => setPicker('type')} />
      <div className="mb-2"><div className="mb-1 text-[13px] text-muted">Amount (PKR)</div><AmountInput value={f.amountExpr} onChange={(s) => set({ amountExpr: s })} /></div>
      <label className="mb-2 flex items-center justify-between rounded-xl border border-band-strong px-3 py-2.5">
        <span className="text-[13px] text-muted">Date</span>
        <input type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} className="bg-transparent text-right outline-none" />
      </label>
      {(f.type === 'Lent' || f.type === 'Borrowed') && (
        <label className="mb-2 flex items-center justify-between rounded-xl border border-band-strong px-3 py-2.5">
          <span className="text-[13px] text-muted">Due by (optional)</span>
          <input type="date" value={f.dueBy} onChange={(e) => set({ dueBy: e.target.value })} className="bg-transparent text-right outline-none" />
        </label>
      )}
      <input value={f.note} onChange={(e) => set({ note: e.target.value })} placeholder="Note (optional)" className="mb-2 w-full rounded-xl border border-band-strong px-3 py-2.5 outline-none focus:border-plum" />
      {error && <p className="mb-2 text-[13px] text-bad" role="alert">{error}</p>}
      <div className="mt-2 flex gap-2">
        {editing && <button aria-label="Delete" onClick={() => { update((d) => deleteDebt(d, editing.id)); onDone() }} className="rounded-xl border border-band-strong px-3 text-bad active:bg-bad-bg"><Trash2 size={18} /></button>}
        <PrimaryButton className="flex-1" onClick={save}>Save</PrimaryButton>
      </div>

      <PickerSheet open={picker === 'person'} onClose={() => setPicker(null)} title="Person" searchable value={f.person}
        groups={[{ title: '', options: [{ value: '__new', label: '+ New person' }] }, { title: 'People', options: debts.people.map((p) => ({ value: p.person, label: p.person, hint: p.status })) }]}
        onPick={(v) => (v === '__new' ? (set({ person: '' }), setNewName(true)) : set({ person: v }))} />
      <PickerSheet open={picker === 'type'} onClose={() => setPicker(null)} title="Type" value={f.type}
        groups={[{ title: '', options: TYPES.map((t) => ({ value: t, label: t, hint: TYPE_HINT[t] })) }]} onPick={(v) => set({ type: v as DebtType })} />
      {data.debts.length === 0 && null}
    </div>
  )
}
