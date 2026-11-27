-- 0009_faculty_name_only.sql
-- Removes faculties.code and makes faculties.name unique.
-- Run this if you already applied 0005/0006 before the faculty-code removal.
-- Safe to run on fresh installs too (the column/constraint checks are idempotent).

begin;

-- The admin overview view references faculties.code, so drop it first.
drop view if exists public.admin_students_overview;

alter table public.faculties drop column if exists code;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.faculties'::regclass
      and conname = 'faculties_name_key'
  ) then
    alter table public.faculties add constraint faculties_name_key unique (name);
  end if;
end $$;

-- Recreate the admin overview without faculty_code.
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
  e.course_id,
  c.code as course_code,
  c.name as course_name,
  e.enrolled_at,
  case when e.id is null then 'Unenrolled' else 'Active' end as enrollment_status,
  c.credits as course_credits,
  d.id as department_id,
  d.code as department_code,
  d.name as department_name,
  f.id as faculty_id,
  f.name as faculty_name
from public.profiles p
join public.students s on s.id = p.id
left join public.enrollments e on e.student_id = s.id
left join public.courses c on c.id = e.course_id
left join public.departments d on d.id = c.department_id
left join public.faculties f on f.id = d.faculty_id
where p.role = 'student';

grant select on public.admin_students_overview to authenticated;

commit;
