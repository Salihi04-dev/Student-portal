-- 0011_results_and_internal_memos.sql
-- Adds course results with 5-point GPA support, and separates announcements
-- into student announcements vs lecturer internal memos via an audience column.
-- Run after 0010.

begin;

-- ---------------------------------------------------------------------------
-- Results (one row per student, course, session, and semester)
-- ---------------------------------------------------------------------------
create table if not exists public.results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete restrict,
  session text not null check (char_length(trim(session)) > 0),
  semester text not null check (semester in ('First', 'Second')),
  score numeric(5,2) not null check (score >= 0 and score <= 100),
  published boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, course_id, session, semester)
);

create index if not exists results_student_id_idx on public.results(student_id);
create index if not exists results_course_id_idx on public.results(course_id);
create index if not exists results_session_semester_idx on public.results(session, semester);
create index if not exists results_published_idx on public.results(published);

drop trigger if exists results_set_updated_at on public.results;
create trigger results_set_updated_at
before update on public.results
for each row execute function public.set_updated_at();

create or replace function public.student_enrolled_in_course(p_student_id uuid, p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.enrollments e
    where e.student_id = p_student_id
      and e.course_id = p_course_id
  );
$$;

revoke all on function public.student_enrolled_in_course(uuid, uuid) from public;
grant execute on function public.student_enrolled_in_course(uuid, uuid) to authenticated;

alter table public.results enable row level security;

drop policy if exists results_admin_all on public.results;
create policy results_admin_all on public.results
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists results_student_select_own_published on public.results;
create policy results_student_select_own_published on public.results
  for select to authenticated
  using (student_id = auth.uid() and published = true);

drop policy if exists results_lecturer_select_assigned on public.results;
create policy results_lecturer_select_assigned on public.results
  for select to authenticated
  using (public.lecturer_teaches_course(course_id));

drop policy if exists results_lecturer_insert_assigned on public.results;
create policy results_lecturer_insert_assigned on public.results
  for insert to authenticated
  with check (
    public.lecturer_teaches_course(course_id)
    and public.student_enrolled_in_course(student_id, course_id)
  );

drop policy if exists results_lecturer_update_assigned on public.results;
create policy results_lecturer_update_assigned on public.results
  for update to authenticated
  using (public.lecturer_teaches_course(course_id) and published = false)
  with check (
    public.lecturer_teaches_course(course_id)
    and public.student_enrolled_in_course(student_id, course_id)
  );

drop policy if exists results_lecturer_delete_assigned on public.results;
create policy results_lecturer_delete_assigned on public.results
  for delete to authenticated
  using (public.lecturer_teaches_course(course_id) and published = false);

-- Lecturers may only save drafts. Only admins can publish or unpublish results.
create or replace function public.enforce_result_publish_permissions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service-role/SQL-editor sessions (auth.uid() is null) and admins keep full control.
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.published := false;
    new.created_by := auth.uid();
  else
    new.published := old.published;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_result_publish_permissions() from public;

drop trigger if exists results_enforce_publish on public.results;
create trigger results_enforce_publish
before insert or update on public.results
for each row execute function public.enforce_result_publish_permissions();

grant select, insert, update, delete on public.results to authenticated;

-- Read model for result screens. security_invoker keeps result/student RLS in force.
drop view if exists public.results_overview;
create view public.results_overview
with (security_invoker = true)
as
select
  r.id,
  r.student_id,
  p.full_name as student_name,
  p.email as student_email,
  s.student_number,
  r.course_id,
  c.code as course_code,
  c.name as course_name,
  c.credits as course_credits,
  r.session,
  r.semester,
  r.score,
  r.published,
  r.created_at,
  r.updated_at
from public.results r
join public.students s on s.id = r.student_id
join public.profiles p on p.id = s.id
join public.courses c on c.id = r.course_id;

grant select on public.results_overview to authenticated;

-- ---------------------------------------------------------------------------
-- Announcement audiences: everyone, students, lecturers (internal memos)
-- ---------------------------------------------------------------------------
alter table public.announcements add column if not exists audience text not null default 'everyone';

alter table public.announcements drop constraint if exists announcements_audience_check;
alter table public.announcements
  add constraint announcements_audience_check
  check (audience in ('everyone', 'students', 'lecturers'));

update public.announcements
set audience = 'students'
where course_id is not null and audience = 'everyone';

-- Only student announcements may target a specific course.
alter table public.announcements drop constraint if exists announcements_audience_course_check;
alter table public.announcements
  add constraint announcements_audience_course_check
  check (audience = 'students' or course_id is null);

create index if not exists announcements_audience_created_idx
  on public.announcements(audience, created_at desc);

create or replace function public.is_student()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'student'
  );
$$;

revoke all on function public.is_student() from public;
grant execute on function public.is_student() to authenticated;

-- Replace the old broad policies so lecturers do not receive student-only
-- announcements, and students do not receive internal memos.
drop policy if exists announcements_student_select_relevant on public.announcements;
drop policy if exists announcements_lecturer_select_relevant on public.announcements;

create policy announcements_student_select_relevant on public.announcements
  for select to authenticated
  using (
    public.is_student()
    and (
      (audience = 'everyone' and course_id is null)
      or (
        audience = 'students'
        and (
          course_id is null
          or exists (
            select 1
            from public.enrollments e
            where e.student_id = auth.uid()
              and e.course_id = announcements.course_id
          )
        )
      )
    )
  );

create policy announcements_lecturer_select_relevant on public.announcements
  for select to authenticated
  using (
    public.is_lecturer()
    and (
      audience = 'lecturers'
      or (audience = 'everyone' and course_id is null)
    )
  );

commit;
