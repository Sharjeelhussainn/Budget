// Loads the private fixtures produced by tools/import_xlsx.py (personal data — never bundled into the app).
import { describe, it } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import type { AppData } from './types'

const dir = resolve(import.meta.dirname, '../../private')
export const hasFixtures = existsSync(resolve(dir, 'seed.json'))

export function loadSeed(): AppData {
  return JSON.parse(readFileSync(resolve(dir, 'seed.json'), 'utf8'))
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function loadExpected(): any {
  return JSON.parse(readFileSync(resolve(dir, 'expected.json'), 'utf8'))
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function loadSpot(): any {
  return JSON.parse(readFileSync(resolve(dir, 'spot.json'), 'utf8'))
}

/** describe() that only runs when the private fixtures exist (they are never in the public repo). */
export function describeSheet(name: string, fn: () => void) {
  if (hasFixtures) describe(name, fn)
  else describe.skip(name, () => it('needs private/seed.json', () => {}))
}
