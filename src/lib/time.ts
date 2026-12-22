// School clock and bell schedules. Times are America/New_York.
// The schedules match ycst.info/bellschedules and the bell_schedules table.

export type Block = [name: string, start: string, end: string]
export interface Schedule { blocks: Block[]; lunches?: Record<'A' | 'B' | 'C' | 'D', [string, string]> }

const L = (a: string, b: string, c: string, d: string, e: string): Schedule['lunches'] => ({ A: [a, b], B: [b, c], C: [c, d], D: [d, e] })
export const SCHEDULES: Record<string, Schedule> = {
  'Regular': { blocks: [['1', '08:10', '09:45'], ['2', '09:50', '11:20'], ['3', '11:25', '13:25'], ['4', '13:30', '15:00']], lunches: L('11:25', '11:55', '12:25', '12:55', '13:25') },
  'Spartan Intervisory': { blocks: [['1', '08:10', '09:30'], ['2', '09:35', '10:50'], ['3', '10:55', '12:55'], ['4', '13:00', '14:15'], ['Intervisory', '14:20', '15:00']], lunches: L('10:55', '11:25', '11:55', '12:25', '12:55') },
  'Early Dismissal': { blocks: [['1', '08:10', '09:15'], ['2', '09:20', '10:20'], ['3', '10:25', '12:25'], ['4', '12:30', '13:30']], lunches: L('10:25', '10:55', '11:25', '11:55', '12:25') },
  'Two-Hour Delay': { blocks: [['1', '10:10', '11:05'], ['2', '11:10', '12:00'], ['3', '12:05', '14:05'], ['4', '14:10', '15:00']], lunches: L('12:05', '12:35', '13:05', '13:35', '14:05') },
  'Virtual Learning Day': { blocks: [['Office hours', '07:30', '08:55'], ['1', '09:00', '09:55'], ['2', '10:00', '10:55'], ['3', '11:00', '11:55'], ['Lunch', '12:00', '12:55'], ['4', '13:00', '13:55'], ['Office hours', '14:00', '15:20']] },
  'Modified Virtual Learning Day': { blocks: [['Office hours', '07:30', '08:55'], ['1', '09:00', '09:40'], ['2', '09:45', '10:25'], ['3', '10:30', '11:10'], ['4', '11:15', '11:55']] },
  'Pep Rally': { blocks: [['1', '08:10', '09:15'], ['2', '09:20', '10:20'], ['3', '10:25', '12:25'], ['4', '12:30', '13:45'], ['Pep Rally', '13:45', '15:00']], lunches: L('10:25', '10:55', '11:25', '11:55', '12:25') },
  'Two-Hour Delay and Pep Rally': { blocks: [['1', '10:10', '10:45'], ['2', '10:50', '11:20'], ['3', '11:25', '13:25'], ['4', '13:30', '14:00'], ['Pep Rally', '14:00', '15:00']], lunches: L('11:25', '11:55', '12:25', '12:55', '13:25') },
  'Adjusted Lunches': { blocks: [['1', '08:10', '09:35'], ['2', '09:40', '10:55'], ['3', '11:00', '13:40'], ['4', '13:45', '15:00']], lunches: L('11:00', '11:40', '12:20', '13:00', '13:40') },
}
export const IV_START = '14:20'

// ----- the clock (preview mode can move it; live mode always uses real time)
let offsetMs = 0
export function setClockOffset(ms: number) { offsetMs = ms }
export function getClockOffset() { return offsetMs }
export const nowDate = () => new Date(Date.now() + offsetMs)
export const nowIso = () => nowDate().toISOString()

const TZ = 'America/New_York'
const parts = (d: Date) => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(d).map(p => [p.type, p.value]))
/** School-local date as YYYY-MM-DD */
export const dayOf = (d: Date | string = nowDate()) => { const p = parts(new Date(d)); return `${p.year}-${p.month}-${p.day}` }
/** School-local minutes after midnight */
export const minutesOf = (d: Date | string = nowDate()) => { const p = parts(new Date(d)); return +p.hour * 60 + +p.minute }
export const today = () => dayOf()
export const nowMin = () => minutesOf()
export const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
export const weekday = (day: string) => new Date(day + 'T12:00:00Z').getUTCDay() // 0 Sun .. 6 Sat
export const addDays = (day: string, n: number) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
export const isSchoolDay = (day: string) => weekday(day) > 0 && weekday(day) < 6

/** Seconds a pass has been out, using the school's 30-minute stop for capped places */
export function passSeconds(start: string, end: string | undefined, capped: boolean, maxMin: number) {
  const s = Math.max(0, ((end ? new Date(end).getTime() : nowDate().getTime()) - new Date(start).getTime()) / 1000)
  return capped ? Math.min(s, maxMin * 60) : s
}
export const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
