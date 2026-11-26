-- 0002_functions.sql
-- Functions, triggers, views, and grants for Student Portal.
-- Amendment D: profiles.must_change_password is a UX gate, not a security boundary.
-- Do not rely on it for authorization. RLS and security-definer checks enforce access.

begin;

-- Admin helper. SECURITY DEFINER avoids recursive RLS checks on profiles.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Student-safe contact update. RLS cannot restrict columns; this RPC limits updates to phone/address.
create or replace function public.update_my_contact(p_phone text default null, p_address text default null)
returns public.students
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student public.students;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'student'
  ) then
    raise exception 'Only students can update contact details';
  end if;

  update public.students
  set
    phone = nullif(trim(p_phone), ''),
    address = nullif(trim(p_address), '')
  where id = auth.uid()
  returning * into v_student;

  if v_student.id is null then
    raise exception 'Student record not found';
  end if;

  return v_student;
end;
$$;

revoke all on function public.update_my_contact(text, text) from public;
grant execute on function public.update_my_contact(text, text) to authenticated;

-- Clears the must-change-password UX gate after the client has updated the Auth password.
create or replace function public.clear_my_must_change_password()
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  update public.profiles
  set must_change_password = false
  where id = auth.uid()
  returning * into v_profile;

  if v_profile.id is null then
    raise exception 'Profile not found';
  end if;

  return v_profile;
end;
$$;

revoke all on function public.clear_my_must_change_password() from public;
grant execute on function public.clear_my_must_change_password() to authenticated;

-- Registration must belong to student's enrolled course. Works for admin and student inserts.
-- SECURITY DEFINER lets the trigger read enrollment/unit context even when RLS would hide rows.
create or replace function public.enforce_registration_course()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enrolled_course_id uuid;
  v_unit_course_id uuid;
begin
  select e.course_id into v_enrolled_course_id
  from public.enrollments e
  where e.student_id = new.student_id;

  if v_enrolled_course_id is null then
    raise exception 'Student is not enrolled in a course';
  end if;

  select u.course_id into v_unit_course_id
  from public.units u
  where u.id = new.unit_id;

  if v_unit_course_id is null then
    raise exception 'Unit not found';
  end if;

  if v_unit_course_id <> v_enrolled_course_id then
    raise exception 'Unit does not belong to the student''s enrolled course';
  end if;

  return new;
end;
$$;

drop trigger if exists registrations_enforce_course on public.registrations;
create trigger registrations_enforce_course
before insert or update of student_id, unit_id on public.registrations
for each row execute function public.enforce_registration_course();

-- Amendment A: any enrollment.course_id change removes registrations outside the new course.
-- This applies to direct table updates and RPC-driven updates.
create or replace function public.cleanup_registrations_on_enrollment_course_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.course_id is distinct from old.course_id then
    delete from public.registrations r
    using public.units u
    where r.student_id = new.student_id
      and r.unit_id = u.id
      and u.course_id <> new.course_id;
  end if;
  return new;
end;
$$;

drop trigger if exists enrollments_cleanup_registrations on public.enrollments;
create trigger enrollments_cleanup_registrations
after update of course_id on public.enrollments
for each row execute function public.cleanup_registrations_on_enrollment_course_change();

-- Amendment A, documented choice for enrollment deletion:
-- If an enrollment row is deleted, registrations are KEPT. Registrations remain tied to the student and unit;
-- the student becomes unenrolled (no current course). Because registration inserts require an active enrollment,
-- the student cannot add new registrations until re-enrolled. On re-enrollment, the course-change cleanup trigger
-- will remove registrations that are outside the newly enrolled course.
-- This choice avoids destructive data loss on accidental unenrollment while still enforcing course consistency.

-- Canonical admin course assignment. Atomic: upsert enrollment; cleanup trigger handles old-course registrations.
create or replace function public.admin_set_student_course(p_student_id uuid, p_course_id uuid)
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

  if not exists (select 1 from public.courses c where c.id = p_course_id) then
    raise exception 'Course not found';
  end if;

  insert into public.enrollments (student_id, course_id, enrolled_by)
  values (p_student_id, p_course_id, auth.uid())
  on conflict (student_id)
  do update set
    course_id = excluded.course_id,
    enrolled_by = excluded.enrolled_by,
    updated_at = now()
  returning * into v_enrollment;

  return v_enrollment;
end;
$$;

revoke all on function public.admin_set_student_course(uuid, uuid) from public;
grant execute on function public.admin_set_student_course(uuid, uuid) to authenticated;

-- Amendment B: admin-facing students overview. security_invoker keeps querying user's RLS in effect.
create or replace view public.admin_students_overview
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
  e.course_id,
  c.code as course_code,
  c.name as course_name,
  e.enrolled_at,
  case when e.id is null then 'Unenrolled' else 'Active' end as enrollment_status
from public.profiles p
join public.students s on s.id = p.id
left join public.enrollments e on e.student_id = s.id
left join public.courses c on c.id = e.course_id
where p.role = 'student';

grant select on public.admin_students_overview to authenticated;

-- Amendment B: dashboard stats RPC for admin dashboard.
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
    'total_courses', (select count(*) from public.courses),
    'total_units', (select count(*) from public.units),
    'total_enrollments', (select count(*) from public.enrollments)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_dashboard_stats() from public;
grant execute on function public.admin_dashboard_stats() to authenticated;

-- Amendment B: students per course for dashboard chart.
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
  select c.id, c.code, c.name, count(e.student_id)::bigint as student_count
  from public.courses c
  left join public.enrollments e on e.course_id = c.id
  group by c.id, c.code, c.name
  order by c.name asc;
end;
$$;

revoke all on function public.admin_students_per_course() from public;
grant execute on function public.admin_students_per_course() to authenticated;

-- Amendment B: recent enrollments for dashboard.
create or replace function public.admin_recent_enrollments(p_limit integer default 5)
returns table(
  enrollment_id uuid,
  enrolled_at timestamptz,
  student_id uuid,
  student_name text,
  student_email text,
  course_id uuid,
  course_code text,
  course_name text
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
    c.id,
    c.code,
    c.name
  from public.enrollments e
  join public.students s on s.id = e.student_id
  join public.profiles p on p.id = s.id
  join public.courses c on c.id = e.course_id
  order by e.enrolled_at desc
  limit greatest(1, least(coalesce(p_limit, 5), 20));
end;
$$;

revoke all on function public.admin_recent_enrollments(integer) from public;
grant execute on function public.admin_recent_enrollments(integer) to authenticated;

commit;
