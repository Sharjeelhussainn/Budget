import { useRef, useState } from 'react'
import { ChevronRight, Copy, Download, Lightbulb, PiggyBank, Upload } from 'lucide-react'
import { AdvisorScreen } from './AdvisorScreen'
import { SavingsScreen } from './SavingsScreen'
import type { AppData } from '../engine/types'
import { fmt, fmtPct } from '../lib/format'
import { applyAddOn, exportJSON, freshData, parseAddOn, parseBackup, type SavingsAddOn } from '../store/actions'
import { useApp } from '../store/AppContext'
import { storageOk } from '../store/storage'
import { NumberSheet } from '../ui/Pickers'
import { PrimaryButton, SecondaryButton, Sheet } from '../ui/Sheet'

export async function shareOrDownload(d: AppData): Promise<void> {
  const text = exportJSON(d)
  const name = `budget-backup-${new Date().toISOString().slice(0, 10)}.json`
  const file = new File([text], name, { type: 'application/json' })
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Budget backup' })
      return
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** Inside the claude.ai preview frame, downloads and the share sheet are blocked. */
export const inPreviewFrame = (() => {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
})()

export function ImportButton({ onData, onAddOn, label = 'Import backup', primary }: { onData: (d: AppData) => void; onAddOn?: (a: SavingsAddOn) => void; label?: string; primary?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  const [err, setErr] = useState('')
  const Btn = primary ? PrimaryButton : SecondaryButton
  return (
    <div>
      <input ref={ref} type="file" accept="application/json,.json" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (!f) return
        try {
          const text = await f.text()
          const addOn = parseAddOn(text)
          if (addOn && !onAddOn) throw new Error('Restore your backup first, then load this savings file from More.')
          if (addOn) onAddOn!(addOn)
          else onData(parseBackup(text))
          setErr('')
        } catch (x) {
          setErr((x as Error).message)
        }
      }} />
      <Btn className="flex w-full items-center justify-center gap-2" onClick={() => ref.current?.click()}><Upload size={17} />{label}</Btn>
      {err && <p className="mt-1 text-[13px] text-bad" role="alert">{err}</p>}
    </div>
  )
}

export function MoreScreen() {
  const [page, setPage] = useState<'menu' | 'advisor' | 'savings'>('menu')
  if (page === 'advisor') return <AdvisorScreen onBack={() => setPage('menu')} />
  if (page === 'savings') return <SavingsScreen onBack={() => setPage('menu')} />
  return <MoreMenu openAdvisor={() => setPage('advisor')} openSavings={() => setPage('savings')} />
}

function MoreMenu({ openAdvisor, openSavings }: { openAdvisor: () => void; openSavings: () => void }) {
  const { data, update, replace } = useApp()
  const [msg, setMsg] = useState('')
  const [pending, setPending] = useState<AppData | null>(null)
  const [addOn, setAddOn] = useState<SavingsAddOn | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [edit, setEdit] = useState<null | 'sadqa' | 'fuel' | 'recon'>(null)
  const s = data.settings

  const doExport = async () => {
    try {
      await shareOrDownload(data)
      update((d) => ({ ...d, settings: { ...d.settings, lastBackupAt: new Date().toISOString() } }))
      setMsg('Backup created')
    } catch {
      setMsg('Backup cancelled')
    }
  }

  const doCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportJSON(data))
      update((d) => ({ ...d, settings: { ...d.settings, lastBackupAt: new Date().toISOString() } }))
      setMsg('Backup copied. Paste it into a note or file to keep it safe.')
    } catch {
      setMsg("Couldn't copy here. Try again from the installed app.")
    }
  }

  return (
    <div className="pt-safe px-4 pb-28">
      <h1 className="mt-2 text-[24px] font-extrabold">More</h1>
      {inPreviewFrame && <p className="mt-2 rounded-lg bg-soft px-3 py-2 text-[13px] text-accent">This is a preview. Data you add here stays in this preview only.</p>}

      <button onClick={openSavings} className="mt-4 flex w-full items-center justify-between rounded-xl border border-line-strong px-3 py-3 text-left active:bg-soft">
        <span className="flex items-center gap-3"><PiggyBank size={20} className="text-accent" /><span><span className="block text-[15px] font-semibold">Accounts, savings and investments</span><span className="block text-[12px] text-muted">Savings, funds and their keywords, hide or add accounts</span></span></span>
        <ChevronRight size={18} className="text-muted" />
      </button>
      <button onClick={openAdvisor} className="mt-2 flex w-full items-center justify-between rounded-xl border border-line-strong px-3 py-3 text-left active:bg-soft">
        <span className="flex items-center gap-3"><Lightbulb size={20} className="text-accent" /><span><span className="block text-[15px] font-semibold">Advisor</span><span className="block text-[12px] text-muted">Why you're short and what to change</span></span></span>
        <ChevronRight size={18} className="text-muted" />
      </button>

      <h2 className="mt-6 px-1 text-[16px] font-extrabold">Backup</h2>
      <p className="mt-2 text-[13px] leading-relaxed text-muted">
        Your data lives only on this phone. Save a backup file regularly (to Files or iCloud Drive) so you can restore it if anything happens.
        {s.lastBackupAt ? ` Last backup: ${new Date(s.lastBackupAt).toLocaleDateString()}.` : ' No backup yet.'}
      </p>
      {!storageOk && <p className="mt-2 rounded-lg bg-bad-bg px-3 py-2 text-[13px] text-bad">This browser isn't letting the app save. Make a backup before closing.</p>}
      <div className="mt-3 flex flex-col gap-2">
        {inPreviewFrame
          ? <PrimaryButton className="flex items-center justify-center gap-2" onClick={doCopy}><Copy size={17} />Copy backup</PrimaryButton>
          : <PrimaryButton className="flex items-center justify-center gap-2" onClick={doExport}><Download size={17} />Save backup file</PrimaryButton>}
        <ImportButton onData={setPending} onAddOn={setAddOn} label="Restore from backup" />
        {msg && <p className="text-[13px] text-good">{msg}</p>}
      </div>

      <h2 className="mt-6 px-1 text-[16px] font-extrabold">Settings</h2>
      <SettingRow label="Sadqa rate" value={fmtPct(s.sadqaRate)} onClick={() => setEdit('sadqa')} />
      <SettingRow label="Fuel card allowance (new months)" value={fmt(s.defaultFuelAllowance)} onClick={() => setEdit('fuel')} />
      <SettingRow label="Bank difference shown as OK within" value={`± ${fmt(s.reconTolerance)}`} onClick={() => setEdit('recon')} />


      <button onClick={() => setConfirmReset(true)} className="mt-8 w-full rounded-xl border border-line-strong py-3 text-[14px] text-bad">Start over (delete all data)</button>
      <p className="mt-6 text-center text-[11px] text-faint">Version {__BUILD_DATE__} · {data.months.length} months · {data.entries.length} entries</p>

      <NumberSheet open={edit === 'sadqa'} onClose={() => setEdit(null)} title="Sadqa rate (%)" initial={String(s.sadqaRate * 100)}
        onSave={(v) => v !== undefined && update((d) => ({ ...d, settings: { ...d.settings, sadqaRate: v / 100 } }))} />
      <NumberSheet open={edit === 'fuel'} onClose={() => setEdit(null)} title="Fuel card allowance" initial={String(s.defaultFuelAllowance)} hint="Used for new months. Change an existing month on its Month screen."
        onSave={(v) => v !== undefined && update((d) => ({ ...d, settings: { ...d.settings, defaultFuelAllowance: v } }))} />
      <NumberSheet open={edit === 'recon'} onClose={() => setEdit(null)} title="Bank difference tolerance" initial={String(s.reconTolerance)}
        onSave={(v) => v !== undefined && update((d) => ({ ...d, settings: { ...d.settings, reconTolerance: Math.abs(v) } }))} />

      <Sheet open={!!pending} onClose={() => setPending(null)} title="Restore this backup?"
        footer={<div className="flex gap-2"><SecondaryButton className="flex-1" onClick={() => setPending(null)}>Cancel</SecondaryButton>
          <PrimaryButton className="flex-1" onClick={() => { if (pending) replace(pending); setPending(null); setMsg('Backup restored') }}>Replace my data</PrimaryButton></div>}>
        <p className="text-[14px] leading-relaxed">
          This replaces everything on this phone with the backup ({pending?.months.length} months, {pending?.entries.length} entries). It can't be undone, so save a backup of the current data first if you need it.
        </p>
      </Sheet>
      <Sheet open={!!addOn} onClose={() => setAddOn(null)} title="Add savings and investments?"
        footer={<div className="flex gap-2"><SecondaryButton className="flex-1" onClick={() => setAddOn(null)}>Cancel</SecondaryButton>
          <PrimaryButton className="flex-1" onClick={() => { if (addOn) update((d) => applyAddOn(d, addOn)); setAddOn(null); setMsg('Savings and investments added') }}>Add to my data</PrimaryButton></div>}>
        <p className="text-[14px] leading-relaxed">This adds {addOn?.savingsAccounts.length} savings accounts and {addOn?.funds.length} investment funds. Your expenses and everything else on this phone stay as they are.</p>
      </Sheet>
      <Sheet open={confirmReset} onClose={() => setConfirmReset(false)} title="Delete all data?"
        footer={<div className="flex gap-2"><SecondaryButton className="flex-1" onClick={() => setConfirmReset(false)}>Cancel</SecondaryButton>
          <button className="flex-1 rounded-xl bg-bad px-4 py-3 text-[15px] font-semibold text-white" onClick={() => { replace(freshData()); setConfirmReset(false) }}>Delete everything</button></div>}>
        <p className="text-[14px] leading-relaxed">Every month, expense and setting on this phone will be deleted. This can't be undone unless you have a backup file.</p>
      </Sheet>
    </div>
  )
}

function SettingRow({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center justify-between border-b border-line px-1 py-3 text-[14px] active:bg-soft">
      <span>{label}</span><span className="tnum text-input">{value}</span>
    </button>
  )
}
