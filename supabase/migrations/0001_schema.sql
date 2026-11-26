-- 0001_schema.sql
-- Core schema for Student Portal.
-- Run in Supabase SQL editor as a privileged user (SQL editor runs as postgres).
-- Safe to read/review before execution.

begin;

create extension if not exists pgcrypto;

-- Generic updated_at trigger function.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Profiles: one row per auth user (admin or student).
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'student')),
  full_name text not null check (char_length(trim(full_name)) > 0),
  email text not null unique check (email = lower(trim(email)) and position('@' in email) > 1),
  -- UX gate only, not a security boundary. Students can be forced to change password on first login.
  -- Do not rely on this flag for authorization; enforce authorization with RLS and security-definer functions.
  must_change_password boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles(role);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

-- Students: student-only details, 1:1 with profiles/auth user.
create table if not exists public.students (
  id uuid primary key references public.profiles(id) on delete cascade,
  student_number text unique,
  phone text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint students_student_number_not_blank check (student_number is null or char_length(trim(student_number)) > 0)
);

create trigger students_set_updated_at
before update on public.students
for each row execute function public.set_updated_at();

-- Courses.
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(trim(code)) > 0),
  name text not null check (char_length(trim(name)) > 0),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger courses_set_updated_at
before update on public.courses
for each row execute function public.set_updated_at();

-- Units belong to one course.
create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete restrict,
  code text not null check (char_length(trim(code)) > 0),
  name text not null check (char_length(trim(name)) > 0),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, code)
);

create index if not exists units_course_id_idx on public.units(course_id);

create trigger units_set_updated_at
before update on public.units
for each row execute function public.set_updated_at();

-- Enrollments: current course only, max one per student.
create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.students(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete restrict,
  enrolled_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  enrolled_by uuid references public.profiles(id) on delete set null
);

create index if not exists enrollments_course_id_idx on public.enrollments(course_id);

create trigger enrollments_set_updated_at
before update on public.enrollments
for each row execute function public.set_updated_at();

-- Registrations: student registers for units in their enrolled course.
create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  unit_id uuid not null references public.units(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (student_id, unit_id)
);

create index if not exists registrations_student_id_idx on public.registrations(student_id);
create index if not exists registrations_unit_id_idx on public.registrations(unit_id);

-- Announcements: course_id null means everyone.
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) > 0),
  body text not null check (char_length(trim(body)) > 0),
  course_id uuid references public.courses(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists announcements_course_created_idx on public.announcements(course_id, created_at desc);
create index if not exists announcements_created_idx on public.announcements(created_at desc);

create trigger announcements_set_updated_at
before update on public.announcements
for each row execute function public.set_updated_at();

commit;
