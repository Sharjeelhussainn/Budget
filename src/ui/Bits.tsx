// Shared building blocks for screens: cards, rows, tiles, category icons and plan bars.
import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { catStyle } from '../lib/categories'
import { fmt, fmtSigned } from '../lib/format'

export function Tile({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-2xl bg-card px-3.5 py-3">
      <div className="text-[12px] font-semibold text-muted">{label}</div>
      <div className={`tnum mt-0.5 text-[20px] font-extrabold ${tone === 'bad' ? 'text-bad' : tone === 'good' ? 'text-good' : ''}`}>{value}</div>
    </div>
  )
}

/** A rounded card with a title; tap the title to fold it. */
export function Section({ title, children, right, icon, defaultOpen = true }: { title: string; children: ReactNode; right?: ReactNode; icon?: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="mt-3 rounded-3xl bg-card px-4 pb-2 pt-3">
      <div className="flex items-center justify-between gap-2">
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-[36px] flex-1 items-center gap-2 text-left text-[16px] font-extrabold">
          {icon && <span className="text-accent">{icon}</span>}{title}
          <ChevronDown size={16} className={`text-muted transition ${open ? '' : '-rotate-90'}`} />
        </button>
        {right}
      </div>
      {open && <div className="mt-1">{children}</div>}
    </section>
  )
}

export function Row({ label, value, input, total, tone, hint, onTap, signed }: {
  label: string; value: number; input?: boolean; total?: boolean; tone?: 'good' | 'bad'; hint?: string; onTap?: () => void; signed?: boolean
}) {
  const color = tone === 'bad' ? 'text-bad' : tone === 'good' ? 'text-good' : input ? 'text-input' : ''
  const inner = (
    <>
      <span className="text-left">{label}{hint && <span className="block text-[11px] font-semibold text-muted">{hint}</span>}</span>
      <span className={`tnum ${color}`}>{signed ? fmtSigned(value) : fmt(value)}</span>
    </>
  )
  const cls = `flex w-full items-center justify-between border-b border-line px-1 py-2.5 text-[14px] last:border-0 ${total ? 'font-extrabold' : 'font-semibold'}`
  return onTap ? <button onClick={onTap} className={`${cls} -mx-1 rounded-lg px-2 active:bg-soft`}>{inner}</button> : <div className={cls}>{inner}</div>
}

/** Rounded coloured square with the category's icon. */
export function CatIcon({ id, size = 36 }: { id: string; size?: number }) {
  const s = catStyle(id)
  return (
    <span className="flex shrink-0 items-center justify-center rounded-xl" style={{ width: size, height: size, background: s.tint }} aria-hidden="true">
      <s.Icon size={Math.round(size * 0.5)} style={{ color: s.fg }} strokeWidth={2.2} />
    </span>
  )
}

export function PlanBar({ id, label, actual, plan }: { id?: string; label: string; actual: number; plan: number }) {
  const over = plan > 0 && actual > plan
  const pct = plan > 0 ? Math.min(actual / plan, 1) : actual > 0 ? 1 : 0
  return (
    <div className="flex items-center gap-3 border-b border-line py-2.5 text-[14px] last:border-0">
      {id && <CatIcon id={id} size={34} />}
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-2 font-semibold">
          <span className="truncate">{label}</span>
          <span className={`tnum shrink-0 ${over ? 'font-extrabold text-over' : ''}`}>{fmt(actual)} <span className="font-semibold text-muted">/ {fmt(plan)}</span></span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-card2">
          <div className="h-full rounded-full" style={{ width: `${pct * 100}%`, background: over ? 'var(--over)' : id ? catStyle(id).swatch : 'var(--brand)' }} />
        </div>
      </div>
    </div>
  )
}
