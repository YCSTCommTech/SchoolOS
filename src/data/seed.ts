import type { DB, Person } from './types'
import { addDays, isSchoolDay, today, weekday } from '../lib/time'

const gradYear = (grade: number) => { const d = today(), y = +d.slice(0, 4) + (+d.slice(5, 7) >= 7 ? 1 : 0); return y + (12 - grade) }

// Invented sample people for preview mode. None of them are real.

const at = (day: string, hhmm: string) => {
  // School-local time to ISO. Eastern is UTC-5 in winter, UTC-4 in summer.
  const probe = new Date(`${day}T12:00:00Z`)
  const off = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'shortOffset' }).formatToParts(probe).find(p => p.type === 'timeZoneName')!.value
  const h = Number(off.replace('GMT', '') || 0)
  const [hh, mm] = hhmm.split(':').map(Number)
  return new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), hh - h, mm)).toISOString()
}

export function seed(): DB {
  const d = today()
  let prev = addDays(d, -1); while (!isSchoolDay(prev)) prev = addDays(prev, -1)
  let wed = d; while (weekday(wed) !== 3) wed = addDays(wed, 1)
  if (wed === d) wed = addDays(d, 7)
  const s = (id: string, name: string, grade: number, program: string, c: string, iv: string): Person =>
    ({ id, role: 'student', name, email: name.toLowerCase().replace(/[^a-z ]/g, '').replace(/ /g, '.') + '@ytech.example', grade, program, counselor_id: c, iv_teacher_id: iv, lang: 'en', active: true,
       student_number: String(gradYear(grade) % 100) + String(100 + ((id.charCodeAt(0) * 37 + id.length * 101 + id.charCodeAt(1) * 7) % 900)) })
  const staff = (id: string, role: Person['role'], name: string, email: string, program?: string, title?: string): Person =>
    ({ id, role, name, email: email + '@ytech.example', program, title, lang: 'en', active: true })

  const people: Person[] = [
    s('maya', 'Nancy Wheeler', 11, 'Communication Technology', 'mackey', 'merritt'),
    s('leo', 'Mike Wheeler', 9, 'Carpentry', 'mackey', 'castellan'),
    s('andre', 'Marty McFly', 11, 'Communication Technology', 'ferreira', 'baptiste'),
    s('bea', 'Elle Woods', 12, 'Communication Technology', 'mackey', 'grunwald'),
    s('cyrus', 'Peter Parker', 11, 'Communication Technology', 'ferreira', 'castellan'),
    s('delia', 'Cher Horowitz', 12, 'Communication Technology', 'mackey', 'sandoval'),
    s('emmett', 'Ferris Bueller', 11, 'Communication Technology', 'ferreira', 'baptiste'),
    s('farah', 'Sloane Peterson', 12, 'Communication Technology', 'mackey', 'grunwald'),
    s('gus', 'Cameron Frye', 11, 'Communication Technology', 'ferreira', 'castellan'),
    s('hana', 'Cady Heron', 12, 'Communication Technology', 'mackey', 'sandoval'),
    s('ivo', 'Napoleon Dynamite', 10, 'Communication Technology', 'ferreira', 'baptiste'),
    s('june', 'Lindsay Weir', 10, 'Communication Technology', 'mackey', 'grunwald'),
    s('kofi', 'Dustin Henderson', 9, 'Carpentry', 'ferreira', 'castellan'),
    s('lena', 'Andie Walsh', 12, 'Welding', 'mackey', 'sandoval'),
    s('miles', 'Alfredo Linguini', 10, 'Culinary Arts', 'ferreira', 'baptiste'),
    s('nadia', 'Brian O’Conner', 11, 'Automotive Technology', 'mackey', 'grunwald'),
    s('otis', 'Steve Harrington', 12, 'Electrical', 'ferreira', 'castellan'),
    staff('lindqvist', 'teacher', 'Ms. Frizzle', 'frizzle', 'Communication Technology'),
    staff('okonkwo', 'teacher', 'Mr. Keating', 'keating', 'English'),
    staff('baptiste', 'teacher', 'Ms. Norbury', 'norbury', 'Mathematics'),
    staff('grunwald', 'teacher', 'Mr. Swanson', 'swanson', 'Carpentry'),
    staff('raines', 'teacher', 'Mr. Miyagi', 'miyagi', 'Welding'),
    staff('castellan', 'teacher', 'Mr. Hand', 'hand', 'Social Studies'),
    staff('merritt', 'teacher', 'Coach Taylor', 'taylor', 'Physical Education'),
    staff('sandoval', 'teacher', 'Dr. Brown', 'brown', 'Science'),
    staff('mackey', 'counselor', 'Mr. Mackey', 'mackey', undefined, 'Counselor'),
    staff('ferreira', 'counselor', 'Ms. Pillsbury', 'pillsbury', undefined, 'Counselor'),
    staff('ellison', 'administrator', 'Mr. Vernon', 'vernon', undefined, 'Assistant principal'),
    staff('whitfield', 'it', 'Maurice Moss', 'moss', undefined, 'Systems administrator'),
    staff('elena', 'parent', 'Karen Wheeler', 'karen.wheeler.family', undefined, 'Guardian'),
    staff('paul', 'parent', 'Mel Horowitz', 'mel.horowitz.family', undefined, 'Guardian'),
    { ...staff('kiosk-c118', 'kiosk', 'Door kiosk, C118', 'kiosk.c118'), room: 'C118' },
    { ...staff('kiosk-b104', 'kiosk', 'Door kiosk, B104', 'kiosk.b104'), room: 'B104' },
  ]
  const ct = ['maya', 'andre', 'bea', 'cyrus', 'delia', 'emmett', 'farah', 'gus', 'hana']
  const classes = [
    { id: 'eng11', name: 'English 11', teacher_id: 'okonkwo', periods: ['1'], room: 'B104', ros: ['maya', 'andre', 'cyrus', 'nadia'] },
    { id: 'pe', name: 'Physical Education', teacher_id: 'merritt', periods: ['1'], room: 'Gym', ros: ['bea', 'emmett', 'gus'] },
    { id: 'bio', name: 'Biology', teacher_id: 'sandoval', periods: ['1'], room: 'A120', ros: ['leo', 'kofi'] },
    { id: 'commtech', name: 'Communication Technology', teacher_id: 'lindqvist', periods: ['2', '3'], lunch: 'B' as const, room: 'C118', ros: ct },
    { id: 'eng10', name: 'English 10', teacher_id: 'okonkwo', periods: ['2'], room: 'B104', ros: ['miles'] },
    { id: 'carp', name: 'Carpentry', teacher_id: 'grunwald', periods: ['2', '3'], lunch: 'A' as const, room: 'D102', ros: ['leo', 'kofi'] },
    { id: 'weld', name: 'Welding', teacher_id: 'raines', periods: ['2', '3'], lunch: 'C' as const, room: 'D110', ros: ['lena'] },
    { id: 'alg2', name: 'Algebra II', teacher_id: 'baptiste', periods: ['4'], room: 'A210', ros: ['maya', 'emmett', 'gus'] },
    { id: 'photo2', name: 'Photography, Level 2', teacher_id: 'lindqvist', periods: ['4'], room: 'C118', ros: ['ivo', 'june'] },
    { id: 'hist', name: 'U.S. History', teacher_id: 'castellan', periods: ['4'], room: 'A114', ros: ['bea', 'delia'] },
    { id: 'eng9', name: 'English 9', teacher_id: 'okonkwo', periods: ['4'], room: 'B104', ros: ['leo', 'kofi'] },
  ]
  const P = (id: string, sid: string, tid: string, to: string, via: 'device' | 'kiosk', start: string, end?: string) =>
    ({ id, student_id: sid, teacher_id: tid, destination: to, via, status: (end ? 'done' : 'active') as 'done' | 'active', requested_at: at(prev, start), started_at: at(prev, start), ended_at: end ? at(prev, end) : undefined })
  const sub = (a: string, sid: string, status: string, extra: object = {}) => ({ assignment_id: a, student_id: sid, status, updated_at: at(prev, '10:00'), ...extra })

  return {
    people,
    classes: classes.map(({ ros: _r, ...c }) => c),
    enrollments: classes.flatMap(c => c.ros.map(sid => ({ class_id: c.id, student_id: sid }))),
    guardian_links: [
      { id: 'g1', guardian_id: 'elena', student_id: 'maya', status: 'verified' },
      { id: 'g2', guardian_id: 'elena', student_id: 'leo', status: 'verified' },
      { id: 'g3', guardian_id: 'paul', student_id: 'delia', status: 'waiting' }],
    bell_days: [],
    pass_rules: { hold: false, daily_limit: 3, caps: { Restroom: 4, Nurse: 6, 'Main office': 4, Counselor: 3, Library: 8, 'Tool room': 4 }, uncapped: ['Restroom', 'Nurse', 'Main office', 'Counselor'], max_minutes: 30, keep_restroom_days: 30 },
    keep_apart: [{ a: 'gus', b: 'otis' }],
    room_settings: [{ teacher_id: 'lindqvist', auto_device: ['Nurse'], auto_kiosk: ['Restroom', 'Nurse'], kiosk_on: true, comments_on: true, student_posts: false }],
    passes: [
      P('p1', 'maya', 'okonkwo', 'Main office', 'device', '08:20', '08:27'), P('p2', 'gus', 'lindqvist', 'Restroom', 'kiosk', '10:02', '10:09'),
      P('p3', 'nadia', 'okonkwo', 'Restroom', 'device', '08:41', '08:46'), P('p4', 'kofi', 'grunwald', 'Tool room', 'kiosk', '10:14', '10:20'),
      P('p5', 'lena', 'raines', 'Nurse', 'device', '11:02', '11:20'), P('p6', 'miles', 'okonkwo', 'Library', 'device', '10:05', '10:41'),
      P('p7', 'gus', 'lindqvist', 'Restroom', 'device', '12:40', '12:51')],
    iv_passes: [
      { id: 'v1', student_id: 'nadia', teacher_id: 'lindqvist', day: wed, reason: 'Photos of my engine rebuild for my portfolio', status: 'pending', created_at: at(prev, '13:00') },
      { id: 'v2', student_id: 'lena', teacher_id: 'lindqvist', day: wed, reason: 'Edit my welding demo video', status: 'approved', created_at: at(prev, '13:05') },
      { id: 'v3', student_id: 'june', teacher_id: 'okonkwo', day: wed, reason: 'Finish my essay draft', status: 'approved', created_at: at(prev, '13:10') }],
    assignments: [
      { id: 'a1', class_id: 'commtech', title: 'Interview lighting test', instructions: 'Light a seated interview with a key, fill, and back light. Turn in a 20-second clip and a photo of your setup.', due: addDays(d, 1), created_at: at(prev, '08:00') },
      { id: 'a2', class_id: 'commtech', title: 'Storyboard: winter concert promo', instructions: 'Eight frames minimum. Show the camera move in each frame.', due: addDays(d, 5), created_at: at(prev, '08:05') },
      { id: 'a3', class_id: 'commtech', title: 'Print-ready concert poster', instructions: 'Export a PDF with bleed and crop marks.', due: addDays(d, -2), created_at: at(prev, '08:10') },
      { id: 'a4', class_id: 'eng11', title: 'Persuasive essay outline', instructions: 'One claim, three reasons, and a source for each.', due: addDays(d, 1), created_at: at(prev, '08:15') },
      { id: 'a5', class_id: 'alg2', title: 'Quadratics practice set', instructions: 'Problems 1 to 18, odd.', due: addDays(d, -1), created_at: at(prev, '08:20') },
      { id: 'a6', class_id: 'photo2', title: 'Shallow depth of field set', instructions: 'Five portraits at your widest aperture.', due: addDays(d, 4), created_at: at(prev, '08:25') },
      { id: 'a7', class_id: 'carp', title: 'Stair stringer layout', instructions: 'Mark and check a full layout before cutting.', due: addDays(d, 1), created_at: at(prev, '08:30') }],
    submissions: [
      sub('a1', 'maya', 'Working'), sub('a1', 'andre', 'Submitted', { note: 'Clip and setup photo are in my OneDrive folder.', submitted_at: at(prev, '10:30') }),
      sub('a1', 'bea', 'Done', { feedback: 'Clean separation from the background.' }), sub('a1', 'cyrus', 'Submitted', { note: 'Used a window as the fill.', submitted_at: at(prev, '10:40') }),
      sub('a1', 'farah', 'Paused'), sub('a3', 'maya', 'Done', { feedback: 'Margins and bleed are right. Try a stronger focal point next time.', submitted_at: at(prev, '09:00') }),
      sub('a3', 'andre', 'Done'), sub('a3', 'bea', 'Done'), sub('a5', 'maya', 'Working'),
      sub('a6', 'ivo', 'Submitted', { note: 'Five photos uploaded.', submitted_at: at(prev, '13:40') }), sub('a7', 'leo', 'Submitted', { note: 'Layout checked with Dustin.', submitted_at: at(prev, '10:50') }),
    ] as DB['submissions'],
    checkins: [
      { student_id: 'andre', day: d, working_on: 'Interview lighting test', next_step: 'Color correct the clip', created_at: at(d, '08:15') },
      { student_id: 'bea', day: d, working_on: 'Concert promo storyboard', next_step: 'Frames 5 through 8', created_at: at(d, '08:15') },
      { student_id: 'delia', day: d, working_on: 'Senior reel', next_step: 'Pick music', created_at: at(d, '08:16') },
      { student_id: 'farah', day: d, working_on: 'Waiting on a light kit', next_step: 'Finish the lighting test', created_at: at(d, '08:17') }],
    skills: ['Set manual exposure for a moving subject', 'Light a seated interview with three lights', 'Record clean dialogue with a lavalier mic', 'Prepare a file for print with bleed', 'Balance a camera gimbal in under five minutes', 'Edit a 60-second story with clear pacing']
      .map((name, i) => ({ id: 'sk' + i, program: 'Communication Technology', name })),
    skill_signoffs: [['sk0', 'maya'], ['sk3', 'maya'], ['sk0', 'andre'], ['sk0', 'bea'], ['sk1', 'bea'], ['sk3', 'bea'], ['sk5', 'bea']].map(([skill_id, student_id]) => ({ skill_id, student_id, signed_by: 'lindqvist', signed_at: at(prev, '09:00') })),
    project_steps: [['Get permission to film', true], ['Write interview questions', true], ['Film the interview', false], ['Collect b-roll', false], ['First edit', false]]
      .map(([step, done], i) => ({ id: 'st' + i, student_id: 'maya', project: 'Documentary: the night shift at the bakery', step: step as string, done: done as boolean, position: i })),
    posts: [
      { id: 'po1', class_id: 'commtech', author_id: 'lindqvist', body: 'Both repaired light kits are back on the shelf. Sign them out before you move them.', created_at: at(prev, '08:46') },
      { id: 'po2', class_id: 'commtech', author_id: 'lindqvist', body: '', assignment_id: 'a1', created_at: at(prev, '08:00') },
      { id: 'po3', class_id: 'eng11', author_id: 'okonkwo', body: 'Bring a printed copy of your outline tomorrow for peer review.', created_at: at(prev, '08:00') }],
    comments: [
      { id: 'c1', post_id: 'po1', author_id: 'bea', body: 'Can I reserve one for Friday?', created_at: at(prev, '09:01') },
      { id: 'c2', post_id: 'po1', author_id: 'lindqvist', body: 'Yes. Put your name on the sign-out sheet.', created_at: at(prev, '09:04') }],
    announcements: [
      { id: 'an1', title: 'Winter concert is Friday at 7 PM', body: 'Doors open at 6:30 in the auditorium. Admission is free. Families are welcome.', title_es: 'El concierto de invierno es el viernes a las 7 PM', body_es: 'Las puertas del auditorio abren a las 6:30. La entrada es gratis. Las familias son bienvenidas.', audiences: ['student', 'teacher', 'counselor', 'administrator', 'it', 'parent'], urgent: false, author_id: 'ellison', created_at: at(prev, '07:50') },
      { id: 'an2', title: 'Grades close on January 15', body: 'Enter final marks in Schoology by 3 PM. SchoolOS does not change the official gradebook.', audiences: ['teacher', 'counselor', 'administrator'], urgent: false, author_id: 'ellison', created_at: at(prev, '07:52') }],
    threads: [{ id: 't1', guardian_id: 'elena', teacher_id: 'lindqvist', student_id: 'maya' }],
    messages: [
      { id: 'm1', thread_id: 't1', author_id: 'elena', body: 'Hi Ms. Frizzle, does Nancy need to bring her own memory card for the documentary?', created_at: at(prev, '07:45') },
      { id: 'm2', thread_id: 't1', author_id: 'lindqvist', body: 'Good morning. No, she can check one out from the studio. A spare from home is handy but not required.', created_at: at(prev, '08:39') }],
    groups: [{ id: 'gr1', name: 'SkillsUSA competitors', created_by: 'lindqvist', created_at: at(prev, '08:00') }],
    group_members: ['maya', 'bea', 'lena', 'otis'].map(student_id => ({ group_id: 'gr1', student_id })),
    group_messages: [
      { id: 'gm1', group_key: 'year-11', group_name: 'Class of 2028', recipients: people.filter(p => p.grade === 11).map(p => p.id), to_families: true, body: 'Course selection forms are due to your counselor by January 22.', author_id: 'mackey', created_at: at(prev, '07:55') },
      { id: 'gm2', group_key: 'gr1', group_name: 'SkillsUSA competitors', recipients: ['maya', 'bea', 'lena', 'otis'], to_families: false, body: 'Practice interviews start the first week of January. Find me in person to pick a time.', author_id: 'lindqvist', created_at: at(prev, '08:50') }],
    activities: [
      { id: 'ac1', name: 'Film club', description: 'Make one short film together each month.', teacher_id: 'lindqvist', days: ['Tuesday'], starts: '15:10', ends: '16:30', room: 'C118', capacity: 15, open: true },
      { id: 'ac2', name: 'Homework help', description: 'Quiet work time with a teacher in the room.', teacher_id: 'okonkwo', days: ['Monday', 'Thursday'], starts: '15:10', ends: '16:10', room: 'B104', capacity: 25, open: true },
      { id: 'ac3', name: 'Competition welding team', description: 'Timed practice for regional events.', teacher_id: 'raines', days: ['Wednesday'], starts: '15:10', ends: '17:10', room: 'D110', capacity: 2, open: true }],
    activity_members: [['ac1', 'bea'], ['ac1', 'delia'], ['ac1', 'june'], ['ac2', 'leo'], ['ac2', 'cyrus'], ['ac3', 'lena'], ['ac3', 'otis']].map(([activity_id, student_id]) => ({ activity_id, student_id })),
    activity_attendance: [],
    activity_messages: [{ id: 'am1', activity_id: 'ac2', body: 'Snacks are provided this week.', created_at: at(prev, '08:02') }],
    meetings: [
      { id: 'mt1', student_id: 'nadia', counselor_id: 'mackey', reason: 'College or career plans', status: 'asked', created_at: at(prev, '09:00') },
      { id: 'mt2', student_id: 'bea', counselor_id: 'mackey', reason: 'Class schedule', status: 'set', meets_at: at(d, '10:45'), created_at: at(prev, '08:20') }],
    audit_log: [
      { id: 1, action: 'Roster sync finished with no errors', at: at(d, '06:00') },
      { id: 2, actor: 'ellison', action: 'Posted “Winter concert is Friday at 7 PM”', at: at(prev, '07:50') }],
  }
}
