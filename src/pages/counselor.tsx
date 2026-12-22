import type { Page } from '../App'
import * as api from '../data/api'
import { db } from '../data/store'
import type { Meeting } from '../data/types'
import { t, tn, fmtDay, fmtTime, fmtWhen } from '../lib/i18n'
import { dayOf, today } from '../lib/time'
import { Btn, Cols, DlgEnd, Dialog, Form, Head, Link, List, PassTimer, Section, Stack, StatusTag, Tag, useDialog, useToast, errorText } from '../ui/ui'
import { Announcements, StaffGroups } from './shared'

const ME = () => api.me()!
const mine = () => api.students().filter(p => p.counselor_id === ME().id)
const meetings = () => db().meetings.filter(m => m.counselor_id === ME().id)

function CallDown({ sid }: { sid: string }) {
  const toast = useToast(), out = api.livePasses().find(p => p.student_id === sid)
  if (out) return <Tag>{t('Out on a pass')}</Tag>
  return <Btn onClick={() => { try { api.writePass(sid, 'Counselor'); toast(t('Pass started. {name} can see it.', { name: api.nameOf(api.currentTeacher(sid)) })) } catch (e) { toast(errorText(e, true)) } }}>{t('Call down now')}</Btn>
}
function SetTime({ m, close }: { m: Meeting; close: () => void }) {
  const toast = useToast(), d = m.meets_at ? dayOf(m.meets_at) : today(), hm = m.meets_at ? new Date(m.meets_at).toLocaleTimeString('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit' }) : '13:00'
  return <Dialog title={t('Set a time')} sub={api.nameOf(m.student_id)} onClose={close}><Form onSubmit={f => {
    const [y, mo, da] = String(f.get('date')).split('-').map(Number), [h, mi] = String(f.get('t')).split(':').map(Number)
    const local = new Date(Date.UTC(y, mo - 1, da, h, mi)), off = new Date(local.toLocaleString('en-US', { timeZone: 'America/New_York' })).getTime() - new Date(local.toLocaleString('en-US', { timeZone: 'UTC' })).getTime()
    api.setMeeting(m.id, new Date(local.getTime() - off).toISOString()); close(); toast(t('Time saved'))
  }}><div className="row f"><div style={{ flex: 1 }}><label htmlFor="md">{t('Date')}</label><input type="date" id="md" name="date" min={today()} defaultValue={d} required /></div>
      <div style={{ flex: 1 }}><label htmlFor="mt">{t('Time')}</label><input type="time" id="mt" name="t" defaultValue={hm} required /></div></div><DlgEnd onClose={close} submit="Save time" /></Form></Dialog>
}
function MeetRow({ m }: { m: Meeting }) {
  const [dlg, open] = useDialog(), toast = useToast(), p = api.person(m.student_id)!
  return <li>{dlg}<div className="grow"><b>{p.name}</b><div className="small soft">{t('Grade {g}, {program}', { g: p.grade!, program: p.program! })}</div><div className="small">{t(m.reason)}</div></div>
    {m.meets_at && <span className="num">{fmtWhen(m.meets_at, today())}</span>}
    <div className="row"><Btn go={m.status === 'asked'} onClick={() => open(c => <SetTime m={m} close={c} />)}>{m.status === 'set' ? t('Change time') : t('Set a time')}</Btn><CallDown sid={m.student_id} />
      {m.status === 'set' && <Btn onClick={() => { api.finishMeeting(m.id); toast(t('Appointment marked done')) }}>{t('Mark done')}</Btn>}</div></li>
}

function Today() {
  const asked = meetings().filter(m => m.status === 'asked'), set = meetings().filter(m => m.status === 'set' && m.meets_at && dayOf(m.meets_at) === today()).sort((a, b) => a.meets_at!.localeCompare(b.meets_at!))
  const coming = api.livePasses().filter(p => p.destination === 'Counselor' && api.person(p.student_id)?.counselor_id === ME().id)
  return <><Head title={t(api.minutesNow() < 720 ? 'Good morning, {name}' : 'Good afternoon, {name}', { name: ME().name })} sub={tn(mine().length, '{n} student on your list', '{n} students on your list')} />
    <Cols><Stack><Section title={t('Today’s appointments')}><List empty={t('No appointments today.')} items={set.map(m => <MeetRow key={m.id} m={m} />)} /></Section>
      <Section title={t('Asked to meet')}><List empty={t('No one is waiting for an appointment.')} items={asked.map(m => <MeetRow key={m.id} m={m} />)} /></Section></Stack>
      <Section title={t('On a pass to you')}><List empty={t('No students are on a pass to you.')} items={coming.map(p => <li key={p.id}><div className="grow"><b>{api.nameOf(p.student_id)}</b><div className="small soft">{t('From {name}', { name: api.nameOf(p.teacher_id) })}</div></div>
        <PassTimer p={p} tag /><EndBtn id={p.id} /></li>)} /></Section></Cols></>
}
const EndBtn = ({ id }: { id: string }) => { const toast = useToast(); return <Btn onClick={() => { api.endPass(id); toast(t('Pass ended')) }}>{t('Send back')}</Btn> }

function Students() {
  const [dlg, open] = useDialog()
  return <>{dlg}<Head title={t('My students')} sub={t('Select a student to see their classes and work, or call them down with a pass.')} />
    <div className="tw"><table><thead><tr><th>{t('Student')}</th><th>{t('Grade')}</th><th>{t('Program')}</th><th>{t('Where')}</th><th>{t('Late work')}</th><th><span className="sr">{t('Action')}</span></th></tr></thead>
      <tbody>{mine().map(p => { const o = api.livePasses().find(x => x.student_id === p.id), late = api.workOf(p.id).filter(a => api.isLate(a.id, p.id)).length
        return <tr key={p.id}><th scope="row"><Link onClick={() => open(c => <Dialog title={p.name} sub={t('Grade {g}, {program}', { g: p.grade!, program: p.program! })} onClose={c}>
          <h3 style={{ marginBottom: 6 }}>{t('Classes')}</h3><List empty={t('No classes yet.')} items={api.classesOf(p.id).map(x => <li key={x.id}><div className="grow">{x.name}<div className="small soft">{t('{teacher}, room {room}', { teacher: api.nameOf(x.teacher_id), room: x.room })}</div></div></li>)} />
          <h3 style={{ margin: '16px 0 6px' }}>{t('Schoolwork')}</h3><List empty={t('No schoolwork yet.')} items={api.workOf(p.id).map(a => <li key={a.id}><div className="grow">{a.title}<div className="small soft">{t('due {day}', { day: fmtDay(a.due) })}</div></div><StatusTag status={api.sub(a.id, p.id).status} late={api.isLate(a.id, p.id)} /></li>)} />
          <DlgEnd onClose={c} close="Close" /></Dialog>)}>{p.name}</Link></th>
          <td>{p.grade}</td><td>{p.program}</td><td>{o ? <>{t(o.destination)} <PassTimer p={o} tag /></> : t('In class')}</td><td>{late ? <Tag kind="bad">{tn(late, '{n} late', '{n} late')}</Tag> : t('None')}</td><td><CallDown sid={p.id} /></td></tr>
      })}</tbody></table></div></>
}

function Appointments() {
  return <><Head title={t('Appointments')} sub={t('Only you and the student can see why they asked to meet.')} />
    <Stack><Section title={t('Asked to meet')}><List empty={t('No one is waiting for an appointment.')} items={meetings().filter(m => m.status === 'asked').map(m => <MeetRow key={m.id} m={m} />)} /></Section>
      <Section title={t('Scheduled')}><List empty={t('Nothing is scheduled.')} items={meetings().filter(m => m.status === 'set').sort((a, b) => (a.meets_at ?? '').localeCompare(b.meets_at ?? '')).map(m => <MeetRow key={m.id} m={m} />)} /></Section></Stack></>
}
void fmtTime

export const COUNSELOR: Page[] = [
  { key: 'today', label: 'Today', render: () => <Today /> },
  { key: 'students', label: 'My students', render: () => <Students /> },
  { key: 'meet', label: 'Appointments', render: () => <Appointments />, badge: () => meetings().filter(m => m.status === 'asked').length },
  { key: 'groups', label: 'Groups', render: () => <StaffGroups /> },
  { key: 'news', label: 'Announcements', render: () => <Announcements role="counselor" /> },
]
