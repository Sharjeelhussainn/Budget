import type { Entry, Month, Settings } from './types'

/** "Bill paid this month" = override, else previous month's statement if it was ticked as paid. */
export function billPaid(month: Month, prev: Month | undefined): number {
  if (month.card.billPaidOverride !== undefined) return month.card.billPaidOverride
  if (prev?.card.statementPaid) return prev.card.statement ?? 0
  return 0
}

/** Month id of the statement that covers a purchase date (statement closes on `day`). */
export function statementMonthFor(date: string, day = 4): string {
  const [y, m, d] = date.split('-').map(Number)
  if (d <= day) return `${y}-${String(m).padStart(2, '0')}`
  const ny = m === 12 ? y + 1 : y
  const nm = m === 12 ? 1 : m + 1
  return `${ny}-${String(nm).padStart(2, '0')}`
}

export interface CardQueueResult {
  pool: number
  billPaidByMonth: Record<string, number>
  cardPaid: Record<string, boolean> // entryId -> paid
  queueOrder: string[] // entry ids in FIFO order (undated, in-queue entries)
}

/**
 * FIFO matching of card payments to card purchases (replicates the sheet).
 * - Pool = opening credit + every "bill paid" from the pool start month onward.
 * - Dated entries: paid when the statement covering their date was ticked as paid; they use up pool first.
 * - Undated entries: in month order then entry order, an entry is paid while the running total <= pool + tolerance.
 * - Entries marked "settled before tracking" are paid and stay out of the queue.
 */
export function computeCardQueue(months: Month[], entries: Entry[], settings: Settings): CardQueueResult {
  const ordered = [...months].sort((a, b) => a.seq - b.seq)
  const byId = new Map(ordered.map((m) => [m.id, m]))
  const billPaidByMonth: Record<string, number> = {}
  ordered.forEach((m, i) => (billPaidByMonth[m.id] = billPaid(m, ordered[i - 1])))

  const poolStart = byId.get(settings.cardPoolStartMonthId)
  let pool = settings.cardOpeningCredit
  for (const m of ordered) if (poolStart && m.seq >= poolStart.seq) pool += billPaidByMonth[m.id]

  const cardPaid: Record<string, boolean> = {}
  const card = entries
    .filter((e) => e.paidBy === 'card')
    .sort((a, b) => (byId.get(a.monthId)?.seq ?? 0) - (byId.get(b.monthId)?.seq ?? 0) || a.seq - b.seq)

  let remaining = pool
  const undated: Entry[] = []
  for (const e of card) {
    if (e.cardSettledBeforeTracking) {
      cardPaid[e.id] = true
    } else if (e.date) {
      const st = byId.get(statementMonthFor(e.date, settings.statementDay ?? 4))
      const paid = !!st?.card.statementPaid
      cardPaid[e.id] = paid
      if (paid) remaining -= e.amount
    } else {
      undated.push(e)
    }
  }

  let running = 0
  for (const e of undated) {
    running += e.amount
    cardPaid[e.id] = running <= remaining + settings.cardTolerance
  }
  return { pool, billPaidByMonth, cardPaid, queueOrder: undated.map((e) => e.id) }
}
