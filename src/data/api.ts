import type { Activity, DB, Id, IvPass, IvStatus, Pass, Person, Role, WorkStatus } from './types'
import { db, mutate, session } from './store'
import { IV_START, SCHEDULES, addDays, dayOf, minutesOf, nowIso, nowMin, passSeconds, toMin, today, weekday } from '../lib/time'

// Every read and write the pages use. Each write mirrors a database function
// in supabase/schema.sql and applies the same rules, so switching to the live
// database changes this file, not the pages.

export class ApiError extends Error { constructor(public code: string, message?: string) { super(message ?? code) } }
const uid = () => (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2))
const D = () => db()

// ----- people and lookups ---------------------------------------------
export const me = (): Person | undefined => D().people.find(p => p.id === session().me)
export const person = (id?: Id) => D().people.find(p => p.id === id)
export const nameOf = (id?: Id) => person(id)?.name ?? ''
export const firstName = (id?: Id) => nameOf(id).replace(/^(Mr|Ms|Mrs|Dr|Coach)\.? /, '').split(' ')[0]
export const students = () => D().people.filter(p => p.role === 'student' && p.active)
export const teachers = () => D().people.filter(p => p.role === 'teacher' && p.active)
export const cls = (id?: Id) => D().classes.find(c => c.id === id)
export const rosterOf = (classId: Id) => D().enrollments.filter(e => e.class_id === classId).map(e => person(e.student_id)!).filter(p => p?.active)
export const classesOf = (sid: Id) => D().enrollments.filter(e => e.student_id === sid).map(e => cls(e.class_id)!).filter(Boolean)
export const classesTaught = (tid: Id) => D().classes.filter(c => c.teacher_id === tid)
export const roomOf = (tid?: Id) => D().classes.find(c => c.teacher_id === tid)?.room ?? ''
export const studentsOf = (tid: Id) => { const ids = new Set(classesTaught(tid).flatMap(c => rosterOf(c.id).map(p => p.id))); return students().filter(p => ids.has(p.id)) }
export const teaches = (tid: Id, sid: Id) => classesOf(sid).some(c => c.teacher_id === tid) || person(sid)?.iv_teacher_id === tid
export const childrenOf = (gid: Id) => D().guardian_links.filter(l => l.guardian_id === gid && l.status === 'verified').map(l => person(l.student_id)!).filter(Boolean)
export const roomSettings = (tid?: Id) => D().room_settings.find(r => r.teacher_id === tid) ?? { teacher_id: tid ?? '', auto_device: [], auto_kiosk: ['Restroom', 'Nurse'], kiosk_on: true, comments_on: true, student_posts: false }
export const DESTINATIONS = ['Restroom', 'Nurse', 'Main office', 'Counselor', 'Library', 'Tool room']
export const log = (action: string, d: DB = D()) => d.audit_log.unshift({ id: (d.audit_log[0]?.id ?? 0) + 1, actor: session().me ?? undefined, action, at: nowIso() })

// ----- schedule ---------------------------------------------------------
export const scheduleOn = (day: string) => D().bell_days.find(b => b.day === day)?.schedule ?? (weekday(day) === 3 ? 'Spartan Intervisory' : 'Regular')
export const blocksOn = (day: string) => SCHEDULES[scheduleOn(day)].blocks
export const hasIntervisory = (day: string) => blocksOn(day).some(b => b[0] === 'Intervisory')
export function currentBlock() { const m = nowMin(); return blocksOn(today()).find(b => m >= toMin(b[1]) && m < toMin(b[2])) }
export const nextIntervisory = () => { let d = today(); if (!(hasIntervisory(d) && nowMin() < toMin(IV_START))) d = addDays(d, 1); for (let i = 0; i < 60 && !hasIntervisory(d); i++) d = addDays(d, 1); return d }
/** Which class and teacher a student has in a block */
export function classAt(sid: Id, block: string, day = today()) {
  if (block === 'Intervisory') {
    const v = D().iv_passes.find(v => v.student_id === sid && v.day === day && (v.status === 'approved' || v.status === 'arrived'))
    const tid = v?.teacher_id ?? person(sid)?.iv_teacher_id
    return tid ? { id: 'iv-' + tid, name: 'Intervisory', teacher_id: tid, room: roomOf(tid), periods: ['Intervisory'] } : undefined
  }
  return classesOf(sid).find(c => c.periods.includes(block))
}
export const currentTeacher = (sid: Id) => { const b = currentBlock(); return b ? classAt(sid, b[0])?.teacher_id : undefined }

// ----- passes -------------------------------------------------------------
export const openPass = (sid: Id) => D().passes.find(p => p.student_id === sid && (p.status === 'pending' || p.status === 'active'))
export const livePasses = () => D().passes.filter(p => p.status === 'active')
export const isCapped = (dest: string) => !D().pass_rules.uncapped.includes(dest)
export const passSecs = (p: Pass) => p.started_at ? passSeconds(p.started_at, p.ended_at, isCapped(p.destination), D().pass_rules.max_minutes) : 0
export const atMax = (p: Pass) => isCapped(p.destination) && passSecs(p) >= D().pass_rules.max_minutes * 60
export const usedToday = (sid: Id) => D().passes.filter(p => p.student_id === sid && p.started_at && dayOf(p.started_at) === today() && p.destination !== 'Nurse').length

/** Same order and codes as pass_block_reason() in the database */
export function blockReason(sid: Id, dest: string): string | null {
  const r = D().pass_rules, live = livePasses()
  if (r.hold) return 'hold'
  if (live.some(p => p.student_id === sid)) return 'already_out'
  if (dest !== 'Nurse' && usedToday(sid) >= r.daily_limit) return 'daily_limit'
  if (live.filter(p => p.destination === dest).length >= (r.caps[dest] ?? 999)) return 'full'
  if (dest !== 'Nurse' && D().keep_apart.some(k => (k.a === sid || k.b === sid) && live.some(p => p.student_id === (k.a === sid ? k.b : k.a)))) return 'apart'
  return null
}
function newPass(sid: Id, tid: Id, dest: string, via: Pass['via'], start: boolean, note?: string): Pass {
  const p: Pass = { id: uid(), student_id: sid, teacher_id: tid, destination: dest, via, note: note || undefined, status: start ? 'active' : 'pending', requested_at: nowIso(), started_at: start ? nowIso() : undefined }
  mutate(d => { d.passes = d.passes.filter(x => !(x.student_id === sid && x.status === 'pending')); d.passes.push(p) })
  return p
}
export function requestPass(dest: string, note?: string) {
  const m = me()!, t = currentTeacher(m.id)
  if (!t) throw new ApiError('not_in_class')
  const why = blockReason(m.id, dest); if (why) throw new ApiError(why)
  const p = newPass(m.id, t, dest, 'device', roomSettings(t).auto_device.includes(dest), note)
  mutate(d => log(`${p.status === 'active' ? 'Started' : 'Asked for'} a ${dest} pass`, d))
  return p
}
export function decidePass(id: Id, approve: boolean) {
  const p = D().passes.find(x => x.id === id)
  if (!p || p.status !== 'pending' || p.teacher_id !== me()?.id) throw new ApiError('not_allowed')
  if (approve) { const why = blockReason(p.student_id, p.destination); if (why) throw new ApiError(why) }
  mutate(d => { const x = d.passes.find(x => x.id === id)!; x.status = approve ? 'active' : 'denied'; if (approve) x.started_at = nowIso(); log(`${approve ? 'Approved' : 'Denied'} a ${p.destination} pass for ${nameOf(p.student_id)}`, d) })
}
export function writePass(sid: Id, dest: string) {
  const m = me()!
  const asCounselor = m.role === 'counselor' && person(sid)?.counselor_id === m.id && dest === 'Counselor'
  if (!asCounselor && !(m.role === 'teacher' && teaches(m.id, sid))) throw new ApiError('not_allowed')
  const why = blockReason(sid, dest); if (why) throw new ApiError(why)
  const t = currentTeacher(sid)
  if (asCounselor && !t) throw new ApiError('no_class_now')
  newPass(sid, t ?? m.id, dest, asCounselor ? 'counselor' : 'teacher', true)
  mutate(d => log(`${asCounselor ? 'Called down' : 'Wrote a ' + dest + ' pass for'} ${nameOf(sid)}`, d))
}
export function endPass(id: Id) {
  mutate(d => {
    const p = d.passes.find(x => x.id === id); if (!p) return
    if (p.status === 'pending') p.status = 'canceled'
    else if (p.status === 'active') { p.status = 'done'; p.ended_at = nowIso() }
  })
}
/** Pass history the signed-in person may see (parents: none) */
export function visiblePasses() {
  const m = me(); if (!m) return []
  return D().passes.filter(p => p.student_id === m.id || p.teacher_id === m.id || m.role === 'administrator' || (m.role === 'counselor' && person(p.student_id)?.counselor_id === m.id))
}

// ----- kiosk (the student types only their email) ----------------------
/** The kiosk takes a student ID (typed or scanned) or a school email */
export function kioskLookup(email: string) {
  const k = me(); if (k?.role !== 'kiosk') throw new ApiError('not_allowed')
  const key = email.trim().toLowerCase()
  const s = students().find(p => p.email.toLowerCase() === key || p.student_number === key)
  const t = s && currentTeacher(s.id)
  if (!s || !t || roomOf(t) !== k.room || !roomSettings(t).kiosk_on) throw new ApiError('not_in_room')
  return { student: s, teacher: t, pass: openPass(s.id) }
}
export function kioskRequest(email: string, dest: string) {
  const { student, teacher } = kioskLookup(email)
  const why = blockReason(student.id, dest); if (why) throw new ApiError(why)
  const p = newPass(student.id, teacher, dest, 'kiosk', roomSettings(teacher).auto_kiosk.includes(dest))
  mutate(d => log(`${student.name} ${p.status === 'active' ? 'started' : 'asked for'} a ${dest} pass at the kiosk`, d))
  return p
}
export const kioskRoomClass = () => {
  const k = me(), b = currentBlock(); if (!k?.room || !b) return undefined
  if (b[0] === 'Intervisory') { const c = D().classes.find(c => c.room === k.room); return c ? { name: 'Intervisory', teacher_id: c.teacher_id } : undefined }
  return D().classes.find(c => c.room === k.room && c.periods.includes(b[0]))
}

// ----- Intervisory --------------------------------------------------------
export function askIntervisory(tid: Id, reason: string) {
  const m = me()!, day = nextIntervisory()
  if (tid === m.iv_teacher_id) throw new ApiError('own_homeroom')
  if (D().iv_passes.some(v => v.student_id === m.id && v.day === day && ['pending', 'approved', 'arrived'].includes(v.status))) throw new ApiError('already_asked')
  mutate(d => { d.iv_passes.push({ id: uid(), student_id: m.id, teacher_id: tid, day, reason, status: 'pending', created_at: nowIso() }); log(`Asked to visit ${nameOf(tid)} for Intervisory`, d) })
}
export const ivApartConflict = (v: IvPass) => D().keep_apart.some(k => (k.a === v.student_id || k.b === v.student_id) &&
  D().iv_passes.some(o => o.student_id === (k.a === v.student_id ? k.b : k.a) && o.teacher_id === v.teacher_id && o.day === v.day && (o.status === 'approved' || o.status === 'arrived')))
export function setIv(id: Id, status: IvStatus) {
  const v = D().iv_passes.find(x => x.id === id)!, m = me()!
  const ok = (status === 'canceled' && v.student_id === m.id) || (['approved', 'denied'].includes(status) && v.teacher_id === m.id && v.status === 'pending') ||
    (status === 'arrived' && v.teacher_id === m.id && v.status === 'approved' && v.day === today())
  if (!ok) throw new ApiError('not_allowed')
  if (status === 'approved' && ivApartConflict(v)) throw new ApiError('apart')
  mutate(d => { d.iv_passes.find(x => x.id === id)!.status = status; log(`${status[0].toUpperCase() + status.slice(1)} an Intervisory visit for ${nameOf(v.student_id)}`, d) })
}

// ----- schoolwork ---------------------------------------------------------
export const sub = (aid: Id, sid: Id) => D().submissions.find(s => s.assignment_id === aid && s.student_id === sid) ?? { assignment_id: aid, student_id: sid, status: 'Not started' as WorkStatus, updated_at: '' }
export const workOf = (sid: Id) => D().assignments.filter(a => classesOf(sid).some(c => c.id === a.class_id)).sort((a, b) => a.due.localeCompare(b.due))
export const isLate = (aid: Id, sid: Id) => { const a = D().assignments.find(x => x.id === aid)!; return a.due < today() && !['Submitted', 'Done'].includes(sub(aid, sid).status) }
export function saveWork(aid: Id, status: WorkStatus, note: string) {
  const m = me()!; if (status === 'Done') throw new ApiError('not_allowed')
  mutate(d => {
    const x = d.submissions.find(s => s.assignment_id === aid && s.student_id === m.id)
    const submitted_at = status === 'Submitted' ? (x?.status === 'Submitted' && x.submitted_at ? x.submitted_at : nowIso()) : x?.submitted_at
    if (x) Object.assign(x, { status, note, submitted_at, updated_at: nowIso() })
    else d.submissions.push({ assignment_id: aid, student_id: m.id, status, note, submitted_at, updated_at: nowIso() })
    if (status === 'Submitted') log(`Turned in “${d.assignments.find(a => a.id === aid)?.title}”`, d)
  })
}
export function reviewWork(aid: Id, sid: Id, status: WorkStatus, feedback: string) {
  mutate(d => {
    const x = d.submissions.find(s => s.assignment_id === aid && s.student_id === sid)
    if (x) Object.assign(x, { status, feedback, updated_at: nowIso() }); else d.submissions.push({ assignment_id: aid, student_id: sid, status, feedback, updated_at: nowIso() })
    log(`${status === 'Done' ? 'Marked done' : 'Returned for changes'}: ${nameOf(sid)}`, d)
  })
}
export function createAssignment(class_id: Id, title: string, instructions: string, due: string) {
  mutate(d => { const id = uid(); d.assignments.push({ id, class_id, title, instructions, due, created_at: nowIso() }); d.posts.push({ id: uid(), class_id, author_id: me()!.id, body: '', assignment_id: id, created_at: nowIso() }); log(`Assigned “${title}”`, d) })
}
export const checkinOf = (sid: Id) => D().checkins.find(c => c.student_id === sid && c.day === today())
export function checkIn(working_on: string, next_step: string) { mutate(d => { d.checkins.push({ student_id: me()!.id, day: today(), working_on, next_step, created_at: nowIso() }) }) }
/** Students who may need a check-in: no check-in for 3 school days, or 2+ late items */
export function needsCheckIn(tid: Id) {
  return studentsOf(tid).map(s => {
    const late = workOf(s.id).filter(a => cls(a.class_id)?.teacher_id === tid && isLate(a.id, s.id)).length
    const last = D().checkins.filter(c => c.student_id === s.id).map(c => c.day).sort().pop()
    return { s, late, last, quiet: !last || last < addDays(today(), -4) }
  }).filter(x => x.late >= 2 || x.quiet)
}
export function toggleStep(id: Id, done: boolean) { mutate(d => { d.project_steps.find(s => s.id === id)!.done = done }) }
export function addStep(step: string) { mutate(d => { const mine = d.project_steps.filter(s => s.student_id === me()!.id); d.project_steps.push({ id: uid(), student_id: me()!.id, project: mine[0]?.project ?? 'My project', step, done: false, position: mine.length }) }) }
export function signOff(skill: Id, sid: Id, on: boolean) {
  mutate(d => { d.skill_signoffs = d.skill_signoffs.filter(x => !(x.skill_id === skill && x.student_id === sid)); if (on) d.skill_signoffs.push({ skill_id: skill, student_id: sid, signed_by: me()!.id, signed_at: nowIso() }); log(`${on ? 'Signed off' : 'Removed'} a skill for ${nameOf(sid)}`, d) })
}

// ----- stream ---------------------------------------------------------------
export function addPost(class_id: Id, body: string) {
  const c = cls(class_id)!, m = me()!
  if (c.teacher_id !== m.id && !roomSettings(c.teacher_id).student_posts) throw new ApiError('not_allowed')
  mutate(d => { d.posts.push({ id: uid(), class_id, author_id: m.id, body, created_at: nowIso() }) })
}
export function addComment(post_id: Id, body: string) {
  const p = D().posts.find(x => x.id === post_id)!, c = cls(p.class_id)!, m = me()!
  if (c.teacher_id !== m.id && !roomSettings(c.teacher_id).comments_on) throw new ApiError('comments_off')
  mutate(d => { d.comments.push({ id: uid(), post_id, author_id: m.id, body, created_at: nowIso() }) })
}
export const deletePost = (id: Id) => mutate(d => { d.posts = d.posts.filter(p => p.id !== id); d.comments = d.comments.filter(c => c.post_id !== id) })
export const deleteComment = (id: Id) => mutate(d => { d.comments = d.comments.filter(c => c.id !== id) })

// ----- announcements and messages -------------------------------------------
export const announcementsFor = (r: Role) => D().announcements.filter(a => a.audiences.includes(r) || r === 'administrator').sort((a, b) => b.created_at.localeCompare(a.created_at))
export function postAnnouncement(a: { title: string; body: string; title_es?: string; body_es?: string; audiences: Role[]; urgent: boolean }) {
  mutate(d => { d.announcements.push({ ...a, audiences: [...new Set<Role>([...a.audiences, 'administrator'])], id: uid(), author_id: me()!.id, created_at: nowIso() }); log(`Posted “${a.title}”`, d) })
}
export function sendMessage(thread: { guardian_id: Id; teacher_id: Id; student_id: Id }, body: string) {
  mutate(d => {
    let t = d.threads.find(x => x.guardian_id === thread.guardian_id && x.teacher_id === thread.teacher_id && x.student_id === thread.student_id)
    if (!t) { t = { id: uid(), ...thread }; d.threads.push(t) }
    d.messages.push({ id: uid(), thread_id: t.id, author_id: me()!.id, body, created_at: nowIso() })
  })
}
export const markRead = (thread_id: Id) => { const m = me()!.id; if (D().messages.some(x => x.thread_id === thread_id && x.author_id !== m && !x.read_at)) mutate(d => d.messages.forEach(x => { if (x.thread_id === thread_id && x.author_id !== m && !x.read_at) x.read_at = nowIso() })) }
export const unreadFor = (pid: Id) => D().messages.filter(x => !x.read_at && x.author_id !== pid && D().threads.some(t => t.id === x.thread_id && (t.guardian_id === pid || t.teacher_id === pid))).length

// ----- groups ---------------------------------------------------------------
export interface GroupView { key: string; kind: 'year' | 'counselor' | 'program' | 'custom'; name: string; members: Person[]; ownerId?: Id }
export const gradYear = (grade: number) => { const d = today(), y = +d.slice(0, 4) + (+d.slice(5, 7) >= 7 ? 1 : 0); return y + (12 - grade) }
export function groups(): GroupView[] {
  const st = students(), g: GroupView[] = []
  for (const gr of [12, 11, 10, 9]) g.push({ key: 'year-' + gr, kind: 'year', name: `Class of ${gradYear(gr)}`, members: st.filter(p => p.grade === gr) })
  for (const c of D().people.filter(p => p.role === 'counselor')) g.push({ key: 'counselor-' + c.id, kind: 'counselor', name: c.id, members: st.filter(p => p.counselor_id === c.id) })
  for (const pr of [...new Set(st.map(p => p.program!))].sort()) g.push({ key: 'program-' + pr, kind: 'program', name: pr, members: st.filter(p => p.program === pr) })
  for (const x of D().groups) g.push({ key: x.id, kind: 'custom', name: x.name, ownerId: x.created_by, members: st.filter(p => D().group_members.some(m => m.group_id === x.id && m.student_id === p.id)) })
  return g
}
export function messageGroup(g: GroupView, body: string, to_families: boolean) {
  mutate(d => { d.group_messages.unshift({ id: uid(), group_key: g.key, group_name: g.kind === 'counselor' ? `${nameOf(g.name)}’s students` : g.name, recipients: g.members.map(p => p.id), to_families, body, author_id: me()!.id, created_at: nowIso() }); log(`Messaged ${g.kind === 'counselor' ? nameOf(g.name) + '’s students' : g.name}`, d) })
}
export function createGroup(name: string, members: Id[]) { const id = uid(); mutate(d => { d.groups.push({ id, name, created_by: me()!.id, created_at: nowIso() }); members.forEach(student_id => d.group_members.push({ group_id: id, student_id })); log(`Made the group ${name}`, d) }); return id }
export const deleteGroup = (id: Id) => mutate(d => { d.groups = d.groups.filter(g => g.id !== id); d.group_members = d.group_members.filter(m => m.group_id !== id) })
export const groupMessagesFor = (sid: Id, families = false) => D().group_messages.filter(m => m.recipients.includes(sid) && (!families || m.to_families))

// ----- after school -----------------------------------------------------------
export const membersOf = (aid: Id) => D().activity_members.filter(m => m.activity_id === aid).map(m => m.student_id)
export function joinActivity(aid: Id) {
  const a = D().activities.find(x => x.id === aid)!
  if (!a.open || membersOf(aid).length >= a.capacity) throw new ApiError('full_act')
  mutate(d => { d.activity_members.push({ activity_id: aid, student_id: me()!.id }); log(`Joined ${a.name}`, d) })
}
export const leaveActivity = (aid: Id, sid = me()!.id) => mutate(d => { d.activity_members = d.activity_members.filter(m => !(m.activity_id === aid && m.student_id === sid)) })
export function addToActivity(aid: Id, sid: Id) { const a = D().activities.find(x => x.id === aid)!; if (membersOf(aid).length >= a.capacity) throw new ApiError('full_act'); mutate(d => { d.activity_members.push({ activity_id: aid, student_id: sid }) }) }
export function saveActivity(a: Omit<Activity, 'id' | 'teacher_id' | 'open'>) { mutate(d => { d.activities.push({ ...a, id: uid(), teacher_id: me()!.id, open: true }); log(`Created ${a.name}`, d) }) }
export const updateActivity = (id: Id, patch: Partial<Activity>) => mutate(d => { Object.assign(d.activities.find(a => a.id === id)!, patch) })
export const deleteActivity = (id: Id) => mutate(d => { d.activities = d.activities.filter(a => a.id !== id); d.activity_members = d.activity_members.filter(m => m.activity_id !== id); d.activity_attendance = d.activity_attendance.filter(m => m.activity_id !== id); d.activity_messages = d.activity_messages.filter(m => m.activity_id !== id) })
export const setAttendance = (aid: Id, sid: Id, here: boolean) => mutate(d => { d.activity_attendance = d.activity_attendance.filter(x => !(x.activity_id === aid && x.student_id === sid && x.day === today())); if (here) d.activity_attendance.push({ activity_id: aid, student_id: sid, day: today() }) })
export const messageActivity = (aid: Id, body: string) => mutate(d => { d.activity_messages.unshift({ id: uid(), activity_id: aid, body, created_at: nowIso() }) })

// ----- counselors -----------------------------------------------------------------
export const MEET_REASONS = ['Class schedule', 'College or career plans', 'Grades and classes', 'Something personal']
export function askMeeting(reason: string) { const m = me()!; mutate(d => { d.meetings.push({ id: uid(), student_id: m.id, counselor_id: m.counselor_id!, reason, status: 'asked', created_at: nowIso() }); log('Asked to meet with a counselor', d) }) }
export const setMeeting = (id: Id, meets_at: string) => mutate(d => { Object.assign(d.meetings.find(x => x.id === id)!, { meets_at, status: 'set' }); log('Scheduled an appointment', d) })
export const finishMeeting = (id: Id) => mutate(d => { d.meetings.find(x => x.id === id)!.status = 'done' })

// ----- administration -------------------------------------------------------------------
export const setRules = (patch: Partial<DB['pass_rules']>) => mutate(d => { Object.assign(d.pass_rules, patch); log(patch.hold === undefined ? 'Changed the pass limits' : patch.hold ? 'Held all passes' : 'Ended the pass hold', d) })
export function setScheduleDay(day: string, name: string) {
  mutate(d => { d.bell_days = d.bell_days.filter(b => b.day !== day); if (name !== (weekday(day) === 3 ? 'Spartan Intervisory' : 'Regular')) d.bell_days.push({ day, schedule: name }); log(`Set the ${name} schedule for ${day}`, d) })
}
export const addApart = (a: Id, b: Id) => mutate(d => { const [x, y] = [a, b].sort(); if (!d.keep_apart.some(k => k.a === x && k.b === y)) d.keep_apart.push({ a: x, b: y }); log('Added a keep-apart pair', d) })
export const removeApart = (a: Id, b: Id) => mutate(d => { d.keep_apart = d.keep_apart.filter(k => !(k.a === a && k.b === b)); log('Removed a keep-apart pair', d) })
export const setRoom = (patch: Partial<DB['room_settings'][number]>) => mutate(d => {
  const id = me()!.id; let r = d.room_settings.find(x => x.teacher_id === id)
  if (!r) { r = { ...roomSettings(id) }; d.room_settings.push(r) }
  Object.assign(r, patch); log('Changed classroom settings', d)
})
export const setActive = (id: Id, active: boolean) => mutate(d => { const p = d.people.find(x => x.id === id)!; p.active = active; log(`${active ? 'Reactivated' : 'Suspended'} ${p.name}’s account`, d) })
export const setLink = (id: Id, status: 'verified' | 'blocked') => mutate(d => { const l = d.guardian_links.find(x => x.id === id)!; l.status = status; log(`${status === 'blocked' ? 'Blocked' : 'Verified'} ${nameOf(l.guardian_id)}’s access to ${nameOf(l.student_id)}`, d) })
export const setMyLang = (lang: 'en' | 'es') => mutate(d => { d.people.find(p => p.id === session().me)!.lang = lang })
/** Privacy: delete restroom records older than the school's limit (runs daily in the live database) */
export function purgeOld() { const cutoff = addDays(today(), -D().pass_rules.keep_restroom_days); mutate(d => { d.passes = d.passes.filter(p => !(p.destination === 'Restroom' && ['done', 'denied', 'canceled'].includes(p.status) && dayOf(p.requested_at) < cutoff)) }) }
export const minutesNow = () => minutesOf()
export const D_rules = () => D().pass_rules
export const isSchoolDayPublic = () => { const w = weekday(today()); return w > 0 && w < 6 }
export const dayOfPublic = (iso: string) => dayOf(iso)
