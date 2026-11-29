-- 0012_auk_colleges_departments_courses.sql
-- Adds the four AUK colleges, their departments, and the verified course codes.
--
-- The application labels this level "College". The database table is still
-- public.faculties (and columns such as faculty_id) for compatibility with
-- earlier migrations.
--
-- Safe to re-run: colleges are matched by name, departments by
-- (faculty_id, code), and courses by code. Existing rows are updated.
--
-- Credits default to 3. Adjust individual course credits in Admin -> Courses
-- if the AUK handbook specifies a different value.

begin;

create temp table _auk_colleges (
  name text primary key,
  description text
) on commit drop;

insert into _auk_colleges (name, description) values
  ('College of Computing and Information Sciences', 'Computing, software, cybersecurity, and information technology programmes.'),
  ('College of Social and Management Sciences', 'Accounting, business, economics, political science, sociology, and related programmes.'),
  ('College of Natural and Applied Sciences', 'Biological sciences, chemistry, mathematics, statistics, physics, and biochemistry.'),
  ('College of Humanities', 'African languages, English, and Islamic studies programmes.');

create temp table _auk_departments (
  college_name text not null,
  code text not null,
  name text not null,
  description text,
  primary key (college_name, code)
) on commit drop;

insert into _auk_departments (college_name, code, name, description) values
  ('College of Computing and Information Sciences', 'CSC', 'Computer Science', 'Computer science programme.'),
  ('College of Computing and Information Sciences', 'CYB', 'Cyber Security', 'Cyber security programme.'),
  ('College of Computing and Information Sciences', 'IT', 'Information Technology', 'Information technology programme.'),
  ('College of Computing and Information Sciences', 'SWE', 'Software Engineering', 'Software engineering programme.'),
  ('College of Social and Management Sciences', 'ACC', 'Accounting', 'Accounting programme.'),
  ('College of Social and Management Sciences', 'BUS', 'Business Administration', 'Business administration programme.'),
  ('College of Social and Management Sciences', 'ECO', 'Economics', 'Economics programme.'),
  ('College of Social and Management Sciences', 'POL', 'Political Science', 'Political science programme.'),
  ('College of Social and Management Sciences', 'SOC', 'Sociology', 'Sociology programme.'),
  ('College of Social and Management Sciences', 'PAD', 'Public Administration', 'Public administration programme.'),
  ('College of Social and Management Sciences', 'LIS', 'Library & Information Science', 'Library and information science programme.'),
  ('College of Natural and Applied Sciences', 'BIO', 'Biological Sciences', 'Biology and microbiology programmes.'),
  ('College of Natural and Applied Sciences', 'CHM', 'Chemistry', 'Chemistry programme.'),
  ('College of Natural and Applied Sciences', 'MTH', 'Mathematical Sciences', 'Mathematics and statistics programmes.'),
  ('College of Natural and Applied Sciences', 'PHY', 'Physics', 'Physics programme.'),
  ('College of Natural and Applied Sciences', 'BCH', 'Biochemistry', 'Biochemistry programme.'),
  ('College of Natural and Applied Sciences', 'SLT', 'Science Laboratory Technology', 'Science laboratory technology programme.'),
  ('College of Humanities', 'AFL', 'African Languages', 'Arabic and Hausa programmes.'),
  ('College of Humanities', 'ENG', 'English', 'English programme.'),
  ('College of Humanities', 'ISL', 'Islamic Studies', 'Islamic studies and Sharia programmes.');

create temp table _auk_courses (
  college_name text not null,
  department_code text not null,
  code text primary key,
  name text not null,
  credits integer not null default 3,
  description text
) on commit drop;

insert into _auk_courses (college_name, department_code, code, name, credits, description) values
  -- Computer Science (College of Computing and Information Sciences)
  ('College of Computing and Information Sciences', 'CSC', 'CSC 1201', 'Introduction to Computer Science', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 2223', 'Foundation of Sequential Programming', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 2314', 'Computer Hardware', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 3218', 'Compiler Construction', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 3312', 'Computer Architecture and Organization I', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 3314', 'System Analysis and Design', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 3316', 'Algorithm and Complexity Analysis', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 3317', 'Operational Research', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 3323', 'Survey of Programming Languages', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 3327', 'Structured Programming', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 4215', 'Computer System Performance Evaluation', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 4216', 'Formal Model of Computation', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 4221', 'Artificial Intelligence', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 4222', 'Data Communication & Network', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 4224', 'Computational Science and Numerical Methods', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 4313', 'Net-Centric Computing', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 4412', 'Software Engineering', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 4414', 'Organization of Programming Languages', 3, null),
  ('College of Computing and Information Sciences', 'CSC', 'CSC 4423', 'Java Programming', 3, null),
  -- Business Administration (College of Social and Management Sciences)
  ('College of Social and Management Sciences', 'BUS', 'BUS 4312', 'Analysis for Business Decisions', 3, null),
  -- Natural and Applied Sciences
  ('College of Natural and Applied Sciences', 'BIO', 'BIO 1201', 'General Biology I', 3, null),
  ('College of Natural and Applied Sciences', 'CHM', 'CHEM 1202', 'General Chemistry II', 3, null),
  ('College of Natural and Applied Sciences', 'MTH', 'MTH 1301', 'Elementary Mathematics I', 3, null),
  ('College of Natural and Applied Sciences', 'MTH', 'MTH 1302', 'Elementary Mathematics II', 3, null),
  ('College of Natural and Applied Sciences', 'MTH', 'STS 1201', 'Introduction to Statistics', 3, null);

-- ---------------------------------------------------------------------------
-- Colleges (stored in public.faculties)
-- ---------------------------------------------------------------------------
insert into public.faculties (name, description)
select c.name, c.description
from _auk_colleges c
where not exists (
  select 1 from public.faculties f where f.name = c.name
);

update public.faculties f
set description = c.description
from _auk_colleges c
where f.name = c.name;

-- ---------------------------------------------------------------------------
-- Departments
-- ---------------------------------------------------------------------------
insert into public.departments (faculty_id, code, name, description)
select f.id, d.code, d.name, d.description
from _auk_departments d
join public.faculties f on f.name = d.college_name
where not exists (
  select 1
  from public.departments x
  where x.faculty_id = f.id and x.code = d.code
);

update public.departments x
set name = d.name,
    description = d.description
from _auk_departments d
join public.faculties f on f.name = d.college_name
where x.faculty_id = f.id and x.code = d.code;

-- ---------------------------------------------------------------------------
-- Courses
-- ---------------------------------------------------------------------------
insert into public.courses (department_id, code, name, credits, description)
select dp.id, c.code, c.name, c.credits, c.description
from _auk_courses c
join public.faculties f on f.name = c.college_name
join public.departments dp on dp.faculty_id = f.id and dp.code = c.department_code
where not exists (
  select 1 from public.courses x where x.code = c.code
);

update public.courses x
set department_id = dp.id,
    name = c.name,
    credits = c.credits,
    description = c.description
from _auk_courses c
join public.faculties f on f.name = c.college_name
join public.departments dp on dp.faculty_id = f.id and dp.code = c.department_code
where x.code = c.code;

commit;
