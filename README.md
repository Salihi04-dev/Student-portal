# Student Management System

A full-stack Student Management System built with **React + Vite + Tailwind CSS** and **Supabase** (Auth, Postgres, RLS) with **Vercel** serverless functions for privileged admin actions.

## Academic structure

```
Faculty -> Department -> Course -> Unit
```

- Every department belongs to a faculty.
- Every course belongs to a department and carries a credit value of 2 or more.
- Every unit belongs to a course.
- Lecturers belong to a faculty and department, and are assigned one or more courses within that department. They can only see students enrolled in the courses they teach.

## Features

### Admin
- Dashboard: totals, recent enrollments, students-per-course chart
- Students: add (creates Supabase Auth account), search/filter/paginate, edit, delete
- Lecturers: create accounts with a temporary password, choose faculty → department → courses, and filter the list by faculty/department
- Faculties/Departments: CRUD with hierarchy enforcement and delete-blocking rules
- Courses/Units: CRUD with department assignment, course credits, and delete-blocking rules
- Student detail: enroll/change course, register/remove units, course-change confirmation
- Announcements: create/edit/delete, target everyone or a course

### Student
- Login and forced password change on first login
- Dashboard with welcome, announcement banner (latest 3 relevant), course (with credits, faculty and department) and registered units
- Profile: view details, edit only phone/address via RPC
- Units: register/drop units in enrolled course
- Announcements: everyone + own course, newest first

### Lecturer
- Login and forced password change on first login
- Dashboard with assigned courses, student counts, and recent announcements
- My Students: students enrolled in assigned courses only
- Announcements: everyone + assigned courses


## Tech stack

- Frontend: React 19, Vite, React Router, Tailwind CSS v4
- Backend: Supabase Auth/Postgres/RLS + Vercel serverless functions (`/api`)
- Libraries: `@supabase/supabase-js`, `react-router-dom`, `tailwindcss`, `lucide-react`, `react-hot-toast`, `recharts`

## Local setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Create environment file**
   ```bash
   cp .env.example .env.local
   ```
   Fill in values from your Supabase project.

3. **Run SQL migrations** in Supabase SQL Editor, in order:
   1. `supabase/migrations/0001_schema.sql`
   2. `supabase/migrations/0002_functions.sql`
   3. `supabase/migrations/0003_rls.sql`
   4. `supabase/migrations/0004_verification.sql` (verification queries/templates)
   5. `supabase/migrations/0005_academic_hierarchy.sql` (faculties, departments, course credits, lecturer role/assignments)
   6. `supabase/migrations/0006_rls_hierarchy_lecturers.sql` (RLS, views, grants)
   7. Assign every existing course to a department in **Admin → Courses**.
      Verify there are none left:
      ```sql
      select id, code, name from public.courses where department_id is null;
      ```
   8. `supabase/migrations/0007_enforce_course_department.sql` (makes `department_id` NOT NULL)
   9. `supabase/migrations/0008_verification_hierarchy_lecturers.sql` (verification queries)
   10. `supabase/migrations/0009_faculty_name_only.sql` (removes faculty codes; name + description only)
   11. `supabase/migrations/0010_lecturer_faculty_department.sql` (lecturer faculty/department membership; backfills existing lecturers)


4. **Create first admin user**
   - In Supabase Dashboard: Authentication > Users > Add user. Create user with email/password and confirm email.
   - Copy the user's UUID.
   - Run in SQL Editor:
     ```sql
     insert into public.profiles (id, role, full_name, email, must_change_password)
     values ('<AUTH_USER_UUID>', 'admin', 'Portal Admin', 'admin@example.com', false)
     on conflict (id) do update
     set role = excluded.role,
         full_name = excluded.full_name,
         email = excluded.email,
         must_change_password = false;
     ```

5. **Supabase Auth settings**
   - Disable public sign-ups: Authentication > Providers > Email > disable "Allow new users to sign up" (or equivalent setting in your Supabase UI).
   - Configure URL settings (see Deployment section).

6. **Run app**
   ```bash
   npm run dev
   ```

## Serverless functions / local API testing

Privileged account actions use Vercel functions:
- `POST /api/students/create` - admin-only, creates auth user + profile + student, returns temporary password once.
- `POST /api/students/delete` - admin-only, removes student app data and auth user.
- `POST /api/lecturers/create` - admin-only, creates a lecturer auth user + profile + course assignments, returns temporary password once.
- `POST /api/lecturers/delete` - admin-only, removes lecturer assignments, profile, and auth user.

To test locally with Vercel dev:
```bash
npm i -g vercel
vercel dev
```
Ensure `.env.local` contains `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_ANON_KEY` (or `VITE_SUPABASE_ANON_KEY`) for server functions. Also keep `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for the frontend.

## Seed data (local/dev only)

`scripts/seed.js` creates sample data including ~20 students with auth accounts.

```bash
# .env.local must include SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
npm run seed
```

Seeded credentials:
- Admin: `admin@portal.test` / `Password123!` (created as convenience; still follow manual bootstrap for real setup)
- Lecturer: `lecturer@portal.test` / `Password123!` (Computer Science department, assigned to CS101)
- Students: `student01@portal.test` ... `student20@portal.test` / `Password123!`
- Seeded students and lecturers have `must_change_password=true`.

## Database & security notes

- RLS enabled on all tables: `profiles`, `students`, `faculties`, `departments`, `courses`, `units`, `enrollments`, `registrations`, `lecturer_courses`, `lecturer_profiles`, `announcements`.
- `is_admin()` is `SECURITY DEFINER` with fixed `search_path`.
- `is_lecturer()`, `lecturer_teaches_course()`, and `lecturer_teaches_student()` are `SECURITY DEFINER` with fixed `search_path`.
- Students can only read their own profile/student/enrollment/registrations; can read faculties/departments/courses/units; can read announcements for everyone or own course.
- Lecturers can read only their own assignments and only students enrolled in courses they teach; they have no write access to academic data.
- Student registration inserts are limited to own student_id and units in enrolled course; DB trigger also enforces course match.
- Student contact edits and must-change-password clearing use security-definer RPCs (`update_my_contact`, `clear_my_must_change_password`).
- `must_change_password` is a UX gate, not a security boundary. Authorization is enforced by RLS/functions.
- Enrollment deletion choice (Amendment A): deleting an enrollment row keeps registrations; student becomes unenrolled and cannot add registrations until re-enrolled. Re-enrollment/course change trigger removes registrations outside the new course.
- Course credits are stored on `courses.credits` (`>= 2`); units do not carry credits.
- Delete rules: a faculty with departments, a department with courses, a course with units/enrollments, or a unit with registrations cannot be deleted.

## Build

```bash
npm run lint
npm run build
```

## Deployment (Vercel)

1. Push repo to GitHub/GitLab/Bitbucket.
2. In Vercel, import the project.
3. Framework preset: Vite. Build command: `npm run build`. Output: `dist`.
4. Set environment variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_ANON_KEY`
5. Deploy. `vercel.json` includes SPA rewrite excluding `/api/*`.

## Supabase Auth URL configuration

In Supabase Auth URL Configuration:
- Site URL: your Vercel production URL, e.g. `https://your-app.vercel.app`
- Redirect URLs: include production and preview URLs as needed, e.g. `https://your-app.vercel.app/**` and Vercel preview domains you use.

## Manual QA checklist (summary)

- Admin login, dashboard stats/chart/recent enrollments.
- Create faculty -> department -> course (credits >= 2) -> unit; verify hierarchy in tables.
- Block delete when dependent rows exist (faculty with departments, department with courses, course with units/enrollments, unit with registrations).
- Add student, copy temp password once, student first-login forced password change.
- Add lecturer, choose faculty → department → courses, copy temp password once, lecturer first-login forced password change.
- Verify faculty/department/course selects cascade on Courses, Units, Students, Student Details, Announcements, and Lecturers.
- Lecturer sees only students in assigned courses; cannot access admin or student routes.
- Student sees only own data; cannot access admin or lecturer routes.
- Student can register/drop only units in enrolled course; duplicate registration blocked.
- Change course removes old-course registrations after confirm.
- Announcements target everyone/course; banner shows latest 3 relevant or nothing.
- Security checks: student cannot read/update other students' data; lecturer cannot see unassigned students; direct profile column updates blocked by RLS.