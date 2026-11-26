-- 0004_verification.sql
-- Verification queries for Student Portal. Run manually in Supabase SQL editor.
-- Some checks are descriptive; run them after creating admin and at least two students.

-- 1) RLS enabled on every table
select schemaname, tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in ('profiles','students','courses','units','enrollments','registrations','announcements')
order by tablename;
-- Expected: rowsecurity = true for all 7.

-- 2) Policies exist
select tablename, policyname, permissive, roles, cmd
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- 3) is_admin exists as SECURITY DEFINER with fixed search_path
select p.proname, p.prosecdef, pg_get_function_identity_arguments(p.oid) as args
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'is_admin';
-- Expected: prosecdef = true.

-- 4) Registration trigger exists (DB enforcement, not UI-only)
select tgname, tgrelid::regclass, tgenabled
from pg_trigger
where tgname in ('registrations_enforce_course', 'enrollments_cleanup_registrations')
  and not tgisinternal;

-- 5) Amendment A behavior check (run as privileged SQL editor role).
-- Setup example (replace UUIDs):
--   insert into enrollments(student_id, course_id) values ('<student>', '<courseA>');
--   insert into registrations(student_id, unit_id) values ('<student>', '<unitInCourseA>');
--   update enrollments set course_id = '<courseB>' where student_id = '<student>';
--   select * from registrations where student_id = '<student>';
-- Expected: registrations for units outside courseB are removed by trigger.

-- 6) Amendment A deletion choice check:
--   delete from enrollments where student_id = '<student>';
--   select * from registrations where student_id = '<student>';
-- Expected: registrations remain (documented choice). Student cannot insert new registrations until re-enrolled.
-- On re-enrollment, course-change cleanup trigger removes registrations outside the new course.

-- 7) Admin bootstrap template (after creating auth user in Supabase Auth UI):
-- Replace values before running.
-- insert into public.profiles (id, role, full_name, email, must_change_password)
-- values ('<AUTH_USER_UUID>', 'admin', 'Portal Admin', 'admin@example.com', false)
-- on conflict (id) do update set role = excluded.role, full_name = excluded.full_name, email = excluded.email, must_change_password = false;

-- 8) Student data isolation sanity checks (manual, using Supabase API with student JWTs):
-- As student A, query profiles/students/enrollments/registrations for student B IDs: expect empty/error due to RLS.
-- As student A, attempt insert into registrations for student B: expect RLS error.
-- As student A, attempt insert registration for unit outside enrolled course: expect RLS/trigger error.
-- As student A, attempt direct update profiles set full_name/email/role/must_change_password: expect no permitted rows.

-- 9) Admin view/RPC checks (as admin user):
-- select * from public.admin_students_overview limit 10;
-- select public.admin_dashboard_stats();
-- select * from public.admin_students_per_course();
-- select * from public.admin_recent_enrollments(5);
