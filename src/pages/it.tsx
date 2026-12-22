import { useState } from 'react'
import type { Page } from '../App'
import * as api from '../data/api'
import { db } from '../data/store'
import type { Role } from '../data/types'
import { t, tn, fmtWhen } from '../lib/i18n'
import { today } from '../lib/time'
import { Btn, Cols, ComingSoon, Head, List, Section, Stack, Tag, SoonTag, useToast } from '../ui/ui'
import { StaffGroups } from './shared'

const ROLES: Role[] = ['student', 'teacher', 'counselor', 'administrator', 'it', 'parent', 'kiosk']
const roleName = (r: Role) => t({ student: 'Student', teacher: 'Teacher', counselor: 'Counselor', administrator: 'Administrator', it: 'IT', parent: 'Parent or guardian', kiosk: 'Door kiosk' }[r])
const Log = ({ n }: { n?: number }) => <List empty={t('Nothing yet.')} items={db().audit_log.slice(0, n).map(l => <li key={l.id}><span className="num soft time">{fmtWhen(l.at, today())}</span><div className="grow"><b>{l.actor ? api.nameOf(l.actor) : t('System')}</b><div>{l.action}</div></div></li>)} />

function Overview() {
  const waiting = db().guardian_links.filter(l => l.status === 'waiting').length, off = db().people.filter(p => !p.active).length
  return <><Head title={t('System overview')} sub={t('Preview mode uses invented accounts. No real student data is connected.')} />
    <Cols><Stack><Section title={t('Connections')}><ul className="list">
      {[['Skyward student records', 'Rosters, schedules, and guardians from Skyward Qmlativ'], ['School sign-in', 'Students and staff sign in with their Microsoft school account'], ['Family sign-in', 'A sign-in link by email, only after a guardian is verified'], ['Email and phone notifications', 'Daily summaries and urgent alerts']]
        .map(([a, b]) => <li key={a}><div className="grow"><b>{t(a)}</b><div className="small soft">{t(b)}</div></div><SoonTag /></li>)}</ul></Section>
      <Section title={t('Recent activity')}><Log n={5} /></Section></Stack>
      <Section title={t('Needs a decision')}><List empty={t('Nothing needs a decision.')} items={[
        waiting > 0 && <li key="w"><div className="grow">{tn(waiting, '{n} guardian link to verify', '{n} guardian links to verify')}</div><Btn onClick={() => (location.hash = 'links')}>{t('Review')}</Btn></li>,
        off > 0 && <li key="o"><div className="grow">{tn(off, '{n} suspended account', '{n} suspended accounts')}</div><Btn onClick={() => (location.hash = 'accounts')}>{t('Review')}</Btn></li>].filter(Boolean) as JSX.Element[]} /></Section></Cols></>
}

function Accounts() {
  const toast = useToast(), [q, setQ] = useState(''), [r, setR] = useState<Role | ''>(''), m = api.me()!
  const list = db().people.filter(p => (!r || p.role === r) && `${p.name} ${p.email} ${p.program ?? ''} ${p.student_number ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  return <><Head title={t('Accounts')} sub={t('Suspending an account signs the person out right away.')} />
    <ComingSoon what="Accounts will be created and updated automatically from Skyward every night." />
    <div className="row" style={{ margin: '14px 0' }}><input type="search" value={q} onChange={e => setQ(e.target.value)} aria-label={t('Search accounts')} placeholder={t('Search by name, email, ID, or program')} style={{ flex: '1 1 240px', width: 'auto' }} />
      <select value={r} onChange={e => setR(e.target.value as Role)} aria-label={t('Role')} style={{ width: 'auto' }}><option value="">{t('All')}</option>{ROLES.map(x => <option key={x} value={x}>{roleName(x)}</option>)}</select></div>
    {list.length ? <div className="tw"><table><thead><tr><th>{t('Name')}</th><th>{t('Role')}</th><th>{t('Program or title')}</th><th>{t('Status')}</th><th><span className="sr">{t('Action')}</span></th></tr></thead>
      <tbody>{list.map(p => <tr key={p.id}><th scope="row">{p.name}<div className="small soft normal">{p.email}{p.student_number && <> · {t('ID {n}', { n: p.student_number })}</>}</div></th><td>{roleName(p.role)}{p.grade ? `, ${t('grade {g}', { g: p.grade })}` : ''}</td><td>{p.program ?? (p.title ? t(p.title) : p.room ? t('Room {room}', { room: p.room }) : '')}</td>
        <td><Tag kind={p.active ? 'ok' : 'bad'}>{p.active ? t('Active') : t('Suspended')}</Tag></td>
        <td>{p.id === m.id ? <span className="soft">{t('You')}</span> : <Btn onClick={() => { api.setActive(p.id, !p.active); toast(p.active ? t('{name} suspended', { name: p.name }) : t('{name} reactivated', { name: p.name })) }}>{p.active ? t('Suspend') : t('Reactivate')}</Btn>}</td></tr>)}</tbody></table></div>
      : <p className="empty">{t('No accounts match. Try a shorter name or choose All.')}</p>}</>
}

function Links() {
  const toast = useToast()
  return <><Head title={t('Guardian links')} sub={t('Links come from the school’s official records. Families can’t add a child themselves.')} />
    <div className="tw"><table><thead><tr><th>{t('Guardian')}</th><th>{t('Student')}</th><th>{t('Status')}</th><th><span className="sr">{t('Action')}</span></th></tr></thead>
      <tbody>{db().guardian_links.map(l => <tr key={l.id}><th scope="row">{api.nameOf(l.guardian_id)}</th><td>{api.nameOf(l.student_id)}</td><td><Tag kind={l.status === 'verified' ? 'ok' : l.status === 'blocked' ? 'bad' : 'warn'}>{t(l.status === 'verified' ? 'Verified' : l.status === 'blocked' ? 'Blocked' : 'Waiting')}</Tag></td>
        <td><div className="row">{l.status !== 'verified' && <Btn onClick={() => { api.setLink(l.id, 'verified'); toast(t('Access verified')) }}>{l.status === 'blocked' ? t('Restore access') : t('Verify')}</Btn>}
          {l.status !== 'blocked' && <Btn bad onClick={() => { api.setLink(l.id, 'blocked'); toast(t('Access blocked')) }}>{t('Block')}</Btn>}</div></td></tr>)}</tbody></table></div></>
}

function Skyward() {
  const rows: [string, string][] = [['Students, grades, and programs', 'Skyward to SchoolOS'], ['Class rosters and schedules', 'Skyward to SchoolOS'], ['Teachers and counselors', 'Skyward to SchoolOS'], ['Guardians and custody limits', 'Skyward to SchoolOS'], ['Attendance', 'Stays in Skyward'], ['Final grades and transcripts', 'Stays in Skyward'], ['State reporting', 'Stays in Skyward'], ['Passes, check-ins, and activities', 'Stays in SchoolOS']]
  return <><Head title={t('Skyward')} sub={t('How SchoolOS and Skyward Qmlativ share data, through Skyward’s OneRoster connection.')} />
    <ComingSoon what="The Skyward sync. It needs Skyward’s OneRoster license and a SchoolOS integration key from IT." />
    <div className="tw" style={{ marginTop: 14 }}><table><thead><tr><th>{t('Information')}</th><th>{t('Where it goes')}</th></tr></thead><tbody>{rows.map(([a, b]) => <tr key={a}><th scope="row">{t(a)}</th><td>{t(b)}</td></tr>)}</tbody></table></div></>
}

function Permissions() {
  const R: string[][] = [['Own classes and schoolwork', 'Own', 'Own classes', 'Own students', 'View', 'No', 'Own children'], ['Daily check-in details', 'Own', 'Own classes', 'Own students', 'No', 'No', 'Yes or no only'],
    ['Approve passes', 'No', 'Own room', 'Call students down', 'End any pass', 'No', 'No'], ['See pass history', 'Own passes', 'Own room', 'Own students', 'Whole school', 'No', 'No'],
    ['Approve Intervisory passes', 'No', 'Visits to them', 'No', 'View', 'No', 'No'], ['Change pass rules and bell schedule', 'No', 'No', 'No', 'Yes', 'No', 'No'],
    ['Comment on class posts', 'If the teacher allows it', 'Yes', 'No', 'No', 'No', 'No'], ['Post announcements', 'No', 'Class stream only', 'No', 'Whole school', 'No', 'No'],
    ['Message groups', 'No', 'Yes', 'Yes', 'Yes', 'Yes', 'No'], ['Counselor appointment reasons', 'Own', 'No', 'Own students', 'No', 'No', 'No'],
    ['Manage accounts and guardian links', 'No', 'No', 'No', 'No', 'Yes', 'No'], ['Activity log', 'No', 'No', 'No', 'View', 'View', 'No']]
  return <><Head title={t('Permissions')} sub={t('What each role can see or do. The database enforces these rules, not just the pages.')} />
    <div className="tw"><table><thead><tr><th>{t('Area')}</th>{['Student', 'Teacher', 'Counselor', 'Administrator', 'IT', 'Parent or guardian'].map(x => <th key={x}>{t(x)}</th>)}</tr></thead>
      <tbody>{R.map(r => <tr key={r[0]}><th scope="row">{t(r[0])}</th>{r.slice(1).map((c, i) => <td key={i} className={c === 'No' ? 'soft' : ''}>{t(c)}</td>)}</tr>)}</tbody></table></div></>
}

export const IT: Page[] = [
  { key: 'today', label: 'Overview', render: () => <Overview /> },
  { key: 'accounts', label: 'Accounts', render: () => <Accounts /> },
  { key: 'links', label: 'Guardian links', render: () => <Links />, badge: () => db().guardian_links.filter(l => l.status === 'waiting').length },
  { key: 'skyward', label: 'Skyward', render: () => <Skyward /> },
  { key: 'groups', label: 'Groups', render: () => <StaffGroups /> },
  { key: 'perms', label: 'Permissions', render: () => <Permissions /> },
  { key: 'log', label: 'Activity log', render: () => <><Head title={t('Activity log')} sub={t('Actions taken in SchoolOS, newest first.')} /><Log /></> },
]
