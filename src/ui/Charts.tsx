// Small SVG charts sized for a phone (no chart library needed).
import { fmt } from '../lib/format'

const W = 340
const PAD = { l: 38, r: 8, t: 10, b: 22 }

function scale(values: number[]) {
  const max = Math.max(0, ...values)
  const min = Math.min(0, ...values)
  const span = max - min || 1
  const h = 150 - PAD.t - PAD.b
  return { y: (v: number) => PAD.t + ((max - v) / span) * h, max, min }
}

function short(n: number) {
  const a = Math.abs(n)
  return (n < 0 ? '−' : '') + (a >= 1000 ? `${Math.round(a / 1000)}k` : `${Math.round(a)}`)
}

export function BarChart({ labels, values, color = 'var(--good)', negColor = 'var(--bad)', title }: { labels: string[]; values: number[]; color?: string; negColor?: string; title: string }) {
  const s = scale(values)
  const n = values.length || 1
  const bw = (W - PAD.l - PAD.r) / n
  return (
    <svg viewBox={`0 0 ${W} 150`} className="w-full" role="img" aria-label={title}>
      <line x1={PAD.l} x2={W - PAD.r} y1={s.y(0)} y2={s.y(0)} style={{ stroke: 'var(--line-strong)' }} />
      <text x={PAD.l - 4} y={s.y(s.max) + 4} textAnchor="end" fontSize="9" style={{ fill: 'var(--faint)' }}>{short(s.max)}</text>
      {s.min < 0 && <text x={PAD.l - 4} y={s.y(s.min)} textAnchor="end" fontSize="9" style={{ fill: 'var(--faint)' }}>{short(s.min)}</text>}
      {values.map((v, i) => {
        const y0 = s.y(0)
        const y1 = s.y(v)
        return (
          <g key={i}>
            <rect x={PAD.l + i * bw + bw * 0.15} width={bw * 0.7} y={Math.min(y0, y1)} height={v === 0 ? 0 : Math.max(1, Math.abs(y1 - y0))} rx="2" style={{ fill: v < 0 ? negColor : color }}>
              <title>{`${labels[i]}: ${fmt(v)}`}</title>
            </rect>
            {(n <= 8 || i % 2 === 0) && <text x={PAD.l + i * bw + bw / 2} y={146} textAnchor="middle" fontSize="8.5" style={{ fill: 'var(--faint)' }}>{labels[i].split(' ')[0]}</text>}
          </g>
        )
      })}
    </svg>
  )
}

export function LineChart({ labels, series, title }: { labels: string[]; series: { name: string; values: number[]; color: string }[]; title: string }) {
  const all = series.flatMap((x) => x.values)
  const s = scale(all)
  const n = labels.length
  const x = (i: number) => PAD.l + (n <= 1 ? 0 : (i / (n - 1)) * (W - PAD.l - PAD.r))
  return (
    <div>
      <svg viewBox={`0 0 ${W} 150`} className="w-full" role="img" aria-label={title}>
        <line x1={PAD.l} x2={W - PAD.r} y1={s.y(0)} y2={s.y(0)} style={{ stroke: 'var(--line-strong)' }} />
        <text x={PAD.l - 4} y={s.y(s.max) + 4} textAnchor="end" fontSize="9" style={{ fill: 'var(--faint)' }}>{short(s.max)}</text>
        {s.min < 0 && <text x={PAD.l - 4} y={s.y(s.min)} textAnchor="end" fontSize="9" style={{ fill: 'var(--faint)' }}>{short(s.min)}</text>}
        {series.map((sr) => (
          <polyline key={sr.name} fill="none" style={{ stroke: sr.color }} strokeWidth="2" strokeLinejoin="round" points={sr.values.map((v, i) => `${x(i)},${s.y(v)}`).join(' ')} />
        ))}
        {labels.map((l, i) => (n <= 8 || i % 2 === 0) && <text key={i} x={x(i)} y={146} textAnchor="middle" fontSize="8.5" style={{ fill: 'var(--faint)' }}>{l.split(' ')[0]}</text>)}
      </svg>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
        {series.map((sr) => <span key={sr.name} className="flex items-center gap-1.5"><span className="inline-block h-2 w-3 rounded-sm" style={{ background: sr.color }} />{sr.name}</span>)}
      </div>
    </div>
  )
}
