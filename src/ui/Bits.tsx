// Shared building blocks for screens (sheet-style rows, section bars, tiles).
import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { fmt, fmtSigned } from '../lib/format'

export function Tile({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-xl bg-total px-3 py-2.5">
      <div className="text-[12px] text-muted">{label}</div>
      <div className={`tnum text-[20px] font-semibold ${tone === 'bad' ? 'text-bad' : tone === 'good' ? 'text-good' : ''}`}>{value}</div>
    </div>
  )
}

export function Section({ title, children, right, icon }: { title: string; children: ReactNode; right?: ReactNode; icon?: ReactNode }) {
  const [open, setOpen] = useState(true)
  return (
    <section className="mt-4">
      <div className="flex items-center justify-between rounded-lg bg-plum px-3 py-2 text-white">
        <button onClick={() => setOpen((o) => !o)} className="flex flex-1 items-center gap-2 text-left text-[15px] font-semibold">
          {icon}{title}<ChevronDown size={16} className={`transition ${open ? '' : '-rotate-90'}`} />
        </button>
        {right}
      </div>
      {open && <div className="px-1">{children}</div>}
    </section>
  )
}

export function Row({ label, value, input, total, tone, hint, onTap, signed }: {
  label: string; value: number; input?: boolean; total?: boolean; tone?: 'good' | 'bad'; hint?: string; onTap?: () => void; signed?: boolean
}) {
  const color = tone === 'bad' ? 'text-bad' : tone === 'good' ? 'text-good' : input ? 'text-input' : ''
  const inner = (
    <>
      <span className="text-left">{label}{hint && <span className="block text-[11px] font-normal text-muted">{hint}</span>}</span>
      <span className={`tnum ${color}`}>{signed ? fmtSigned(value) : fmt(value)}</span>
    </>
  )
  const cls = `flex w-full items-center justify-between border-b border-band px-1 py-2.5 text-[14px] ${total ? 'bg-total font-semibold' : ''}`
  return onTap ? <button onClick={onTap} className={`${cls} active:bg-band`}>{inner}</button> : <div className={cls}>{inner}</div>
}

export function PlanBar({ label, actual, plan }: { label: string; actual: number; plan: number }) {
  const over = plan > 0 && actual > plan
  const pct = plan > 0 ? Math.min(actual / plan, 1) : actual > 0 ? 1 : 0
  return (
    <div className="border-b border-band px-1 py-2 text-[14px]">
      <div className="flex justify-between">
        <span>{label}</span>
        <span className={`tnum ${over ? 'text-over font-semibold' : ''}`}>{fmt(actual)} <span className="text-muted font-normal">/ {fmt(plan)}</span></span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-band">
        <div className={`h-full rounded-full ${over ? 'bg-over' : 'bg-plum'}`} style={{ width: `${pct * 100}%` }} />
      </div>
    </div>
  )
}
