// Safe evaluator for amounts typed as simple maths, e.g. "540+100", "-(890)", "1550-500-500".
// Supports + - * / parentheses, decimals, unary minus and thousands commas. Returns NaN if invalid.

export function evalAmount(input: string): number {
  const s = input.replace(/,/g, '').replace(/\s+/g, '').replace(/^=/, '')
  if (s === '') return NaN
  let i = 0

  const peek = () => s[i]
  const expr = (): number => {
    let v = term()
    while (peek() === '+' || peek() === '-') {
      const op = s[i++]
      const r = term()
      v = op === '+' ? v + r : v - r
    }
    return v
  }
  const term = (): number => {
    let v = factor()
    while (peek() === '*' || peek() === '/') {
      const op = s[i++]
      const r = factor()
      v = op === '*' ? v * r : v / r
    }
    return v
  }
  const factor = (): number => {
    if (peek() === '+') { i++; return factor() }
    if (peek() === '-') { i++; return -factor() }
    if (peek() === '(') {
      i++
      const v = expr()
      if (peek() !== ')') throw new Error('missing )')
      i++
      return v
    }
    const m = /^\d+(\.\d+)?|^\.\d+/.exec(s.slice(i))
    if (!m) throw new Error('number expected')
    i += m[0].length
    return parseFloat(m[0])
  }

  try {
    const v = expr()
    if (i !== s.length) return NaN
    return Number.isFinite(v) ? v : NaN
  } catch {
    return NaN
  }
}
