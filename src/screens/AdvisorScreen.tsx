import { useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { computeAdvisor } from '../engine/summary'
import { fmt, fmtPct } from '../lib/format'
import { setCutPct } from '../store/actions'
import { useApp } from '../store/AppContext'
import { Row, Section, Tile } from '../ui/Bits'
import { NumberSheet } from '../ui/Pickers'

export function AdvisorScreen({ onBack }: { onBack: () => void }) {
  const { data, update, computed, dash, plan, debts } = useApp()
  const [editKey, setEditKey] = useState<string | null>(null)
  const latest = computed.months[computed.months.length - 1]
  const a = computeAdvisor(data, dash, plan, debts, latest.totalCardDue)
  const cut = data.advisor.cuts.find((c) => c.key === editKey)

  return (
    <div className="pt-safe px-4 pb-28">
      <button onClick={onBack} className="-ml-2 mt-1 flex items-center gap-1 rounded-lg px-2 py-1 text-[15px] text-plum active:bg-band"><ChevronLeft size={18} />More</button>
      <h1 className="mt-1 text-[22px] font-semibold text-plum">Advisor</h1>
      <p className="mt-1 text-[13px] text-muted">Based on your average over {dash.countedCount} closed months.</p>

      <Section title="Your month in four numbers">
        <div className="grid grid-cols-2 gap-2 pt-2">
          <Tile label="You get (money to use)" value={fmt(a.youGet)} />
          <Tile label="You spend" value={fmt(a.youSpend)} />
          <Tile label="You invest" value={fmt(a.youInvest)} />
          <Tile label="You end with" value={fmt(a.youEndWith)} tone={a.youEndWith < 0 ? 'bad' : 'good'} />
        </div>
        <p className="pt-2 text-[13px] leading-relaxed">
          {a.youEndWith < 0
            ? <>On average you end each month <b className="text-bad">{fmt(-a.youEndWith)} short</b>. The credit card covers that gap, which is why a bill of <b>{fmt(a.cardBillDue)}</b> is still due.</>
            : <>On average you end each month with <b className="text-good">{fmt(a.youEndWith)}</b> left.</>}
        </p>
      </Section>

      <Section title="Why you're short">
        <Row label="Food and eating out (avg)" value={a.food} />
        <Row label="Food plan" value={a.foodPlan} />
        <div className="border-b border-band px-1 py-2.5 text-[14px]">That's <b className={a.foodTimesPlan > 1 ? 'text-over' : 'text-good'}>{a.foodTimesPlan.toFixed(1)}×</b> the plan.</div>
        <Row label={`KFC: ${a.kfcVisits} visits`} value={a.kfcSpend} />
        <Row label="Shopping + gifts + travel (this year)" value={a.oneOffYear} />
        <Row label="…per month" value={a.oneOffPerMonth} />
      </Section>

      <Section title="What to change">
        <p className="pt-2 text-[12px] text-muted">Tap a cut % to change it.</p>
        {a.cuts.map((c) => (
          <button key={c.key} onClick={() => setEditKey(c.key)} className="flex w-full items-center justify-between border-b border-band px-1 py-2.5 text-left active:bg-band">
            <span className="min-w-0 pr-2 text-[14px]">{c.label}<span className="block text-[11px] text-muted">now {fmt(c.baseAmount)}/month · cut <span className="text-input">{fmtPct(c.pct)}</span></span></span>
            <span className="tnum shrink-0 text-[14px] text-good">+{fmt(c.saves)}</span>
          </button>
        ))}
        <Row label="Saved per month" value={a.totalSaves} total tone="good" />
        <Row label="Saved per year" value={a.totalSaves * 12} />
      </Section>

      <Section title="Impact">
        <Row label="Now you end the month with" value={a.youEndWith} />
        <Row label="+ Savings from the changes" value={a.totalSaves} />
        <Row label="After changes" value={a.afterChanges} total />
        <Row label={`− Debt payback (net owed ÷ ${data.advisor.debtPaybackMonths})`} value={a.debtPayback} />
        <Row label="Left over each month" value={a.leftover} total tone={a.leftover < 0 ? 'bad' : 'good'} />
        <div className="border-b border-band bg-total px-1 py-2.5 text-[14px] font-semibold">
          Months to clear the card bill: {a.monthsToClearCard === 'not yet' ? <span className="text-bad">not yet, the changes aren't enough</span> : <span>{(a.monthsToClearCard as number).toFixed(1)}</span>}
        </div>
      </Section>

      <Section title="Salary-day order">
        {[
          ['1. Sadqa', a.salaryDay.sadqa], ['2. Pay the card bill in full', a.salaryDay.card], ['3. Investments', a.salaryDay.invest],
          ['4. Gifts and trips fund', a.salaryDay.funFund], ['5. Debt payback', a.salaryDay.debt],
        ].map(([l, v]) => <Row key={l as string} label={l as string} value={v as number} />)}
        <Row label="6. Spending money (what's left)" value={a.salaryDay.spendingMoney} total tone={a.salaryDay.spendingMoney < 0 ? 'bad' : 'good'} />
      </Section>

      <NumberSheet open={!!cut} onClose={() => setEditKey(null)} title={cut ? `Cut: ${cut.label}` : ''} initial={cut ? String(Math.round(cut.pct * 1000) / 10) : ''} hint="Percent to cut from the monthly average."
        onSave={(v) => v !== undefined && cut && update((d) => setCutPct(d, cut.key, v / 100))} />
    </div>
  )
}
