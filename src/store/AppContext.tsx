import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { computeAll, type Computed } from '../engine/month'
import { computeDashboard, computeDebts, computePlan, type Dashboard, type PlanResult } from '../engine/summary'
import type { AppData } from '../engine/types'
import { todayISO } from '../lib/format'
import { loadData, saveData } from './storage'

interface Ctx {
  data: AppData
  update: (f: (d: AppData) => AppData) => void
  replace: (d: AppData) => void
  computed: Computed
  plan: PlanResult
  dash: Dashboard
  debts: ReturnType<typeof computeDebts>
}

const AppCtx = createContext<Ctx | null>(null)

export function useApp(): Ctx {
  const c = useContext(AppCtx)
  if (!c) throw new Error('useApp outside provider')
  return c
}

export function AppProvider({ children, fallback }: { children: ReactNode; fallback: (start: (d: AppData) => void) => ReactNode }) {
  const [data, setData] = useState<AppData | null>(null)
  const [loaded, setLoaded] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    loadData().then((d) => {
      setData(d)
      setLoaded(true)
    })
  }, [])

  const persist = useCallback((d: AppData) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void saveData(d), 250)
  }, [])

  const update = useCallback((f: (d: AppData) => AppData) => {
    setData((prev) => {
      if (!prev) return prev
      const next = f(prev)
      persist(next)
      return next
    })
  }, [persist])

  const replace = useCallback((d: AppData) => {
    setData(d)
    void saveData(d)
  }, [])

  const value = useMemo<Ctx | null>(() => {
    if (!data) return null
    const computed = computeAll(data)
    const dash0 = computeDashboard(data, computed, 'closed')
    const plan = computePlan(data, dash0)
    const dash = computeDashboard(data, computed, 'closed', plan.planByCat)
    const debts = computeDebts(data.debts, todayISO())
    return { data, update, replace, computed, plan, dash, debts }
  }, [data, update, replace])

  if (!loaded) return null
  if (!value) return <>{fallback(replace)}</>
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>
}
