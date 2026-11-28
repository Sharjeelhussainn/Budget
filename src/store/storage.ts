// Saves the whole app data as one record in IndexedDB. Falls back to memory if the browser blocks storage.
import { openDB, type IDBPDatabase } from 'idb'
import type { AppData } from '../engine/types'

const DB = 'budget-app'
const STORE = 'kv'
const KEY = 'data'

let dbp: Promise<IDBPDatabase> | null = null
let memory: AppData | null = null
export let storageOk = true

function db() {
  dbp ??= openDB(DB, 1, { upgrade: (d) => void d.createObjectStore(STORE) })
  return dbp
}

export async function loadData(): Promise<AppData | null> {
  try {
    const v = (await (await db()).get(STORE, KEY)) as AppData | undefined
    try {
      await navigator.storage?.persist?.() // ask the browser not to clear our data
    } catch { /* ignore */ }
    return v ?? null
  } catch {
    storageOk = false
    return memory
  }
}

export async function saveData(d: AppData): Promise<void> {
  memory = d
  if (!storageOk) return
  try {
    await (await db()).put(STORE, d, KEY)
  } catch {
    storageOk = false
  }
}

export async function clearData(): Promise<void> {
  memory = null
  try {
    await (await db()).delete(STORE, KEY)
  } catch { /* ignore */ }
}
