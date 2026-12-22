import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { t, tn, fmtHHMM, fmtWhen } from '../lib/i18n'
import { mmss, today, nowMin, toMin } from '../lib/time'
import type { Pass, WorkStatus } from '../data/types'
import * as api from '../data/api'

// ----- layout -----------------------------------------------------------
export const Head = ({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) =>
  <div className="head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children && <div className="row">{children}</div>}</div>
export const Section = ({ title, extra, children }: { title: ReactNode; extra?: ReactNode; children: ReactNode }) =>
  <section><header><h2>{title}</h2>{extra}</header>{children}</section>
export function List({ items, empty }: { items: ReactNode[]; empty: string }) {
  return items.length ? <ul className="list">{items}</ul> : <p className="empty">{empty}</p>
}
export const Cols = ({ children }: { children: ReactNode }) => <div className="cols">{children}</div>
export const Stack = ({ children }: { children: ReactNode }) => <div className="stack">{children}</div>
export const Tag = ({ kind = '', children }: { kind?: '' | 'ok' | 'warn' | 'bad'; children: ReactNode }) => <span className={`tag ${kind}`}>{children}</span>
export const Btn = ({ go, bad, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { go?: boolean; bad?: boolean }) =>
  <button type="button" {...p} className={`btn ${go ? 'go' : ''} ${bad ? 'bad' : ''} ${p.className ?? ''}`} />
export const Link = (p: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" {...p} className="link" />

/** A feature that isn't connected yet. Shown in place of the real control. */
export function ComingSoon({ what, children }: { what: string; children?: ReactNode }) {
  return <div className="soon" role="note"><b>{t('Coming soon!')}</b> {t(what)}{children}</div>
}
export const SoonTag = () => <span className="tag soon-tag">{t('Coming soon!')}</span>

export function StatusTag({ status, late }: { status: WorkStatus; late?: boolean }) {
  const kind = late ? 'bad' : status === 'Done' || status === 'Submitted' ? 'ok' : status === 'Paused' ? 'warn' : ''
  return <Tag kind={kind}>{late ? t('Late, {s}', { s: t(status).toLowerCase() }) : t(status)}</Tag>
}

// ----- toast ----------------------------------------------------------------
const ToastCtx = createContext<(s: string) => void>(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastHost({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState(''); const timer = useRef<number>()
  const show = (s: string) => { setMsg(s); clearTimeout(timer.current); timer.current = window.setTimeout(() => setMsg(''), 3600) }
  return <ToastCtx.Provider value={show}>{children}<div id="toast" role="status" aria-live="polite">{msg}</div></ToastCtx.Provider>
}

// ----- dialog ------------------------------------------------------------------
export function Dialog({ title, sub, onClose, children }: { title: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); const c = () => onClose(); d.addEventListener('close', c); return () => d.removeEventListener('close', c) }, [onClose])
  return <dialog ref={ref} aria-labelledby="dlg-title"><h2 id="dlg-title">{title}</h2>{sub && <p className="soft">{sub}</p>}<div style={{ marginTop: 14 }}>{children}</div></dialog>
}
export const DlgEnd = ({ onClose, submit, close = 'Cancel' }: { onClose: () => void; submit?: string; close?: string }) =>
  <div className="dlg-end"><Btn onClick={onClose}>{t(close)}</Btn>{submit && <button className="btn go">{t(submit)}</button>}</div>
/** useDialog(): [element to render, open(contentFn)] */
export function useDialog() {
  const [node, setNode] = useState<ReactNode>(null)
  const close = () => setNode(null)
  return [node, (render: (close: () => void) => ReactNode) => setNode(render(close)), close] as const
}

/** A form that hands its fields to onSubmit as an object and shows thrown errors inline */
export function Form({ onSubmit, children, className, style }: { onSubmit: (f: FormData, e: FormEvent<HTMLFormElement>) => void; children: ReactNode; className?: string; style?: React.CSSProperties }) {
  const [err, setErr] = useState('')
  return <form className={className} style={style} onSubmit={e => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    for (const el of Array.from(e.currentTarget.elements) as HTMLInputElement[]) if (el.required && 'value' in el && typeof el.value === 'string' && !el.value.trim()) { el.value = ''; el.reportValidity(); return }
    try { setErr(''); onSubmit(f, e) } catch (x) { setErr(errorText(x)) }
  }}>{children}{err && <p className="err" role="alert">{err}</p>}</form>
}
export const Field = ({ label, id, help, children }: { label: string; id: string; help?: string; children: ReactNode }) =>
  <div className="f"><label htmlFor={id}>{t(label)}</label>{children}{help && <p className="small soft" style={{ marginTop: 4 }}>{t(help)}</p>}</div>

/** Turn an error code into words. Students never learn why a pass is blocked beyond what's fair to say. */
export function errorText(x: unknown, staff = false): string {
  const code = x instanceof api.ApiError ? x.code : String((x as Error)?.message ?? x)
  const r = api.D_rules()
  const map: Record<string, [string, string]> = {
    hold: ['Passes are on hold for the whole school right now.', 'Passes are on hold school-wide.'],
    already_out: ['You already have a pass.', 'This student is already out on a pass.'],
    daily_limit: [t('You have used all {n} passes for today. Ask your teacher if it’s urgent.', { n: r.daily_limit }), t('Daily limit of {n} reached.', { n: r.daily_limit })],
    full: ['That place is full right now. Try again in a few minutes.', 'That place is at its limit.'],
    apart: ['That pass isn’t available right now. Talk to your teacher.', 'A student this person is kept apart from is out now.'],
    not_in_class: ['You can ask for a pass during class.', 'You can ask for a pass during class.'],
    no_class_now: ['This student has no class scheduled right now.', 'This student has no class scheduled right now.'],
    not_in_room: ['That email isn’t on this class’s list right now. Check the spelling or ask your teacher.', ''],
    own_homeroom: ['That’s already your Intervisory teacher.', ''],
    already_asked: ['You already have an Intervisory pass for that day.', ''],
    full_act: ['This activity is full or closed.', ''],
    comments_off: ['Your teacher has turned off class comments.', ''],
    not_allowed: ['You can’t do that.', 'You can’t do that.'],
  }
  const m = map[code]; return m ? t(m[staff ? 1 : 0] || m[0]) : t('Something went wrong. Try again.')
}

// ----- live clock ------------------------------------------------------------------
/** Re-render every second (timers, bell bar) */
export function useTick(ms = 1000) { const [, set] = useState(0); useEffect(() => { const i = setInterval(() => set(x => x + 1), ms); return () => clearInterval(i) }, [ms]) }
export function PassTimer({ p, tag }: { p: Pass; tag?: boolean }) {
  useTick()
  const s = api.passSecs(p), max = api.atMax(p)
  return tag ? <Tag kind={max ? 'warn' : 'ok'}><span className="num">{mmss(s)}</span></Tag> : <span className="num">{mmss(s)}</span>
}

// ----- the pass card: the one loud object ----------------------------------------------
export function PassCard({ p, onEnd }: { p: Pass; onEnd: () => void }) {
  useTick()
  if (p.status === 'pending') return <div className="pass wait">
    <div className="l"><p>{t('Waiting for {name}', { name: api.nameOf(p.teacher_id) })}</p><div className="dest">{t(p.destination)}</div>
      <p>{t('Asked at {time}. Stay in class until it’s approved.', { time: fmtWhen(p.requested_at, today()) })}</p><Btn onClick={onEnd}>{t('Cancel request')}</Btn></div>
    <div className="r"><div className="clock">0:00</div><p>{t('not started')}</p></div></div>
  const max = api.atMax(p)
  return <div className="pass"><div className="l"><p>{t('{student}, from {teacher}', { student: api.nameOf(p.student_id), teacher: api.nameOf(p.teacher_id) })}</p>
    <div className="dest">{t(p.destination)}</div><p>{t('Left at {time}.', { time: fmtWhen(p.started_at!, today()) })}</p><Btn onClick={onEnd}>{t('I’m back in class')}</Btn></div>
    <div className="r"><div className="clock num">{mmss(api.passSecs(p))}</div><p>{max ? t('clock stopped') : t('out of class')}</p></div></div>
}

// ----- bell bar ---------------------------------------------------------------------------
export const blockName = (b: string) => /^\d$/.test(b) ? t('Period {n}', { n: b }) : t(b)
export function BellBar() {
  useTick(15000)
  const m = nowMin(), blocks = api.blocksOn(today())
  return <div className="bells">{blocks.map((b, i) => {
    const s = toMin(b[1]), e = toMin(b[2]), now = m >= s && m < e
    return <div key={i} className={`bell ${now ? 'now' : m >= e ? 'past' : ''}`} style={now ? { ['--p' as string]: `${(m - s) / (e - s) * 100}%` } : undefined} aria-current={now ? 'time' : undefined}>
      <b><span className="full">{blockName(b[0])}</span><span className="sh">{b[0][0]}</span></b>
      <span>{now ? tn(e - m, '{n} minute left', '{n} minutes left') : `${fmtHHMM(b[1]).replace(/ .M/, '')}–${fmtHHMM(b[2]).replace(/ .M/, '')}`}</span></div>
  })}</div>
}
