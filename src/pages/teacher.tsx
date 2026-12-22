import { useState } from 'react'
import type { Page } from '../App'
import * as api from '../data/api'
import { db } from '../data/store'
import type { IvPass, Pass } from '../data/types'
import { t, tn, fmtDay, fmtTime, fmtWhen } from '../lib/i18n'
import { addDays, today, mmss } from '../lib/time'
import { Btn, Cols, ComingSoon, DlgEnd, Dialog, Field, Form, Head, Link, List, PassTimer, Section, Stack, StatusTag, Tag, useDialog, useToast, errorText } from '../ui/ui'
import { Activities, Announcements, Chat, StaffGroups, Stream, StudentSelect } from './shared'

const ME = () => api.me()!
const hello = () => t(api.minutesNow() < 720 ? 'Good morning, {name}' : 'Good afternoon, {name}', { name: ME().name })
const nowClass = () => { const b = api.currentBlock()?.[0]; return b === 'Intervisory' ? { name: t('Intervisory'), room: api.roomOf(ME().id) } : api.classesTaught(ME().id).find(c => c.periods.includes(b ?? '')) }

function ReqRow({ p }: { p: Pass }) {
  const toast = useToast(), why = api.blockReason(p.student_id, p.destination)
  return <li><div className="grow"><b>{api.nameOf(p.student_id)}</b><div>{t(p.destination)}</div>
    <div className="small soft">{p.via === 'kiosk' ? t('Asked at the kiosk at {time}', { time: fmtTime(p.requested_at) }) : t('Asked at {time}', { time: fmtTime(p.requested_at) })}{p.note && <>. “<span className="user-text">{p.note}</span>”</>}</div>
    {why && <div className="small warn-text">{errorText(new api.ApiError(why), true)}</div>}</div>
    <div className="row"><Btn onClick={() => { api.decidePass(p.id, false); toast(t('Pass denied')) }}>{t('Deny')}</Btn>
      <Btn go disabled={!!why} onClick={() => { try { api.decidePass(p.id, true); toast(t('Pass approved')) } catch (e) { toast(errorText(e, true)) } }}>{t('Approve')}</Btn></div></li>
}
function OutRow({ p }: { p: Pass }) {
  const toast = useToast()
  return <li><div className="grow"><b>{api.nameOf(p.student_id)}</b><div className="small soft">{t('{place}, left at {time}', { place: t(p.destination), time: fmtTime(p.started_at!) })}</div></div>
    <PassTimer p={p} tag /><Btn onClick={() => { api.endPass(p.id); toast(t('Pass ended')) }}>{t('Back')}</Btn></li>
}
function ReviewRow({ aid, sid }: { aid: string; sid: string }) {
  const [dlg, open] = useDialog(), a = db().assignments.find(x => x.id === aid)!
  return <li>{dlg}<div className="grow"><b>{api.nameOf(sid)}</b><div className="small soft">{a.title}</div></div><Btn onClick={() => open(c => <Review aid={aid} sid={sid} close={c} />)}>{t('Review')}</Btn></li>
}
function Review({ aid, sid, close }: { aid: string; sid: string; close: () => void }) {
  const toast = useToast(), a = db().assignments.find(x => x.id === aid)!, x = api.sub(aid, sid)
  return <Dialog title={api.nameOf(sid)} sub={a.title} onClose={close}>
    <div className="ann" style={{ marginBottom: 14 }}><h3>{t('Turned in')}{x.submitted_at && <span className="small soft"> {fmtWhen(x.submitted_at, today())}</span>}</h3><p className="user-text">{x.note || t('No note added.')}</p></div>
    <Form onSubmit={(f, e) => { const v = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value === 'Working' ? 'Working' : 'Done'; api.reviewWork(aid, sid, v, String(f.get('fb') || '')); close(); toast(v === 'Done' ? t('Marked done') : t('Returned for changes')) }}>
      <Field label="Feedback" id="fb"><textarea id="fb" name="fb" defaultValue={x.feedback} maxLength={600} /></Field>
      <div className="dlg-end"><Btn onClick={close}>{t('Cancel')}</Btn><button className="btn" value="Working">{t('Return for changes')}</button><button className="btn go" value="Done">{t('Mark done')}</button></div></Form></Dialog>
}
const toReview = () => db().assignments.filter(a => api.cls(a.class_id)?.teacher_id === ME().id).flatMap(a => db().submissions.filter(s => s.assignment_id === a.id && s.status === 'Submitted').map(s => ({ aid: a.id, sid: s.student_id })))
const pending = () => db().passes.filter(p => p.status === 'pending' && p.teacher_id === ME().id)
const ivRequests = () => db().iv_passes.filter(v => v.teacher_id === ME().id && v.day >= today())

function WritePass({ close }: { close: () => void }) {
  const toast = useToast()
  return <Dialog title={t('Write a pass')} onClose={close}><Form onSubmit={f => { api.writePass(String(f.get('sid')), String(f.get('to'))); close(); toast(t('Pass started')) }}>
    <Field label="Student" id="is"><StudentSelect id="is" name="sid" pool={api.studentsOf(ME().id)} /></Field>
    <Field label="Going to" id="it"><select id="it" name="to">{api.DESTINATIONS.map(d => <option key={d} value={d}>{t(d)}</option>)}</select></Field>
    <DlgEnd onClose={close} submit="Start pass" /></Form></Dialog>
}
function NewWork({ close }: { close: () => void }) {
  const toast = useToast()
  return <Dialog title={t('New assignment')} onClose={close}><Form onSubmit={f => { api.createAssignment(String(f.get('cid')), String(f.get('title')), String(f.get('desc')), String(f.get('due'))); close(); toast(t('Assigned to {cls}', { cls: api.cls(String(f.get('cid')))!.name })) }}>
    <Field label="Class" id="nc"><select id="nc" name="cid">{api.classesTaught(ME().id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
    <Field label="Title" id="nt"><input type="text" id="nt" name="title" required maxLength={90} /></Field>
    <Field label="Instructions" id="nd"><textarea id="nd" name="desc" required maxLength={2000} /></Field>
    <Field label="Due date" id="nu"><input type="date" id="nu" name="due" required min={today()} defaultValue={addDays(today(), 4)} /></Field>
    <ComingSoon what="Reuse assignments from other teachers in your program." />
    <DlgEnd onClose={close} submit="Assign" /></Form></Dialog>
}

function Today() {
  const m = ME(), [dlg, open] = useDialog(), c = nowClass(), q = pending(), r = toReview(), out = api.livePasses().filter(p => p.teacher_id === m.id)
  const ivNow = ivRequests().filter(v => v.status === 'pending' || (v.status === 'approved' && v.day === today()))
  const ros = c && 'id' in c ? api.rosterOf(c.id) : [], need = api.needsCheckIn(m.id)
  return <>{dlg}<Head title={hello()} sub={c ? t('{cls}, room {room}', { cls: c.name, room: c.room }) : t('No class right now')}>
    <Btn onClick={() => open(cl => <NewWork close={cl} />)}>{t('New assignment')}</Btn><Btn go onClick={() => open(cl => <WritePass close={cl} />)}>{t('Write a pass')}</Btn></Head>
    <Cols><Stack><Section title={t('Pass requests')}><List empty={t('No one is waiting for a pass.')} items={q.map(p => <ReqRow key={p.id} p={p} />)} /></Section>
      {ivNow.length > 0 && <Section title={t('Intervisory requests')}><List empty="" items={ivNow.map(v => <IvRow key={v.id} v={v} />)} /></Section>}
      <Section title={t('Ready to review')}><List empty={t('You’re caught up on reviews.')} items={r.map(x => <ReviewRow key={x.aid + x.sid} {...x} />)} /></Section>
      <Section title={t('May need a check-in')} extra={<span className="small soft">{t('Two or more late, or no check-in in 3 school days')}</span>}>
        <List empty={t('No one stands out right now.')} items={need.map(x => <li key={x.s.id}><div className="grow"><b>{x.s.name}</b><div className="small soft">{[x.late ? tn(x.late, '{n} late item', '{n} late items') : '', x.quiet ? (x.last ? t('Last check-in {day}', { day: fmtDay(x.last) }) : t('No check-ins yet')) : ''].filter(Boolean).join('. ')}</div></div></li>)} /></Section></Stack>
      <Stack><Section title={t('Out of your room')}><List empty={t('Everyone is in the room.')} items={out.map(p => <OutRow key={p.id} p={p} />)} /></Section>
        {ros.length > 0 && <Section title={t('Not checked in')}><List empty={t('Everyone has checked in.')} items={ros.filter(s => !api.checkinOf(s.id)).map(s => <li key={s.id}>{s.name}</li>)} /></Section>}</Stack></Cols></>
}

function Board() {
  const m = ME(), mine = api.classesTaught(m.id), [cid, setCid] = useState(mine[0]?.id ?? ''), [dlg, open] = useDialog(), c = mine.find(x => x.id === cid) ?? mine[0]
  if (!c) return <Head title={t('Class board')} sub={t('You don’t have any classes yet.')} />
  return <>{dlg}<Head title={t('Class board')} sub={t('Select a student to see their work, passes, and skills.')}>
    <select aria-label={t('Class')} value={c.id} onChange={e => setCid(e.target.value)} style={{ width: 'auto' }}>{mine.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Head>
    <div className="tw"><table><thead><tr><th>{t('Student')}</th><th>{t('Where')}</th><th>{t('Working on')}</th><th>{t('Next step')}</th><th>{t('Open work')}</th></tr></thead>
      <tbody>{api.rosterOf(c.id).map(s => { const k = api.checkinOf(s.id), p = api.livePasses().find(x => x.student_id === s.id), o = db().assignments.filter(a => a.class_id === c.id && !['Submitted', 'Done'].includes(api.sub(a.id, s.id).status)), late = o.filter(a => api.isLate(a.id, s.id)).length
        return <tr key={s.id}><th scope="row"><Link onClick={() => open(cl => <StudentCard sid={s.id} close={cl} />)}>{s.name}</Link></th><td>{p ? <>{t(p.destination)} <PassTimer p={p} tag /></> : t('In class')}</td>
          <td>{k ? <span className="user-text">{k.working_on}</span> : <span className="soft">{t('No check-in')}</span>}</td><td className="user-text">{k?.next_step}</td><td>{o.length}{late > 0 && <> <Tag kind="bad">{tn(late, '{n} late', '{n} late')}</Tag></>}</td></tr>
      })}</tbody></table></div></>
}
function StudentCard({ sid, close }: { sid: string; close: () => void }) {
  const toast = useToast(), s = api.person(sid)!, k = api.checkinOf(sid), mine = api.classesTaught(ME().id).map(c => c.id)
  const skills = db().skills.filter(x => x.program === ME().program && x.program === s.program), signed = db().skill_signoffs.filter(x => x.student_id === sid).map(x => x.skill_id)
  return <Dialog title={s.name} sub={`${t('ID {n}', { n: s.student_number ?? '' })}. ${t('Grade {g}, {n} passes counted today', { g: s.grade!, n: api.usedToday(sid) })}`} onClose={close}>
    <p style={{ marginBottom: 12 }}>{k ? <><b>{t('Working on:')}</b> <span className="user-text">{k.working_on}</span><br /><b>{t('Next step:')}</b> <span className="user-text">{k.next_step}</span></> : t('No check-in yet today.')}</p>
    <h3 style={{ marginBottom: 6 }}>{t('Work in your classes')}</h3><List empty={t('No schoolwork yet.')} items={db().assignments.filter(a => mine.includes(a.class_id)).map(a => <li key={a.id}><div className="grow">{a.title}</div><StatusTag status={api.sub(a.id, sid).status} late={api.isLate(a.id, sid)} /></li>)} />
    {skills.length > 0 && <><h3 style={{ margin: '18px 0 6px' }}>{t('Skills')}</h3><ul className="list">{skills.map(x => <li key={x.id}><label className="check"><input type="checkbox" checked={signed.includes(x.id)} onChange={e => { api.signOff(x.id, sid, e.target.checked); toast(e.target.checked ? t('Skill signed off') : t('Sign-off removed')) }} /> {x.name}</label></li>)}</ul></>}
    <DlgEnd onClose={close} close="Close" /></Dialog>
}

function StreamPage() {
  const mine = api.classesTaught(ME().id), [cid, setCid] = useState(mine[0]?.id ?? ''), c = mine.find(x => x.id === cid) ?? mine[0]
  if (!c) return <Head title={t('Stream')} sub={t('You don’t have any classes yet.')} />
  return <><Head title={t('Stream')} sub={t('{cls}, room {room}', { cls: c.name, room: c.room })}><select aria-label={t('Class')} value={c.id} onChange={e => setCid(e.target.value)} style={{ width: 'auto' }}>{mine.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Head>
    <div className="narrow"><Stream classId={c.id} /></div></>
}

function Assignments() {
  const [dlg, open] = useDialog(), all = db().assignments.filter(a => api.cls(a.class_id)?.teacher_id === ME().id).sort((a, b) => b.due.localeCompare(a.due))
  return <>{dlg}<Head title={t('Assignments')} sub={t('Schoology stays the official gradebook.')}><Btn go onClick={() => open(c => <NewWork close={c} />)}>{t('New assignment')}</Btn></Head>
    <Stack><Section title={t('Ready to review')}><List empty={t('You’re caught up on reviews.')} items={toReview().map(x => <ReviewRow key={x.aid + x.sid} {...x} />)} /></Section>
      <Section title={t('All assignments')}><List empty={t('No assignments yet.')} items={all.map(a => { const r = api.rosterOf(a.class_id), d = r.filter(s => ['Done', 'Submitted'].includes(api.sub(a.id, s.id).status)).length
        return <li key={a.id}><div className="grow"><Link onClick={() => open(c => <Dialog title={a.title} sub={t('due {day}', { day: fmtDay(a.due) })} onClose={c}><p className="user-text" style={{ marginBottom: 12 }}>{a.instructions}</p>
          <List empty={t('No students in this class.')} items={r.map(s => <li key={s.id}><div className="grow">{s.name}</div><StatusTag status={api.sub(a.id, s.id).status} late={api.isLate(a.id, s.id)} /></li>)} /><DlgEnd onClose={c} close="Close" /></Dialog>)}>{a.title}</Link>
          <div className="small soft">{t('{cls}, due {day}', { cls: api.cls(a.class_id)!.name, day: fmtDay(a.due) })}</div></div><span className="num">{t('{a} of {b} turned in', { a: d, b: r.length })}</span></li>
      })} /></Section></Stack></>
}

function IvRow({ v }: { v: IvPass }) {
  const toast = useToast(), conflict = v.status === 'pending' && api.ivApartConflict(v), from = api.person(v.student_id)?.iv_teacher_id, go = v.day === today() && api.minutesNow() >= 14 * 60 + 20
  return <li><div className="grow"><b>{api.nameOf(v.student_id)}</b><div className="small soft">{fmtDay(v.day)}, 2:20 PM{from ? `, ${t('from {name}', { name: api.nameOf(from) })}` : ''}</div><div className="small user-text">{v.reason}</div>
    {conflict && <div className="small warn-text">{t('A student this person is kept apart from is already coming.')}</div>}</div>
    {v.status === 'pending' ? <div className="row"><Btn onClick={() => { api.setIv(v.id, 'denied'); toast(t('Intervisory pass denied')) }}>{t('Deny')}</Btn><Btn go disabled={conflict} onClick={() => { api.setIv(v.id, 'approved'); toast(t('Intervisory pass approved')) }}>{t('Approve')}</Btn></div>
      : <><IvTag v={v} />{v.status === 'approved' && go && <Btn go onClick={() => { api.setIv(v.id, 'arrived'); toast(t('{name} arrived', { name: api.nameOf(v.student_id) })) }}>{t('Mark arrived')}</Btn>}</>}</li>
}
export const IvTag = ({ v }: { v: IvPass }) => <Tag kind={v.status === 'pending' || v.status === 'denied' ? 'warn' : 'ok'}>{v.status === 'pending' ? t('Waiting') : v.status === 'denied' ? t('Not approved') : v.status === 'arrived' ? t('Arrived') : v.day === today() && api.minutesNow() >= 860 ? t('On the way') : t('Approved')}</Tag>

function Passes() {
  const m = ME(), [dlg, open] = useDialog(), out = api.livePasses().filter(p => p.teacher_id === m.id)
  const done = db().passes.filter(p => p.teacher_id === m.id && p.status === 'done' && api.dayOfPublic(p.requested_at) === today())
  const iv = ivRequests().filter(v => v.status !== 'denied' && v.status !== 'canceled').sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1))
  const leaving = db().iv_passes.filter(v => ['approved', 'arrived'].includes(v.status) && v.day >= today() && api.person(v.student_id)?.iv_teacher_id === m.id)
  return <>{dlg}<Head title={t('Passes')} sub={t('Approve requests, or write a pass yourself.')}><Btn go onClick={() => open(c => <WritePass close={c} />)}>{t('Write a pass')}</Btn></Head>
    <Stack><Section title={t('Waiting for you')}><List empty={t('No one is waiting for a pass.')} items={pending().map(p => <ReqRow key={p.id} p={p} />)} /></Section>
      <Section title={t('Out now')}><List empty={t('Everyone is in the room.')} items={out.map(p => <OutRow key={p.id} p={p} />)} /></Section>
      <Section title={t('Intervisory visits to you')}><List empty={t('No one has asked to visit you on Wednesday.')} items={iv.map(v => <IvRow key={v.id} v={v} />)} /></Section>
      {leaving.length > 0 && <Section title={t('Leaving your room for Intervisory')}><List empty="" items={leaving.map(v => <li key={v.id}><div className="grow"><b>{api.nameOf(v.student_id)}</b><div className="small soft">{t('Going to {name}, room {room}, {day} at 2:20 PM', { name: api.nameOf(v.teacher_id), room: api.roomOf(v.teacher_id), day: fmtDay(v.day) })}</div></div><IvTag v={v} /></li>)} /></Section>}
      <Section title={t('Earlier today')}><List empty={t('No finished passes yet.')} items={done.map(p => <li key={p.id}><div className="grow"><b>{api.nameOf(p.student_id)}</b><div className="small soft">{t(p.destination)}, {fmtTime(p.started_at!)} – {fmtTime(p.ended_at!)}</div></div><Tag><span className="num">{mmss(api.passSecs(p))}</span></Tag></li>)} /></Section></Stack></>
}

function Messages() {
  const m = ME(), threads = db().threads.filter(x => x.teacher_id === m.id), [sel, setSel] = useState(threads[0]?.id), th = threads.find(x => x.id === sel) ?? threads[0]
  return <><Head title={t('Messages')} sub={t('Messages with families about students in your classes.')} />
    {th ? <Stack>{threads.length > 1 && <div className="row">{threads.map(x => <Btn key={x.id} go={x === th} onClick={() => setSel(x.id)}>{t('{a} about {b}', { a: api.nameOf(x.guardian_id), b: api.nameOf(x.student_id) })}</Btn>)}</div>}<Chat thread={th} /></Stack> : <p className="empty">{t('No messages yet.')}</p>}</>
}

function Settings() {
  const s = api.roomSettings(ME().id), toast = useToast(), save = (patch: object) => { api.setRoom(patch); toast(t('Setting saved')) }
  const toggle = (k: 'comments_on' | 'student_posts' | 'kiosk_on', label: string, help: string) => <li><label className="check grow"><input type="checkbox" checked={s[k]} onChange={e => save({ [k]: e.target.checked })} /> {t(label)}</label><div className="small soft help">{t(help)}</div></li>
  return <><Head title={t('Classroom settings')} sub={t('These apply only to your classes and your room.')} />
    <Cols><Section title={t('Approve passes automatically')}><div className="tw"><table><thead><tr><th>{t('Going to')}</th><th className="c">{t('Student’s device')}</th><th className="c">{t('Kiosk')}</th></tr></thead>
      <tbody>{api.DESTINATIONS.map(d => <tr key={d}><th scope="row">{t(d)}</th>{(['auto_device', 'auto_kiosk'] as const).map(k => <td key={k} className="c"><input type="checkbox" aria-label={`${t(d)}, ${t(k === 'auto_device' ? 'Student’s device' : 'Kiosk')}`} checked={s[k].includes(d)} onChange={e => save({ [k]: e.target.checked ? [...s[k], d] : s[k].filter(x => x !== d) })} /></td>)}</tr>)}</tbody></table></div>
      <p className="small soft" style={{ marginTop: 8 }}>{t('Checked passes start right away. School limits, keep-apart pairs, and pass holds still apply.')}</p></Section>
      <Stack><Section title={t('Class stream')}><ul className="list">{toggle('comments_on', 'Students can comment on posts', 'Everyone in the class sees these comments. You can delete any of them.')}{toggle('student_posts', 'Students can post to the stream', 'Off means only you can start a post.')}</ul></Section>
        <Section title={t('Door kiosk')}><ul className="list">{toggle('kiosk_on', 'Kiosk is on for my room', 'Students sign in with their email to ask for a pass or check back in.')}</ul>
          <ComingSoon what="Students will sign in at the kiosk with their ID card or a 4-digit PIN instead of only their email." /></Section></Stack></Cols></>
}

export const TEACHER: Page[] = [
  { key: 'today', label: 'Today', render: () => <Today /> },
  { key: 'board', label: 'Class board', render: () => <Board /> },
  { key: 'stream', label: 'Stream', render: () => <StreamPage /> },
  { key: 'work', label: 'Assignments', render: () => <Assignments />, badge: () => toReview().length },
  { key: 'passes', label: 'Passes', render: () => <Passes />, badge: () => pending().length + ivRequests().filter(v => v.status === 'pending').length },
  { key: 'groups', label: 'Groups', render: () => <StaffGroups /> },
  { key: 'acts', label: 'After school', render: () => <Activities /> },
  { key: 'msgs', label: 'Messages', render: () => <Messages />, badge: () => api.unreadFor(ME().id) },
  { key: 'news', label: 'Announcements', render: () => <Announcements role="teacher" /> },
  { key: 'room', label: 'Classroom settings', render: () => <Settings /> },
]
