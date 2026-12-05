import { useState } from 'react'
import { fmt } from '../lib/format'
import { useApp } from '../store/AppContext'
import { PlanBar } from '../ui/Bits'
import { DashboardScreen } from './DashboardScreen'
import { PlanScreen } from './PlanScreen'

type View = 'month' | 'averages' | 'plan'

/** Spending tab: this month by category, averages (the old Dashboard) and the budget plan, in one place. */
export function SpendingScreen({ monthId }: { monthId: string }) {
  const { data, computed, plan } = useApp()
  const [view, setView] = useState<View>('month')
  const r = computed.byId[monthId]
  const cats = [...data.categories].sort((a, b) => a.order - b.order)
  const spend = cats.filter((c) => c.group === 'Spending')
  const saved = cats.filter((c) => c.group !== 'Spending')
  const spendPlan = spend.reduce((s, c) => s + (plan.planByCat[c.id] ?? 0), 0)
  const rows = spend.map((c) => ({ c, actual: r.categoryTotals[c.id] ?? 0, plan: plan.planByCat[c.id] ?? 0 }))
    .filter((x) => x.actual !== 0 || x.plan !== 0).sort((a, b) => b.actual - a.actual)

  return (
    <div className="pt-safe px-4 pb-32">
      <h1 className="mt-2 text-[24px] font-extrabold">Spending</h1>
      <div className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-card p-1" role="tablist">
        {([['month', r.month.label], ['averages', 'Averages'], ['plan', 'Plan']] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)}
            className={`min-h-[40px] rounded-full text-[14px] font-extrabold ${view === k ? 'bg-brand text-white' : 'text-muted'}`}>{label}</button>
        ))}
      </div>

      {view === 'month' && (
        <>
          <div className="mt-3 rounded-[26px] bg-card p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-[14px] font-bold text-muted">Spent this month</span>
              <span className="text-[13px] font-bold text-muted">plan {fmt(spendPlan)}</span>
            </div>
            <div className={`tnum mt-0.5 text-[34px] font-extrabold ${r.totalSpending > spendPlan && spendPlan > 0 ? 'text-over' : ''}`}>{fmt(r.totalSpending)}</div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-card2">
              <div className="h-full rounded-full bg-brand" style={{ width: `${spendPlan ? Math.min(100, (r.totalSpending / spendPlan) * 100) : 0}%` }} />
            </div>
          </div>
          <div className="mt-3 rounded-[26px] bg-card px-4 py-1">
            {rows.map(({ c, actual, plan: p }) => <PlanBar key={c.id} id={c.id} label={c.name} actual={actual} plan={p} />)}
          </div>
          <div className="mt-3 rounded-[26px] bg-card px-4 py-1">
            {saved.map((c) => <PlanBar key={c.id} id={c.id} label={c.name} actual={r.categoryTotals[c.id] ?? 0} plan={plan.planByCat[c.id] ?? 0} />)}
          </div>
        </>
      )}
      {view === 'averages' && <div className="mt-1"><DashboardScreen embedded /></div>}
      {view === 'plan' && <div className="mt-1"><PlanScreen embedded /></div>}
    </div>
  )
}
