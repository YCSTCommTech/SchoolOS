import { useState } from 'react'
import type { Page } from '../App'
import * as api from '../data/api'
import { db } from '../data/store'
import type { IvPass } from '../data/types'
import { t, tn, fmtDay, fmtLong, fmtWhen, fmtTime } from '../lib/i18n'
import { today, mmss } from '../lib/time'
import { Btn, Cols, DlgEnd, Dialog, Field, Form, Head, Link, List, PassCard, Section, Stack, Tag, useDialog, useToast } from '../ui/ui'
import { Activities, Announcements, AnnouncementCard, DaySchedule, GroupMessageCard, Stream, WorkDialog, WorkRow, groupName } from './shared'

const ME = () => api.me()!
const hello = () => t(api.minutesNow() < 720 ? 'Good morning, {name}' : 'Good afternoon, {name}', { name: api.firstName(ME().id) })
const done = (aid: string) => ['Submitted', 'Done'].includes(api.sub(aid, ME().id).status)

function AskPass({ close }: { close: () => void }) {
  const toast = useToast()
  return <Dialog title={t('Ask for a pass')} sub={t('Your current teacher approves it.')} onClose={close}><Form onSubmit={f => {
    const p = api.requestPass(String(f.get('to')), String(f.get('note') || '')); close()
    toast(p.status === 'active' ? t('Approved. Your pass has started.') : t('Request sent to {name}', { name: api.nameOf(p.teacher_id) }))
  }}>
    <Field label="Where are you going?" id="to"><select id="to" name="to">{api.DESTINATIONS.map(d => <option key={d} value={d}>{t(d)}</option>)}</select></Field>
    <Field label="Note for your teacher (optional)" id="nt" help="You never have to explain a restroom trip."><input type="text" id="nt" name="note" maxLength={120} /></Field>
    <DlgEnd onClose={close} submit="Ask for pass" /></Form></Dialog>
}
const AskBtn = () => { const [dlg, open] = useDialog(); return <>{dlg}{!api.openPass(ME().id) && <Btn go onClick={() => open(c => <AskPass close={c} />)}>{t('Ask for a pass')}</Btn>}</> }
function MyPass() { const toast = useToast(), p = api.openPass(ME().id); return p ? <PassCard p={p} onEnd={() => { api.endPass(p.id); toast(p.status === 'pending' ? t('Request canceled') : t('Welcome back')) }} /> : null }

function Today() {
  const m = ME(), [dlg, open] = useDialog(), toast = useToast(), c = api.checkinOf(m.id)
  const todo = api.workOf(m.id).filter(a => !done(a.id)), ann = api.announcementsFor('student')[0]
  const ivToday = db().iv_passes.filter(v => v.student_id === m.id && v.day === today() && ['approved', 'arrived'].includes(v.status))
  return <>{dlg}<Head title={hello()} sub={fmtLong(today())}><AskBtn /></Head>
    <Cols><Stack><MyPass />{ivToday.map(v => <IvCard key={v.id} v={v} />)}
      <Section title={t('Do next')}><List empty={t('You’re caught up. Check your shop project for the next step.')} items={todo.map(a => <WorkRow key={a.id} aid={a.id} sid={m.id} onOpen={() => open(cl => <WorkDialog aid={a.id} close={cl} />)} />)} /></Section>
      <Section title={t('Daily check-in')}>{c ? <ul className="list"><li><div className="grow"><b>{t('Working on:')}</b> <span className="user-text">{c.working_on}</span><br /><b>{t('Next step:')}</b> <span className="user-text">{c.next_step}</span></div><Tag kind="ok">{t('Checked in at {time}', { time: fmtTime(c.created_at) })}</Tag></li></ul>
        : <Form className="list pad" onSubmit={f => { api.checkIn(String(f.get('w')), String(f.get('n'))); toast(t('Checked in')) }}>
          <Field label="What are you working on today?" id="cw"><input type="text" id="cw" name="w" required maxLength={140} /></Field>
          <Field label="What’s your next step?" id="cn"><input type="text" id="cn" name="n" required maxLength={140} /></Field>
          <button className="btn go">{t('Check in')}</button> <span className="small soft">{t('Only your teacher reads this.')}</span></Form>}</Section></Stack>
      <Stack><Section title={t('Your day')}><DaySchedule sid={m.id} /></Section>{ann && <Section title={t('Latest announcement')}><AnnouncementCard a={ann} /></Section>}</Stack></Cols></>
}

function Classes() {
  const m = ME(), [sel, setSel] = useState(''), [dlg, open] = useDialog(), c = api.classesOf(m.id).find(x => x.id === sel)
  if (c) return <>{dlg}<Head title={c.name} sub={t('{teacher}, room {room}', { teacher: api.nameOf(c.teacher_id), room: c.room })}><Btn onClick={() => setSel('')}>{t('All classes')}</Btn></Head>
    <Cols><Section title={t('Stream')}><Stream classId={c.id} /></Section>
      <Section title={t('Classwork')}><List empty={t('Nothing assigned yet.')} items={api.workOf(m.id).filter(a => a.class_id === c.id).map(a => <WorkRow key={a.id} aid={a.id} sid={m.id} onOpen={() => open(cl => <WorkDialog aid={a.id} close={cl} />)} />)} /></Section></Cols></>
  return <><Head title={t('Classes')} /><List empty={t('You aren’t in any classes yet.')} items={api.classesOf(m.id).map(x => {
    const o = api.workOf(m.id).filter(a => a.class_id === x.id && !done(a.id)).length
    return <li key={x.id}><div className="grow"><Link onClick={() => setSel(x.id)}>{x.name}</Link><div className="small soft">{t('{teacher}, room {room}', { teacher: api.nameOf(x.teacher_id), room: x.room })}, {x.periods.length > 1 ? t('periods {a} to {b}', { a: x.periods[0], b: x.periods.at(-1)! }) : t('period {a}', { a: x.periods[0] })}</div></div>
      <Tag>{o ? tn(o, '{n} item to do', '{n} items to do') : t('Nothing due')}</Tag></li>
  })} /></>
}

function Work() {
  const m = ME(), [dlg, open] = useDialog(), w = api.workOf(m.id), row = (a: typeof w[number]) => <WorkRow key={a.id} aid={a.id} sid={m.id} onOpen={() => open(cl => <WorkDialog aid={a.id} close={cl} />)} />
  return <>{dlg}<Head title={t('My work')} sub={t('Open an item to update it or turn it in. Official grades stay in Schoology.')} />
    <Stack><Section title={t('To do')}><List empty={t('Nothing left to do.')} items={w.filter(a => !done(a.id)).map(row)} /></Section>
      <Section title={t('Turned in')}><List empty={t('Nothing turned in yet.')} items={w.filter(a => done(a.id)).map(row)} /></Section></Stack></>
}

// ----- Intervisory ----------------------------------------------------------
function IvCard({ v }: { v: IvPass }) {
  const toast = useToast(), w = v.status === 'pending', go = v.day === today() && api.minutesNow() >= 14 * 60 + 20 && api.hasIntervisory(v.day)
  const msg = !api.hasIntervisory(v.day) ? t('Intervisory isn’t on the schedule that day, so this pass won’t be used.')
    : w ? t('Waiting for {name} to approve it.', { name: api.nameOf(v.teacher_id) }) : v.status === 'arrived' ? t('You’re checked in.')
      : go ? t('Go to room {room} now. {name} checks you in.', { room: api.roomOf(v.teacher_id), name: api.nameOf(v.teacher_id) }) : t('Approved. Go to room {room} at 2:20 PM.', { room: api.roomOf(v.teacher_id) })
  return <div className={`pass ${w ? 'wait' : ''}`}><div className="l"><p>{t('Intervisory pass')}</p><div className="dest">{api.nameOf(v.teacher_id)}</div><p>{msg}</p><p className="user-text">{v.reason}</p>
    {v.status !== 'arrived' && !go && <Btn onClick={() => { api.setIv(v.id, 'canceled'); toast(t('Intervisory pass canceled')) }}>{w ? t('Cancel request') : t('Cancel pass')}</Btn>}</div>
    <div className="r"><div className="clock">2:20</div><p>PM, {fmtDay(v.day)}</p></div></div>
}
function AskIv({ close }: { close: () => void }) {
  const toast = useToast(), m = ME(), day = api.nextIntervisory()
  return <Dialog title={t('Ask for an Intervisory pass')} sub={t('For {day} at 2:20 PM. The teacher you’re visiting approves it.', { day: fmtLong(day) })} onClose={close}>
    <Form onSubmit={f => { api.askIntervisory(String(f.get('tid')), String(f.get('why'))); close(); toast(t('Request sent to {name}', { name: api.nameOf(String(f.get('tid'))) })) }}>
      <Field label="Who are you visiting?" id="vt"><select id="vt" name="tid" required defaultValue=""><option value="">{t('Choose a teacher')}</option>
        {api.teachers().filter(p => p.id !== m.iv_teacher_id).map(p => <option key={p.id} value={p.id}>{p.name}, {p.program}</option>)}</select></Field>
      <Field label="What will you work on?" id="vw"><input type="text" id="vw" name="why" required maxLength={120} /></Field>
      <DlgEnd onClose={close} submit="Ask for pass" /></Form></Dialog>
}
function Passes() {
  const m = ME(), [dlg, open] = useDialog(), r = db().pass_rules
  const iv = db().iv_passes.filter(v => v.student_id === m.id && v.day >= today()), activeIv = iv.filter(v => v.status !== 'denied' && v.status !== 'canceled')
  const hist = db().passes.filter(p => p.student_id === m.id && api.dayOfPublic(p.requested_at) === today() && ['done', 'denied', 'canceled'].includes(p.status))
  return <>{dlg}<Head title={t('Passes')} sub={t('{a} of {b} used today. Nurse visits don’t count.', { a: api.usedToday(m.id), b: r.daily_limit })}><AskBtn /></Head>
    <Stack><MyPass />
      <Section title={t('Intervisory')} extra={!activeIv.some(v => v.day === api.nextIntervisory()) && <Btn onClick={() => open(c => <AskIv close={c} />)}>{t('Ask for an Intervisory pass')}</Btn>}>
        {iv.length ? <div className="gap">{activeIv.map(v => <IvCard key={v.id} v={v} />)}{iv.filter(v => v.status === 'denied').map(v =>
          <ul key={v.id} className="list"><li><div className="grow"><b>{api.nameOf(v.teacher_id)}</b><div className="small soft">{fmtDay(v.day)}, 2:20 PM</div></div><Tag kind="warn">{t('Not approved')}</Tag></li></ul>)}</div>
          : <p className="empty">{t('Visit another teacher on Wednesday at {time}. That teacher approves your pass.', { time: '2:20 PM' })}</p>}</Section>
      <Section title={t('Earlier today')}><List empty={t('No passes yet today.')} items={hist.map(p => <li key={p.id}><div className="grow"><b>{t(p.destination)}</b>
        <div className="small soft">{p.started_at ? `${fmtTime(p.started_at)} – ${fmtTime(p.ended_at!)}` : t('Asked at {time}', { time: fmtTime(p.requested_at) })}</div></div>
        <Tag kind={p.status === 'denied' ? 'warn' : ''}>{p.status === 'denied' ? t('Not approved') : p.status === 'canceled' ? t('Canceled') : mmss(api.passSecs(p))}</Tag></li>)} /></Section></Stack></>
}

function Project() {
  const m = ME(), toast = useToast(), steps = db().project_steps.filter(s => s.student_id === m.id).sort((a, b) => a.position - b.position)
  const d = steps.filter(s => s.done).length, signed = db().skill_signoffs.filter(s => s.student_id === m.id).map(s => s.skill_id)
  const skills = db().skills.filter(s => s.program === m.program)
  return <><Head title={t('Shop project')} sub={steps[0]?.project} />
    <Cols><Section title={t('Steps')}><div style={{ marginBottom: 12 }}><div className="bar" role="progressbar" aria-label={t('Project steps')} aria-valuenow={d} aria-valuemax={steps.length}><i style={{ width: `${steps.length ? d / steps.length * 100 : 0}%` }} /></div>
      <p className="small soft" style={{ marginTop: 6 }}>{t('{a} of {b} steps done', { a: d, b: steps.length })}</p></div>
      <List empty={t('Add your first step below.')} items={steps.map(s => <li key={s.id}><label className="check"><input type="checkbox" checked={s.done} onChange={e => api.toggleStep(s.id, e.target.checked)} /> <span className="user-text">{s.step}</span></label></li>)} />
      <Form className="row" style={{ marginTop: 12 }} onSubmit={(f, e) => { api.addStep(String(f.get('t'))); e.currentTarget.reset(); toast(t('Step added')) }}>
        <input type="text" name="t" aria-label={t('New step')} placeholder={t('Add a step')} required maxLength={90} style={{ flex: 1, width: 'auto', minWidth: 160 }} /><button className="btn">{t('Add step')}</button></Form></Section>
      <Section title={t('Skills signed off')}>{skills.length ? <><ul className="list">{skills.map(k => <li key={k.id}><div className="grow">{k.name}</div><Tag kind={signed.includes(k.id) ? 'ok' : ''}>{signed.includes(k.id) ? t('Signed off') : t('Not yet')}</Tag></li>)}</ul>
        <p className="small soft" style={{ marginTop: 8 }}>{t('Only your shop teacher can sign off a skill.')}</p></> : <p className="empty">{t('Your program hasn’t added its skills yet.')}</p>}</Section></Cols></>
}

function Counselor() {
  const m = ME(), [dlg, open] = useDialog(), toast = useToast(), mt = db().meetings.filter(x => x.student_id === m.id && x.status !== 'done')
  return <>{dlg}<Head title={t('Counselor')} sub={api.nameOf(m.counselor_id)}>{!mt.some(x => x.status === 'asked') && <Btn go onClick={() => open(c =>
    <Dialog title={t('Ask to meet')} sub={t('Only your counselor sees your reason.')} onClose={c}><Form onSubmit={f => { api.askMeeting(String(f.get('why'))); c(); toast(t('Request sent to {name}', { name: api.nameOf(m.counselor_id) })) }}>
      <Field label="What is it about?" id="mw"><select id="mw" name="why">{api.MEET_REASONS.map(w => <option key={w} value={w}>{t(w)}</option>)}</select></Field><DlgEnd onClose={c} submit="Send request" /></Form></Dialog>)}>{t('Ask to meet')}</Btn>}</Head>
    <Stack><Section title={t('Your appointments')}><List empty={t('No appointments yet.')} items={mt.map(x => <li key={x.id}><div className="grow"><b>{t(x.reason)}</b><div className="small soft">{x.meets_at ? fmtWhen(x.meets_at, today()) : t('Your counselor will pick a time.')}</div></div>
      <Tag kind={x.status === 'set' ? 'ok' : 'warn'}>{x.status === 'set' ? t('Scheduled') : t('Waiting')}</Tag></li>)} /></Section>
      <p className="ann">{t('If you need help right now, don’t wait for an appointment. Tell any adult at school, or call or text 988 any time.')}</p></Stack></>
}

function Groups() {
  const m = ME(), msgs = api.groupMessagesFor(m.id), gs = api.groups().filter(g => g.members.some(p => p.id === m.id))
  return <><Head title={t('Groups')} sub={t('Messages from staff to groups you’re in.')} />
    <Cols><Section title={t('Messages')}>{msgs.length ? msgs.map(x => <GroupMessageCard key={x.id} m={x} />) : <p className="empty">{t('No messages yet.')}</p>}</Section>
      <Section title={t('Your groups')}><List empty={t('You aren’t in any groups yet.')} items={gs.map(g => <li key={g.key}>{groupName(g)}</li>)} /></Section></Cols></>
}

export const STUDENT: Page[] = [
  { key: 'today', label: 'Today', render: () => <Today /> },
  { key: 'classes', label: 'Classes', render: () => <Classes /> },
  { key: 'work', label: 'My work', render: () => <Work /> },
  { key: 'passes', label: 'Passes', render: () => <Passes /> },
  { key: 'project', label: 'Shop project', render: () => <Project /> },
  { key: 'acts', label: 'After school', render: () => <Activities /> },
  { key: 'counselor', label: 'Counselor', render: () => <Counselor /> },
  { key: 'groups', label: 'Groups', render: () => <Groups /> },
  { key: 'news', label: 'Announcements', render: () => <Announcements role="student" /> },
]
