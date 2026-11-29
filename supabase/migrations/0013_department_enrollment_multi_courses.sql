-- 0013_department_enrollment_multi_courses.sql
-- Restructures the academic model:
--   College -> Department -> Course (subject)
--
-- A student belongs to ONE department and registers for MULTIPLE courses
-- offered by that department, per session and semester.
--
-- The old "course enrolment + units" model is removed:
--   * enrollments.course_id is kept as a nullable legacy column for
--     compatibility with earlier migrations, but is no longer used.
--   * enrollments.department_id becomes the real assignment.
--   * public.registrations and public.units are dropped.
--   * public.course_registrations replaces them.
--
-- Run after 0012. Safe to re-run.

begin;

-- ---------------------------------------------------------------------------
-- 1. Drop views/functions/triggers that depend on the old model
-- ---------------------------------------------------------------------------
drop view if exists public.admin_students_overview;
drop view if exists public.lecturer_students_overview;

-- Drop the old units/registrations tables first. This removes the
-- registrations_enforce_course trigger, which otherwise blocks dropping
-- enforce_registration_course(). Nothing below reads these tables, and
-- IF EXISTS keeps the migration re-runnable.
drop table if exists public.registrations cascade;
drop table if exists public.units cascade;

drop trigger if exists enrollments_cleanup_registrations on public.enrollments;
drop function if exists public.cleanup_registrations_on_enrollment_course_change();
drop function if exists public.enforce_registration_course();
drop function if exists public.admin_set_student_course(uuid, uuid);
-- NOTE: student_enrolled_in_course() is referenced by the results policies.
-- It is updated in place in section 6 instead of being dropped here.
-- These return different column sets than the old versions, so they must be
-- dropped before being recreated.
drop function if exists public.admin_recent_enrollments(integer);
drop function if exists public.admin_dashboard_stats();
drop function if exists public.admin_students_per_course();

-- Policies that referenced the old columns.
drop policy if exists enrollments_lecturer_select_assigned on public.enrollments;
drop policy if exists announcements_student_select_relevant on public.announcements;
drop policy if exists announcements_lecturer_select_relevant on public.announcements;

-- ---------------------------------------------------------------------------
-- 2. Enrollments become department assignments
-- ---------------------------------------------------------------------------
alter table public.enrollments add column if not exists department_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'enrollments_department_id_fkey'
  ) then
    alter table public.enrollments
      add constraint enrollments_department_id_fkey
      foreign key (department_id) references public.departments(id) on delete restrict;
  end if;
end $$;

create index if not exists enrollments_department_id_idx on public.enrollments(department_id);

-- The legacy course_id column is no longer required.
alter table public.enrollments alter column course_id drop not null;

-- Backfill the department from the legacy course where possible.
update public.enrollments e
set department_id = c.department_id
from public.courses c
where e.course_id = c.id
  and e.department_id is null;

-- New and updated enrollments must have a department.
create or replace function public.enforce_enrollment_department()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.department_id is null then
    raise exception 'Student must be enrolled in a department';
  end if;
  return new;
end;
$$;

drop trigger if exists enrollments_enforce_department on public.enrollments;
create trigger enrollments_enforce_department
before insert or update of department_id on public.enrollments
for each row execute function public.enforce_enrollment_department();

-- ---------------------------------------------------------------------------
-- 3. Course registrations: many courses per student, per session/semester
-- ---------------------------------------------------------------------------
create table if not exists public.course_registrations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete restrict,
  session text not null check (char_length(trim(session)) > 0),
  semester text not null check (semester in ('First', 'Second')),
  registered_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (student_id, course_id, session, semester)
);

create index if not exists course_registrations_student_id_idx on public.course_registrations(student_id);
create index if not exists course_registrations_course_id_idx on public.course_registrations(course_id);
create index if not exists course_registrations_session_idx on public.course_registrations(session, semester);

-- A registration must be for a course in the student's department.
create or replace function public.enforce_course_registration_department()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_department_id uuid;
  v_course_department_id uuid;
begin
  select e.department_id into v_department_id
  from public.enrollments e
  where e.student_id = new.student_id;

  if v_department_id is null then
    raise exception 'Student is not enrolled in a department';
  end if;

  select c.department_id into v_course_department_id
  from public.courses c
  where c.id = new.course_id;

  if v_course_department_id is null then
    raise exception 'Course not found';
  end if;

  if v_course_department_id <> v_department_id then
    raise exception 'Course does not belong to the student''s department';
  end if;

  return new;
end;
$$;

drop trigger if exists course_registrations_enforce_department on public.course_registrations;
create trigger course_registrations_enforce_department
before insert or update of student_id, course_id on public.course_registrations
for each row execute function public.enforce_course_registration_department();

-- Changing a student's department removes registrations outside that department.
create or replace function public.cleanup_registrations_on_department_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.department_id is distinct from old.department_id then
    delete from public.course_registrations cr
    using public.courses c
    where cr.student_id = new.student_id
      and cr.course_id = c.id
      and c.department_id <> new.department_id;
  end if;
  return new;
end;
$$;

drop trigger if exists enrollments_cleanup_registrations on public.enrollments;
create trigger enrollments_cleanup_registrations
after update of department_id on public.enrollments
for each row execute function public.cleanup_registrations_on_department_change();

-- ---------------------------------------------------------------------------
-- 4. Backfill registrations from the old model and from existing results
-- ---------------------------------------------------------------------------
insert into public.course_registrations (student_id, course_id, session, semester, registered_by)
select
  e.student_id,
  e.course_id,
  case
    when extract(month from now()) >= 8
      then extract(year from now())::int || '/' || (extract(year from now())::int + 1)
    else (extract(year from now())::int - 1) || '/' || extract(year from now())::int
  end,
  'First',
  e.enrolled_by
from public.enrollments e
join public.courses c on c.id = e.course_id
where e.course_id is not null
on conflict (student_id, course_id, session, semester) do nothing;

do $$
begin
  if to_regclass('public.results') is not null then
    insert into public.course_registrations (student_id, course_id, session, semester, registered_by)
    select r.student_id, r.course_id, r.session, r.semester, r.created_by
    from public.results r
    join public.enrollments e on e.student_id = r.student_id
    join public.courses c on c.id = r.course_id and c.department_id = e.department_id
    on conflict (student_id, course_id, session, semester) do nothing;
  end if;
end $$;

-- Retire the legacy course_id column data now that department_id and the
-- registrations have been backfilled. The column stays for compatibility but
-- no longer holds or blocks anything.
update public.enrollments
set course_id = null
where course_id is not null;

-- ---------------------------------------------------------------------------
-- 5. The old units/registrations tables were dropped in section 1.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 6. Helpers used by RLS and results
-- ---------------------------------------------------------------------------
create or replace function public.student_department_id(p_student_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select e.department_id
  from public.enrollments e
  where e.student_id = p_student_id;
$$;

revoke all on function public.student_department_id(uuid) from public;
grant execute on function public.student_department_id(uuid) to authenticated;

create or replace function public.student_can_register_course(p_student_id uuid, p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.enrollments e
    join public.courses c on c.id = p_course_id
    where e.student_id = p_student_id
      and e.department_id = c.department_id
  );
$$;

revoke all on function public.student_can_register_course(uuid, uuid) from public;
grant execute on function public.student_can_register_course(uuid, uuid) to authenticated;

create or replace function public.student_enrolled_in_course(p_student_id uuid, p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.course_registrations cr
    where cr.student_id = p_student_id
      and cr.course_id = p_course_id
  );
$$;

revoke all on function public.student_enrolled_in_course(uuid, uuid) from public;
grant execute on function public.student_enrolled_in_course(uuid, uuid) to authenticated;

create or replace function public.lecturer_teaches_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.course_registrations cr
    join public.lecturer_courses lc on lc.course_id = cr.course_id
    where cr.student_id = p_student_id
      and lc.lecturer_id = auth.uid()
  );
$$;

revoke all on function public.lecturer_teaches_student(uuid) from public;
grant execute on function public.lecturer_teaches_student(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. RLS for course_registrations
-- ---------------------------------------------------------------------------
alter table public.course_registrations enable row level security;

drop policy if exists course_registrations_admin_all on public.course_registrations;
create policy course_registrations_admin_all on public.course_registrations
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists course_registrations_student_select_own on public.course_registrations;
create policy course_registrations_student_select_own on public.course_registrations
  for select to authenticated
  using (student_id = auth.uid());

drop policy if exists course_registrations_student_insert_own on public.course_registrations;
create policy course_registrations_student_insert_own on public.course_registrations
  for insert to authenticated
  with check (
    student_id = auth.uid()
    and (registered_by is null or registered_by = auth.uid())
    and public.student_can_register_course(auth.uid(), course_id)
  );

drop policy if exists course_registrations_student_delete_own on public.course_registrations;
create policy course_registrations_student_delete_own on public.course_registrations
  for delete to authenticated
  using (student_id = auth.uid());

drop policy if exists course_registrations_lecturer_select_assigned on public.course_registrations;
create policy course_registrations_lecturer_select_assigned on public.course_registrations
  for select to authenticated
  using (public.lecturer_teaches_course(course_id));

grant select, insert, update, delete on public.course_registrations to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Lecturer read access to students registered in their courses
-- ---------------------------------------------------------------------------
drop policy if exists enrollments_lecturer_select_assigned on public.enrollments;
create policy enrollments_lecturer_select_assigned on public.enrollments
  for select to authenticated
  using (
    exists (
      select 1
      from public.course_registrations cr
      where cr.student_id = enrollments.student_id
        and public.lecturer_teaches_course(cr.course_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 9. Announcement policies use course registrations
-- ---------------------------------------------------------------------------
create policy announcements_student_select_relevant on public.announcements
  for select to authenticated
  using (
    public.is_student()
    and (
      (audience = 'everyone' and course_id is null)
      or (
        audience = 'students'
        and (
          course_id is null
          or exists (
            select 1
            from public.course_registrations cr
            where cr.student_id = auth.uid()
              and cr.course_id = announcements.course_id
          )
        )
      )
    )
  );

create policy announcements_lecturer_select_relevant on public.announcements
  for select to authenticated
  using (
    public.is_lecturer()
    and (
      audience = 'lecturers'
      or (audience = 'everyone' and course_id is null)
    )
  );

-- ---------------------------------------------------------------------------
-- 10. Admin assignment RPC: one department per student
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_student_department(p_student_id uuid, p_department_id uuid)
returns public.enrollments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enrollment public.enrollments;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if not exists (select 1 from public.students s where s.id = p_student_id) then
    raise exception 'Student not found';
  end if;

  if not exists (select 1 from public.departments d where d.id = p_department_id) then
    raise exception 'Department not found';
  end if;

  insert into public.enrollments (student_id, department_id, enrolled_by)
  values (p_student_id, p_department_id, auth.uid())
  on conflict (student_id)
  do update set
    department_id = excluded.department_id,
    enrolled_by = excluded.enrolled_by,
    updated_at = now()
  returning * into v_enrollment;

  return v_enrollment;
end;
$$;

revoke all on function public.admin_set_student_department(uuid, uuid) from public;
grant execute on function public.admin_set_student_department(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 11. Read models and dashboard functions
-- ---------------------------------------------------------------------------
create view public.admin_students_overview
with (security_invoker = true)
as
select
  p.id,
  p.full_name,
  p.email,
  p.role,
  p.must_change_password,
  p.created_at as profile_created_at,
  s.student_number,
  s.phone,
  s.address,
  e.id as enrollment_id,
  e.department_id,
  d.code as department_code,
  d.name as department_name,
  f.id as faculty_id,
  f.name as faculty_name,
  e.enrolled_at,
  case when e.id is null then 'Unenrolled' else 'Active' end as enrollment_status,
  coalesce(rc.registered_courses, 0)::int as registered_courses
from public.profiles p
join public.students s on s.id = p.id
left join public.enrollments e on e.student_id = s.id
left join public.departments d on d.id = e.department_id
left join public.faculties f on f.id = d.faculty_id
left join (
  select student_id, count(*) as registered_courses
  from public.course_registrations
  group by student_id
) rc on rc.student_id = s.id
where p.role = 'student';

grant select on public.admin_students_overview to authenticated;

create view public.lecturer_students_overview
with (security_invoker = true)
as
select
  lc.lecturer_id,
  c.id as course_id,
  c.code as course_code,
  c.name as course_name,
  cr.student_id,
  p.full_name,
  p.email,
  s.student_number,
  cr.session,
  cr.semester,
  cr.created_at as registered_at
from public.lecturer_courses lc
join public.courses c on c.id = lc.course_id
join public.course_registrations cr on cr.course_id = c.id
join public.students s on s.id = cr.student_id
join public.profiles p on p.id = s.id;

grant select on public.lecturer_students_overview to authenticated;

create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select jsonb_build_object(
    'total_students', (select count(*) from public.students),
    'total_departments', (select count(*) from public.departments),
    'total_courses', (select count(*) from public.courses),
    'total_enrollments', (select count(*) from public.enrollments),
    'total_registrations', (select count(*) from public.course_registrations)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_dashboard_stats() from public;
grant execute on function public.admin_dashboard_stats() to authenticated;

create or replace function public.admin_students_per_course()
returns table(course_id uuid, course_code text, course_name text, student_count bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  return query
  select
    c.id,
    c.code,
    c.name,
    count(distinct cr.student_id)::bigint as student_count
  from public.courses c
  left join public.course_registrations cr on cr.course_id = c.id
  group by c.id, c.code, c.name
  order by c.name asc;
end;
$$;

revoke all on function public.admin_students_per_course() from public;
grant execute on function public.admin_students_per_course() to authenticated;

create or replace function public.admin_recent_enrollments(p_limit integer default 5)
returns table(
  enrollment_id uuid,
  enrolled_at timestamptz,
  student_id uuid,
  student_name text,
  student_email text,
  department_id uuid,
  department_code text,
  department_name text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  return query
  select
    e.id,
    e.enrolled_at,
    s.id,
    p.full_name,
    p.email,
    d.id,
    d.code,
    d.name
  from public.enrollments e
  join public.students s on s.id = e.student_id
  join public.profiles p on p.id = s.id
  join public.departments d on d.id = e.department_id
  order by e.enrolled_at desc
  limit greatest(1, least(coalesce(p_limit, 5), 20));
end;
$$;

revoke all on function public.admin_recent_enrollments(integer) from public;
grant execute on function public.admin_recent_enrollments(integer) to authenticated;

commit;
