import { ES } from './es'
import type { Lang } from '../data/types'

// Every piece of interface text goes through t(). The English text is the key,
// with {name} placeholders. scripts/check-i18n.mjs fails the build if a Spanish
// translation is missing. Text people type (posts, messages) is never translated.

let lang: Lang = 'en'
export const setLang = (l: Lang) => { lang = l; document.documentElement.lang = l }
export const getLang = () => lang
export const locale = () => (lang === 'es' ? 'es-US' : 'en-US')

export function t(text: string, vars?: Record<string, string | number>): string {
  if (lang === 'es' && !(text in ES)) (globalThis as { __missing?: Set<string> }).__missing?.add(text)
  let s = lang === 'es' ? ES[text] ?? text : text
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
  return s
}
/** t() with a singular and plural English form: tn(n, '{n} student', '{n} students') */
export const tn = (n: number, one: string, many: string, vars?: Record<string, string | number>) => t(n === 1 ? one : many, { n, ...vars })

const TZ = 'America/New_York'
export const fmtClock = (min: number) => { const h = Math.floor(min / 60) % 24, m = min % 60; return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }
export const fmtHHMM = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return fmtClock(h * 60 + m) }
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(locale(), { timeZone: TZ, hour: 'numeric', minute: '2-digit' })
export const fmtDay = (day: string, o: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  new Date(day + 'T12:00:00Z').toLocaleDateString(locale(), { timeZone: 'UTC', ...o })
export const fmtLong = (day: string) => fmtDay(day, { weekday: 'long', month: 'long', day: 'numeric' })
/** Time, with the date in front if it isn't today */
export const fmtWhen = (iso: string, todayDay: string) => {
  const d = new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ })
  return d === todayDay ? fmtTime(iso) : `${fmtDay(d)}, ${fmtTime(iso)}`
}
