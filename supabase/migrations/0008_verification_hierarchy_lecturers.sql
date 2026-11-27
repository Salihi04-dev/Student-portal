-- 0008_verification_hierarchy_lecturers.sql
-- Verification queries for faculties/departments, course credits, and lecturer access.

-- 1) New tables exist and have RLS enabled
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in ('faculties','departments','lecturer_courses')
order by tablename;
-- Expected: rowsecurity = true for all 3.

-- 2) Courses have department_id and credits
select column_name, is_nullable, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'courses'
  and column_name in ('department_id','credits')
order by column_name;
-- After 0007: department_id is_nullable = NO.

-- 3) No orphan courses / departments
select count(*) as courses_without_department
from public.courses where department_id is null;

select count(*) as departments_without_faculty
from public.departments d
left join public.faculties f on f.id = d.faculty_id
where f.id is null;

-- 4) Credits check constraint
select conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.courses'::regclass
  and conname = 'courses_credits_check';

-- 5) Role constraint includes lecturer
select pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.profiles'::regclass
  and conname = 'profiles_role_check';

-- 6) Lecturer policies exist
select tablename, policyname, cmd
from pg_policies
where schemaname = 'public'
  and policyname like '%lecturer%'
order by tablename, policyname;

-- 7) Lecturer assignment role trigger
select tgname, tgrelid::regclass
from pg_trigger
where tgname = 'lecturer_courses_enforce_role' and not tgisinternal;

-- 8) Manual access checks (run with lecturer JWT via API/client):
--   Lecturer can select only students enrolled in assigned courses.
--   Lecturer cannot insert/update/delete students, courses, units, enrollments, registrations, announcements.
--   Lecturer cannot see students from unassigned courses.
--   Student cannot read faculties? (allowed read-only) but cannot write them.
--   Admin can CRUD faculties/departments and assign lecturer_courses.

-- 9) Sanity: lecturer students view returns rows only for assignments
select lecturer_id, course_code, student_id, full_name
from public.lecturer_students_overview
limit 20;
