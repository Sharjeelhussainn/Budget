import { useMemo, useState } from 'react'
import { AlertTriangle, ChevronDown, ChevronRight, Landmark, ListChecks } from 'lucide-react'
import type { Entry } from '../engine/types'
import { PAID_BY_LABEL } from '../engine/types'
import { catStyle, shortName } from '../lib/categories'
import { dateReminders, fuelCardToday } from '../lib/dates'
import { fmt, monthLong, todayISO } from '../lib/format'
import { latestMonth, startNewMonth, updateMonth, visibleAccounts } from '../store/actions'
import { useApp } from '../store/AppContext'
import { CatIcon } from '../ui/Bits'
import { NumberSheet, PickerSheet } from '../ui/Pickers'
import { PrimaryButton, SecondaryButton, Sheet } from '../ui/Sheet'

interface Props {
  monthId: string
  setMonthId: (id: string) => void
  openDetails: () => void
  openBackup: () => void
  editEntry: (e: Entry) => void
}

function kShort(n: number) {
  const a = Math.abs(n)
  return (n < 0 ? '−' : '') + (a >= 1000 ? `${(a / 1000).toFixed(a >= 10000 ? 1 : 1)}k` : `${Math.round(a)}`)
}

export function HomeScreen({ monthId, setMonthId, openDetails, openBackup, editEntry }: Props) {
  const { data, update, computed, plan, debts } = useApp()
  const r = computed.byId[monthId]
  const m = r.month
  const isLatest = latestMonth(data).id === monthId
  const today = todayISO()
  const [pickMonth, setPickMonth] = useState(false)
  const [banks, setBanks] = useState(false)
  const [editAcc, setEditAcc] = useState<string | null>(null)
  const [confirmStart, setConfirmStart] = useState(false)

  // ---- balance card ----
  const fuelNow = fuelCardToday(data, computed, monthId, today)

  // ---- reminders ----
  const reminders: { text: string; tone: 'warn' | 'info'; onTap?: () => void }[] = []
  for (const w of r.warnings) if (w.kind !== 'reconciliation' || isLatest) reminders.push({ text: w.message, tone: 'warn', onTap: openDetails })
  for (const d of dateReminders(data, computed, monthId, today))
    reminders.push({ text: d.message, tone: d.tone, onTap: d.action === 'startMonth' ? () => setConfirmStart(true) : openDetails })
  if (isLatest) {
    const overdue = debts.people.filter((p) => p.status === 'Owes me — overdue')
    if (overdue.length) reminders.push({ text: `Overdue: ${overdue.map((p) => p.person).join(', ')}`, tone: 'warn' })
    if (r.parkedFromLast > 0) reminders.push({ text: `Log the ${fmt(r.parkedFromLast)} you set aside last month as income.`, tone: 'info', onTap: openDetails })
    const last = data.settings.lastBackupAt
    if (!last || Date.now() - Date.parse(last) > 7 * 864e5)
      reminders.push({ text: last ? 'Last backup was over a week ago. Tap to back up.' : "You haven't made a backup yet. Tap to back up.", tone: 'info', onTap: openBackup })
  }

  // ---- spending ring ----
  const spendCats = data.categories.filter((c) => c.group === 'Spending')
  const slices = useMemo(() => {
    const items = spendCats.map((c) => ({ id: c.id, name: shortName(c.name), value: r.categoryTotals[c.id] ?? 0, plan: plan.planByCat[c.id] ?? 0 }))
      .filter((x) => x.value > 0).sort((a, b) => b.value - a.value)
    return items
  }, [spendCats, r.categoryTotals, plan.planByCat])
  const totalSpent = slices.reduce((s, x) => s + x.value, 0)
  const spendPlan = spendCats.reduce((s, c) => s + (plan.planByCat[c.id] ?? 0), 0)
  const legend = slices.slice(0, 6)

  const entries = computed.entriesByMonth[monthId] ?? []
  const recent = [...entries].sort((a, b) => b.seq - a.seq).slice(0, 5)
  const catName = (id: string) => data.categories.find((c) => c.id === id)?.name ?? 'No category'

  const monthGroups = useMemo(() => {
    const byYear = new Map<string, typeof data.months>()
    for (const x of [...data.months].sort((a, b) => b.seq - a.seq)) byYear.set(x.id.slice(0, 4), [...(byYear.get(x.id.slice(0, 4)) ?? []), x])
    return [...byYear].map(([y, ms]) => ({ title: y, options: ms.map((x) => ({ value: x.id, label: x.label, hint: x.closed ? 'Closed' : 'Open' })) }))
  }, [data.months])

  const savings = visibleAccounts(data.savingsAccounts, r.savingsBalances)
  const savingsAcc = savings.find((a) => a.id === editAcc)
  const acc = data.accounts.find((a) => a.id === editAcc) ?? savingsAcc
  const accBalance = acc && (savingsAcc ? r.savingsBalances[acc.id] : m.balances[acc.id])

  return (
    <div className="pt-safe px-4 pb-32">
      <div className="mt-2 flex items-center justify-between">
        <div>
          <div className="text-[14px] font-bold text-muted">Salaam</div>
          <h1 className="text-[24px] font-extrabold leading-tight">{monthLong(monthId).split(' ')[0]} <span className="text-muted">{monthId.slice(0, 4)}</span></h1>
        </div>
        <button onClick={() => setPickMonth(true)} className="flex min-h-[40px] items-center gap-1 rounded-full bg-card px-4 text-[14px] font-extrabold text-accent active:bg-soft">
          Change month <ChevronDown size={15} />
        </button>
      </div>

      {/* balance card */}
      <div className="mt-4 rounded-[26px] bg-brand px-5 pb-4 pt-5 text-white">
        {isLatest ? (
          <>
            <div className="text-[14px] font-bold text-on-brand-soft">Money you have</div>
            <div className={`tnum mt-1 text-[46px] font-extrabold leading-none tracking-tight ${r.haveNow < 0 ? 'text-on-brand-bad' : ''}`}>{fmt(r.haveNow)}</div>
            <div className="tnum mt-2 text-[13px] font-semibold text-on-brand-soft">
              {r.haveNowFromBalances ? 'Banks' : 'Expected in bank'} {fmt(r.haveNowFromBalances ? r.bankTotal : r.expectedInBank)} · card owed {fmt(r.totalCardDue)}
              {r.parked > 0 && <> · {fmt(r.parked)} counting later</>}
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-[13px] font-bold">
              <span className="tnum rounded-full bg-brand-chip px-3 py-1">Fuel card {fmt(fuelNow.balance)}{fuelNow.arriving > 0 && <span className="font-semibold text-on-brand-soft"> · {fmt(fuelNow.arriving)} on {fuelNow.arrivesOn}</span>}</span>
              {r.potNow > 0 && <span className="tnum rounded-full bg-brand-chip px-3 py-1">Sadqa {fmt(r.potNow)}</span>}
            </div>
          </>
        ) : r.endPosition ? (
          <>
            <div className="text-[14px] font-bold text-on-brand-soft">Where you stood at month end</div>
            <div className={`tnum mt-1 text-[46px] font-extrabold leading-none tracking-tight ${r.endPosition.value < 0 ? 'text-on-brand-bad' : ''}`}>{fmt(r.endPosition.value)}</div>
            <div className="tnum mt-2 text-[13px] font-semibold text-on-brand-soft">Bank {fmt(r.endPosition.bank)} · card owed {fmt(r.endPosition.cardOwed)}</div>
            <div className="tnum mt-1 text-[13px] font-semibold text-on-brand-soft">{r.left < 0 ? `Salary fell short by ${fmt(-r.left)}` : `Salary covered spending, ${fmt(r.left)} to spare`}</div>
          </>
        ) : (
          <>
            <div className="text-[14px] font-bold text-on-brand-soft">{r.left < 0 ? 'This month ended short by' : 'This month ended with'}</div>
            <div className={`tnum mt-1 text-[46px] font-extrabold leading-none tracking-tight ${r.left < 0 ? 'text-on-brand-bad' : ''}`}>{fmt(Math.abs(r.left))}</div>
            <div className="mt-2 text-[13px] font-semibold text-on-brand-soft">No bank balances were recorded this month.</div>
          </>
        )}
      </div>

      {/* reminders */}
      {reminders.map((rm) => (
        <button key={rm.text} onClick={rm.onTap} disabled={!rm.onTap}
          className={`mt-2 flex w-full items-start gap-2.5 rounded-2xl px-4 py-3 text-left text-[14px] font-bold ${rm.tone === 'warn' ? 'bg-bad-bg text-bad' : 'bg-warn-bg text-warn-ink'}`}>
          <AlertTriangle size={17} className="mt-0.5 shrink-0" />{rm.text}
        </button>
      ))}

      {/* spending ring */}
      <div className="mt-3 rounded-[26px] bg-card p-4">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-[16px] font-extrabold">Spending</h2>
          <span className="text-[13px] font-bold text-muted">{entries.length} expenses</span>
        </div>
        {slices.length === 0 ? (
          <p className="py-4 text-[14px] font-semibold text-muted">Nothing spent yet this month. Tap + to add your first expense.</p>
        ) : (
          <div className="flex items-center gap-4">
            <Ring slices={slices} total={totalSpent} plan={spendPlan} />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-[13px] font-bold">
              {legend.map((s) => (
                <div key={s.id} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: catStyle(s.id).swatch }} />
                  <span className="flex-1 truncate">{s.name}</span>
                  <span className={`tnum ${s.plan > 0 && s.value > s.plan ? 'text-over' : ''}`}>{kShort(s.value)}</span>
                </div>
              ))}
              {slices.length > 6 && <div className="text-[12px] text-muted">+ {slices.length - 6} more</div>}
            </div>
          </div>
        )}
      </div>

      {/* recent */}
      <div className="mt-3 rounded-[26px] bg-card px-4 py-2">
        <div className="flex items-center justify-between py-2">
          <h2 className="text-[16px] font-extrabold">Recent</h2>
          <button onClick={openDetails} className="flex min-h-[36px] items-center gap-0.5 text-[14px] font-extrabold text-accent">All <ChevronRight size={16} /></button>
        </div>
        {recent.length === 0 && <p className="pb-3 text-[14px] font-semibold text-muted">No expenses yet.</p>}
        {recent.map((e) => (
          <button key={e.id} onClick={() => editEntry(e)} className="flex w-full items-center gap-3 border-t border-line py-2.5 text-left active:opacity-70">
            <CatIcon id={e.categoryId} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-bold">{e.item || '—'}</span>
              <span className="block truncate text-[12px] font-semibold text-muted">{shortName(catName(e.categoryId))} · {PAID_BY_LABEL[e.paidBy]}{e.paidBy === 'card' && (computed.cardPaid[e.id] ? ' · paid' : ' · on bill')}</span>
            </span>
            <span className="tnum text-[15px] font-extrabold">{fmt(e.amount)}</span>
          </button>
        ))}
      </div>

      {/* shortcuts */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={openDetails} className="flex min-h-[52px] items-center gap-2 rounded-2xl bg-card px-4 text-[14px] font-extrabold active:bg-soft">
          <ListChecks size={18} className="text-accent" />Month details
        </button>
        <button onClick={() => setBanks(true)} className="flex min-h-[52px] items-center gap-2 rounded-2xl bg-card px-4 text-[14px] font-extrabold active:bg-soft">
          <Landmark size={18} className="text-accent" />Bank balances
        </button>
      </div>

      <PickerSheet open={pickMonth} onClose={() => setPickMonth(false)} title="Choose month" groups={monthGroups} value={monthId} onPick={setMonthId} level={0} />

      <Sheet open={banks} onClose={() => setBanks(false)} title={`Bank balances · ${m.label}`}>
        <p className="mb-2 text-[13px] font-semibold text-muted">Tap an account to update it. "Money you have" uses these.</p>
        {visibleAccounts(data.accounts, m.balances).map((a) => (
          <button key={a.id} onClick={() => setEditAcc(a.id)} className="flex w-full items-center justify-between border-b border-line py-3 text-[15px] font-bold active:bg-soft">
            <span>{a.name}</span><span className="tnum text-input">{fmt(m.balances[a.id] ?? 0)}</span>
          </button>
        ))}
        <div className="flex justify-between py-3 text-[15px] font-extrabold"><span>Total</span><span className="tnum">{fmt(r.bankTotal)}</span></div>
        {savings.length > 0 && (
          <div className="mt-2 rounded-2xl bg-card2 px-3 pt-3">
            <div className="text-[13px] font-extrabold text-muted">Savings (not for spending)</div>
            {savings.map((a) => (
              <button key={a.id} onClick={() => setEditAcc(a.id)} className="flex w-full items-center justify-between border-b border-line py-3 text-[15px] font-bold active:bg-soft">
                <span>{a.name}</span><span className="tnum text-input">{fmt(r.savingsBalances[a.id] ?? 0)}</span>
              </button>
            ))}
            <div className="flex justify-between py-3 text-[15px] font-extrabold"><span>Total savings</span><span className="tnum">{fmt(r.savingsTotal)}</span></div>
          </div>
        )}
      </Sheet>
      <NumberSheet open={!!acc} onClose={() => setEditAcc(null)} title={acc?.name ?? ''} initial={accBalance !== undefined ? String(accBalance) : ''} level={1}
        onSave={(v) => acc && update((d) => updateMonth(d, monthId, (x) => savingsAcc
          ? { ...x, savings: { ...x.savings, [acc.id]: v ?? 0 } } : { ...x, balances: { ...x.balances, [acc.id]: v ?? 0 } }))} />

      <Sheet open={confirmStart} onClose={() => setConfirmStart(false)} title={`Close ${m.label}?`}
        footer={<div className="flex gap-2"><SecondaryButton className="flex-1" onClick={() => setConfirmStart(false)}>Cancel</SecondaryButton>
          <PrimaryButton className="flex-1" onClick={() => { const res = startNewMonth(data); update(() => res.data); setMonthId(res.monthId); setConfirmStart(false) }}>Close and start</PrimaryButton></div>}>
        <p className="text-[14px] font-semibold leading-relaxed">{m.label} will be locked and counted in your averages, and the card bill still owed is recorded. The new month starts with your card bill, Sadqa pot and bank balance carried forward.</p>
      </Sheet>
    </div>
  )
}

function Ring({ slices, total, plan }: { slices: { id: string; value: number }[]; total: number; plan: number }) {
  let offset = 0
  const gap = slices.length > 1 ? 0.8 : 0
  return (
    <div className="relative h-[132px] w-[132px] shrink-0">
      <svg width="132" height="132" viewBox="0 0 132 132" role="img" aria-label={`Spent ${fmt(total)} of ${fmt(plan)} planned`}>
        <circle cx="66" cy="66" r="54" fill="none" strokeWidth="18" style={{ stroke: 'var(--card2)' }} />
        <g transform="rotate(-90 66 66)">
          {slices.map((s) => {
            const pct = (s.value / total) * 100
            const el = <circle key={s.id} cx="66" cy="66" r="54" fill="none" strokeWidth="18" pathLength={100}
              strokeDasharray={`${Math.max(pct - gap, 0.3)} ${100 - Math.max(pct - gap, 0.3)}`} strokeDashoffset={-offset} style={{ stroke: catStyle(s.id).swatch }} />
            offset += pct
            return el
          })}
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="tnum text-[19px] font-extrabold">{fmt(total)}</div>
        <div className="tnum text-[11px] font-bold text-muted">of {fmt(plan)}</div>
      </div>
    </div>
  )
}
