-- 0003_rls.sql
-- Row Level Security for Student Portal.
-- RLS is enabled on EVERY table. Policies use is_admin() (security definer, fixed search_path).

begin;

-- Enable RLS
alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.courses enable row level security;
alter table public.units enable row level security;
alter table public.enrollments enable row level security;
alter table public.registrations enable row level security;
alter table public.announcements enable row level security;

-- Force RLS for table owners too? No: keep default; postgres/service role bypass as expected.
-- Service role used by serverless functions bypasses RLS; API handlers must verify admin.

-- PROFILES
drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_all on public.profiles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists profiles_student_select_own on public.profiles;
create policy profiles_student_select_own on public.profiles
  for select to authenticated
  using (id = auth.uid());

-- No student insert/update/delete policy: students cannot modify profile rows directly.
-- must_change_password is cleared only via clear_my_must_change_password() RPC.

-- STUDENTS
drop policy if exists students_admin_all on public.students;
create policy students_admin_all on public.students
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists students_student_select_own on public.students;
create policy students_student_select_own on public.students
  for select to authenticated
  using (id = auth.uid());

-- No student direct update policy. Phone/address updates go through update_my_contact() RPC.

-- COURSES
drop policy if exists courses_admin_all on public.courses;
create policy courses_admin_all on public.courses
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists courses_authenticated_select on public.courses;
create policy courses_authenticated_select on public.courses
  for select to authenticated
  using (auth.uid() is not null);

-- UNITS
drop policy if exists units_admin_all on public.units;
create policy units_admin_all on public.units
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists units_authenticated_select on public.units;
create policy units_authenticated_select on public.units
  for select to authenticated
  using (auth.uid() is not null);

-- ENROLLMENTS
drop policy if exists enrollments_admin_all on public.enrollments;
create policy enrollments_admin_all on public.enrollments
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists enrollments_student_select_own on public.enrollments;
create policy enrollments_student_select_own on public.enrollments
  for select to authenticated
  using (student_id = auth.uid());

-- REGISTRATIONS
drop policy if exists registrations_admin_all on public.registrations;
create policy registrations_admin_all on public.registrations
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists registrations_student_select_own on public.registrations;
create policy registrations_student_select_own on public.registrations
  for select to authenticated
  using (student_id = auth.uid());

-- Amendment C: student insert must work under RLS. We check ownership and enrolled-course match.
-- The BEFORE INSERT trigger is SECURITY DEFINER and enforces the same rule as a DB-level guarantee.
drop policy if exists registrations_student_insert_own_course on public.registrations;
create policy registrations_student_insert_own_course on public.registrations
  for insert to authenticated
  with check (
    student_id = auth.uid()
    and exists (
      select 1
      from public.enrollments e
      join public.units u on u.course_id = e.course_id
      where e.student_id = auth.uid()
        and u.id = registrations.unit_id
    )
  );

drop policy if exists registrations_student_delete_own on public.registrations;
create policy registrations_student_delete_own on public.registrations
  for delete to authenticated
  using (student_id = auth.uid());

-- ANNOUNCEMENTS
drop policy if exists announcements_admin_all on public.announcements;
create policy announcements_admin_all on public.announcements
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists announcements_student_select_relevant on public.announcements;
create policy announcements_student_select_relevant on public.announcements
  for select to authenticated
  using (
    course_id is null
    or exists (
      select 1
      from public.enrollments e
      where e.student_id = auth.uid()
        and e.course_id = announcements.course_id
    )
  );

-- Grants: authenticated users can interact through RLS/API. Privileges are still bounded by policies.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.students to authenticated;
grant select, insert, update, delete on public.courses to authenticated;
grant select, insert, update, delete on public.units to authenticated;
grant select, insert, update, delete on public.enrollments to authenticated;
grant select, insert, update, delete on public.registrations to authenticated;
grant select, insert, update, delete on public.announcements to authenticated;

commit;
