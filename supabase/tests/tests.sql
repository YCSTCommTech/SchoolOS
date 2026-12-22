-- Freeze the clock: Wednesday Dec 23 2026 at 10:00 (Period 2 on the Intervisory schedule)
create or replace function school_now() returns timestamp language sql stable as $$ select coalesce(nullif(current_setting('test.now', true),''),'2026-12-23 10:00')::timestamp $$;

insert into people (id, role, name, email, grade, program) values
 ('00000000-0000-0000-0000-000000000001','student','Maya Torres','maya@s',11,'Comm Tech'),
 ('00000000-0000-0000-0000-000000000002','student','Gus Petrakis','gus@s',11,'Comm Tech'),
 ('00000000-0000-0000-0000-000000000003','student','Leo Torres','leo@s',9,'Carpentry'),
 ('00000000-0000-0000-0000-000000000010','teacher','Ms. Lindqvist','lind@s',null,'Comm Tech'),
 ('00000000-0000-0000-0000-000000000011','teacher','Mr. Grunwald','grun@s',null,'Carpentry'),
 ('00000000-0000-0000-0000-000000000020','counselor','Mr. Mackey','mackey@s',null,null),
 ('00000000-0000-0000-0000-000000000030','administrator','Dr. Ellison','ell@s',null,null),
 ('00000000-0000-0000-0000-000000000040','it','Sam Whitfield','sam@s',null,null),
 ('00000000-0000-0000-0000-000000000050','parent','Elena Torres','elena@s',null,null),
 ('00000000-0000-0000-0000-000000000060','kiosk','Kiosk C118','k118@s',null,null);
update people set auth_user = id;
update people set counselor_id = '00000000-0000-0000-0000-000000000020', iv_teacher_id = '00000000-0000-0000-0000-000000000011' where role = 'student';
update people set room = 'C118' where role = 'kiosk';
update people set student_number = '28104' where email = 'maya@s';
insert into classes (id, name, teacher_id, periods, lunch, room) values
 ('00000000-0000-0000-0000-0000000000c1','Comm Tech','00000000-0000-0000-0000-000000000010','{2,3}','B','C118'),
 ('00000000-0000-0000-0000-0000000000c2','Carpentry','00000000-0000-0000-0000-000000000011','{2,3}','A','D102');
insert into enrollments values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-000000000003');
insert into guardian_links (guardian_id, student_id, status) values ('00000000-0000-0000-0000-000000000050','00000000-0000-0000-0000-000000000001','verified');
insert into room_settings (teacher_id, auto_device, auto_kiosk) values ('00000000-0000-0000-0000-000000000010','{Nurse}','{Restroom}');
insert into assignments (id, class_id, title, due) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','Lighting test','2026-12-24');
insert into checkins (student_id, working_on, next_step) values ('00000000-0000-0000-0000-000000000001','Film','Edit');
insert into meetings (student_id, counselor_id, reason) values ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000020','Something personal');
insert into keep_apart values ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002');

create table results (n serial, name text, ok boolean);
grant all on results to authenticated; grant usage on sequence results_n_seq to authenticated;
create function as_user(u text) returns void language sql as $$ select set_config('test.uid', u, false) $$;
create function check_(name text, ok boolean) returns void language sql as $$ insert into results(name, ok) values (name, coalesce(ok,false)) $$;
create function raises(q text) returns text language plpgsql as $$ begin execute q; return null; exception when others then return sqlerrm; end $$;
grant execute on function as_user, check_, raises to authenticated;

set role authenticated;
-- student
select as_user('00000000-0000-0000-0000-000000000001');
select check_('student sees self + own class only', (select count(*) from people where role='student') = 1);
select check_('student cannot see keep-apart list', (select count(*) from keep_apart) = 0);
select check_('student cannot read meeting reasons of others', (select count(*) from meetings) = 1);
select check_('current block is Period 2', current_block() = '2');
select check_('student current teacher', current_teacher(me()) = '00000000-0000-0000-0000-000000000010');
select check_('auto device pass starts', (select status from request_pass('Nurse')) = 'active');
select check_('second pass blocked', raises('select request_pass(''Restroom'')') like 'blocked:already_out%');
select end_pass((select id from passes where student_id = me() and status='active'));
select check_('pending restroom pass', (select status from request_pass('Restroom')) = 'pending');
select check_('student cannot approve own pass', raises('select decide_pass((select id from passes where student_id = me() and status=''pending''), true)') is not null);
select check_('student cannot insert pass directly', raises('insert into passes (student_id, teacher_id, destination, via, status) values (me(), me(), ''Library'', ''device'', ''active'')') is not null);
select check_('student cannot set Done', raises('insert into submissions (assignment_id, student_id, status) values (''00000000-0000-0000-0000-0000000000a1'', me(), ''Done'')') is not null);
insert into submissions (assignment_id, student_id, status, submitted_at) values ('00000000-0000-0000-0000-0000000000a1', me(), 'Submitted', now());
select check_('student cannot ask IV to own homeroom', raises('insert into iv_passes (student_id, teacher_id, day, reason) values (me(), ''00000000-0000-0000-0000-000000000011'', ''2026-12-30'', ''x'')') is not null);
insert into iv_passes (student_id, teacher_id, day, reason) values (me(), '00000000-0000-0000-0000-000000000010', '2026-12-30', 'Edit');
select check_('IV must be a Wednesday', raises('insert into iv_passes (student_id, teacher_id, day, reason) values (me(), ''00000000-0000-0000-0000-000000000010'', ''2026-12-31'', ''x'')') is not null);
-- teacher
select as_user('00000000-0000-0000-0000-000000000010');
select check_('teacher sees own students only', (select count(*) from people where role='student') = 2);
select check_('teacher cannot see meeting reasons', (select count(*) from meetings) = 0);
select check_('teacher sees checkins of own students', (select count(*) from checkins) = 1);
select check_('teacher approves pass', (select status from decide_pass((select id from passes where status='pending'), true)) = 'active');
select check_('keep-apart blocks Gus', raises('select write_pass(''00000000-0000-0000-0000-000000000002'', ''Library'')') like 'blocked:apart%');
select check_('teacher cannot write pass for other teacher''s student', raises('select write_pass(''00000000-0000-0000-0000-000000000003'', ''Library'')') is not null);
update submissions set status = 'Done', feedback = 'Nice' where student_id = '00000000-0000-0000-0000-000000000001';
select check_('teacher marks done', (select status from submissions limit 1) = 'Done');
select check_('IV approve', (select status from decide_iv((select id from iv_passes limit 1), 'approved')) = 'approved');
select check_('teacher cannot change bell schedule', raises('insert into bell_days values (''2026-12-24'', ''Early Dismissal'')') is not null);
-- parent
select as_user('00000000-0000-0000-0000-000000000050');
select check_('parent sees own child only', (select count(*) from people where role='student') = 1);
select check_('parent sees no passes', (select count(*) from passes) = 0);
select check_('parent cannot read check-in text', (select count(*) from checkins) = 0);
select check_('parent knows checked in', checked_in_today('00000000-0000-0000-0000-000000000001'));
select check_('parent cannot ask about other kids', checked_in_today('00000000-0000-0000-0000-000000000003') is null);
select check_('parent sees grades feedback', (select feedback from submissions limit 1) = 'Nice');
insert into threads (guardian_id, teacher_id, student_id) values (me(), '00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000001');
select check_('parent cannot message a random teacher', raises('insert into threads (guardian_id, teacher_id, student_id) values (me(), ''00000000-0000-0000-0000-000000000011'', ''00000000-0000-0000-0000-000000000001'')') is not null);
-- counselor
select as_user('00000000-0000-0000-0000-000000000020');
select check_('counselor sees meeting reason', (select reason from meetings limit 1) = 'Something personal');
select end_pass((select id from passes where status='active' limit 1));
select check_('counselor calls a student down', (select via from write_pass('00000000-0000-0000-0000-000000000003', 'Counselor')) = 'counselor');
-- kiosk
select as_user('00000000-0000-0000-0000-000000000060');
select check_('kiosk rejects student not in this room', raises('select * from kiosk_lookup(''leo@s'')') like '%not_in_room%');
select check_('kiosk finds Maya', (select first_name from kiosk_lookup('MAYA@s ')) = 'Maya');
select check_('kiosk finds Maya by student ID', (select first_name from kiosk_lookup(' 28104')) = 'Maya');
select check_('kiosk rejects unknown ID', raises('select * from kiosk_lookup(''28999'')') like '%not_in_room%');
select check_('kiosk restroom auto-starts', (select status from kiosk_request('maya@s','Restroom')) = 'active');
select kiosk_end('maya@s');
select check_('kiosk sees only itself', (select count(*) from people) = 1);
-- admin
select as_user('00000000-0000-0000-0000-000000000030');
insert into bell_days values ('2026-12-24','Early Dismissal');
select check_('admin sets schedule', schedule_on('2026-12-24') = 'Early Dismissal');
select check_('admin sees all passes', (select count(*) from passes) >= 3);
select check_('admin cannot read meeting reason', (select count(*) from meetings) = 0);
update pass_rules set hold = true;
select as_user('00000000-0000-0000-0000-000000000001');
select check_('hold blocks students', raises('select request_pass(''Library'')') like 'blocked:hold%');
-- IT
select as_user('00000000-0000-0000-0000-000000000040');
select check_('IT sees all people', (select count(*) from people) = 10);
update people set active = false where email = 'gus@s';
select check_('IT sees the log', (select count(*) from audit_log) > 0);
-- not signed in
select as_user('');
select check_('anonymous sees nothing', (select count(*) from people) = 0 and (select count(*) from bell_days) = 1);
-- time: Intervisory
select set_config('test.now','2026-12-30 14:30',false);
select check_('Intervisory block', current_block() = 'Intervisory');
select check_('IV visitor goes to approved teacher', current_teacher('00000000-0000-0000-0000-000000000001') = '00000000-0000-0000-0000-000000000010');
select check_('IV homeroom otherwise', current_teacher('00000000-0000-0000-0000-000000000003') = '00000000-0000-0000-0000-000000000011');
reset role;
-- privacy purge
update passes set requested_at = now() - interval '40 days' where destination = 'Restroom';
select check_('old restroom records purged', purge_old_passes() >= 1);
\pset footer off
select name, case when ok then 'ok' else 'FAIL' end from results order by n;
