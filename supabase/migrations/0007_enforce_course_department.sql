-- 0007_enforce_course_department.sql
-- Run ONLY after every existing course has a department assigned.
-- Check first:
--   select id, code, name from public.courses where department_id is null;
-- If that returns rows, assign them in the admin UI (Courses -> Edit) before running this file.
--
-- This makes "no course without a department" a hard database guarantee.
-- The BEFORE INSERT/UPDATE trigger from 0005 already blocks new nulls.

begin;

alter table public.courses alter column department_id set not null;

commit;
