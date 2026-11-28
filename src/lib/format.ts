const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** 12345.6 -> "12,346"; -890 -> "−890" */
export function fmt(n: number): string {
  const r = Math.round(n)
  if (Object.is(r, -0) || r === 0) return '0'
  return r < 0 ? `−${nf.format(-r)}` : nf.format(r)
}

export function fmtSigned(n: number): string {
  const r = Math.round(n)
  return r > 0 ? `+${nf.format(r)}` : fmt(r)
}

export function fmtPct(n: number): string {
  return `${Math.round(n * 1000) / 10}%`
}

/** '2026-12' -> "Dec '26" */
export function monthLabel(id: string): string {
  const [y, m] = id.split('-').map(Number)
  return `${MONTHS[m - 1]} '${String(y).slice(2)}`
}

/** '2026-12' -> "December 2026" */
export function monthLong(id: string): string {
  const [y, m] = id.split('-').map(Number)
  return `${MONTHS_LONG[m - 1]} ${y}`
}

export function nextMonthId(id: string): string {
  const [y, m] = id.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

export function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Salary-cycle month we are probably in today (salary lands around the 25th). */
export function currentCycleMonthId(): string {
  const d = new Date()
  const id = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  return d.getDate() >= 25 ? nextMonthId(id) : id
}
