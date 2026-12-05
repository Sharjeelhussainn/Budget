import { useEffect, useState } from 'react'
import { ChartPie, House, Menu, Plus, Users } from 'lucide-react'
import type { AppData, Entry } from './engine/types'
import { freshData, latestMonth } from './store/actions'
import { AppProvider, useApp } from './store/AppContext'
import { DebtsScreen } from './screens/DebtsScreen'
import { HomeScreen } from './screens/HomeScreen'
import { MonthScreen } from './screens/MonthScreen'
import { ImportButton, MoreScreen } from './screens/MoreScreen'
import { SpendingScreen } from './screens/SpendingScreen'
import { QuickAddSheet } from './ui/QuickAdd'
import { PrimaryButton, Sheet } from './ui/Sheet'

type Tab = 'home' | 'spending' | 'debts' | 'more'

export default function App() {
  return (
    <AppProvider fallback={(start) => <Welcome start={start} />}>
      <Shell />
    </AppProvider>
  )
}

function Shell() {
  const { data } = useApp()
  const [tab, setTab] = useState<Tab>('home')
  const [details, setDetails] = useState(false)
  const [monthId, setMonthId] = useState(() => latestMonth(data).id)
  const safeMonth = data.months.some((m) => m.id === monthId) ? monthId : latestMonth(data).id
  const [unlocked, setUnlocked] = useState<Record<string, boolean>>({})
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Entry | undefined>()
  const [noOpen, setNoOpen] = useState(false)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab, details])

  // + adds to the month on screen if it's open (or unlocked), otherwise to the latest month if that's open
  const shown = data.months.find((m) => m.id === safeMonth)!
  const latest = latestMonth(data)
  const target = !shown.closed || unlocked[shown.id] ? shown : !latest.closed ? latest : null
  const onAdd = () => {
    if (!target) return setNoOpen(true)
    if (target.id !== safeMonth) setMonthId(target.id)
    setAdding(true)
  }
  const go = (t: Tab) => { setTab(t); setDetails(false) }
  const tabs = [['home', 'Home', House], ['spending', 'Spending', ChartPie], ['debts', 'Debts', Users], ['more', 'More', Menu]] as const
  const tabBtn = ([k, label, Icon]: (typeof tabs)[number]) => {
    const on = tab === k && !details
    return (
      <button key={k} onClick={() => go(k)} aria-current={on ? 'page' : undefined}
        className={`flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-extrabold ${on ? 'text-accent' : 'text-muted'}`}>
        <Icon size={22} strokeWidth={on ? 2.4 : 2} /><span className="max-w-full truncate">{label}</span>
      </button>
    )
  }

  return (
    <div className="mx-auto min-h-full max-w-lg">
      {details ? (
        <MonthScreen monthId={safeMonth} setMonthId={setMonthId} goBackup={() => go('more')} unlocked={unlocked} setUnlocked={setUnlocked} onBack={() => setDetails(false)} />
      ) : (
        <>
          {tab === 'home' && <HomeScreen monthId={safeMonth} setMonthId={setMonthId} openDetails={() => setDetails(true)} openBackup={() => go('more')} editEntry={setEditing} />}
          {tab === 'spending' && <SpendingScreen monthId={safeMonth} />}
          {tab === 'debts' && <DebtsScreen />}
          {tab === 'more' && <MoreScreen />}
        </>
      )}

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 rounded-t-[26px] bg-card">
        <div className="mx-auto flex max-w-lg items-center gap-1 px-2 pt-1.5">
          {tabs.slice(0, 2).map(tabBtn)}
          <button onClick={onAdd} aria-label="Add expense" className="-mt-6 flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-[20px] bg-brand text-white shadow-lg active:bg-brand-dark">
            <Plus size={28} strokeWidth={2.6} />
          </button>
          {tabs.slice(2).map(tabBtn)}
        </div>
      </nav>
      {target && <QuickAddSheet open={adding} onClose={() => setAdding(false)} monthId={target.id} />}
      <QuickAddSheet open={!!editing} onClose={() => setEditing(undefined)} monthId={editing?.monthId ?? safeMonth} editing={editing} />
      <Sheet open={noOpen} onClose={() => setNoOpen(false)} title="No open month">
        <p className="text-[14px] font-semibold leading-relaxed">All months are closed. Open Month details on the latest month and tap "Reopen this month", or tap Edit on a closed month to add to it.</p>
      </Sheet>
    </div>
  )
}

function Welcome({ start }: { start: (d: AppData) => void }) {
  return (
    <div className="pt-safe mx-auto flex min-h-full max-w-lg flex-col justify-center px-6 pb-10">
      <div className="mb-8">
        <div className="mb-3 inline-block rounded-full bg-brand px-3 py-1 text-[13px] font-extrabold text-white">PKR budget</div>
        <h1 className="text-[30px] font-extrabold leading-tight">Your budget, on your phone</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">Everything stays on this device. Restore your history from a backup file, or start with an empty month.</p>
      </div>
      <div className="flex flex-col gap-3">
        <ImportButton onData={start} label="Restore my history (backup file)" primary />
        <PrimaryButton className="!bg-card !text-accent border border-line-strong" onClick={() => start(freshData())}>Start with an empty month</PrimaryButton>
      </div>
    </div>
  )
}
