import { useState } from 'react'
import type { Page } from '../App'
import * as api from '../data/api'
import { db } from '../data/store'
import { t, tn, fmtDay, fmtHHMM, fmtTime, fmtWhen } from '../lib/i18n'
import { SCHEDULES, today, weekday, mmss } from '../lib/time'
import { Btn, Cols, DlgEnd, Dialog, Form, Head, Link, List, PassTimer, Section, Stack, Tag, useDialog, useToast, blockName } from '../ui/ui'
import { Activities, AnnouncementCard, Announcements, StaffGroups, StudentSelect } from './shared'
import { IvTag } from './teacher'

const out = () => api.livePasses().sort((a, b) => a.started_at!.localeCompare(b.started_at!))

function Overview() {
  const toast = useToast(), [dlg, open] = useDialog(), r = db().pass_rules, l = out()
  return <>{dlg}<Head title={t('School overview')} sub={fmtDay(today(), { weekday: 'long', month: 'long', day: 'numeric' })}>
    <Btn bad={!r.hold} go={r.hold} onClick={() => r.hold ? (api.setRules({ hold: false }), toast(t('Pass hold ended'))) : open(c => <Dialog title={t('Hold all passes?')} onClose={c}>
      <p>{t('No one can start a new pass until you end the hold. Students who are already out keep their pass and stay on the Who’s out list.')}</p>
      <Form onSubmit={() => { api.setRules({ hold: true }); c(); toast(t('All passes are on hold')) }}><DlgEnd onClose={c} submit="Hold all passes" /></Form></Dialog>)}>{r.hold ? t('End the pass hold') : t('Hold all passes')}</Btn></Head>
    <div className="facts"><div><b>{l.length}</b> {t('out of class now')}</div><div><b>{db().passes.filter(p => p.started_at && api.dayOfPublic(p.started_at) === today()).length}</b> {t('passes today')}</div><div><b>{db().passes.filter(p => p.status === 'pending').length}</b> {t('waiting for approval')}</div></div>
    <Cols><Section title={t('Out the longest')} extra={<Link onClick={() => (location.hash = 'halls')}>{t('See everyone who’s out')}</Link>}><List empty={t('Every student is in class.')} items={l.slice(0, 5).map(p => <HallRow key={p.id} p={p} />)} /></Section>
      {api.announcementsFor('administrator')[0] && <Section title={t('Latest announcement')}><AnnouncementCard a={api.announcementsFor('administrator')[0]} /></Section>}</Cols></>
}
function HallRow({ p }: { p: ReturnType<typeof out>[number] }) {
  const toast = useToast()
  return <li><div className="grow"><b>{api.nameOf(p.student_id)}</b><div className="small soft">{t('{place}, from {name}', { place: t(p.destination), name: api.nameOf(p.teacher_id) })}</div></div><PassTimer p={p} tag /><Btn onClick={() => { api.endPass(p.id); toast(t('Pass ended')) }}>{t('End pass')}</Btn></li>
}

function Halls() {
  const toast = useToast(), l = out(), day = api.hasIntervisory(today()) ? today() : api.nextIntervisory()
  const iv = db().iv_passes.filter(v => v.day === day && ['approved', 'arrived'].includes(v.status))
  return <><Head title={t('Who’s out')} sub={t('{n} out of class at {time}. Print this list as a paper backup. Outside the restroom, offices, and counselors, the clock stops at 30:00, but students stay listed until they’re back.', { n: l.length, time: fmtTime(new Date().toISOString()) })}><Btn className="noprint" onClick={() => print()}>{t('Print list')}</Btn></Head>
    {l.length ? <div className="tw"><table><thead><tr><th>{t('Student')}</th><th>{t('Grade')}</th><th>{t('Going to')}</th><th>{t('From')}</th><th>{t('Left')}</th><th>{t('Time out')}</th><th className="noprint"><span className="sr">{t('Action')}</span></th></tr></thead>
      <tbody>{l.map(p => <tr key={p.id}><th scope="row">{api.nameOf(p.student_id)}</th><td>{api.person(p.student_id)?.grade}</td><td>{t(p.destination)}</td><td>{api.nameOf(p.teacher_id)}</td><td className="num">{fmtTime(p.started_at!)}</td><td><PassTimer p={p} tag /></td>
        <td className="noprint"><Btn onClick={() => { api.endPass(p.id); toast(t('Pass ended')) }}>{t('End pass')}</Btn></td></tr>)}</tbody></table></div> : <p className="empty">{t('No one is out on a regular pass.')}</p>}
    <div style={{ marginTop: 32 }}><Section title={t('Intervisory, {day} at 2:20 PM', { day: fmtDay(day) })}>{iv.length ? <div className="tw"><table><thead><tr><th>{t('Student')}</th><th>{t('Going to')}</th><th>{t('Room')}</th><th>{t('From')}</th><th>{t('Status')}</th></tr></thead>
      <tbody>{iv.map(v => <tr key={v.id}><th scope="row">{api.nameOf(v.student_id)}</th><td>{api.nameOf(v.teacher_id)}</td><td>{api.roomOf(v.teacher_id)}</td><td>{api.nameOf(api.person(v.student_id)?.iv_teacher_id)}</td><td><IvTag v={v} /></td></tr>)}</tbody></table></div> : <p className="empty">{t('No approved Intervisory passes yet.')}</p>}</Section></div></>
}

function History() {
  const [dest, setDest] = useState(''), all = api.visiblePasses().filter(p => p.started_at && (!dest || p.destination === dest)).sort((a, b) => b.requested_at.localeCompare(a.requested_at))
  const tot: Record<string, { n: number; s: number }> = {}; all.forEach(p => { const r = tot[p.student_id] ??= { n: 0, s: 0 }; r.n++; r.s += api.passSecs(p) })
  const via = (v: string) => t(v === 'device' ? 'Own device' : v === 'kiosk' ? 'Kiosk' : v === 'teacher' ? 'Teacher' : 'Counselor')
  const csv = () => { const q = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`, rows = [['Student', 'Going to', 'From', 'Made on', 'Made', 'Left', 'Ended', 'Time out'], ...all.map(p => [api.nameOf(p.student_id), p.destination, api.nameOf(p.teacher_id), p.via, p.requested_at, p.started_at, p.ended_at ?? 'Still out', mmss(api.passSecs(p))])]
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `schoolos-passes-${today()}.csv`; a.click() }
  return <><Head title={t('Pass history')} sub={t('When each pass was made and ended, and how long the student was out. Restroom records are deleted after {n} days.', { n: db().pass_rules.keep_restroom_days })}>
    <select aria-label={t('Destination')} value={dest} onChange={e => setDest(e.target.value)} style={{ width: 'auto' }}><option value="">{t('All places')}</option>{api.DESTINATIONS.map(d => <option key={d} value={d}>{t(d)}</option>)}</select><Btn onClick={csv}>{t('Download CSV')}</Btn></Head>
    <Stack><Section title={t('Passes')}>{all.length ? <div className="tw"><table><thead><tr><th>{t('Student')}</th><th>{t('Going to')}</th><th>{t('From')}</th><th>{t('Made on')}</th><th>{t('Made')}</th><th>{t('Left')}</th><th>{t('Ended')}</th><th>{t('Time out')}</th></tr></thead>
      <tbody>{all.map(p => <tr key={p.id}><th scope="row">{api.nameOf(p.student_id)}</th><td>{t(p.destination)}</td><td>{api.nameOf(p.teacher_id)}</td><td>{via(p.via)}</td><td className="num">{fmtWhen(p.requested_at, today())}</td><td className="num">{fmtTime(p.started_at!)}</td>
        <td className="num">{p.ended_at ? fmtTime(p.ended_at) : <Tag kind="warn">{t('Still out')}</Tag>}</td><td>{p.ended_at ? <span className="num">{mmss(api.passSecs(p))}{api.atMax(p) && <span className="small soft"> {t('maximum')}</span>}</span> : <PassTimer p={p} tag />}</td></tr>)}</tbody></table></div> : <p className="empty">{t('No passes match.')}</p>}</Section>
      <Section title={t('Totals by student')}><div className="tw"><table><thead><tr><th>{t('Student')}</th><th>{t('Program')}</th><th>{t('Passes')}</th><th>{t('Minutes out')}</th></tr></thead>
        <tbody>{Object.entries(tot).sort((a, b) => b[1].s - a[1].s).map(([s, r]) => <tr key={s}><th scope="row">{api.nameOf(s)}</th><td>{api.person(s)?.program}</td><td className="num">{r.n}</td><td className="num">{Math.round(r.s / 60)}</td></tr>)}</tbody></table></div></Section></Stack></>
}

function Rules() {
  const toast = useToast(), r = db().pass_rules
  return <><Head title={t('Pass rules')} sub={t('Changes apply to the whole school right away.')} />
    <Cols><Form className="list pad" onSubmit={f => { const caps = { ...r.caps }; api.DESTINATIONS.forEach(d => caps[d] = Number(f.get('cap:' + d))); api.setRules({ daily_limit: Number(f.get('daily')), caps, keep_restroom_days: Number(f.get('keep')) }); toast(t('Limits saved')) }}>
      <h2 style={{ marginBottom: 14 }}>{t('Limits')}</h2>
      <div className="f"><label htmlFor="rd">{t('Passes per student each day')}</label><input type="number" id="rd" name="daily" min={1} max={20} defaultValue={r.daily_limit} style={{ maxWidth: 120 }} /><p className="small soft" style={{ marginTop: 4 }}>{t('Nurse visits never count toward this.')}</p></div>
      <p className="lab">{t('Most students allowed at once')}</p>
      {api.DESTINATIONS.map(d => <div key={d} className="row spread"><label htmlFor={'c-' + d} className="plain">{t(d)}</label><input type="number" id={'c-' + d} name={'cap:' + d} min={0} max={50} defaultValue={r.caps[d]} style={{ width: 90 }} /></div>)}
      <div className="f" style={{ marginTop: 12 }}><label htmlFor="rk">{t('Delete restroom records after this many days')}</label><input type="number" id="rk" name="keep" min={1} max={365} defaultValue={r.keep_restroom_days} style={{ maxWidth: 120 }} /></div>
      <button className="btn go">{t('Save limits')}</button></Form>
      <Section title={t('Keep apart')}><p className="small soft" style={{ marginBottom: 10 }}>{t('These students can’t be out at the same time. Students are never told why a pass is unavailable.')}</p>
        <List empty={t('No students are being kept apart.')} items={db().keep_apart.map(k => <li key={k.a + k.b}><div className="grow">{t('{a} and {b}', { a: api.nameOf(k.a), b: api.nameOf(k.b) })}</div><Btn onClick={() => { api.removeApart(k.a, k.b); toast(t('Pair removed')) }}>{t('Remove')}</Btn></li>)} />
        <Form style={{ marginTop: 14 }} onSubmit={(f, e) => { const a = String(f.get('a')), b = String(f.get('b')); if (a === b) throw new Error(t('Choose two different students.')); api.addApart(a, b); e.currentTarget.reset(); toast(t('Pair added')) }}>
          <div className="f"><label htmlFor="k1">{t('First student')}</label><StudentSelect id="k1" name="a" /></div><div className="f"><label htmlFor="k2">{t('Second student')}</label><StudentSelect id="k2" name="b" /></div><button className="btn">{t('Add pair')}</button></Form></Section></Cols></>
}

function Bells() {
  const toast = useToast(), [day, setDay] = useState(today()), [name, setName] = useState(api.scheduleOn(today())), s = SCHEDULES[name]
  const ivLost = db().iv_passes.filter(v => v.day === day && ['pending', 'approved'].includes(v.status)).length
  const changed = db().bell_days.filter(b => b.day >= today()).sort((a, b) => a.day.localeCompare(b.day))
  return <><Head title={t('Bell schedule')} sub={t('Wednesdays use Spartan Intervisory and other days use Regular, unless you change a day here.')} />
    <Cols><Section title={t(name)}><div className="tw"><table><thead><tr><th>{t('Period')}</th><th>{t('Starts')}</th><th>{t('Ends')}</th></tr></thead><tbody>{s.blocks.map((b, i) => <>{<tr key={i}><th scope="row">{blockName(b[0])}</th><td className="num">{fmtHHMM(b[1])}</td><td className="num">{fmtHHMM(b[2])}</td></tr>}
      {b[0] === '3' && s.lunches && Object.entries(s.lunches).map(([k, v]) => <tr key={k}><td className="indent">{t('{x} Lunch', { x: k })}</td><td className="num">{fmtHHMM(v[0])}</td><td className="num">{fmtHHMM(v[1])}</td></tr>)}</>)}</tbody></table></div></Section>
      <Stack><Form className="post" onSubmit={() => { api.setScheduleDay(day, name); toast(t('Schedule saved')) }}><h2 style={{ marginBottom: 12 }}>{t('Change a day')}</h2>
        <div className="f"><label htmlFor="bd">{t('Date')}</label><input type="date" id="bd" min={today()} value={day} required onChange={e => { if (e.target.value) { setDay(e.target.value); setName(api.scheduleOn(e.target.value)) } }} /></div>
        <div className="f"><label htmlFor="bs">{t('Schedule')}</label><select id="bs" value={name} onChange={e => setName(e.target.value)}>{Object.keys(SCHEDULES).map(x => <option key={x} value={x}>{t(x)}</option>)}</select></div>
        {weekday(day) === 0 || weekday(day) === 6 ? <p className="notice">{t('That’s a weekend.')}</p> : null}
        {ivLost > 0 && !s.blocks.some(b => b[0] === 'Intervisory') && <div className="notice">{tn(ivLost, '{n} Intervisory pass won’t be used that day.', '{n} Intervisory passes won’t be used that day.')}</div>}
        <button className="btn go">{t('Use this schedule')}</button></Form>
        <Section title={t('Changed days')}><List empty={t('No days have been changed.')} items={changed.map(b => <li key={b.day}><div className="grow"><b>{fmtDay(b.day)}</b><div className="small soft">{t(b.schedule)}</div></div>
          <Btn onClick={() => { api.setScheduleDay(b.day, weekday(b.day) === 3 ? 'Spartan Intervisory' : 'Regular'); toast(t('Schedule changed back')) }}>{t('Remove')}</Btn></li>)} /></Section></Stack></Cols></>
}

export const ADMIN: Page[] = [
  { key: 'today', label: 'Overview', render: () => <Overview /> },
  { key: 'halls', label: 'Who’s out', render: () => <Halls />, badge: () => out().length },
  { key: 'history', label: 'Pass history', render: () => <History /> },
  { key: 'rules', label: 'Pass rules', render: () => <Rules /> },
  { key: 'bells', label: 'Bell schedule', render: () => <Bells /> },
  { key: 'groups', label: 'Groups', render: () => <StaffGroups /> },
  { key: 'acts', label: 'After school', render: () => <Activities /> },
  { key: 'news', label: 'Announcements', render: () => <Announcements role="administrator" canPost /> },
]
void useDialog; void Dialog
