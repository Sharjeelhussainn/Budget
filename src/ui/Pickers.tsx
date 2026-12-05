// Pop-up pickers: generic list picker (with groups + search) and a number / maths entry pop-up.
import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'
import { evalAmount } from '../engine/expr'
import { fmt } from '../lib/format'
import { PrimaryButton, SecondaryButton, Sheet } from './Sheet'

export interface PickOption {
  value: string
  label: string
  hint?: string
}
export interface PickGroup {
  title: string
  options: PickOption[]
}

export function PickerSheet({ open, onClose, title, groups, value, onPick, searchable, level = 1 }: {
  open: boolean
  onClose: () => void
  title: string
  groups: PickGroup[]
  value?: string
  onPick: (v: string) => void
  searchable?: boolean
  level?: number
}) {
  const [q, setQ] = useState('')
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return groups
    const all = groups.flatMap((g) => g.options).filter((o, i, arr) => arr.findIndex((x) => x.value === o.value) === i)
    return [{ title: 'Results', options: all.filter((o) => o.label.toLowerCase().includes(s)) }]
  }, [q, groups])

  const close = () => {
    setQ('')
    onClose()
  }
  return (
    <Sheet open={open} onClose={close} title={title} level={level}>
      {searchable && (
        <label className="mb-2 flex items-center gap-2 rounded-xl border border-line-strong px-3 py-2">
          <Search size={16} className="text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="w-full bg-transparent outline-none" />
        </label>
      )}
      {shown.map((g) => (
        <div key={g.title} className="mb-1">
          {g.title && <div className="mt-2 rounded-md bg-soft px-2 py-1 text-[12px] font-semibold text-accent">{g.title}</div>}
          {g.options.map((o) => (
            <button key={g.title + o.value} onClick={() => { onPick(o.value); close() }}
              className="flex w-full items-center justify-between border-b border-line px-1 py-3 text-left text-[15px] active:bg-card2">
              <span>{o.label}{o.hint && <span className="ml-2 text-[12px] text-muted">{o.hint}</span>}</span>
              {value === o.value && <Check size={18} className="text-accent" />}
            </button>
          ))}
          {g.options.length === 0 && <div className="px-1 py-3 text-[14px] text-muted">Nothing matches</div>}
        </div>
      ))}
    </Sheet>
  )
}

/** Amount pop-up: accepts maths like 540+100. `optional` adds a Clear button (for overrides). */
export function NumberSheet({ open, onClose, title, initial, onSave, optional, hint, level = 1 }: {
  open: boolean
  onClose: () => void
  title: string
  initial: string
  onSave: (value: number | undefined) => void
  optional?: boolean
  hint?: string
  level?: number
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title} level={level}>
      {open && <NumberBody initial={initial} onSave={(v) => { onSave(v); onClose() }} optional={optional} hint={hint} />}
    </Sheet>
  )
}

function NumberBody({ initial, onSave, optional, hint }: { initial: string; onSave: (v: number | undefined) => void; optional?: boolean; hint?: string }) {
  const [s, setS] = useState(initial)
  const v = evalAmount(s)
  const ok = Number.isFinite(v)
  return (
    <div>
      {hint && <p className="mb-2 text-[13px] text-muted">{hint}</p>}
      <AmountInput value={s} onChange={setS} autoFocus />
      <div className="mt-4 flex gap-2">
        {optional && <SecondaryButton className="flex-1" onClick={() => onSave(undefined)}>Clear</SecondaryButton>}
        <PrimaryButton className="flex-1" disabled={!ok} onClick={() => onSave(v)}>Save</PrimaryButton>
      </div>
    </div>
  )
}

/** Text field for amounts with + − × ÷ keys (the iPhone number pad has no + key). */
export function AmountInput({ value, onChange, autoFocus }: { value: string; onChange: (s: string) => void; autoFocus?: boolean }) {
  const v = evalAmount(value)
  const showResult = value.trim() !== '' && /[+\-*/()]/.test(value.replace(/^-/, ''))
  return (
    <div>
      <div className={`flex items-center rounded-xl border px-3 py-2 ${value && !Number.isFinite(v) ? 'border-bad' : 'border-line-strong'}`}>
        <input value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" autoFocus={autoFocus}
          placeholder="0" className="tnum w-full bg-transparent text-[18px] text-input outline-none" aria-label="Amount" />
        {showResult && <span className="tnum ml-2 whitespace-nowrap text-[14px] text-muted">= {Number.isFinite(v) ? fmt(v) : '?'}</span>}
      </div>
      <div className="mt-2 grid grid-cols-6 gap-1.5">
        {[['+', '+'], ['−', '-'], ['×', '*'], ['÷', '/'], ['(', '('], [')', ')']].map(([label, ch]) => (
          <button key={label} type="button" onClick={() => onChange(value + ch)}
            className="rounded-lg bg-card2 py-2 text-[17px] font-medium text-accent active:bg-soft">{label}</button>
        ))}
      </div>
    </div>
  )
}
