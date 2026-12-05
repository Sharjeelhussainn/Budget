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
  /** nearly full-height panel (used by Add expense) */
  full?: boolean
}

const stack: symbol[] = [] // open sheets, top-most last

export function Sheet({ open, onClose, title, children, footer, level = 0, full }: Props) {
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
      <div className="sheet-backdrop absolute inset-0 bg-black/50" onClick={onClose} />
      <div className={`sheet-panel relative mx-auto flex w-full max-w-lg flex-col rounded-t-[26px] bg-bg ${full ? 'h-[94vh]' : 'max-h-[88vh]'}`}>
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-line-strong" />
        <div className="flex items-center justify-between px-4 pb-2 pt-2">
          <h2 className="text-[17px] font-extrabold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="-mr-2 rounded-full p-2 text-muted active:bg-card2">
            <X size={20} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">{children}</div>
        {footer && <div className="pb-safe border-t border-line px-4 pt-3">{footer}</div>}
        {!footer && <div className="pb-safe" />}
      </div>
    </div>,
    document.body,
  )
}

export function PrimaryButton({ children, onClick, disabled, className = '' }: { children: ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) {
  return (
    <button onClick={onClick} disabled={disabled}
      className={`min-h-[50px] rounded-2xl bg-brand px-4 py-3 text-[16px] font-extrabold text-white active:bg-brand-dark disabled:opacity-40 ${className}`}>
      {children}
    </button>
  )
}

export function SecondaryButton({ children, onClick, className = '' }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button onClick={onClick} className={`min-h-[50px] rounded-2xl bg-card px-4 py-3 text-[15px] font-extrabold text-accent active:bg-soft ${className}`}>
      {children}
    </button>
  )
}
