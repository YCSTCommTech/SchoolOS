-- =====================================================================
-- SchoolOS database, version 0.1
-- Run once in the Supabase SQL editor of a NEW, EMPTY project.
-- Every rule about who can see or change what lives here, in the
-- database, so the app's pages can't be used to get around it.
-- =====================================================================

create extension if not exists pgcrypto;
set check_function_bodies = off;  -- some functions refer to tables defined further down

-- ---------- types ----------------------------------------------------
create type role_t as enum ('student','teacher','counselor','administrator','it','parent','kiosk');
create type pass_status as enum ('pending','active','done','denied','canceled');
create type iv_status as enum ('pending','approved','denied','arrived','canceled');
create type work_status as enum ('Not started','Working','Paused','Submitted','Done');

-- ---------- people ---------------------------------------------------
create table people (
  id uuid primary key default gen_random_uuid(),
  auth_user uuid unique,                    -- auth.users.id once they sign in
  role role_t not null,
  name text not null,
  email text unique not null,
  grade int check (grade between 9 and 12),
  program text,
  title text,
  counselor_id uuid references people(id),
  iv_teacher_id uuid references people(id), -- Intervisory homeroom
  room text,                                 -- kiosks: the room they sit in
  lang text not null default 'en' check (lang in ('en','es')),
  active boolean not null default true,
  sis_id text unique,                        -- Skyward OneRoster sourcedId
  student_number text unique check (student_number ~ '^[0-9]{5}$'), -- York Tech student ID: graduating year (2 digits) + 3 digits, e.g. 30371
  created_at timestamptz not null default now()
);

create table classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  teacher_id uuid not null references people(id),
  periods text[] not null,                   -- e.g. {'2','3'}
  lunch char(1) check (lunch in ('A','B','C','D')),
  room text not null,
  sis_id text unique
);
create table enrollments (
  class_id uuid references classes(id) on delete cascade,
  student_id uuid references people(id) on delete cascade,
  primary key (class_id, student_id)
);
create table guardian_links (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references people(id) on delete cascade,
  student_id uuid not null references people(id) on delete cascade,
  status text not null default 'waiting' check (status in ('waiting','verified','blocked')),
  unique (guardian_id, student_id)
);

-- ---------- who am I -------------------------------------------------
create function me() returns uuid language sql stable security definer set search_path = public as
  $$ select id from people where auth_user = auth.uid() and active $$;
create function my_role() returns role_t language sql stable security definer set search_path = public as
  $$ select role from people where auth_user = auth.uid() and active $$;
create function is_staff() returns boolean language sql stable as
  $$ select coalesce(my_role() in ('teacher','counselor','administrator','it'), false) $$;
create function is_admin() returns boolean language sql stable as
  $$ select coalesce(my_role() = 'administrator', false) $$;
create function teaches(s uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select exists (select 1 from enrollments e join classes c on c.id = e.class_id where e.student_id = s and c.teacher_id = me())
         or exists (select 1 from people where id = s and iv_teacher_id = me()) $$;
create function counsels(s uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select exists (select 1 from people where id = s and counselor_id = me()) $$;
create function guards(s uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select exists (select 1 from guardian_links where student_id = s and guardian_id = me() and status = 'verified') $$;
create function in_class(c uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select exists (select 1 from classes where id = c and teacher_id = me())
         or exists (select 1 from enrollments where class_id = c and student_id = me()) $$;
-- Can I see this student's school record at all?
create function can_see_student(s uuid) returns boolean language sql stable as
  $$ select s = me() or teaches(s) or counsels(s) or guards(s) or my_role() in ('administrator','it') $$;

-- ---------- bell schedules -------------------------------------------
create table bell_schedules (name text primary key, blocks jsonb not null, lunches jsonb);
create table bell_days (day date primary key, schedule text not null references bell_schedules(name));
insert into bell_schedules values
 ('Regular','[["1","08:10","09:45"],["2","09:50","11:20"],["3","11:25","13:25"],["4","13:30","15:00"]]','{"A":["11:25","11:55"],"B":["11:55","12:25"],"C":["12:25","12:55"],"D":["12:55","13:25"]}'),
 ('Spartan Intervisory','[["1","08:10","09:30"],["2","09:35","10:50"],["3","10:55","12:55"],["4","13:00","14:15"],["Intervisory","14:20","15:00"]]','{"A":["10:55","11:25"],"B":["11:25","11:55"],"C":["11:55","12:25"],"D":["12:25","12:55"]}'),
 ('Early Dismissal','[["1","08:10","09:15"],["2","09:20","10:20"],["3","10:25","12:25"],["4","12:30","13:30"]]','{"A":["10:25","10:55"],"B":["10:55","11:25"],"C":["11:25","11:55"],"D":["11:55","12:25"]}'),
 ('Two-Hour Delay','[["1","10:10","11:05"],["2","11:10","12:00"],["3","12:05","14:05"],["4","14:10","15:00"]]','{"A":["12:05","12:35"],"B":["12:35","13:05"],"C":["13:05","13:35"],"D":["13:35","14:05"]}'),
 ('Virtual Learning Day','[["Office hours","07:30","08:55"],["1","09:00","09:55"],["2","10:00","10:55"],["3","11:00","11:55"],["Lunch","12:00","12:55"],["4","13:00","13:55"],["Office hours","14:00","15:20"]]',null),
 ('Modified Virtual Learning Day','[["Office hours","07:30","08:55"],["1","09:00","09:40"],["2","09:45","10:25"],["3","10:30","11:10"],["4","11:15","11:55"]]',null),
 ('Pep Rally','[["1","08:10","09:15"],["2","09:20","10:20"],["3","10:25","12:25"],["4","12:30","13:45"],["Pep Rally","13:45","15:00"]]','{"A":["10:25","10:55"],"B":["10:55","11:25"],"C":["11:25","11:55"],"D":["11:55","12:25"]}'),
 ('Two-Hour Delay and Pep Rally','[["1","10:10","10:45"],["2","10:50","11:20"],["3","11:25","13:25"],["4","13:30","14:00"],["Pep Rally","14:00","15:00"]]','{"A":["11:25","11:55"],"B":["11:55","12:25"],"C":["12:25","12:55"],"D":["12:55","13:25"]}'),
 ('Adjusted Lunches','[["1","08:10","09:35"],["2","09:40","10:55"],["3","11:00","13:40"],["4","13:45","15:00"]]','{"A":["11:00","11:40"],"B":["11:40","12:20"],"C":["12:20","13:00"],"D":["13:00","13:40"]}');

-- School time zone, used by everything below
create function school_now() returns timestamp language sql stable as $$ select now() at time zone 'America/New_York' $$;
create function schedule_on(d date) returns text language sql stable as
  $$ select coalesce((select schedule from bell_days where day = d),
                     case when extract(isodow from d) = 3 then 'Spartan Intervisory' else 'Regular' end) $$;
-- The block happening right now ('1'..'4', 'Intervisory', ...), or null between blocks
create function current_block() returns text language sql stable as $$
  select b->>0 from bell_schedules s, jsonb_array_elements(s.blocks) b
  where s.name = schedule_on(school_now()::date)
    and school_now()::time >= (b->>1)::time and school_now()::time < (b->>2)::time limit 1 $$;
-- Who has this student right now
create function current_teacher(s uuid) returns uuid language sql stable security definer set search_path = public as $$
  select case when current_block() = 'Intervisory' then
           coalesce((select teacher_id from iv_passes where student_id = s and day = school_now()::date and status in ('approved','arrived') limit 1),
                    (select iv_teacher_id from people where id = s))
         else (select c.teacher_id from classes c join enrollments e on e.class_id = c.id
               where e.student_id = s and current_block() = any(c.periods) limit 1) end $$;

-- ---------- passes ---------------------------------------------------
create table pass_rules (
  id int primary key default 1 check (id = 1),
  hold boolean not null default false,
  daily_limit int not null default 3,
  caps jsonb not null default '{"Restroom":4,"Nurse":6,"Main office":4,"Counselor":3,"Library":8,"Tool room":4}',
  uncapped text[] not null default '{Restroom,Nurse,"Main office",Counselor}', -- the clock never stops for these
  max_minutes int not null default 30,
  keep_restroom_days int not null default 30                                   -- privacy: restroom records are deleted after this
);
insert into pass_rules default values;
create table keep_apart (a uuid references people(id) on delete cascade, b uuid references people(id) on delete cascade, primary key (a, b), check (a < b));
create table room_settings (
  teacher_id uuid primary key references people(id) on delete cascade,
  auto_device text[] not null default '{}',
  auto_kiosk text[] not null default '{Restroom,Nurse}',
  kiosk_on boolean not null default true,
  comments_on boolean not null default true,
  student_posts boolean not null default false
);
create table passes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references people(id) on delete cascade,
  teacher_id uuid not null references people(id),
  destination text not null,
  via text not null check (via in ('device','kiosk','teacher','counselor')),
  note text check (length(note) <= 120),
  status pass_status not null default 'pending',
  requested_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);
create index on passes (student_id, requested_at);
create unique index one_open_pass on passes (student_id) where status in ('pending','active');

-- Why a student can't have a pass right now, or null. Students only ever see the short reason.
create function pass_block_reason(s uuid, dest text) returns text language sql stable security definer set search_path = public as $$
  select case
    when r.hold then 'hold'
    when exists (select 1 from passes where student_id = s and status = 'active') then 'already_out'
    when dest <> 'Nurse' and (select count(*) from passes where student_id = s and started_at::date = current_date and destination <> 'Nurse') >= r.daily_limit then 'daily_limit'
    when (select count(*) from passes where destination = dest and status = 'active') >= coalesce((r.caps->>dest)::int, 999) then 'full'
    when dest <> 'Nurse' and exists (select 1 from keep_apart k join passes p on p.student_id = case when k.a = s then k.b else k.a end
                                     where (k.a = s or k.b = s) and p.status = 'active') then 'apart'
  end from pass_rules r $$;

create function log_action(what text) returns void language sql security definer set search_path = public as
  $$ insert into audit_log (actor, action) values (me(), what) $$;

create function request_pass(dest text, note text default null) returns passes language plpgsql security definer set search_path = public as $$
declare t uuid := current_teacher(me()); why text := pass_block_reason(me(), dest); p passes; auto boolean;
begin
  if my_role() <> 'student' then raise exception 'Only students can ask for a pass'; end if;
  if t is null then raise exception 'You can ask for a pass during class.'; end if;
  if why is not null then raise exception 'blocked:%', why; end if;
  select dest = any(auto_device) into auto from room_settings where teacher_id = t;
  delete from passes where student_id = me() and status = 'pending';
  insert into passes (student_id, teacher_id, destination, via, note, status, started_at)
    values (me(), t, dest, 'device', note, case when auto then 'active' else 'pending' end::pass_status, case when auto then now() end) returning * into p;
  return p;
end $$;

create function decide_pass(pass uuid, approve boolean) returns passes language plpgsql security definer set search_path = public as $$
declare p passes;
begin
  select * into p from passes where id = pass and status = 'pending' for update;
  if p.id is null or p.teacher_id <> me() then raise exception 'You can only answer requests from your own room.'; end if;
  if approve and pass_block_reason(p.student_id, p.destination) is not null then raise exception 'blocked:%', pass_block_reason(p.student_id, p.destination); end if;
  update passes set status = case when approve then 'active' else 'denied' end::pass_status, started_at = case when approve then now() end where id = pass returning * into p;
  perform log_action((case when approve then 'Approved' else 'Denied' end) || ' a ' || p.destination || ' pass');
  return p;
end $$;

-- Teachers write passes for their students; counselors call their students down
create function write_pass(student uuid, dest text) returns passes language plpgsql security definer set search_path = public as $$
declare p passes; why text := pass_block_reason(student, dest); via text;
begin
  if my_role() = 'counselor' and counsels(student) and dest = 'Counselor' then via := 'counselor';
  elsif my_role() = 'teacher' and teaches(student) then via := 'teacher';
  else raise exception 'You can only write passes for your own students.'; end if;
  if why is not null then raise exception 'blocked:%', why; end if;
  delete from passes where student_id = student and status = 'pending';
  insert into passes (student_id, teacher_id, destination, via, status, started_at)
    values (student, coalesce(current_teacher(student), me()), dest, via, 'active', now()) returning * into p;
  perform log_action('Started a ' || dest || ' pass');
  return p;
end $$;

create function end_pass(pass uuid) returns passes language plpgsql security definer set search_path = public as $$
declare p passes;
begin
  select * into p from passes where id = pass for update;
  if p.id is null or not (p.student_id = me() or p.teacher_id = me() or is_admin() or (my_role() = 'counselor' and counsels(p.student_id))) then
    raise exception 'You can’t end this pass.'; end if;
  update passes set status = case when status = 'pending' then 'canceled' else 'done' end::pass_status,
                    ended_at = case when status = 'active' then now() end
    where id = pass and status in ('pending','active') returning * into p;
  return p;
end $$;

-- Privacy: delete old restroom records. Schedule daily with pg_cron (see README).
create function purge_old_passes() returns int language sql security definer set search_path = public as $$
  with d as (delete from passes where destination = 'Restroom' and status in ('done','denied','canceled')
             and requested_at < now() - make_interval(days => (select keep_restroom_days from pass_rules)) returning 1)
  select count(*)::int from d $$;

-- ---------- door kiosk -----------------------------------------------
-- A kiosk signs in as its own account tied to one room. A student types (or scans) their student ID,
-- or types their school email.
create function kiosk_lookup(student_email text) returns table (student_id uuid, first_name text, open_pass passes)
language plpgsql security definer set search_path = public as $$
declare k people; s people; t uuid;
begin
  select * into k from people where id = me() and role = 'kiosk';
  if k.id is null then raise exception 'Not a kiosk'; end if;
  select * into s from people where (lower(email) = lower(trim(student_email)) or student_number = trim(student_email)) and role = 'student' and active;
  t := current_teacher(s.id);
  if s.id is null or t is null or not exists (select 1 from room_settings rs where rs.teacher_id = t and rs.kiosk_on)
     or (select room from classes where teacher_id = t limit 1) is distinct from k.room then
    raise exception 'not_in_room'; end if;
  return query select s.id, split_part(s.name,' ',1), (select p from passes p where p.student_id = s.id and p.status in ('pending','active') limit 1);
end $$;
create function kiosk_request(student_email text, dest text) returns passes language plpgsql security definer set search_path = public as $$
declare s uuid; t uuid; why text; auto boolean; p passes;
begin
  select student_id into s from kiosk_lookup(student_email);
  t := current_teacher(s); why := pass_block_reason(s, dest);
  if why is not null then raise exception 'blocked:%', why; end if;
  select dest = any(auto_kiosk) into auto from room_settings where teacher_id = t;
  delete from passes where student_id = s and status = 'pending';
  insert into passes (student_id, teacher_id, destination, via, status, started_at)
    values (s, t, dest, 'kiosk', case when auto then 'active' else 'pending' end::pass_status, case when auto then now() end) returning * into p;
  return p;
end $$;
create function kiosk_end(student_email text) returns void language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  select student_id into s from kiosk_lookup(student_email);
  update passes set status = case when status = 'pending' then 'canceled' else 'done' end::pass_status,
                    ended_at = case when status = 'active' then now() end
    where student_id = s and status in ('pending','active');
end $$;

-- ---------- Intervisory ----------------------------------------------
create table iv_passes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references people(id) on delete cascade,
  teacher_id uuid not null references people(id),
  day date not null check (extract(isodow from day) = 3),
  reason text not null check (length(reason) <= 120),
  status iv_status not null default 'pending',
  created_at timestamptz not null default now()
);
create unique index one_iv_per_day on iv_passes (student_id, day) where status in ('pending','approved','arrived');
create function decide_iv(pass uuid, new_status iv_status) returns iv_passes language plpgsql security definer set search_path = public as $$
declare v iv_passes;
begin
  select * into v from iv_passes where id = pass for update;
  if v.id is null then raise exception 'Not found'; end if;
  if new_status = 'canceled' and v.student_id = me() and v.status in ('pending','approved') then null;
  elsif new_status in ('approved','denied') and v.teacher_id = me() and v.status = 'pending' then
    if new_status = 'approved' and exists (select 1 from keep_apart k join iv_passes o on o.student_id = case when k.a = v.student_id then k.b else k.a end
          where (k.a = v.student_id or k.b = v.student_id) and o.teacher_id = v.teacher_id and o.day = v.day and o.status in ('approved','arrived')) then
      raise exception 'blocked:apart'; end if;
  elsif new_status = 'arrived' and v.teacher_id = me() and v.status = 'approved' and v.day = school_now()::date then null;
  else raise exception 'You can’t change this pass.'; end if;
  update iv_passes set status = new_status where id = pass returning * into v;
  return v;
end $$;

-- ---------- schoolwork -----------------------------------------------
create table assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id) on delete cascade,
  title text not null, instructions text not null default '', due date not null,
  created_at timestamptz not null default now()
);
create table submissions (
  assignment_id uuid references assignments(id) on delete cascade,
  student_id uuid references people(id) on delete cascade,
  status work_status not null default 'Not started',
  note text, feedback text,
  submitted_at timestamptz,                 -- the turn-in receipt
  updated_at timestamptz not null default now(),
  primary key (assignment_id, student_id)
);
create table checkins (
  student_id uuid references people(id) on delete cascade,
  day date not null default current_date,
  working_on text not null, next_step text not null,
  created_at timestamptz not null default now(),
  primary key (student_id, day)
);
create table skills (id uuid primary key default gen_random_uuid(), program text not null, name text not null);
create table skill_signoffs (
  skill_id uuid references skills(id) on delete cascade, student_id uuid references people(id) on delete cascade,
  signed_by uuid references people(id), signed_at timestamptz not null default now(), primary key (skill_id, student_id));
create table project_steps (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references people(id) on delete cascade,
  project text not null, step text not null, done boolean not null default false, position int not null default 0);

-- ---------- stream, announcements, messages ---------------------------
create table posts (
  id uuid primary key default gen_random_uuid(), class_id uuid not null references classes(id) on delete cascade,
  author_id uuid not null references people(id), body text not null default '', assignment_id uuid references assignments(id) on delete cascade,
  created_at timestamptz not null default now());
create table comments (
  id uuid primary key default gen_random_uuid(), post_id uuid not null references posts(id) on delete cascade,
  author_id uuid not null references people(id), body text not null check (length(body) <= 500),
  created_at timestamptz not null default now());
create table announcements (
  id uuid primary key default gen_random_uuid(), title text not null, body text not null, title_es text, body_es text,
  audiences role_t[] not null, urgent boolean not null default false,
  author_id uuid not null references people(id), created_at timestamptz not null default now());
create table threads (
  id uuid primary key default gen_random_uuid(), guardian_id uuid not null references people(id), teacher_id uuid not null references people(id),
  student_id uuid not null references people(id), unique (guardian_id, teacher_id, student_id));
create table messages (
  id uuid primary key default gen_random_uuid(), thread_id uuid not null references threads(id) on delete cascade,
  author_id uuid not null references people(id), body text not null check (length(body) <= 1000),
  read_at timestamptz, created_at timestamptz not null default now());

-- ---------- groups ---------------------------------------------------
-- Graduating class, counselor, and program groups are computed. Staff can add their own.
create table groups (id uuid primary key default gen_random_uuid(), name text not null, created_by uuid not null references people(id), created_at timestamptz not null default now());
create table group_members (group_id uuid references groups(id) on delete cascade, student_id uuid references people(id) on delete cascade, primary key (group_id, student_id));
create table group_messages (
  id uuid primary key default gen_random_uuid(), group_key text not null, group_name text not null,
  recipients uuid[] not null, to_families boolean not null default false, body text not null,
  author_id uuid not null references people(id), created_at timestamptz not null default now());

-- ---------- after school ---------------------------------------------
create table activities (
  id uuid primary key default gen_random_uuid(), name text not null, description text not null default '',
  teacher_id uuid not null references people(id), days text[] not null, starts time not null, ends time not null check (ends > starts),
  room text not null, capacity int not null check (capacity > 0), open boolean not null default true);
create table activity_members (activity_id uuid references activities(id) on delete cascade, student_id uuid references people(id) on delete cascade, primary key (activity_id, student_id));
create table activity_attendance (activity_id uuid references activities(id) on delete cascade, student_id uuid references people(id) on delete cascade, day date not null, primary key (activity_id, student_id, day));
create table activity_messages (id uuid primary key default gen_random_uuid(), activity_id uuid references activities(id) on delete cascade, body text not null, created_at timestamptz not null default now());
create function join_activity(act uuid) returns void language plpgsql security definer set search_path = public as $$
declare a activities;
begin
  select * into a from activities where id = act for update;
  if my_role() <> 'student' or not a.open or (select count(*) from activity_members where activity_id = act) >= a.capacity then
    raise exception 'This activity is full or closed.'; end if;
  insert into activity_members values (act, me()) on conflict do nothing;
end $$;

-- ---------- counselors -----------------------------------------------
create table meetings (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references people(id) on delete cascade,
  counselor_id uuid not null references people(id), reason text not null, status text not null default 'asked' check (status in ('asked','set','done')),
  meets_at timestamptz, created_at timestamptz not null default now());

-- ---------- activity log ---------------------------------------------
create table audit_log (id bigint generated always as identity primary key, actor uuid references people(id), action text not null, at timestamptz not null default now());

-- =====================================================================
-- Row level security: nothing is readable or writable unless a policy says so.
-- =====================================================================
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop; end $$;

-- people: yourself, your students, your children, your teachers; staff see staff; admin and IT see everyone
create policy see_people on people for select using (
  id = me() or can_see_student(id) or (is_staff() and role in ('teacher','counselor','administrator','it'))
  or (my_role() in ('student','parent') and role in ('teacher','counselor'))
  or (my_role() = 'teacher' and role = 'parent' and exists (select 1 from guardian_links g where g.guardian_id = people.id and g.status = 'verified' and teaches(g.student_id))));
create policy it_people on people for all using (my_role() = 'it') with check (my_role() = 'it');
create policy own_lang on people for update using (id = me()) with check (id = me() and role = my_role());

create policy see_classes on classes for select using (in_class(id) or is_staff() or exists (select 1 from enrollments e where e.class_id = classes.id and guards(e.student_id)));
create policy it_classes on classes for all using (my_role() = 'it') with check (my_role() = 'it');
create policy see_enroll on enrollments for select using (can_see_student(student_id) or in_class(class_id));
create policy it_enroll on enrollments for all using (my_role() = 'it') with check (my_role() = 'it');
create policy see_links on guardian_links for select using (guardian_id = me() or my_role() in ('it','administrator'));
create policy it_links on guardian_links for all using (my_role() = 'it') with check (my_role() = 'it');

create policy read_bells on bell_schedules for select using (true);
create policy read_days on bell_days for select using (true);
create policy admin_days on bell_days for all using (is_admin()) with check (is_admin());
create policy read_rules on pass_rules for select using (auth.uid() is not null);
create policy admin_rules on pass_rules for update using (is_admin()) with check (is_admin());
create policy admin_apart on keep_apart for all using (is_admin()) with check (is_admin());  -- never visible to students
create policy read_room on room_settings for select using (auth.uid() is not null);
create policy own_room on room_settings for all using (teacher_id = me()) with check (teacher_id = me());

-- passes: never parents (privacy). Changes only through the functions above.
create policy see_passes on passes for select using (
  student_id = me() or teacher_id = me() or my_role() = 'administrator'
  or (my_role() = 'counselor' and counsels(student_id)) or (my_role() = 'teacher' and teaches(student_id) and status = 'active'));
create policy see_iv on iv_passes for select using (student_id = me() or teacher_id = me() or teaches(student_id) or is_admin());
create policy ask_iv on iv_passes for insert with check (
  student_id = me() and my_role() = 'student' and status = 'pending'
  and exists (select 1 from people where id = teacher_id and role = 'teacher') and teacher_id is distinct from (select iv_teacher_id from people where id = me()));

create policy see_work on assignments for select using (in_class(class_id) or is_admin() or exists (select 1 from enrollments e where e.class_id = assignments.class_id and (guards(e.student_id) or counsels(e.student_id))));
create policy own_work on assignments for all using (exists (select 1 from classes where id = class_id and teacher_id = me())) with check (exists (select 1 from classes where id = class_id and teacher_id = me()));
create policy see_subs on submissions for select using (can_see_student(student_id));
create policy student_subs on submissions for insert with check (student_id = me() and status <> 'Done' and feedback is null);
create policy student_subs_up on submissions for update using (student_id = me() and status <> 'Done') with check (student_id = me() and status <> 'Done');
create policy teacher_subs on submissions for all using (exists (select 1 from assignments a join classes c on c.id = a.class_id where a.id = assignment_id and c.teacher_id = me()))
  with check (exists (select 1 from assignments a join classes c on c.id = a.class_id where a.id = assignment_id and c.teacher_id = me()));
-- check-in details are for teachers; parents only learn whether one happened (see checked_in_today)
create policy see_checkins on checkins for select using (student_id = me() or teaches(student_id) or counsels(student_id));
create policy write_checkin on checkins for insert with check (student_id = me() and day = current_date);
create function checked_in_today(s uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select case when can_see_student(s) then exists (select 1 from checkins where student_id = s and day = current_date) end $$;
create policy read_skills on skills for select using (auth.uid() is not null);
create policy see_signoffs on skill_signoffs for select using (can_see_student(student_id));
create policy teacher_signoffs on skill_signoffs for all using (my_role() = 'teacher' and teaches(student_id)) with check (my_role() = 'teacher' and teaches(student_id) and signed_by = me());
create policy own_steps on project_steps for all using (student_id = me()) with check (student_id = me());
create policy see_steps on project_steps for select using (can_see_student(student_id));

create policy see_posts on posts for select using (in_class(class_id) or is_admin());
create policy write_posts on posts for insert with check (author_id = me() and (exists (select 1 from classes where id = class_id and teacher_id = me())
  or (in_class(class_id) and exists (select 1 from classes c join room_settings r on r.teacher_id = c.teacher_id where c.id = class_id and r.student_posts))));
create policy del_posts on posts for delete using (author_id = me() or exists (select 1 from classes where id = class_id and teacher_id = me()));
create policy see_comments on comments for select using (exists (select 1 from posts p where p.id = post_id and (in_class(p.class_id) or is_admin())));
create policy write_comments on comments for insert with check (author_id = me() and exists (select 1 from posts p join classes c on c.id = p.class_id
  where p.id = post_id and in_class(p.class_id) and (c.teacher_id = me() or coalesce((select comments_on from room_settings where teacher_id = c.teacher_id), true))));
create policy del_comments on comments for delete using (author_id = me() or exists (select 1 from posts p join classes c on c.id = p.class_id where p.id = post_id and c.teacher_id = me()));

create policy see_ann on announcements for select using (my_role() = any(audiences) or author_id = me() or is_admin());
create policy write_ann on announcements for insert with check (author_id = me() and is_admin());

create policy see_threads on threads for select using (guardian_id = me() or teacher_id = me());
create policy start_thread on threads for insert with check (guardian_id = me() and guards(student_id)
  and exists (select 1 from enrollments e join classes c on c.id = e.class_id where e.student_id = threads.student_id and c.teacher_id = threads.teacher_id));
create policy see_msgs on messages for select using (exists (select 1 from threads t where t.id = thread_id and me() in (t.guardian_id, t.teacher_id)));
create policy write_msgs on messages for insert with check (author_id = me() and exists (select 1 from threads t where t.id = thread_id and me() in (t.guardian_id, t.teacher_id)));

create policy see_groups on groups for select using (is_staff() or exists (select 1 from group_members m where m.group_id = id and m.student_id = me()));
create policy staff_groups on groups for all using (created_by = me() or is_admin()) with check (is_staff() and created_by = me());
create policy see_members on group_members for select using (is_staff() or student_id = me());
create policy staff_members on group_members for all using (exists (select 1 from groups g where g.id = group_id and (g.created_by = me() or is_admin())))
  with check (exists (select 1 from groups g where g.id = group_id and g.created_by = me()));
create policy see_gm on group_messages for select using (is_staff() or me() = any(recipients)
  or (to_families and exists (select 1 from guardian_links g where g.guardian_id = me() and g.status = 'verified' and g.student_id = any(recipients))));
create policy write_gm on group_messages for insert with check (author_id = me() and is_staff());

create policy see_acts on activities for select using (auth.uid() is not null and my_role() <> 'kiosk');
create policy own_acts on activities for all using (teacher_id = me()) with check (teacher_id = me() and my_role() = 'teacher');
create policy see_act_members on activity_members for select using (can_see_student(student_id) or exists (select 1 from activities a where a.id = activity_id and a.teacher_id = me()));
create policy leave_act on activity_members for delete using (student_id = me() or exists (select 1 from activities a where a.id = activity_id and a.teacher_id = me()));
create policy add_act on activity_members for insert with check (exists (select 1 from activities a where a.id = activity_id and a.teacher_id = me()));
create policy see_att on activity_attendance for select using (can_see_student(student_id) or exists (select 1 from activities a where a.id = activity_id and a.teacher_id = me()));
create policy own_att on activity_attendance for all using (exists (select 1 from activities a where a.id = activity_id and a.teacher_id = me()))
  with check (exists (select 1 from activities a where a.id = activity_id and a.teacher_id = me()));
create policy see_act_msgs on activity_messages for select using (exists (select 1 from activities a where a.id = activity_id and (a.teacher_id = me() or is_admin()))
  or exists (select 1 from activity_members m where m.activity_id = activity_messages.activity_id and (m.student_id = me() or guards(m.student_id))));
create policy write_act_msgs on activity_messages for insert with check (exists (select 1 from activities a where a.id = activity_id and a.teacher_id = me()));

-- meetings: the reason is between the student and their counselor only
create policy see_meet on meetings for select using (student_id = me() or counselor_id = me());
create policy ask_meet on meetings for insert with check (student_id = me() and counselor_id = (select counselor_id from people where id = me()) and status = 'asked');
create policy set_meet on meetings for update using (counselor_id = me()) with check (counselor_id = me());

create policy see_log on audit_log for select using (my_role() in ('it','administrator'));

-- Functions are callable by signed-in users only
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
