import { useMemo, useState, type ReactNode } from 'react'
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, CreditCard, Fuel, Lock, Wallet } from 'lucide-react'
import type { Entry, Month } from '../engine/types'
import { fmt, monthLong, todayISO } from '../lib/format'
import { dateReminders, fuelCardToday } from '../lib/dates'
import { latestMonth, setClosed, startNewMonth, updateMonth } from '../store/actions'
import { useApp } from '../store/AppContext'
import { NumberSheet, PickerSheet } from '../ui/Pickers'
import { QuickAddSheet } from '../ui/QuickAdd'
import { PrimaryButton, SecondaryButton, Sheet } from '../ui/Sheet'
import { PlanBar, Row, Section } from '../ui/Bits'

type NumEdit = { title: string; initial: number | undefined; optional?: boolean; hint?: string; apply: (m: Month, v: number | undefined) => Month }

export function MonthScreen({ monthId, setMonthId, goBackup, unlocked, setUnlocked }: {
  monthId: string; setMonthId: (id: string) => void; goBackup: () => void
  unlocked: Record<string, boolean>; setUnlocked: (f: (u: Record<string, boolean>) => Record<string, boolean>) => void
}) {
  const { data, update, computed, plan, debts } = useApp()
  const r = computed.byId[monthId]
  const m = r.month
  const months = computed.months
  const idx = months.findIndex((x) => x.month.id === monthId)
  const isLatest = latestMonth(data).id === monthId
  const editable = !m.closed || !!unlocked[monthId]

  const [pickMonth, setPickMonth] = useState(false)
  const [editing, setEditing] = useState<Entry | undefined>()
  const [numEdit, setNumEdit] = useState<NumEdit | null>(null)
  const [confirmClose, setConfirmClose] = useState(false)
  const [view, setView] = useState<'list' | 'category'>('list')

  const entries = computed.entriesByMonth[monthId] ?? []
  const catName = (id: string) => data.categories.find((c) => c.id === id)?.name ?? 'No category'
  const maxAmt = Math.max(1, ...entries.map((e) => Math.abs(e.amount)))

  const edit = (e: NumEdit) => editable && setNumEdit(e)
  const num = (title: string, get: (m: Month) => number | undefined, set: (m: Month, v: number) => Month, extra: Partial<NumEdit> = {}) =>
    () => edit({ title, initial: get(m), apply: (mm, v) => set(mm, v ?? 0), ...extra })

  const overdue = debts.people.filter((p) => p.status === 'Owes me — overdue')
  // bank-difference warnings only on the current month; older months never tracked every card payment
  const warnings = [...r.warnings.filter((w) => w.kind !== 'reconciliation' || isLatest).map((w) => w.message), ...(overdue.length && isLatest ? [`Overdue: ${overdue.map((p) => p.person).join(', ')}`] : [])]
  const today = todayISO()
  const reminders = dateReminders(data, computed, monthId, today)
  const fuelNow = fuelCardToday(data, computed, monthId, today)
  const lastBackup = data.settings.lastBackupAt
  const needsBackup = !lastBackup || Date.now() - Date.parse(lastBackup) > 7 * 864e5

  const spendCats = data.categories.filter((c) => c.group === 'Spending').sort((a, b) => a.order - b.order)
  const savedCats = data.categories.filter((c) => c.group !== 'Spending').sort((a, b) => a.order - b.order)

  const monthGroups = useMemo(() => {
    const byYear = new Map<string, Month[]>()
    for (const x of [...data.months].sort((a, b) => b.seq - a.seq)) {
      const y = x.id.slice(0, 4)
      byYear.set(y, [...(byYear.get(y) ?? []), x])
    }
    return [...byYear].map(([y, ms]) => ({ title: y, options: ms.map((x) => ({ value: x.id, label: x.label, hint: x.closed ? 'Closed' : 'Open' })) }))
  }, [data.months])

  const grouped = useMemo(() => {
    const g = new Map<string, Entry[]>()
    for (const e of entries) g.set(e.categoryId, [...(g.get(e.categoryId) ?? []), e])
    return [...g].sort(([a], [b]) => (data.categories.find((c) => c.id === a)?.order ?? 99) - (data.categories.find((c) => c.id === b)?.order ?? 99))
  }, [entries, data.categories])

  return (
    <div className="pb-28">
      {/* header */}
      <div className="pt-safe sticky top-0 z-20 border-b border-band bg-white/95 px-3 pb-2 backdrop-blur">
        <div className="flex items-center justify-between">
          <IconBtn label="Previous month" disabled={idx <= 0} onClick={() => setMonthId(months[idx - 1].month.id)}><ChevronLeft size={22} /></IconBtn>
          <button onClick={() => setPickMonth(true)} className="flex items-center gap-1 rounded-lg px-2 py-1 text-[18px] font-semibold text-plum active:bg-band">
            {monthLong(monthId)} <ChevronDown size={16} />
          </button>
          <IconBtn label="Next month" disabled={idx >= months.length - 1} onClick={() => setMonthId(months[idx + 1].month.id)}><ChevronRight size={22} /></IconBtn>
        </div>
        {m.closed && (
          <div className="mt-1 flex items-center justify-center gap-2 text-[12px] text-muted">
            <Lock size={12} /> {editable ? 'Closed month, editing unlocked' : 'Closed month'}
            <button onClick={() => setUnlocked((u) => ({ ...u, [monthId]: !u[monthId] }))} className="rounded-md border border-band-strong px-2 py-0.5 text-plum">
              {editable ? 'Lock' : 'Edit'}
            </button>
          </div>
        )}
      </div>

      <div className="px-3">
        {warnings.map((w) => (
          <div key={w} className="mt-2 flex items-start gap-2 rounded-lg bg-bad-bg px-3 py-2 text-[13px] text-bad"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{w}</div>
        ))}
        {r.parkedFromLast > 0 && isLatest && (
          <div className="mt-2 rounded-lg bg-band px-3 py-2 text-[13px] text-plum">
            You set aside {fmt(r.parkedFromLast)} in {months[idx - 1]?.month.label} to count later. Log it now under Income → Carpool or Other.
          </div>
        )}
        {reminders.map((rm) => (
          <button key={rm.message} onClick={() => rm.action === 'startMonth' && setConfirmClose(true)}
            className={`mt-2 flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-[13px] ${rm.tone === 'warn' ? 'bg-bad-bg text-bad' : 'bg-band text-plum'}`}>
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />{rm.message}
          </button>
        ))}
        {needsBackup && isLatest && (
          <button onClick={goBackup} className="mt-2 w-full rounded-lg bg-band px-3 py-2 text-left text-[13px] text-plum">
            {lastBackup ? 'Last backup was over a week ago.' : "You haven't made a backup yet."} Tap to back up.
          </button>
        )}

        {isLatest ? (
          <div className="mt-3 rounded-2xl bg-plum px-4 py-4 text-white">
          <div className="text-[13px] opacity-80">Money you have</div>
          <div className={`tnum mt-0.5 text-[38px] font-semibold leading-none ${r.haveNow < 0 ? 'text-[#FFB4B4]' : ''}`}>{fmt(r.haveNow)}</div>
          <div className="tnum mt-2 space-y-0.5 text-[12px] opacity-85">
            <div>{r.haveNowFromBalances ? 'Bank balances' : 'Expected in bank (balances not entered)'} {fmt(r.haveNowFromBalances ? r.bankTotal : r.expectedInBank)} − card bill still owed {fmt(r.totalCardDue)}</div>
            {isLatest && fuelNow.arriving > 0
              ? <div>+ {fmt(fuelNow.balance)} on the fuel card now · {fmt(fuelNow.arriving)} arrives {fuelNow.arrivesOn}</div>
              : r.fuelLeft > 0 && <div>+ {fmt(r.fuelLeft)} on the fuel card</div>}
            {r.potNow > 0 && <div>Includes {fmt(r.potNow)} Sadqa still to give</div>}
            {r.parked > 0 && <div>Not counting {fmt(r.parked)} received early (counting later)</div>}
          </div>
        </div>
        ) : (
          <div className="mt-3 rounded-2xl bg-plum px-4 py-4 text-white">
            {r.endPosition ? (
              <>
                <div className="text-[13px] opacity-80">Where you stood at month end</div>
                <div className={`tnum mt-0.5 text-[38px] font-semibold leading-none ${r.endPosition.value < 0 ? 'text-[#FFB4B4]' : ''}`}>{fmt(r.endPosition.value)}</div>
                <div className="tnum mt-2 text-[12px] opacity-85">{r.endPosition.source === 'recorded'
                  ? <>Bank {fmt(r.endPosition.bank)} − card bill owed at month end {fmt(r.endPosition.cardOwed)}</>
                  : <>Bank {fmt(r.endPosition.bank)} − card bill paid from {r.endPosition.nextLabel} salary {fmt(r.endPosition.cardOwed)}</>}</div>
              </>
            ) : (
              <>
                <div className="text-[13px] opacity-80">{r.left < 0 ? 'This month ended short by' : 'This month ended with'}</div>
                <div className={`tnum mt-0.5 text-[38px] font-semibold leading-none ${r.left < 0 ? 'text-[#FFB4B4]' : ''}`}>{fmt(Math.abs(r.left))}</div>
                <div className="mt-2 text-[12px] opacity-85">Bank balances weren't recorded this month, so only the month's own result is shown.</div>
              </>
            )}
            {r.endPosition && (
              <div className="tnum mt-1 text-[12px] opacity-85">
                {r.left < 0 ? `Salary fell short of this month's spending by ${fmt(-r.left)}` : `Salary covered this month's spending with ${fmt(r.left)} to spare`}
              </div>
            )}
          </div>
        )}

        <Section title="Income">
          <Row label="Salary" value={m.income.salary} input onTap={num('Salary', (x) => x.income.salary, (x, v) => ({ ...x, income: { ...x.income, salary: v } }))} />
          <Row label="Bonus" value={m.income.bonus} input onTap={num('Bonus', (x) => x.income.bonus, (x, v) => ({ ...x, income: { ...x.income, bonus: v } }))} />
          <Row label="Carpool" value={m.income.carpool} input hint="Netted off fuel, not added to income" onTap={num('Carpool', (x) => x.income.carpool, (x, v) => ({ ...x, income: { ...x.income, carpool: v } }), { hint: 'Money friends give you for fuel. It reduces Fuel spending instead of counting as income.' })} />
          <Row label="Fuel card" value={r.fuelCard} input onTap={num('Fuel card allowance', (x) => x.fuelAllowance, (x, v) => ({ ...x, fuelAllowance: v }))} />
          <Row label="Borrowed" value={m.income.borrowed} input onTap={num('Borrowed', (x) => x.income.borrowed, (x, v) => ({ ...x, income: { ...x.income, borrowed: v } }))} />
          <Row label="Other" value={m.income.other} input onTap={num('Other income', (x) => x.income.other, (x, v) => ({ ...x, income: { ...x.income, other: v } }))} />
          <Row label="Total income" value={r.totalIncome} total />
          <Row label={`Sadqa (${Math.round(data.settings.sadqaRate * 1000) / 10}%)`} value={r.sadqa} hint={m.sadqaOverride !== undefined ? 'Typed in' : undefined}
            onTap={() => edit({ title: 'Sadqa this month', initial: m.sadqaOverride, optional: true, hint: 'Leave cleared to use the rate on salary + bonus.', apply: (x, v) => ({ ...x, sadqaOverride: v }) })} />
          {r.cashView ? (
            <>
              <Row label="Income after Sadqa" value={r.moneyToUse} />
              <Row label="− Card bill paid" value={-r.billPaid} hint="Last month's statement, paid from this salary" />
              <Row label="Money to use" value={r.moneyAfterCard} total />
            </>
          ) : <Row label="Money to use" value={r.moneyToUse} total />}
        </Section>

        <Section title={`Expenses (${entries.length})`} right={
          <div className="flex overflow-hidden rounded-md border border-white/40 text-[12px]">
            {(['list', 'category'] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} className={`px-2 py-0.5 ${view === v ? 'bg-white text-plum' : 'text-white'}`}>{v === 'list' ? 'List' : 'By category'}</button>
            ))}
          </div>}>
          {entries.length === 0 && <p className="py-3 text-[14px] text-muted">No expenses yet. Tap + below to add the first one.</p>}
          {view === 'list' && entries.map((e) => (
            <EntryRow key={e.id} e={e} cat={catName(e.categoryId)} paid={computed.cardPaid[e.id]} shade={Math.abs(e.amount) / maxAmt} onTap={() => editable && setEditing(e)} />
          ))}
          {view === 'category' && grouped.map(([cid, es]) => (
            <div key={cid} className="mb-1">
              <div className="flex justify-between bg-band px-2 py-1 text-[13px] font-semibold"><span>{catName(cid)}</span><span className="tnum">{fmt(es.reduce((s, e) => s + e.amount, 0))}</span></div>
              {es.map((e) => <EntryRow key={e.id} e={e} paid={computed.cardPaid[e.id]} shade={Math.abs(e.amount) / maxAmt} onTap={() => editable && setEditing(e)} />)}
            </div>
          ))}
        </Section>

        <Section title="Spendings vs plan">
          {spendCats.map((c) => {
            const actual = r.categoryTotals[c.id] ?? 0
            const p = plan.planByCat[c.id] ?? 0
            if (actual === 0 && p === 0) return null
            return <PlanBar key={c.id} label={c.name} actual={actual} plan={p} />
          })}
          <Row label="Total spending" value={r.totalSpending} total />
          {savedCats.map((c) => <Row key={c.id} label={c.name} value={r.categoryTotals[c.id] ?? 0} />)}
          <Row label="Total saved / loans" value={r.totalSavedLoans} total />
          {Math.round(r.check) !== 0 && <Row label="Items with no valid category" value={r.check} tone="bad" />}
        </Section>

        <Section title="Summary">
          {r.cashView ? (
            <>
              <Row label="Money to use (after card bill)" value={r.moneyAfterCard} />
              <Row label="− Spent in cash / bank / fuel card" value={-r.spentNow} />
              <Row label="− Investments and loans" value={-(r.investGroup + r.loanGroup - (r.cardEntriesTotal - (r.totalSpending - r.spentNow)))} />
              <Row label="Left from this month's salary" value={r.left} total tone={r.left < 0 ? 'bad' : 'good'} />
              {r.cardEntriesTotal !== 0 && <p className="pt-1 text-[12px] text-muted">{fmt(r.cardEntriesTotal)} spent on the card this month is in next month's bill.</p>}
            </>
          ) : (
            <>
              <Row label="Money to use" value={r.moneyToUse} />
              <Row label="− Spending" value={-r.totalSpending} />
              <Row label="Left after spending" value={r.leftAfterSpending} total />
              <Row label="− Investments" value={-r.investGroup} />
              <Row label="− Loans" value={-r.loanGroup} />
              <Row label="Cash left" value={r.cashLeft} total tone={r.cashLeft < 0 ? 'bad' : 'good'} />
              <p className="pt-1 text-[12px] text-muted">Months before the cash view count card purchases when bought, as in your sheet.</p>
            </>
          )}
          {r.fuelLeft > 0 && <p className="pt-1 text-[12px] text-muted">Includes {fmt(r.fuelLeft)} still on the fuel card.</p>}
        </Section>

        <Section title="Credit card" icon={<CreditCard size={15} />}>
          <Row label="Unpaid from last months" value={r.unpaidFromLast} />
          <Row label="Card spend this month (unpaid)" value={r.cardSpend} />
          <Row label="Bill paid this month" value={r.billPaid} hint={m.card.billPaidOverride !== undefined ? 'Typed in' : 'From last statement'}
            onTap={() => edit({ title: 'Bill paid this month', initial: m.card.billPaidOverride, optional: true, hint: "Normally last month's statement once ticked as paid. Clear to go back to that.", apply: (x, v) => ({ ...x, card: { ...x.card, billPaidOverride: v } }) })} />
          <Row label="New statement (4th)" value={m.card.statement ?? 0} input
            onTap={() => edit({ title: 'New statement (4th)', initial: m.card.statement, optional: true, apply: (x, v) => ({ ...x, card: { ...x.card, statement: v } }) })} />
          <button disabled={!editable} onClick={() => update((d) => updateMonth(d, monthId, (x) => ({ ...x, card: { ...x.card, statementPaid: !x.card.statementPaid } })))}
            className="flex w-full items-center justify-between border-b border-band px-1 py-2.5 text-[14px]">
            <span>Statement paid</span>
            <span className={`flex h-6 w-11 items-center rounded-full p-0.5 transition ${m.card.statementPaid ? 'bg-plum' : 'bg-band-strong'}`}>
              <span className={`h-5 w-5 rounded-full bg-white transition ${m.card.statementPaid ? 'translate-x-5' : ''}`} />
            </span>
          </button>
          <Row label="Total card bill due" value={r.totalCardDue} total tone={r.totalCardDue > 0 ? 'bad' : undefined} />
        </Section>

        <Section title="Fuel card" icon={<Fuel size={15} />}>
          <Row label="Allowance" value={m.fuelAllowance} input onTap={num('Fuel card allowance', (x) => x.fuelAllowance, (x, v) => ({ ...x, fuelAllowance: v }))} />
          <Row label="Used" value={r.fuelUsed} />
          <Row label="Left on card" value={r.fuelLeft} total />
          {isLatest && fuelNow.arriving > 0 && <p className="pt-1 text-[12px] text-muted">This allowance arrives on {fuelNow.arrivesOn}. Fuel bought before then comes from last month's balance and is saved there automatically.</p>}
          <Row label="Cashed out" value={m.fuelCashedOut} input onTap={num('Cashed out from fuel card', (x) => x.fuelCashedOut, (x, v) => ({ ...x, fuelCashedOut: v }))} />
        </Section>

        <Section title="Sadqa pot">
          <Row label="From last month" value={r.potFromLast} />
          <Row label="Added" value={r.potAdded} />
          <Row label="Given" value={m.sadqaGiven} input onTap={num('Sadqa given', (x) => x.sadqaGiven, (x, v) => ({ ...x, sadqaGiven: v }))} />
          <Row label="Pot now" value={r.potNow} total />
        </Section>

        <Section title="Bank balances" icon={<Wallet size={15} />}>
          {data.accounts.filter((a) => !a.archived || m.balances[a.id] !== undefined).sort((a, b) => a.order - b.order).map((a) => (
            <Row key={a.id} label={a.name} value={m.balances[a.id] ?? 0} input
              onTap={num(a.name, (x) => x.balances[a.id], (x, v) => ({ ...x, balances: { ...x.balances, [a.id]: v } }))} />
          ))}
          <Row label="Total" value={r.bankTotal} total />
          <Row label="Received, counting later" value={r.parked} input hint="e.g. carpool or a dividend that came after the 25th"
            onTap={() => edit({ title: 'Received, counting later', initial: m.parked, optional: true, hint: "Money already in your bank that you'll count as income next month. It won't count in this month's numbers or in Money you have.", apply: (x, v) => ({ ...x, parked: v || undefined }) })} />
          <Row label="− Card bill" value={-r.totalCardDue} />
          <Row label="Free money" value={r.freeMoney - r.parked} total />
          <div className="mt-3 rounded-md bg-band px-2 py-1 text-[12px] font-semibold text-plum">Cash view</div>
          <Row label="Bank last month" value={r.bankLastMonth} />
          <Row label="Money in" value={r.moneyIn} />
          <Row label="− Paid from bank" value={r.paidFromBank} />
          <Row label="− Last card bill" value={r.lastCardBill} />
          {(r.parked !== 0 || r.parkedFromLast !== 0) && <Row label="± Received, counting later" value={r.parked - r.parkedFromLast} />}
          <Row label="Expected in bank" value={r.expectedInBank} total />
          <Row label="Actual in bank" value={r.bankTotal} />
          <Row label="Difference" value={r.difference} total signed
            tone={r.bankTotal === 0 ? undefined : Math.abs(r.difference) <= data.settings.reconTolerance ? 'good' : 'bad'} />
        </Section>

        <div className="mt-5 flex flex-col gap-2">
          {isLatest && !m.closed && <SecondaryButton onClick={() => setConfirmClose(true)}>Close month and start next</SecondaryButton>}
          {m.closed && isLatest && <SecondaryButton onClick={() => update((d) => setClosed(d, monthId, false))}>Reopen this month</SecondaryButton>}
        </div>
      </div>


      <QuickAddSheet open={!!editing} onClose={() => setEditing(undefined)} monthId={monthId} editing={editing} />
      <PickerSheet open={pickMonth} onClose={() => setPickMonth(false)} title="Choose month" groups={monthGroups} value={monthId} onPick={setMonthId} level={0} />
      <NumberSheet open={!!numEdit} onClose={() => setNumEdit(null)} title={numEdit?.title ?? ''} level={0}
        initial={numEdit?.initial === undefined ? '' : String(numEdit.initial)} optional={numEdit?.optional} hint={numEdit?.hint}
        onSave={(v) => numEdit && update((d) => updateMonth(d, monthId, (x) => numEdit.apply(x, v)))} />
      <Sheet open={confirmClose} onClose={() => setConfirmClose(false)} title={`Close ${m.label}?`}
        footer={<div className="flex gap-2"><SecondaryButton className="flex-1" onClick={() => setConfirmClose(false)}>Cancel</SecondaryButton>
          <PrimaryButton className="flex-1" onClick={() => { const res = startNewMonth(data); update(() => res.data); setMonthId(res.monthId); setConfirmClose(false) }}>Close and start</PrimaryButton></div>}>
        <p className="text-[14px] leading-relaxed">{m.label} will be locked and counted in your averages. A new month starts with your unpaid card bill, Sadqa pot and bank balance carried forward. You can reopen it later.</p>
      </Sheet>
    </div>
  )
}

// ---------- small pieces ----------

function IconBtn({ children, label, onClick, disabled }: { children: ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return <button aria-label={label} onClick={onClick} disabled={disabled} className="rounded-full p-2 text-plum active:bg-band disabled:opacity-25">{children}</button>
}

function EntryRow({ e, cat, paid, shade, onTap }: { e: Entry; cat?: string; paid?: boolean; shade: number; onTap: () => void }) {
  const badge = e.paidBy === 'card' ? (paid ? { t: 'Card · paid', c: 'text-good' } : { t: 'Card · due', c: 'text-over' }) : e.paidBy === 'fuel' ? { t: 'Fuel card', c: 'text-muted' } : null
  return (
    <button onClick={onTap} className="flex w-full items-center justify-between border-b border-band px-1 py-2 text-left active:bg-band">
      <span className="min-w-0 pr-2">
        <span className="block truncate text-[14px]">{e.item || '—'}</span>
        <span className="block text-[11px] text-muted">{cat}{cat && badge ? ' · ' : ''}{badge && <span className={badge.c}>{badge.t}</span>}{e.date ? ` · ${e.date.slice(5)}` : ''}</span>
      </span>
      <span className="tnum shrink-0 rounded-md px-2 py-0.5 text-[14px]" style={{ background: `rgba(110,47,74,${(0.03 + 0.2 * shade).toFixed(3)})` }}>{fmt(e.amount)}</span>
    </button>
  )
}
