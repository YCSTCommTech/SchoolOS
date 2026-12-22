import { useState } from 'react'
import type { Page } from '../App'
import * as api from '../data/api'
import { db, session, setSession } from '../data/store'
import { t } from '../lib/i18n'
import { addDays, today } from '../lib/time'
import { Btn, Cols, ComingSoon, Head, List, Section, Stack, Tag } from '../ui/ui'
import { Announcements, Chat, DaySchedule, GroupMessageCard, WorkRow, AnnouncementCard } from './shared'

// Families see schoolwork, whether their child checked in, activities, and messages.
// Never passes, check-in text, or counselor appointments.
const ME = () => api.me()!
const kids = () => api.childrenOf(ME().id)
function useKid() {
  const ks = kids(), [id, setId] = useState(ks[0]?.id)
  const k = ks.find(x => x.id === id) ?? ks[0]
  const pick = ks.length > 1 ? <div className="row" role="group" aria-label={t('Child')}>{ks.map(x => <Btn key={x.id} go={x === k} aria-pressed={x === k} onClick={() => setId(x.id)}>{x.name.split(' ')[0]}</Btn>)}</div> : null
  return [k, pick] as const
}
const NoKids = () => <Head title={t('No children linked')} sub={t('Call the school office to review your access.')} />

function Home() {
  const [k, pick] = useKid(); if (!k) return <NoKids />
  const due = api.workOf(k.id).filter(a => !['Submitted', 'Done'].includes(api.sub(a.id, k.id).status) && a.due <= addDays(today(), 1)), an = api.announcementsFor('parent')[0]
  return <><Head title={k.name} sub={t('Grade {g}, {program}', { g: k.grade!, program: k.program! })}>{pick}</Head>
    <Cols><Stack><Section title={t('Needs attention')} extra={<button className="link" onClick={() => (location.hash = 'work')}>{t('See all schoolwork')}</button>}>
      <List empty={t('Nothing is late or due tomorrow.')} items={due.map(a => <WorkRow key={a.id} aid={a.id} sid={k.id} />)} /></Section>
      {an && <Section title={t('From the school')}><AnnouncementCard a={an} /></Section>}</Stack>
      <Stack><p><Tag kind={api.checkinOf(k.id) ? 'ok' : ''}>{api.checkinOf(k.id) ? t('Checked in today') : t('No check-in yet today')}</Tag></p>
        <Section title={t('Today’s classes')}><DaySchedule sid={k.id} /></Section></Stack></Cols></>
}
function Work() {
  const [k, pick] = useKid(); if (!k) return <NoKids />
  return <><Head title={t('Schoolwork')} sub={t('Official grades stay in Schoology.')}>{pick}</Head><List empty={t('No schoolwork yet.')} items={api.workOf(k.id).map(a => <WorkRow key={a.id} aid={a.id} sid={k.id} />)} /></>
}
function After() {
  const [k, pick] = useKid(); if (!k) return <NoKids />
  const acts = db().activities.filter(a => api.membersOf(a.id).includes(k.id))
  return <><Head title={t('After school')}>{pick}</Head><List empty={t('No after-school activities yet.')} items={acts.map(a => <li key={a.id}><div className="grow"><b>{a.name}</b><div className="small soft">{a.days.map(d => t(d)).join(', ')}, {t('{teacher}, room {room}', { teacher: api.nameOf(a.teacher_id), room: a.room })}</div>
    {db().activity_messages.filter(m => m.activity_id === a.id).map(m => <div key={m.id} className="small user-text" style={{ marginTop: 4 }}>{m.body}</div>)}</div></li>)} /></>
}
function Messages() {
  const [k, pick] = useKid(), [tid, setTid] = useState(''); if (!k) return <NoKids />
  const ts = [...new Set(api.classesOf(k.id).map(c => c.teacher_id))], teacher = ts.includes(tid) ? tid : (db().threads.find(x => x.guardian_id === ME().id && x.student_id === k.id)?.teacher_id ?? ts[0])
  return <><Head title={t('Messages')}>{pick}</Head><div className="f" style={{ maxWidth: 340 }}><label htmlFor="pt">{t('Teacher')}</label><select id="pt" value={teacher} onChange={e => setTid(e.target.value)}>{ts.map(x => <option key={x} value={x}>{api.nameOf(x)}</option>)}</select></div>
    {teacher && <Chat thread={{ guardian_id: ME().id, teacher_id: teacher, student_id: k.id }} />}</>
}
void session; void setSession; void GroupMessageCard; void ComingSoon

export const PARENT: Page[] = [
  { key: 'today', label: 'Home', render: () => <Home /> },
  { key: 'work', label: 'Schoolwork', render: () => <Work /> },
  { key: 'acts', label: 'After school', render: () => <After /> },
  { key: 'msgs', label: 'Messages', render: () => <Messages />, badge: () => api.unreadFor(ME().id) },
  { key: 'news', label: 'Announcements', render: () => <Announcements role="parent" /> },
]
