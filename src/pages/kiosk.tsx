import { useEffect, useRef, useState } from 'react'
import * as api from '../data/api'
import { setSession } from '../data/store'
import { setLang, t, fmtClock } from '../lib/i18n'
import { mmss, nowMin } from '../lib/time'
import { Btn, ComingSoon, errorText, useTick } from '../ui/ui'

// The door kiosk. Signed in as its own account tied to one room.
// A student types or scans their student ID, or types their school email.
// It signs them out after 45 seconds.
export function Kiosk() {
  useTick()
  const k = api.me()!, c = api.kioskRoomClass(), [lang, setL] = useState<'en' | 'es'>('en')
  const [email, setEmail] = useState(''), [who, setWho] = useState<ReturnType<typeof api.kioskLookup> | null>(null)
  const [err, setErr] = useState(''), [done, setDone] = useState<[string, string] | null>(null), timer = useRef<number>()
  setLang(lang)
  const reset = () => { clearTimeout(timer.current); setWho(null); setEmail(''); setErr(''); setDone(null); setL('en') }
  const later = (ms: number) => { clearTimeout(timer.current); timer.current = window.setTimeout(reset, ms) }
  const finish = (a: string, b: string) => { setDone([a, b]); setWho(null); later(6000) }
  useEffect(() => () => clearTimeout(timer.current), [])
  const settings = c && api.roomSettings(c.teacher_id)
  let body
  if (done) body = <><h1>{done[0]}</h1><p className="sub">{done[1]}</p><Btn onClick={reset}>{t('Close')}</Btn></>
  else if (!c) body = <><h1>{t('No class in this room right now')}</h1><p className="sub">{t('The kiosk opens when the next class starts.')}</p></>
  else if (!settings!.kiosk_on) body = <><h1>{t('This kiosk is off')}</h1><p className="sub">{t('Ask your teacher for a pass.')}</p></>
  else if (!who) body = <><h1>{t('Sign in for a pass')}</h1><p className="sub">{t('Type or scan your student ID. You don’t need a password.')}</p>
    <form onSubmit={e => { e.preventDefault(); try { setWho(api.kioskLookup(email)); setErr(''); later(45000) } catch (x) { setErr(errorText(x)) } }}>
      <label htmlFor="ke">{t('Student ID or school email')}</label><input type="text" id="ke" value={email} onChange={e => setEmail(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} required maxLength={120} autoFocus />
      {err && <p className="err" role="alert">{err}</p>}<button className="btn" style={{ marginTop: 18 }}>{t('Sign in')}</button></form>
    <div style={{ marginTop: 28 }}><ComingSoon what="A 4-digit PIN, so no one can sign in as someone else." /></div></>
  else {
    const p = api.openPass(who.student.id), first = who.student.name.split(' ')[0]
    if (p?.status === 'active') body = <><h1>{t('Welcome back, {name}', { name: first })}</h1><p className="sub">{t(p.destination)}, <span className="num">{mmss(api.passSecs(p))}</span></p>
      <div className="row"><Btn onClick={() => { api.endPass(p.id); finish(t('Welcome back'), t('Your pass has ended.')) }}>{t('I’m back in class')}</Btn><Btn className="ghost" onClick={reset}>{t('Still out')}</Btn></div></>
    else if (p) body = <><h1>{t('Waiting for your teacher')}</h1><p className="sub">{t('{place}. Stay in class until it’s approved.', { place: t(p.destination) })}</p>
      <div className="row"><Btn onClick={reset}>{t('Close')}</Btn><Btn className="ghost" onClick={() => { api.endPass(p.id); finish(t('Request canceled'), t('You can ask again any time.')) }}>{t('Cancel request')}</Btn></div></>
    else body = <><h1>{t('Where are you going, {name}?', { name: first })}</h1><p className="sub">{t('Choose one.')}</p>
      <div className="places">{api.DESTINATIONS.map(d => <Btn key={d} onClick={() => { try { const x = api.kioskRequest(email, d); finish(x.status === 'active' ? t('You’re set') : t('Request sent'), x.status === 'active' ? t('{place}. Your pass has started. Sign in here when you’re back.', { place: t(d) }) : t('Stay in class until your teacher approves it.')) } catch (e) { setErr(errorText(e)) } }}>{t(d)}</Btn>)}</div>
      {err && <p className="err" role="alert">{err}</p>}<Btn className="ghost" onClick={reset}>{t('Sign out')}</Btn></>
  }
  return <main className="kiosk"><div><div className="ktop"><div><b>SchoolOS</b> <span>{t('Room {room}', { room: k.room! })}</span>{c && <div>{c.name === 'Intervisory' ? t('Intervisory') : c.name}, {api.nameOf(c.teacher_id)}</div>}</div>
    <div className="row"><span className="num">{fmtClock(nowMin())}</span><button className="btn ghost" onClick={() => setL(lang === 'es' ? 'en' : 'es')}>{lang === 'es' ? 'English' : 'Español'}</button>
      <button className="btn ghost staff" onClick={() => setSession({ me: null })} title={t('For staff: sign the kiosk out')}>{t('Staff sign-out')}</button></div></div>{body}</div></main>
}
