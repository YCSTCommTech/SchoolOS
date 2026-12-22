import { useEffect, useState } from 'react'
import * as api from '../data/api'
import { db } from '../data/store'
import type { Activity, Class, Id, Role, Thread } from '../data/types'
import { t, tn, fmtDay, fmtHHMM, fmtLong, fmtTime, fmtWhen, getLang } from '../lib/i18n'
import { SCHEDULES, today, nowMin, toMin, weekday, mmss } from '../lib/time'
import { Btn, Cols, ComingSoon, DlgEnd, Dialog, Field, Form, Head, Link, List, Section, Stack, StatusTag, Tag, useDialog, useToast, blockName, errorText } from '../ui/ui'

// ----- schedule for one student's day -------------------------------------
export function DaySchedule({ sid }: { sid: Id }) {
  const name = api.scheduleOn(today()), sched = SCHEDULES[name], m = nowMin()
  const rows = sched.blocks.map((b, i) => {
    const regular = /^\d$/.test(b[0]) || b[0] === 'Intervisory', c = regular ? api.classAt(sid, b[0]) : undefined
    if (b[0] === 'Office hours' || (regular && !c)) return null
    const now = m >= toMin(b[1]) && m < toMin(b[2])
    const lunch = b[0] === '3' && sched.lunches ? sched.lunches[(c as Class)?.lunch ?? 'D'] : undefined
    return <li key={i} className={now ? 'now' : ''}><span className="num soft time">{fmtHHMM(b[1])}</span>
      <div className="grow"><b>{c ? (c.name === 'Intervisory' ? t('Intervisory') : c.name) : blockName(b[0])}</b>
        {c && <div className="small soft">{t('{teacher}, room {room}', { teacher: api.nameOf(c.teacher_id), room: c.room })}</div>}
        {lunch && <div className="small">{t('{x} Lunch, {a} to {b}', { x: (c as Class).lunch ?? 'D', a: fmtHHMM(lunch[0]), b: fmtHHMM(lunch[1]) })}</div>}</div>
      {now && <Tag kind="ok">{t('Now')}</Tag>}</li>
  }).filter(Boolean)
  return <><p className="small soft" style={{ marginBottom: 8 }}>{t('{name} schedule', { name: t(name) })}</p>
    {api.isSchoolDayPublic() ? <ol className="list">{rows}</ol> : <p className="empty">{t('No school today.')}</p>}</>
}

// ----- announcements --------------------------------------------------------
export function AnnouncementCard({ a }: { a: ReturnType<typeof api.announcementsFor>[number] }) {
  const es = getLang() === 'es' && a.title_es
  return <article className={`ann ${a.urgent ? 'urgent' : ''}`}><h3>{a.urgent && <><Tag kind="bad">{t('Urgent')}</Tag> </>}{es ? a.title_es : a.title}</h3>
    <p>{es ? a.body_es : a.body}</p><p className="small soft">{api.nameOf(a.author_id)}, {fmtWhen(a.created_at, today())}</p></article>
}
export function Announcements({ role, canPost }: { role: Role; canPost?: boolean }) {
  const [dlg, open] = useDialog(), toast = useToast(), list = api.announcementsFor(role)
  const extra = role === 'parent' ? api.childrenOf(api.me()!.id).flatMap(k => api.groupMessagesFor(k.id, true)) : []
  return <>{dlg}<Head title={t('Announcements')} sub={canPost ? t('Choose who sees each one.') : undefined}>{canPost && <Btn go onClick={() => open(c => <NewAnnouncement close={c} done={() => toast(t('Announcement posted'))} />)}>{t('New announcement')}</Btn>}</Head>
    {list.length ? list.map(a => <AnnouncementCard key={a.id} a={a} />) : <p className="empty">{t('No announcements yet.')}</p>}
    {extra.length > 0 && <div style={{ marginTop: 28 }}><Section title={t('Group messages')}>{[...new Map(extra.map(m => [m.id, m])).values()].map(m => <GroupMessageCard key={m.id} m={m} />)}</Section></div>}</>
}
function NewAnnouncement({ close, done }: { close: () => void; done: () => void }) {
  const aud: [Role, string][] = [['student', 'Students'], ['teacher', 'Teachers'], ['counselor', 'Counselors'], ['parent', 'Parents'], ['it', 'IT']]
  return <Dialog title={t('New announcement')} onClose={close}><Form onSubmit={f => {
    const audiences = f.getAll('aud') as Role[]; if (!audiences.length) throw new Error(t('Choose at least one group.'))
    api.postAnnouncement({ title: String(f.get('title')), body: String(f.get('body')), title_es: String(f.get('title_es') || '') || undefined, body_es: String(f.get('body_es') || '') || undefined, audiences, urgent: !!f.get('urgent') }); close(); done()
  }}>
    <Field label="Title" id="at"><input type="text" id="at" name="title" required maxLength={90} /></Field>
    <Field label="Message" id="ab"><textarea id="ab" name="body" required maxLength={800} /></Field>
    <details className="f"><summary>{t('Add a Spanish version (optional)')}</summary>
      <Field label="Title in Spanish" id="ats"><input type="text" id="ats" name="title_es" maxLength={90} lang="es" /></Field>
      <Field label="Message in Spanish" id="abs"><textarea id="abs" name="body_es" maxLength={800} lang="es" /></Field></details>
    <fieldset><legend className="lab">{t('Who sees it')}</legend>{aud.map(([r, l]) => <label key={r} className="check"><input type="checkbox" name="aud" value={r} defaultChecked={r !== 'it'} /> {t(l)}</label>)}</fieldset>
    <label className="check"><input type="checkbox" name="urgent" /> {t('Mark as urgent')}</label>
    <DlgEnd onClose={close} submit="Post announcement" /></Form></Dialog>
}

// ----- class stream -----------------------------------------------------------
export function Stream({ classId }: { classId: Id }) {
  const toast = useToast(), m = api.me()!, c = api.cls(classId)!, set = api.roomSettings(c.teacher_id), teacher = c.teacher_id === m.id
  const posts = db().posts.filter(p => p.class_id === classId).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const canDelete = (author: Id) => teacher || author === m.id
  const [dlg, open] = useDialog()
  return <>{dlg}
    {(teacher || set.student_posts) && <Form className="post" style={{ marginBottom: 14 }} onSubmit={(f, e) => { api.addPost(classId, String(f.get('x'))); e.currentTarget.reset(); toast(t('Posted')) }}>
      <label htmlFor={'px' + classId}>{t('Share with your class')}</label><textarea id={'px' + classId} name="x" required maxLength={1500} />
      <button className="btn go" style={{ marginTop: 8 }}>{t('Post')}</button></Form>}
    {posts.length ? posts.map(p => { const a = p.assignment_id && db().assignments.find(x => x.id === p.assignment_id)
      return <article key={p.id} className="post"><div className="by"><div><b>{api.nameOf(p.author_id)}</b> <span className="small soft">{fmtWhen(p.created_at, today())}</span></div>
        {canDelete(p.author_id) && <button className="mini" onClick={() => { api.deletePost(p.id); toast(t('Post deleted')) }}>{t('Delete')}</button>}</div>
        {a ? <p>{t('New assignment:')} <Link onClick={() => open(cl => <WorkDialog aid={a.id} close={cl} />)}>{a.title}</Link></p> : <p className="user-text">{p.body}</p>}
        <div className="cm">{db().comments.filter(x => x.post_id === p.id).map(x => <div key={x.id}><p><b>{api.nameOf(x.author_id)}</b> <span className="small soft">{fmtWhen(x.created_at, today())}</span><br /><span className="user-text">{x.body}</span></p>
          {canDelete(x.author_id) && <button className="mini" onClick={() => { api.deleteComment(x.id); toast(t('Comment deleted')) }}>{t('Delete')}</button>}</div>)}
          {teacher || set.comments_on ? <Form className="row" onSubmit={(f, e) => { api.addComment(p.id, String(f.get('x'))); e.currentTarget.reset(); toast(t('Comment added')) }}>
            <input type="text" name="x" aria-label={t('Class comment')} placeholder={t('Add a class comment')} required maxLength={500} style={{ flex: 1, width: 'auto', minWidth: 150 }} /><button className="btn">{t('Comment')}</button></Form>
            : <p className="small soft">{t('Your teacher has turned off class comments.')}</p>}</div></article>
    }) : <p className="empty">{t('Nothing posted yet.')}</p>}</>
}

// ----- schoolwork dialog (students turn in, everyone else reads) -------------------------
export function WorkDialog({ aid, close }: { aid: Id; close: () => void }) {
  const toast = useToast(), m = api.me()!, a = db().assignments.find(x => x.id === aid)!, mine = m.role === 'student'
  const x = api.sub(aid, m.id), draftKey = `schoolos-draft-${aid}-${m.id}`
  const [note, setNote] = useState(() => localStorage.getItem(draftKey) ?? x.note ?? '')
  useEffect(() => { if (mine) localStorage.setItem(draftKey, note) }, [note, draftKey, mine])
  return <Dialog title={a.title} sub={`${api.cls(a.class_id)?.name}, ${t('due {day}', { day: fmtDay(a.due) })}`} onClose={close}>
    <p className="user-text" style={{ marginBottom: 14 }}>{a.instructions}</p>
    {mine && x.feedback && <div className="ann" style={{ marginBottom: 16 }}><h3>{t('Teacher feedback')}</h3><p className="user-text">{x.feedback}</p></div>}
    {mine && x.submitted_at && <p className="receipt">{t('Turned in {when}. Keep this as your receipt.', { when: fmtWhen(x.submitted_at, today()) })}</p>}
    {!mine || x.status === 'Done' ? <DlgEnd onClose={close} close="Close" /> :
      <Form onSubmit={f => { api.saveWork(aid, f.get('s') as never, note); localStorage.removeItem(draftKey); close(); toast(f.get('s') === 'Submitted' ? t('Turned in') : t('Saved')) }}>
        <Field label="Status" id="ws"><select id="ws" name="s" defaultValue={x.status}>{(['Not started', 'Working', 'Paused', 'Submitted'] as const).map(s => <option key={s} value={s}>{t(s)}</option>)}</select></Field>
        <Field label="Link or note for your teacher" id="wt" help="Your note saves on this device as you type."><textarea id="wt" value={note} onChange={e => setNote(e.target.value)} maxLength={600} /></Field>
        <ComingSoon what="Attach files directly. For now, paste a link to your file." />
        <p className="small soft" style={{ marginTop: 10 }}>{t('Choose Submitted to turn it in. Your teacher marks it Done.')}</p>
        <DlgEnd onClose={close} submit="Save" /></Form>}
  </Dialog>
}
export const WorkRow = ({ aid, sid, onOpen }: { aid: Id; sid: Id; onOpen?: () => void }) => {
  const a = db().assignments.find(x => x.id === aid)!
  return <li><div className="grow">{onOpen ? <Link onClick={onOpen}>{a.title}</Link> : <b>{a.title}</b>}<div className="small soft">{t('{cls}, due {day}', { cls: api.cls(a.class_id)?.name ?? '', day: fmtDay(a.due) })}</div>
    {!onOpen && api.sub(aid, sid).feedback && <div className="small" style={{ marginTop: 4 }}>{t('Teacher feedback')}: <span className="user-text">{api.sub(aid, sid).feedback}</span></div>}</div>
    <StatusTag status={api.sub(aid, sid).status} late={api.isLate(aid, sid)} /></li>
}

// ----- messages between families and teachers ------------------------------------------------
export function Chat({ thread }: { thread: Omit<Thread, 'id'> & { id?: Id } }) {
  const m = api.me()!, toast = useToast()
  const t0 = db().threads.find(x => x.guardian_id === thread.guardian_id && x.teacher_id === thread.teacher_id && x.student_id === thread.student_id)
  const msgs = t0 ? db().messages.filter(x => x.thread_id === t0.id) : []
  useEffect(() => { if (t0) api.markRead(t0.id) }, [t0, msgs.length])
  const other = m.id === thread.teacher_id ? thread.guardian_id : thread.teacher_id
  return <Section title={t('Conversation with {a} about {b}', { a: api.nameOf(other), b: api.nameOf(thread.student_id) })}>
    <div className="chat">{msgs.length ? msgs.map(x => <div key={x.id} className={`msg ${x.author_id === m.id ? 'me' : ''}`}><span className="user-text">{x.body}</span><div className="small soft">{fmtWhen(x.created_at, today())}</div></div>)
      : <p className="soft">{t('No messages yet. Write the first one below.')}</p>}</div>
    <Form style={{ marginTop: 12 }} onSubmit={(f, e) => { api.sendMessage(thread, String(f.get('x'))); e.currentTarget.reset(); toast(t('Message sent')) }}>
      <label htmlFor="mx">{t('Write a message')}</label><textarea id="mx" name="x" required maxLength={1000} /><button className="btn go" style={{ marginTop: 8 }}>{t('Send message')}</button></Form>
  </Section>
}

// ----- groups ---------------------------------------------------------------------------------
export const groupName = (g: api.GroupView) => g.kind === 'counselor' ? t('{name}’s students', { name: api.nameOf(g.name) }) : g.kind === 'year' ? t('Class of {y}', { y: g.name.slice(-4) }) : g.name
export const GroupMessageCard = ({ m }: { m: ReturnType<typeof api.groupMessagesFor>[number] }) =>
  <article className="ann"><h3>{m.group_name.startsWith('Class of') ? t('Class of {y}', { y: m.group_name.slice(-4) }) : m.group_name}</h3><p className="user-text">{m.body}</p><p className="small soft">{api.nameOf(m.author_id)}, {fmtWhen(m.created_at, today())}</p></article>
export function StaffGroups() {
  const toast = useToast(), [dlg, open] = useDialog(), [key, setKey] = useState(''), m = api.me()!
  const gs = api.groups(), g = gs.find(x => x.key === key)
  const kinds: [api.GroupView['kind'], string][] = [['year', 'Graduating class'], ['counselor', 'Counselor'], ['program', 'Program'], ['custom', 'Made by staff']]
  if (!g) return <>{dlg}<Head title={t('Groups')} sub={t('Reach everyone in a group at once. Class, counselor, and program groups stay up to date from school records.')}>
    <Btn go onClick={() => open(c => <NewGroup close={c} done={id => { setKey(id); toast(t('Group created')) }} />)}>{t('New group')}</Btn></Head>
    <Stack>{kinds.map(([k, label]) => <Section key={k} title={t(label)}><List empty={t('No groups yet.')} items={gs.filter(x => x.kind === k).map(x =>
      <li key={x.key}><div className="grow"><Link onClick={() => setKey(x.key)}>{groupName(x)}</Link></div><span className="num">{tn(x.members.length, '{n} student', '{n} students')}</span></li>)} /></Section>)}</Stack></>
  const sent = db().group_messages.filter(x => x.group_key === g.key)
  return <>{dlg}<Head title={groupName(g)} sub={tn(g.members.length, '{n} student', '{n} students')}><Btn onClick={() => setKey('')}>{t('All groups')}</Btn>
    {g.kind === 'custom' && (g.ownerId === m.id || m.role === 'administrator') && <Btn bad onClick={() => { api.deleteGroup(g.key); setKey(''); toast(t('Group deleted')) }}>{t('Delete group')}</Btn>}</Head>
    <Cols><Stack><Form className="post" onSubmit={(f, e) => { api.messageGroup(g, String(f.get('x')), !!f.get('fam')); e.currentTarget.reset(); toast(tn(g.members.length, 'Sent to {n} student', 'Sent to {n} students')) }}>
      <label htmlFor="gx">{t('Message everyone in this group')}</label><textarea id="gx" name="x" required maxLength={1000} />
      <label className="check" style={{ margin: '8px 0' }}><input type="checkbox" name="fam" /> {t('Also send to their parents')}</label>
      <button className="btn go">{t('Send to group')}</button></Form>
      <ComingSoon what="Group messages will also go out by email and phone notification." />
      <Section title={t('Sent messages')}>{sent.length ? sent.map(x => <GroupMessageCard key={x.id} m={x} />) : <p className="empty">{t('No messages to this group yet.')}</p>}</Section></Stack>
      <Section title={t('Students')}><List empty={t('No students in this group.')} items={g.members.map(p => <li key={p.id}><div className="grow">{p.name}<div className="small soft">{t('Grade {g}, {program}', { g: p.grade!, program: p.program! })}</div></div></li>)} /></Section></Cols></>
}
function NewGroup({ close, done }: { close: () => void; done: (id: Id) => void }) {
  return <Dialog title={t('New group')} onClose={close}><Form onSubmit={f => { const ids = f.getAll('m') as Id[]; if (!ids.length) throw new Error(t('Choose at least one student.')); const id = api.createGroup(String(f.get('name')), ids); close(); done(id) }}>
    <Field label="Group name" id="gn" help="Students in the group can see its name."><input type="text" id="gn" name="name" required maxLength={60} /></Field>
    <fieldset><legend className="lab">{t('Students')}</legend><div className="pickbox">{api.students().map(p => <label key={p.id} className="check"><input type="checkbox" name="m" value={p.id} /> {p.name}</label>)}</div></fieldset>
    <DlgEnd onClose={close} submit="Create group" /></Form></Dialog>
}

// ----- after school -------------------------------------------------------------------------------
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
const when = (a: Activity) => `${a.days.map(d => t(d)).join(', ')}, ${fmtHHMM(a.starts)} – ${fmtHHMM(a.ends)}`
const todayName = () => ['Sunday', ...DAYS, 'Saturday'][weekday(today())]
export function Activities() {
  const m = api.me()!, toast = useToast(), [dlg, open] = useDialog(), [sel, setSel] = useState('')
  const acts = db().activities, a = acts.find(x => x.id === sel)
  const row = (x: Activity, right: React.ReactNode, msgs = false) => <li key={x.id}><div className="grow"><b>{x.name}</b><div className="small soft">{when(x)}</div>
    <div className="small soft">{t('{teacher}, room {room}', { teacher: api.nameOf(x.teacher_id), room: x.room })}</div><div className="user-text" style={{ marginTop: 4 }}>{x.description}</div>
    {msgs && db().activity_messages.filter(y => y.activity_id === x.id).map(y => <div key={y.id} className="small" style={{ marginTop: 6 }}><b>{fmtWhen(y.created_at, today())}:</b> <span className="user-text">{y.body}</span></div>)}</div>{right}</li>
  const seats = (x: Activity) => { const n = api.membersOf(x.id).length; return n >= x.capacity ? <Tag kind="warn">{t('Full')}</Tag> : !x.open ? <Tag>{t('Sign-ups closed')}</Tag> : <Tag>{tn(x.capacity - n, '{n} spot left', '{n} spots left')}</Tag> }
  if (m.role === 'student') {
    const mineA = acts.filter(x => api.membersOf(x.id).includes(m.id)), rest = acts.filter(x => !mineA.includes(x))
    return <><Head title={t('After school')} sub={t('Join an activity here. The teacher in charge and your family can see what you join.')} />
      <Stack><Section title={t('Joined')}><List empty={t('You haven’t joined anything yet.')} items={mineA.map(x => row(x, <Btn onClick={() => { api.leaveActivity(x.id); toast(t('Left {name}', { name: x.name })) }}>{t('Leave')}</Btn>, true))} /></Section>
        <Section title={t('Open to you')}><List empty={t('No other activities right now.')} items={rest.map(x => row(x, <>{seats(x)}<Btn go disabled={!x.open || api.membersOf(x.id).length >= x.capacity} onClick={() => { try { api.joinActivity(x.id); toast(t('Joined {name}', { name: x.name })) } catch (e) { toast(errorText(e)) } }}>{t('Join')}</Btn></>))} /></Section></Stack></>
  }
  if (m.role === 'parent') return null
  if (a) return <ActivityDetail a={a} back={() => setSel('')} />
  const row2 = (x: Activity) => row(x, <><span className="num">{t('{a} of {b}', { a: api.membersOf(x.id).length, b: x.capacity })}</span><Btn onClick={() => setSel(x.id)}>{x.teacher_id === m.id ? t('Manage') : t('View')}</Btn></>)
  if (m.role === 'teacher') return <>{dlg}<Head title={t('After school')} sub={t('Run your activities: sign-ups, attendance, and messages.')}><Btn go onClick={() => open(c => <NewActivity close={c} done={() => toast(t('Activity created'))} />)}>{t('New activity')}</Btn></Head>
    <Stack><Section title={t('Yours')}><List empty={t('You don’t run any activities yet.')} items={acts.filter(x => x.teacher_id === m.id).map(row2)} /></Section>
      <Section title={t('Other activities')}><List empty={t('No other activities right now.')} items={acts.filter(x => x.teacher_id !== m.id).map(row2)} /></Section></Stack></>
  return <><Head title={t('After school')} sub={t('Every activity, who runs it, and who’s staying.')} />
    <Stack><Section title={t('Today')}><List empty={t('Nothing is scheduled today.')} items={acts.filter(x => x.days.includes(todayName())).map(row2)} /></Section>
      <Section title={t('All activities')}><List empty={t('No activities yet.')} items={acts.map(row2)} /></Section></Stack></>
}
function ActivityDetail({ a, back }: { a: Activity; back: () => void }) {
  const m = api.me()!, own = a.teacher_id === m.id && m.role === 'teacher', toast = useToast(), [dlg, open] = useDialog()
  const here = db().activity_attendance.filter(x => x.activity_id === a.id && x.day === today()).map(x => x.student_id), isToday = a.days.includes(todayName()), mem = api.membersOf(a.id)
  return <>{dlg}<Head title={a.name} sub={when(a)}><Btn onClick={back}>{t('All activities')}</Btn>
    {own && <><Btn onClick={() => { api.updateActivity(a.id, { open: !a.open }); toast(a.open ? t('Sign-ups are closed') : t('Sign-ups are open')) }}>{a.open ? t('Close sign-ups') : t('Open sign-ups')}</Btn>
      <Btn bad onClick={() => open(c => <Dialog title={t('Delete this activity?')} sub={a.name} onClose={c}><p>{t('Its sign-ups, attendance, and messages are deleted too.')}</p>
        <Form onSubmit={() => { api.deleteActivity(a.id); c(); back(); toast(t('Activity deleted')) }}><DlgEnd onClose={c} submit="Delete activity" /></Form></Dialog>)}>{t('Delete activity')}</Btn></>}</Head>
    <Cols><Stack><Section title={t('Students')} extra={<span className="soft">{t('{a} of {b}', { a: mem.length, b: a.capacity })}</span>}>
      <List empty={t('No one has joined yet.')} items={mem.map(s => { const p = api.person(s)!; return <li key={s}><div className="grow"><b>{p.name}</b><div className="small soft">{t('Grade {g}, {program}', { g: p.grade!, program: p.program! })}</div></div>
        {isToday && (own ? <label className="check"><input type="checkbox" checked={here.includes(s)} onChange={e => { api.setAttendance(a.id, s, e.target.checked); toast(t('Attendance saved')) }} /> {t('Here today')}</label> : <Tag kind={here.includes(s) ? 'ok' : ''}>{here.includes(s) ? t('Here today') : t('Not marked')}</Tag>)}
        {own && <Btn onClick={() => { api.leaveActivity(a.id, s); toast(t('Student removed')) }}>{t('Remove')}</Btn>}</li> })} /></Section>
      {own && <Form className="row" onSubmit={(f, e) => { api.addToActivity(a.id, String(f.get('s'))); e.currentTarget.reset(); toast(t('Student added')) }}>
        <div style={{ flex: 1, minWidth: 180 }}><label htmlFor="aa">{t('Add a student')}</label><StudentSelect id="aa" name="s" pool={api.students().filter(p => !mem.includes(p.id))} /></div><button className="btn" style={{ alignSelf: 'flex-end' }}>{t('Add student')}</button></Form>}</Stack>
      <Stack>{own && <Form className="post" onSubmit={(f, e) => { api.messageActivity(a.id, String(f.get('x'))); e.currentTarget.reset(); toast(t('Message sent')) }}><label htmlFor="am">{t('Message everyone who joined')}</label><textarea id="am" name="x" required maxLength={500} /><button className="btn go" style={{ marginTop: 8 }}>{t('Send message')}</button></Form>}
        <Section title={t('Messages')}>{db().activity_messages.filter(x => x.activity_id === a.id).length ? <div className="post">{db().activity_messages.filter(x => x.activity_id === a.id).map(x => <div key={x.id} className="small" style={{ marginBottom: 6 }}><b>{fmtWhen(x.created_at, today())}:</b> <span className="user-text">{x.body}</span></div>)}</div> : <p className="empty">{t('No messages yet.')}</p>}</Section></Stack></Cols></>
}
function NewActivity({ close, done }: { close: () => void; done: () => void }) {
  return <Dialog title={t('New activity')} onClose={close}><Form onSubmit={f => {
    const days = f.getAll('days') as string[]; if (!days.length) throw new Error(t('Choose at least one day.'))
    const starts = String(f.get('t1')), ends = String(f.get('t2')); if (ends <= starts) throw new Error(t('The end time must be after the start time.'))
    api.saveActivity({ name: String(f.get('name')), description: String(f.get('desc')), days, starts, ends, room: String(f.get('room')), capacity: Number(f.get('cap')) }); close(); done()
  }}>
    <Field label="Name" id="kn"><input type="text" id="kn" name="name" required maxLength={60} /></Field>
    <Field label="What happens there?" id="kd"><textarea id="kd" name="desc" required maxLength={400} /></Field>
    <fieldset><legend className="lab">{t('Days')}</legend><div className="row">{DAYS.map(d => <label key={d} className="check"><input type="checkbox" name="days" value={d} /> {t(d)}</label>)}</div></fieldset>
    <div className="row f"><div style={{ flex: 1 }}><label htmlFor="k1">{t('Starts')}</label><input type="time" id="k1" name="t1" defaultValue="15:10" required /></div><div style={{ flex: 1 }}><label htmlFor="k2">{t('Ends')}</label><input type="time" id="k2" name="t2" defaultValue="16:30" required /></div></div>
    <div className="row f"><div style={{ flex: 1 }}><label htmlFor="kr">{t('Room')}</label><input type="text" id="kr" name="room" required maxLength={20} defaultValue={api.roomOf(api.me()!.id)} /></div><div style={{ flex: 1 }}><label htmlFor="kc">{t('Most students')}</label><input type="number" id="kc" name="cap" min={1} max={200} defaultValue={20} required /></div></div>
    <DlgEnd onClose={close} submit="Create activity" /></Form></Dialog>
}
export const StudentSelect = ({ id, name, pool }: { id: string; name: string; pool?: ReturnType<typeof api.students> }) =>
  <select id={id} name={name} required defaultValue=""><option value="">{t('Choose a student')}</option>{(pool ?? api.students()).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>

// ----- account pages -------------------------------------------------------------------------------
export function Settings() {
  const m = api.me()!
  return <><Head title={t('Settings')} sub={m.student_number ? `${m.email}, ${t('ID {n}', { n: m.student_number })}` : m.email} />
    <Cols><Section title={t('Language')}><ul className="list">{(['en', 'es'] as const).map(l => <li key={l}><label className="check"><input type="radio" name="lang" checked={m.lang === l} onChange={() => api.setMyLang(l)} /> {l === 'en' ? 'English' : 'Español'}</label></li>)}</ul>
      <p className="small soft" style={{ marginTop: 8 }}>{t('Posts and messages stay in the language they were written in.')}</p></Section>
      <Section title={t('Notifications')}><ComingSoon what="A once-a-day summary email, muting a class or group, and quiet hours at night." />
        <ul className="list" aria-disabled="true">{['Daily summary email', 'Phone notifications', 'Quiet hours, 8 PM to 7 AM'].map(x => <li key={x}><label className="check soft"><input type="checkbox" disabled /> {t(x)}</label></li>)}</ul></Section></Cols></>
}
/** Everything SchoolOS keeps about you, and how long */
export function MyData() {
  const m = api.me()!, r = db().pass_rules, mine = db().passes.filter(p => p.student_id === m.id)
  return <><Head title={t('Your data')} sub={t('What SchoolOS keeps about you, who can see it, and when it’s deleted.')} />
    <Cols><Stack><Section title={t('Our promises')}><ul className="list">{[
      'SchoolOS never tracks where you are. A pass only records where you said you were going.',
      'No one is ever asked why they need the restroom.',
      t('Restroom pass records are deleted after {n} days.', { n: r.keep_restroom_days }),
      'Parents never see pass records.',
      'Only your counselor sees why you asked to meet.',
      'Your daily check-ins are for your teachers only. Parents see whether you checked in, not what you wrote.'].map(x => <li key={x}>{t(x)}</li>)}</ul></Section></Stack>
      {m.role === 'student' && <Section title={t('Your passes')}><List empty={t('No passes yet.')} items={mine.sort((a, b) => b.requested_at.localeCompare(a.requested_at)).map(p => <li key={p.id}><div className="grow"><b>{t(p.destination)}</b>
        <div className="small soft">{p.started_at ? `${fmtWhen(p.started_at, today())}${p.ended_at ? ' – ' + fmtTime(p.ended_at) : ''}` : fmtWhen(p.requested_at, today())}</div></div>
        <Tag>{p.status === 'denied' ? t('Not approved') : p.status === 'canceled' ? t('Canceled') : p.started_at ? mmss(api.passSecs(p)) : t('Waiting')}</Tag></li>)} /></Section>}</Cols></>
}
export const LongDate = () => <>{fmtLong(today())}</>
