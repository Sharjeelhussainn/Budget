import { useState } from 'react'
import { BarChart3, CalendarDays, Menu, Plus, Target, Users } from 'lucide-react'
import type { AppData } from './engine/types'
import { freshData, latestMonth } from './store/actions'
import { AppProvider, useApp } from './store/AppContext'
import { DashboardScreen } from './screens/DashboardScreen'
import { DebtsScreen } from './screens/DebtsScreen'
import { MonthScreen } from './screens/MonthScreen'
import { PlanScreen } from './screens/PlanScreen'
import { ImportButton, MoreScreen } from './screens/MoreScreen'
import { QuickAddSheet } from './ui/QuickAdd'
import { PrimaryButton, Sheet } from './ui/Sheet'

type Tab = 'month' | 'dash' | 'plan' | 'debts' | 'more'

export default function App() {
  return (
    <AppProvider fallback={(start) => <Welcome start={start} />}>
      <Shell />
    </AppProvider>
  )
}

function Shell() {
  const { data } = useApp()
  const [tab, setTab] = useState<Tab>('month')
  const [monthId, setMonthId] = useState(() => latestMonth(data).id)
  const safeMonth = data.months.some((m) => m.id === monthId) ? monthId : latestMonth(data).id
  const [unlocked, setUnlocked] = useState<Record<string, boolean>>({})
  const [adding, setAdding] = useState(false)
  const [noOpen, setNoOpen] = useState(false)

  // + adds to the month on screen if it's open (or unlocked), otherwise to the latest month if that's open
  const shown = data.months.find((m) => m.id === safeMonth)!
  const latest = latestMonth(data)
  const target = !shown.closed || unlocked[shown.id] ? shown : !latest.closed ? latest : null
  const onAdd = () => {
    if (!target) return setNoOpen(true)
    if (target.id !== safeMonth) setMonthId(target.id)
    setTab('month')
    setAdding(true)
  }
  const tabs = [['month', 'Month', CalendarDays], ['dash', 'Dashboard', BarChart3], ['plan', 'Plan', Target], ['debts', 'Debts', Users], ['more', 'More', Menu]] as const
  const tabBtn = ([k, label, Icon]: (typeof tabs)[number]) => (
    <button key={k} onClick={() => setTab(k)} className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 py-1 text-[10px] tracking-tight ${tab === k ? 'font-semibold text-plum' : 'text-muted'}`}>
      <Icon size={22} strokeWidth={tab === k ? 2.2 : 1.8} /><span className="max-w-full truncate">{label}</span>
    </button>
  )

  return (
    <div className="mx-auto min-h-full max-w-lg">
      {tab === 'month' && <MonthScreen monthId={safeMonth} setMonthId={setMonthId} goBackup={() => setTab('more')} unlocked={unlocked} setUnlocked={setUnlocked} />}
      {tab === 'dash' && <DashboardScreen />}
      {tab === 'plan' && <PlanScreen />}
      {tab === 'debts' && <DebtsScreen />}
      {tab === 'more' && <MoreScreen />}

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-band bg-white">
        <div className="mx-auto flex max-w-lg items-center gap-1 px-1 pt-1.5">
          {tabs.slice(0, 2).map(tabBtn)}
          <button onClick={onAdd} aria-label="Add expense" className="-mt-5 flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-plum text-white shadow-md ring-4 ring-white active:bg-plum-dark">
            <Plus size={28} />
          </button>
          {tabs.slice(2).map(tabBtn)}
        </div>
      </nav>
      {target && <QuickAddSheet open={adding} onClose={() => setAdding(false)} monthId={target.id} />}
      <Sheet open={noOpen} onClose={() => setNoOpen(false)} title="No open month">
        <p className="text-[14px] leading-relaxed">All months are closed. Go to the latest month and tap "Reopen this month", or tap Edit on a closed month to add to it.</p>
      </Sheet>
    </div>
  )
}


function Welcome({ start }: { start: (d: AppData) => void }) {
  return (
    <div className="pt-safe mx-auto flex min-h-full max-w-lg flex-col justify-center px-6 pb-10">
      <div className="mb-8">
        <div className="mb-3 inline-block rounded-lg bg-plum px-3 py-1 text-[13px] font-semibold text-white">PKR budget</div>
        <h1 className="text-[28px] font-semibold leading-tight text-plum">Your budget, on your phone</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">Everything stays on this device. Restore your history from a backup file, or start with an empty month.</p>
      </div>
      <div className="flex flex-col gap-3">
        <ImportButton onData={start} label="Restore my history (backup file)" primary />
        <PrimaryButton className="!bg-white !text-plum border border-band-strong" onClick={() => start(freshData())}>Start with an empty month</PrimaryButton>
      </div>
    </div>
  )
}
