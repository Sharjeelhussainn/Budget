// Pop-up that slides up from the bottom (iPhone-style bottom sheet).
import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  /** stack level so a picker can open on top of the quick-add sheet */
  level?: number
}

const stack: symbol[] = [] // open sheets, top-most last

export function Sheet({ open, onClose, title, children, footer, level = 0 }: Props) {
  useEffect(() => {
    if (!open) return
    const me = Symbol(title)
    stack.push(me)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && stack[stack.length - 1] === me && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
      stack.splice(stack.indexOf(me), 1)
    }
  }, [open, onClose, title])

  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 flex flex-col justify-end" style={{ zIndex: 50 + level * 10 }} role="dialog" aria-modal="true" aria-label={title}>
      <div className="sheet-backdrop absolute inset-0 bg-ink/45" onClick={onClose} />
      <div className="sheet-panel relative mx-auto flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-2xl bg-white">
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-band-strong" />
        <div className="flex items-center justify-between px-4 pb-2 pt-2">
          <h2 className="text-[17px] font-semibold text-plum">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="-mr-2 rounded-full p-2 text-muted active:bg-total">
            <X size={20} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">{children}</div>
        {footer && <div className="pb-safe border-t border-band px-4 pt-3">{footer}</div>}
        {!footer && <div className="pb-safe" />}
      </div>
    </div>,
    document.body,
  )
}

export function PrimaryButton({ children, onClick, disabled, className = '' }: { children: ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) {
  return (
    <button onClick={onClick} disabled={disabled}
      className={`rounded-xl bg-plum px-4 py-3 text-[15px] font-semibold text-white active:bg-plum-dark disabled:opacity-40 ${className}`}>
      {children}
    </button>
  )
}

export function SecondaryButton({ children, onClick, className = '' }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button onClick={onClick} className={`rounded-xl border border-band-strong px-4 py-3 text-[15px] font-medium text-plum active:bg-band ${className}`}>
      {children}
    </button>
  )
}
