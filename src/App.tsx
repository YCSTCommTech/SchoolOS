import { useEffect, useState, type ReactNode } from 'react'
import { LIVE, moveClock, resetPreview, session, setSession, useStore } from './data/store'
import * as api from './data/api'
import type { Role } from './data/types'
import { setLang, t, fmtClock, fmtDay } from './lib/i18n'
import { addDays, getClockOffset, nowDate, nowMin, today, toMin, IV_START } from './lib/time'
import { BellBar, Btn, ComingSoon, Head, ToastHost, useTick, useToast } from './ui/ui'
import { STUDENT } from './pages/student'
import { TEACHER } from './pages/teacher'
import { COUNSELOR } from './pages/counselor'
import { ADMIN } from './pages/admin'
import { IT } from './pages/it'
import { PARENT } from './pages/parent'
import { Kiosk } from './pages/kiosk'
import { MyData, Settings } from './pages/shared'

export interface Page { key: string; label: string; render: () => ReactNode; badge?: () => number }
const PAGES: Record<Exclude<Role, 'kiosk'>, Page[]> = { student: STUDENT, teacher: TEACHER, counselor: COUNSELOR, administrator: ADMIN, it: IT, parent: PARENT }
const ACCOUNT: Page[] = [{ key: 'settings', label: 'Settings', render: () => <Settings /> }, { key: 'mydata', label: 'Your data', render: () => <MyData /> }]
const ROLE_NAME: Record<Role, string> = { student: 'Student', teacher: 'Teacher', counselor: 'Counselor', administrator: 'Administrator', it: 'IT', parent: 'Parent or guardian', kiosk: 'Door kiosk' }

export default function App() {
  useStore()
  const m = api.me()
  setLang(m?.lang ?? 'en')
  return <ToastHost>{!LIVE && <PreviewBar />}{!m ? <SignIn /> : m.role === 'kiosk' ? <Kiosk /> : <Shell key={m.id} />}</ToastHost>
}

function Shell() {
  const m = api.me()!
  const pages = PAGES[m.role as Exclude<Role, 'kiosk'>]
  const [page, setPage] = useState(() => location.hash.slice(1) || 'today')
  useEffect(() => { const f = () => setPage(location.hash.slice(1) || 'today'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const go = (k: string) => { location.hash = k; setPage(k); scrollTo(0, 0) }
  const cur = [...pages, ...ACCOUNT].find(p => p.key === page) ?? pages[0]
  const sched = api.scheduleOn(today())
  if (!m.active) return <main className="solo"><Head title={t('This account is suspended')} sub={t('Contact the school IT office to get back in.')} /></main>
  return <>
    <div className="top"><div className="brand"><strong>SchoolOS</strong><span>York Tech, <Clock /></span><span>{t('{name} schedule', { name: t(sched) })}</span></div><BellBar /></div>
    <div className="shell">
      <nav aria-label={t('Main')}>
        {pages.map(p => { const n = p.badge?.() ?? 0; return <button key={p.key} onClick={() => go(p.key)} aria-current={p === cur ? 'page' : undefined}>{t(p.label)}{n > 0 && <span className="ct">{n}</span>}</button> })}
        <div className="who"><b>{m.name}</b>{t(ROLE_NAME[m.role])}
          <div className="acct">{ACCOUNT.map(p => <button key={p.key} onClick={() => go(p.key)} aria-current={p === cur ? 'page' : undefined}>{t(p.label)}</button>)}
            <button onClick={() => { setSession({ me: null }); location.hash = '' }}>{t('Sign out')}</button></div></div>
        <button className="langb" lang={m.lang === 'es' ? 'en' : 'es'} onClick={() => api.setMyLang(m.lang === 'es' ? 'en' : 'es')}>{m.lang === 'es' ? 'English' : 'Español'}</button>
      </nav>
      <main id="main">{api.D_rules().hold && m.role !== 'parent' && m.role !== 'it' && <div className="notice bad">{t('All passes are on hold. No one can start a new pass until an administrator ends the hold.')}</div>}{cur.render()}</main>
    </div></>
}
function Clock() { useTick(15000); return <span>{fmtDay(today(), { weekday: 'short' })} {fmtClock(nowMin())}</span> }

function SignIn() {
  const people = useStore().db.people.filter(p => p.active)
  const roles: Role[] = ['student', 'teacher', 'counselor', 'administrator', 'it', 'parent', 'kiosk']
  return <main className="signin"><div>
    <h1>SchoolOS</h1><p className="sub">York County School of Technology</p>
    <div className="card">
      <h2>{t('Sign in')}</h2>
      <ComingSoon what="Sign in with your school Microsoft account. IT needs to register SchoolOS with Microsoft first." />
      <ComingSoon what="Families will sign in with a link sent to their email." />
    </div>
    {!LIVE && <div className="card"><h2>{t('Preview with sample people')}</h2><p className="soft small">{t('Everyone here is invented. Changes stay in this browser.')}</p>
      {roles.map(r => <div key={r} className="pick"><h3>{t(ROLE_NAME[r])}</h3><div className="row">
        {people.filter(p => p.role === r).slice(0, r === 'student' ? 4 : 9).map(p => <Btn key={p.id} onClick={() => { setSession({ me: p.id }); location.hash = '' }}>{p.name}</Btn>)}</div></div>)}
    </div>}
  </div></main>
}

/** Preview-only tools: move the clock, reset the sample data, switch people */
function PreviewBar() {
  const toast = useToast(); useTick(15000)
  const jump = (day: string, hhmm: string) => { const now = nowDate(); const target = new Date(now); const diffDays = Math.round((Date.parse(day) - Date.parse(today())) / 864e5); target.setDate(target.getDate() + diffDays); target.setMinutes(target.getMinutes() + (toMin(hhmm) - nowMin())); moveClock(getClockOffset() + (target.getTime() - now.getTime())) }
  const nextWed = () => { let d = addDays(today(), 1); while (new Date(d + 'T12:00Z').getUTCDay() !== 3) d = addDays(d, 1); return d }
  const nextWeekday = () => { let d = today(); while ([0, 6].includes(new Date(d + 'T12:00Z').getUTCDay())) d = addDays(d, 1); return d }
  return <div className="demo noprint"><b>{t('Preview mode')}</b><span className="small">{t('Invented people. Not connected to Supabase yet.')}</span>
    <div className="tools">
      <button onClick={() => { moveClock(getClockOffset() + 5 * 60000); toast(fmtClock(nowMin())) }}>{t('Skip 5 minutes')}</button>
      <button onClick={() => { jump(nextWeekday(), '10:00'); toast(t('School day, 10:00 AM')) }}>{t('Go to class time')}</button>
      <button onClick={() => { jump(api.hasIntervisory(today()) && nowMin() < toMin(IV_START) ? today() : nextWed(), IV_START); toast(t('Wednesday, 2:20 PM')) }}>{t('Go to Intervisory')}</button>
      {getClockOffset() !== 0 && <button onClick={() => moveClock(0)}>{t('Real time')}</button>}
      {session().me && <button onClick={() => { setSession({ me: null }); location.hash = '' }}>{t('Switch person')}</button>}
      <button onClick={() => { if (confirm(t('Reset all sample data in this browser?'))) { resetPreview(); toast(t('Sample data reset')) } }}>{t('Reset')}</button>
    </div></div>
}
