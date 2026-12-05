import { useMemo, useState } from 'react'
import { fmt, fmtPct, fmtSigned } from '../lib/format'
import { useApp } from '../store/AppContext'
import { Section, Tile } from '../ui/Bits'
import { BarChart, LineChart } from '../ui/Charts'

export function DashboardScreen({ embedded }: { embedded?: boolean } = {}) {
  const { data, computed, dash, plan } = useApp()
  const [range, setRange] = useState<'counted' | 'all'>('counted')
  const labels = computed.months.map((r) => r.month.label)
  const countedLabels = labels.filter((_, i) => dash.counted[i])
  const latest = computed.months[computed.months.length - 1]
  const cats = [...data.categories].sort((a, b) => a.order - b.order)
  const spendCats = cats.filter((c) => c.group === 'Spending')

  // charts show counted (closed) months, or every month
  const idx = useMemo(() => computed.months.map((_, i) => i).filter((i) => range === 'all' || dash.counted[i]), [computed.months, dash.counted, range])
  const pick = <T,>(vals: T[]) => idx.map((i) => vals[i])
  const chartLabels = pick(labels)

  const avgSpendByCat = spendCats.map((c) => ({ c, avg: dash.rows[`cat:${c.id}`].avg })).filter((x) => x.avg !== 0).sort((a, b) => b.avg - a.avg)
  const maxCat = Math.max(1, ...avgSpendByCat.map((x) => x.avg))

  if (dash.countedCount === 0 && range === 'counted') {
    return (
      <div className={embedded ? '' : 'pt-safe px-4 pb-28'}>
        {!embedded && <h1 className="mt-2 text-[24px] font-extrabold">Dashboard</h1>}
        <p className="mt-4 rounded-xl bg-card2 p-4 text-[14px] leading-relaxed text-muted">Averages appear once you close your first month. Close a month from the bottom of the Month screen.</p>
      </div>
    )
  }

  return (
    <div className={embedded ? '' : 'pt-safe px-4 pb-28'}>
      {!embedded && <h1 className="mt-2 text-[24px] font-extrabold">Dashboard</h1>}
      <p className="mt-1 text-[13px] text-muted">
        Averages over {dash.countedCount} closed months{countedLabels.length ? ` (${countedLabels[0]} – ${countedLabels[countedLabels.length - 1]})` : ''}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Tile label="Left per month" value={fmt(dash.rows.cashLeft.avg)} tone={dash.rows.cashLeft.avg < 0 ? 'bad' : 'good'} />
        <Tile label="Spending per month" value={fmt(dash.rows.totalSpending.avg)} />
        <Tile label="Savings rate" value={fmtPct(dash.savingsRate.avg)} tone={dash.savingsRate.avg < 0 ? 'bad' : undefined} />
        <Tile label={`Card bill due (${latest.month.label})`} value={fmt(latest.totalCardDue)} tone={latest.totalCardDue > 0 ? 'bad' : undefined} />
      </div>

      <div className="mt-4 flex overflow-hidden rounded-lg border border-line-strong text-[13px]">
        {(['counted', 'all'] as const).map((k) => (
          <button key={k} onClick={() => setRange(k)} className={`flex-1 py-1.5 ${range === k ? 'bg-brand text-white' : 'text-accent'}`}>{k === 'counted' ? 'Closed months' : 'All months'}</button>
        ))}
      </div>

      <Section title="Left each month">
        <div className="pt-2"><BarChart title="Left each month" labels={chartLabels} values={pick(dash.rows.cashLeft.values)} /></div>
      </Section>

      <Section title="Income, spending and left">
        <div className="pt-2">
          <LineChart title="Income vs spending vs left" labels={chartLabels} series={[
            { name: 'Income', values: pick(dash.rows.income.values), color: 'var(--accent)' },
            { name: 'Spending', values: pick(dash.rows.totalSpending.values), color: 'var(--over)' },
            { name: 'Left', values: pick(dash.rows.cashLeft.values), color: 'var(--good)' },
          ]} />
        </div>
      </Section>

      <Section title="Card bill to pay">
        <div className="pt-2"><BarChart title="Card bill to pay" labels={chartLabels} values={pick(dash.rows.cardDue.values)} color="var(--over)" /></div>
      </Section>

      <Section title="Average spending by category">
        {avgSpendByCat.map(({ c, avg }) => (
          <div key={c.id} className="border-b border-line px-1 py-2 text-[14px]">
            <div className="flex justify-between"><span>{c.name}</span><span className="tnum">{fmt(avg)}</span></div>
            <div className="mt-1 h-1.5 rounded-full bg-soft"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(0, (avg / maxCat) * 100)}%` }} /></div>
          </div>
        ))}
      </Section>

      <Section title="Plan vs actual (monthly average)">
        <div className="flex justify-between px-1 pt-2 text-[11px] text-muted"><span>Category</span><span>Actual · Plan · Over (+) / under (−)</span></div>
        {dash.planVsActual.filter((p) => p.plan !== 0 || p.actual !== 0).map((p) => {
          const isInvest = data.categories.find((c) => c.id === p.categoryId)?.group === 'Investment'
          const bad = p.plan > 0 && (isInvest ? p.diff < 0 : p.diff > 0)
          return (
          <div key={p.categoryId} className="flex items-center justify-between border-b border-line px-1 py-2 text-[14px]">
            <span className="min-w-0 truncate pr-2">{data.categories.find((c) => c.id === p.categoryId)?.name}</span>
            <span className="tnum shrink-0 text-right text-[13px]">
              {fmt(p.actual)} <span className="text-muted">· {fmt(p.plan)} ·</span>{' '}
              <span className={bad ? 'font-semibold text-over' : 'text-good'}>{fmtSigned(p.diff)}</span>
            </span>
          </div>
        )})}
        <p className="pt-2 text-[12px] text-muted">Plan comes from the Plan tab. Red means over plan, or for investments, under plan.</p>
      </Section>

      <Section title="Fun stats">
        <div className="grid grid-cols-2 gap-2 pt-2">
          <Tile label="KFC visits" value={`${dash.kfc.visitsTotal}`} />
          <Tile label="KFC spend" value={fmt(dash.kfc.spendTotal)} />
          <Tile label="Visits per month" value={`${Math.round(dash.kfc.visitsAvg * 10) / 10}`} />
          <Tile label="Spend per month" value={fmt(dash.kfc.spendAvg)} />
        </div>
      </Section>

      <Section title="All months">
        <AllMonthsTable labels={labels} counted={dash.counted} rows={[
          ['Income', dash.rows.income], ['Sadqa', dash.rows.sadqa], ['Money to use', dash.rows.moneyToUse],
          ...spendCats.map((c) => [c.name, dash.rows[`cat:${c.id}`]] as const),
          ['Total spending', dash.rows.totalSpending],
          ...cats.filter((c) => c.group !== 'Spending').map((c) => [c.name, dash.rows[`cat:${c.id}`]] as const),
          ['Left', dash.rows.cashLeft], ['Card bill to pay', dash.rows.cardDue], ['Card bill paid', dash.rows.cardPaid],
          ['Bank balances', dash.rows.bank], ['Free money', dash.rows.freeMoney], ['Sadqa pot', dash.rows.sadqaPot],
        ]} savings={dash.savingsRate} />
      </Section>
      <p className="mt-3 text-[11px] text-faint">Plan base: {fmt(plan.base)} a month.</p>
    </div>
  )
}

type RowData = { values: number[]; total: number; avg: number }

function AllMonthsTable({ labels, counted, rows, savings }: { labels: string[]; counted: boolean[]; rows: (readonly [string, RowData])[]; savings: RowData }) {
  const bold = new Set(['Money to use', 'Total spending', 'Left'])
  return (
    <div className="-mx-1 mt-2 overflow-x-auto">
      <table className="tnum border-separate border-spacing-0 text-[12px]">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-brand px-2 py-1.5 text-left font-semibold text-white">PKR</th>
            {labels.map((l, i) => <th key={l} className={`whitespace-nowrap bg-brand px-2 py-1.5 text-right font-semibold text-white ${counted[i] ? '' : 'opacity-70'}`}>{l}</th>)}
            <th className="bg-brand-dark px-2 py-1.5 text-right font-semibold text-white">Total</th>
            <th className="bg-brand-dark px-2 py-1.5 text-right font-semibold text-white">Avg</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, r]) => (
            <tr key={name} className={bold.has(name) ? 'bg-card2 font-semibold' : ''}>
              <td className="sticky left-0 z-10 whitespace-nowrap border-b border-line bg-card px-2 py-1.5 text-left">{name}</td>
              {r.values.map((v, i) => <td key={i} className={`border-b border-line px-2 py-1.5 text-right ${v < 0 ? 'text-bad' : ''}`}>{v === 0 ? '–' : fmt(v)}</td>)}
              <td className="border-b border-line bg-card2 px-2 py-1.5 text-right">{fmt(r.total)}</td>
              <td className="border-b border-line bg-card2 px-2 py-1.5 text-right">{fmt(r.avg)}</td>
            </tr>
          ))}
          <tr>
            <td className="sticky left-0 z-10 whitespace-nowrap border-b border-line bg-card px-2 py-1.5">Savings rate</td>
            {savings.values.map((v, i) => <td key={i} className={`border-b border-line px-2 py-1.5 text-right ${v < 0 ? 'text-bad' : ''}`}>{fmtPct(v)}</td>)}
            <td className="border-b border-line bg-card2 px-2 py-1.5 text-right">{fmtPct(savings.total)}</td>
            <td className="border-b border-line bg-card2 px-2 py-1.5 text-right">{fmtPct(savings.avg)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-muted">Swipe sideways to see every month. Faded months aren't counted in averages.</p>
    </div>
  )
}
