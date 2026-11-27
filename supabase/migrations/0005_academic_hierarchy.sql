-- 0005_academic_hierarchy.sql
-- Adds Faculty -> Department -> Course hierarchy, course credits, and the lecturer role.
-- Safe to run after 0001-0004. Existing courses are NOT assigned automatically.
-- After this file, assign every existing course to a department in the UI, then run 0007.

begin;

-- ---------------------------------------------------------------------------
-- Faculties
-- ---------------------------------------------------------------------------
create table if not exists public.faculties (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(trim(code)) > 0),
  name text not null check (char_length(trim(name)) > 0),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists faculties_set_updated_at on public.faculties;
create trigger faculties_set_updated_at
before update on public.faculties
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Departments (must belong to a faculty)
-- ---------------------------------------------------------------------------
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  faculty_id uuid not null references public.faculties(id) on delete restrict,
  code text not null check (char_length(trim(code)) > 0),
  name text not null check (char_length(trim(name)) > 0),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (faculty_id, code)
);

create index if not exists departments_faculty_id_idx on public.departments(faculty_id);

drop trigger if exists departments_set_updated_at on public.departments;
create trigger departments_set_updated_at
before update on public.departments
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Courses: department + credits
-- department_id is added as nullable so existing rows survive the migration.
-- The trigger blocks new/updated rows without a department; 0007 sets NOT NULL
-- after existing courses have been assigned.
-- ---------------------------------------------------------------------------
alter table public.courses add column if not exists department_id uuid;
alter table public.courses add column if not exists credits integer not null default 3;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'courses_department_id_fkey'
  ) then
    alter table public.courses
      add constraint courses_department_id_fkey
      foreign key (department_id) references public.departments(id) on delete restrict;
  end if;
end $$;

alter table public.courses drop constraint if exists courses_credits_check;
alter table public.courses add constraint courses_credits_check check (credits >= 2);

create index if not exists courses_department_id_idx on public.courses(department_id);

create or replace function public.enforce_course_department()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.department_id is null then
    raise exception 'Course must belong to a department';
  end if;
  return new;
end;
$$;

drop trigger if exists courses_enforce_department on public.courses;
create trigger courses_enforce_department
before insert or update on public.courses
for each row execute function public.enforce_course_department();

-- ---------------------------------------------------------------------------
-- Lecturer role
-- ---------------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('admin', 'student', 'lecturer'));

-- ---------------------------------------------------------------------------
-- Lecturer course assignments
-- ---------------------------------------------------------------------------
create table if not exists public.lecturer_courses (
  id uuid primary key default gen_random_uuid(),
  lecturer_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (lecturer_id, course_id)
);

create index if not exists lecturer_courses_lecturer_id_idx on public.lecturer_courses(lecturer_id);
create index if not exists lecturer_courses_course_id_idx on public.lecturer_courses(course_id);

create or replace function public.enforce_lecturer_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  select role into v_role from public.profiles where id = new.lecturer_id;
  if v_role is distinct from 'lecturer' then
    raise exception 'Assigned user must have the lecturer role';
  end if;
  return new;
end;
$$;

drop trigger if exists lecturer_courses_enforce_role on public.lecturer_courses;
create trigger lecturer_courses_enforce_role
before insert or update of lecturer_id on public.lecturer_courses
for each row execute function public.enforce_lecturer_role();

commit;
