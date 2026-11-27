-- 0006_rls_hierarchy_lecturers.sql
-- RLS for faculties/departments/lecturer_courses, lecturer read access,
-- and updated admin/lecturer views.

begin;

-- ---------------------------------------------------------------------------
-- Helpers (security definer + fixed search_path to avoid recursive RLS)
-- ---------------------------------------------------------------------------
create or replace function public.is_lecturer()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'lecturer'
  );
$$;

create or replace function public.lecturer_teaches_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.lecturer_courses lc
    where lc.lecturer_id = auth.uid()
      and lc.course_id = p_course_id
  );
$$;

create or replace function public.lecturer_teaches_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.enrollments e
    join public.lecturer_courses lc on lc.course_id = e.course_id
    where e.student_id = p_student_id
      and lc.lecturer_id = auth.uid()
  );
$$;

revoke all on function public.is_lecturer() from public;
revoke all on function public.lecturer_teaches_course(uuid) from public;
revoke all on function public.lecturer_teaches_student(uuid) from public;
grant execute on function public.is_lecturer() to authenticated;
grant execute on function public.lecturer_teaches_course(uuid) to authenticated;
grant execute on function public.lecturer_teaches_student(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS on new tables
-- ---------------------------------------------------------------------------
alter table public.faculties enable row level security;
alter table public.departments enable row level security;
alter table public.lecturer_courses enable row level security;

-- Faculties
drop policy if exists faculties_admin_all on public.faculties;
create policy faculties_admin_all on public.faculties
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists faculties_authenticated_select on public.faculties;
create policy faculties_authenticated_select on public.faculties
  for select to authenticated
  using (auth.uid() is not null);

-- Departments
drop policy if exists departments_admin_all on public.departments;
create policy departments_admin_all on public.departments
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists departments_authenticated_select on public.departments;
create policy departments_authenticated_select on public.departments
  for select to authenticated
  using (auth.uid() is not null);

-- Lecturer assignments
drop policy if exists lecturer_courses_admin_all on public.lecturer_courses;
create policy lecturer_courses_admin_all on public.lecturer_courses
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists lecturer_courses_lecturer_select_own on public.lecturer_courses;
create policy lecturer_courses_lecturer_select_own on public.lecturer_courses
  for select to authenticated
  using (lecturer_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Lecturer read access to students in their assigned courses
-- ---------------------------------------------------------------------------
drop policy if exists profiles_lecturer_select_assigned on public.profiles;
create policy profiles_lecturer_select_assigned on public.profiles
  for select to authenticated
  using (public.lecturer_teaches_student(id));

drop policy if exists students_lecturer_select_assigned on public.students;
create policy students_lecturer_select_assigned on public.students
  for select to authenticated
  using (public.lecturer_teaches_student(id));

drop policy if exists enrollments_lecturer_select_assigned on public.enrollments;
create policy enrollments_lecturer_select_assigned on public.enrollments
  for select to authenticated
  using (public.lecturer_teaches_course(course_id));

drop policy if exists registrations_lecturer_select_assigned on public.registrations;
create policy registrations_lecturer_select_assigned on public.registrations
  for select to authenticated
  using (public.lecturer_teaches_student(student_id));

drop policy if exists announcements_lecturer_select_relevant on public.announcements;
create policy announcements_lecturer_select_relevant on public.announcements
  for select to authenticated
  using (
    course_id is null
    or public.lecturer_teaches_course(course_id)
  );

-- ---------------------------------------------------------------------------
-- Admin students overview: include department/faculty and course credits
-- ---------------------------------------------------------------------------
drop view if exists public.admin_students_overview;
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
  f.code as faculty_code,
  f.name as faculty_name
from public.profiles p
join public.students s on s.id = p.id
left join public.enrollments e on e.student_id = s.id
left join public.courses c on c.id = e.course_id
left join public.departments d on d.id = c.department_id
left join public.faculties f on f.id = d.faculty_id
where p.role = 'student';

grant select on public.admin_students_overview to authenticated;

-- ---------------------------------------------------------------------------
-- Lecturer students view (security_invoker: underlying RLS still applies)
-- ---------------------------------------------------------------------------
drop view if exists public.lecturer_students_overview;
create view public.lecturer_students_overview
with (security_invoker = true)
as
select
  lc.lecturer_id,
  c.id as course_id,
  c.code as course_code,
  c.name as course_name,
  s.id as student_id,
  p.full_name,
  p.email,
  s.student_number,
  e.enrolled_at
from public.lecturer_courses lc
join public.courses c on c.id = lc.course_id
join public.enrollments e on e.course_id = lc.course_id
join public.students s on s.id = e.student_id
join public.profiles p on p.id = s.id;

grant select on public.lecturer_students_overview to authenticated;

-- ---------------------------------------------------------------------------
-- Grants for new tables
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.faculties to authenticated;
grant select, insert, update, delete on public.departments to authenticated;
grant select, insert, update, delete on public.lecturer_courses to authenticated;

commit;
