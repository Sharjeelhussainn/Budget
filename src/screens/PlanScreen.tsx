import { useState } from 'react'
import type { Bucket } from '../engine/types'
import { fmt, fmtPct } from '../lib/format'
import { setPlanAmount } from '../store/actions'
import { useApp } from '../store/AppContext'
import { Row, Section } from '../ui/Bits'
import { NumberSheet } from '../ui/Pickers'

type Edit = { title: string; initial: number; hint?: string; save: (v: number) => void }

const BUCKETS: { key: 'needs' | 'fun' | 'invest' | 'savings'; label: string }[] = [
  { key: 'needs', label: 'Needs' }, { key: 'fun', label: 'Fun' }, { key: 'invest', label: 'Investments incl. Kameti' }, { key: 'savings', label: 'Savings left in account' },
]

export function PlanScreen({ embedded }: { embedded?: boolean } = {}) {
  const { data, update, plan } = useApp()
  const [edit, setEdit] = useState<Edit | null>(null)
  const p = data.plan
  const catById = new Map(data.categories.map((c) => [c.id, c]))
  const sumPlans = (b: Bucket[]) => plan.lines.filter((l) => b.includes(catById.get(l.categoryId)!.bucket)).reduce((s, l) => {
    const bucket = catById.get(l.categoryId)!.bucket
    return s + (bucket === 'NeedsFun' ? l.plan / 2 : l.plan)
  }, 0)
  const used = { needs: sumPlans(['Needs', 'NeedsFun']), fun: sumPlans(['Fun', 'NeedsFun']), invest: sumPlans(['Investment']), savings: plan.savings.plan }

  const groups: { title: string; buckets: Bucket[] }[] = [
    { title: 'Needs', buckets: ['Needs', 'NeedsFun'] }, { title: 'Fun', buckets: ['Fun'] }, { title: 'Investments', buckets: ['Investment'] },
  ]

  return (
    <div className={embedded ? '' : 'pt-safe px-4 pb-28'}>
      {!embedded && <h1 className="mt-2 text-[24px] font-extrabold">Budget plan</h1>}
      <p className="mt-1 text-[13px] leading-relaxed text-muted">Type what you'd like to spend per category. The app scales Needs and Fun to fit their buckets. The result is the Plan used on the Month screen and Dashboard.</p>

      <Section title="Monthly base">
        <Row label="Salary" value={p.baseSalary} input onTap={() => setEdit({ title: 'Base salary', initial: p.baseSalary, save: (v) => update((d) => ({ ...d, plan: { ...d.plan, baseSalary: v } })) })} />
        <Row label="Fuel allowance" value={p.baseFuel} input onTap={() => setEdit({ title: 'Base fuel allowance', initial: p.baseFuel, save: (v) => update((d) => ({ ...d, plan: { ...d.plan, baseFuel: v } })) })} />
        <Row label="Monthly base" value={plan.base} total />
      </Section>

      <Section title="Buckets">
        {BUCKETS.map((b) => {
          const budget = plan.budgets[b.key]
          const u = used[b.key]
          return (
            <button key={b.key} onClick={() => setEdit({ title: `${b.label} (% of base)`, initial: Math.round(p.pct[b.key] * 1000) / 10, save: (v) => update((d) => ({ ...d, plan: { ...d.plan, pct: { ...d.plan.pct, [b.key]: v / 100 } } })) })}
              className="block w-full border-b border-line px-1 py-2.5 text-left text-[14px] active:bg-soft">
              <div className="flex justify-between"><span>{b.label} <span className="text-input">{fmtPct(p.pct[b.key])}</span></span><span className="tnum">{fmt(budget)}</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-soft"><div className="h-full rounded-full bg-brand" style={{ width: `${budget ? Math.min(100, (u / budget) * 100) : 0}%` }} /></div>
            </button>
          )
        })}
        <p className="pt-2 text-[12px] text-muted">
          Scale: Needs × {plan.factors.needs.toFixed(2)}, Fun × {plan.factors.fun.toFixed(2)}.
          {Math.abs(p.pct.needs + p.pct.fun + p.pct.invest + p.pct.savings - 1) > 0.001 && <span className="text-bad"> Buckets add up to {fmtPct(p.pct.needs + p.pct.fun + p.pct.invest + p.pct.savings)}, not 100%.</span>}
        </p>
      </Section>

      {groups.map((g) => (
        <Section key={g.title} title={g.title}>
          {plan.lines.filter((l) => g.buckets.includes(catById.get(l.categoryId)!.bucket)).map((l) => {
            const c = catById.get(l.categoryId)!
            const isAutoInvest = c.role === 'investments'
            return (
              <button key={l.categoryId} disabled={isAutoInvest}
                onClick={() => setEdit({ title: `${c.name}: your amount`, initial: l.yourAmount, hint: c.bucket === 'NeedsFun' ? 'Counts half in Needs and half in Fun.' : undefined, save: (v) => update((d) => setPlanAmount(d, l.categoryId, v)) })}
                className="block w-full border-b border-line px-1 py-2.5 text-left active:bg-soft">
                <div className="flex justify-between text-[14px]">
                  <span>{c.name}{c.bucket === 'NeedsFun' && <span className="ml-1 text-[11px] text-muted">Needs + Fun</span>}</span>
                  <span className="tnum font-semibold">{fmt(l.plan)}</span>
                </div>
                <div className="tnum mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-muted">
                  {isAutoInvest ? <span>Investment bucket minus Kameti</span> : <span>You: <span className="text-input">{fmt(l.yourAmount)}</span></span>}
                  <span>Last 3 months: {fmt(l.avg3)}</span>
                  <span>Step 1: {fmt(l.step1)}</span>
                  <span>Step 2: {fmt(l.step2)}</span>
                </div>
              </button>
            )
          })}
        </Section>
      ))}

      <Section title="Savings">
        <Row label="Left in account" value={plan.savings.plan} total />
      </Section>
      <p className="mt-2 text-[12px] leading-relaxed text-muted">Glide path: Step 1 and Step 2 move you a third and two thirds of the way from your last-3-month average to the plan. Then hit the plan itself.</p>

      <NumberSheet open={!!edit} onClose={() => setEdit(null)} title={edit?.title ?? ''} initial={edit ? String(edit.initial) : ''} hint={edit?.hint}
        onSave={(v) => v !== undefined && edit?.save(v)} />
    </div>
  )
}
