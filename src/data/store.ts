import { useSyncExternalStore } from 'react'
import type { DB, Id } from './types'
import { seed } from './seed'
import { getClockOffset, setClockOffset } from '../lib/time'

// Preview mode: the whole database lives in this browser (localStorage),
// with sample people. Live mode (Supabase) replaces this file; see README.

export const LIVE = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)
const KEY = 'schoolos-preview-v2' // bump when the sample people change

interface Session { me: Id | null; kioskStudent?: Id | null }
interface Saved { db: DB; session: Session; offset: number }

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null') as Saved | null
    if (s?.db?.people) { setClockOffset(s.offset || 0); return s }
  } catch { /* storage blocked or corrupt: start fresh */ }
  return { db: seed(), session: { me: null }, offset: 0 }
}

let state = load()
const listeners = new Set<() => void>()
let version = 0
function emit() {
  version++
  try { localStorage.setItem(KEY, JSON.stringify({ ...state, offset: getClockOffset() })) } catch { /* private mode */ }
  listeners.forEach(l => l())
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

export const db = () => state.db
export const session = () => state.session
/** Change the database. Everything that renders from it updates. */
export function mutate(fn: (d: DB) => void) { fn(state.db); emit() }
export function setSession(s: Partial<Session>) { state.session = { ...state.session, ...s }; emit() }
export function resetPreview() { state = { db: seed(), session: { me: state.session.me }, offset: 0 }; setClockOffset(0); emit() }
export function moveClock(ms: number) { setClockOffset(ms); emit() }
export function touch() { emit() }

/** Re-render when the database or session changes. */
export function useStore() { useSyncExternalStore(subscribe, () => version); return state }

// Other tabs (a kiosk and a teacher screen side by side) stay in sync
if (typeof window !== 'undefined') window.addEventListener('storage', e => {
  if (e.key === KEY && e.newValue) { const s = JSON.parse(e.newValue) as Saved; state = { ...s, session: state.session }; setClockOffset(s.offset || 0); version++; listeners.forEach(l => l()) }
})
