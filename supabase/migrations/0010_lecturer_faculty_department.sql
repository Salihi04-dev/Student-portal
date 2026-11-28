-- 0010_lecturer_faculty_department.sql
-- Adds explicit faculty/department membership for lecturers.
-- A lecturer belongs to one department (and therefore one faculty), and is
-- still assigned to one or more courses inside that department.
-- Run after 0009. Existing lecturers are backfilled from their first course.

begin;

create table if not exists public.lecturer_profiles (
  lecturer_id uuid primary key references public.profiles(id) on delete cascade,
  faculty_id uuid not null references public.faculties(id) on delete restrict,
  department_id uuid not null references public.departments(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists lecturer_profiles_faculty_id_idx on public.lecturer_profiles(faculty_id);
create index if not exists lecturer_profiles_department_id_idx on public.lecturer_profiles(department_id);

drop trigger if exists lecturer_profiles_set_updated_at on public.lecturer_profiles;
create trigger lecturer_profiles_set_updated_at
before update on public.lecturer_profiles
for each row execute function public.set_updated_at();

create or replace function public.enforce_lecturer_profile_hierarchy()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_faculty_id uuid;
begin
  select role into v_role from public.profiles where id = new.lecturer_id;
  if v_role is distinct from 'lecturer' then
    raise exception 'Assigned user must have the lecturer role';
  end if;

  select faculty_id into v_faculty_id from public.departments where id = new.department_id;
  if v_faculty_id is null then
    raise exception 'Department does not exist';
  end if;
  if v_faculty_id is distinct from new.faculty_id then
    raise exception 'Department does not belong to the selected faculty';
  end if;

  return new;
end;
$$;

drop trigger if exists lecturer_profiles_enforce_hierarchy on public.lecturer_profiles;
create trigger lecturer_profiles_enforce_hierarchy
before insert or update on public.lecturer_profiles
for each row execute function public.enforce_lecturer_profile_hierarchy();

alter table public.lecturer_profiles enable row level security;

drop policy if exists lecturer_profiles_admin_all on public.lecturer_profiles;
create policy lecturer_profiles_admin_all on public.lecturer_profiles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists lecturer_profiles_lecturer_select_own on public.lecturer_profiles;
create policy lecturer_profiles_lecturer_select_own on public.lecturer_profiles
  for select to authenticated
  using (lecturer_id = auth.uid());

grant select, insert, update, delete on public.lecturer_profiles to authenticated;

-- Backfill membership from each lecturer's first assigned course.
insert into public.lecturer_profiles (lecturer_id, faculty_id, department_id)
select distinct on (lc.lecturer_id)
  lc.lecturer_id,
  d.faculty_id,
  c.department_id
from public.lecturer_courses lc
join public.courses c on c.id = lc.course_id
join public.departments d on d.id = c.department_id
where c.department_id is not null
order by lc.lecturer_id, lc.created_at
on conflict (lecturer_id) do nothing;

commit;
