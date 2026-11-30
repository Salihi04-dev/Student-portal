# Student Management System

A full-stack Student Management System built with **React + Vite + Tailwind CSS** and **Supabase** (Auth, Postgres, RLS) with **Vercel** serverless functions for privileged admin actions.

## Academic structure

```
College -> Department -> Course (subject)
```

- Every department belongs to a college.
- Every course belongs to a department and carries a credit value of 2 or more.
- A student belongs to exactly one department.
- Students register for multiple courses offered by their department, per session and semester.
- Lecturers belong to a college and department, and are assigned one or more courses within that department. They can only see students registered for the courses they teach.

> **Terminology:** the UI uses **College** throughout. The underlying database table is still `public.faculties` (and columns such as `faculty_id`) for backward compatibility with earlier migrations.

## Features

### Admin
- Dashboard: totals, recent department enrollments, students-per-course chart
- Students: add (creates Supabase Auth account), optionally enroll in a department, search/filter/paginate, edit, delete
- Lecturers: create accounts with a temporary password, choose college → department → courses, and filter the list by college/department
- Colleges/Departments: CRUD with hierarchy enforcement and delete-blocking rules
- Courses: CRUD with department assignment, course credits, and delete-blocking rules
- Student detail: enroll/change department, add/remove the student's course registrations (admin override)
- Results: oversight of all course results, edit scores, publish/unpublish, delete
- Announcements: create/edit/delete, target everyone, students (optionally a course), or lecturers (internal memos)

### Student
- Login and forced password change on first login
- Dashboard with welcome, announcement banner (latest 3 relevant), department and registered courses
- Profile: view details, edit only phone/address via RPC
- My Courses: register/drop multiple courses in the student's department for a session and semester
- Results: published results grouped by session/semester, semester GPA and overall CGPA on a 5.0 scale
- Fees: frontend-only mock invoices and receipts with a silent Pay Now button (no payment processing)
- Announcements: everyone + registered courses, newest first

### Lecturer
- Login and forced password change on first login
- Dashboard with college/department, assigned courses, student counts, results summary, quick actions, and recent internal memos
- My Students: students registered for assigned courses only, grouped by course/session/semester
- Results: enter and save draft scores for students registered for assigned courses (admin publishes)
- Internal Memos: notices from school management (everyone notices + lecturer-only memos)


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
   5. `supabase/migrations/0005_academic_hierarchy.sql` (colleges stored in `faculties`, departments, course credits, lecturer role/assignments)
   6. `supabase/migrations/0006_rls_hierarchy_lecturers.sql` (RLS, views, grants)
   7. Assign every existing course to a department in **Admin → Courses**.
      Verify there are none left:
      ```sql
      select id, code, name from public.courses where department_id is null;
      ```
   8. `supabase/migrations/0007_enforce_course_department.sql` (makes `department_id` NOT NULL)
   9. `supabase/migrations/0008_verification_hierarchy_lecturers.sql` (verification queries)
   10. `supabase/migrations/0009_faculty_name_only.sql` (removes the old college code; name + description only)
   11. `supabase/migrations/0010_lecturer_faculty_department.sql` (lecturer college/department membership; backfills existing lecturers)
   12. `supabase/migrations/0011_results_and_internal_memos.sql` (results with 5-point GPA support, announcement audiences/internal memos, `results_overview` view)
   13. `supabase/migrations/0012_auk_colleges_departments_courses.sql` (AUK colleges, departments, and verified course codes; safe to re-run)
   14. `supabase/migrations/0013_department_enrollment_multi_courses.sql` (department enrollment, multi-course registration, removes units; safe to re-run)


4. **Create first admin user**
   - Fastest option (uses the service-role key in `.env.local`):
     ```bash
     npm run create-admin -- --email admin@example.com --name "Portal Admin"
     ```
     The script creates the auth user, confirms the email, and upserts the admin profile. If the email already exists, it resets the password and promotes the profile to admin. Omit `--password` to generate a temporary password, printed once.
   - Manual option: in Supabase Dashboard > Authentication > Users > Add user. Create user with email/password and confirm email.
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
- `POST /api/students/reset-password` - admin-only, resets a student's password.
- `POST /api/lecturers/create` - admin-only, creates a lecturer auth user + profile + course assignments, returns temporary password once.
- `POST /api/lecturers/delete` - admin-only, removes lecturer assignments, profile, and auth user.
- `POST /api/admins/create` - **super admin only**, creates an admin auth user + profile, returns temporary password once.
- `POST /api/admins/reset-password` - **super admin only**, resets another admin's password.
- `POST /api/admins/delete` - **super admin only**, removes another admin's profile and auth user.

### Super admin

The account signed in with the Supabase Auth email **`admin@studentportal.com`** is the super admin.
Only that account sees the **Admins** page and can call the `/api/admins/*` endpoints.

Every other account with the `admin` role gets the normal admin dashboard (students, lecturers,
colleges, departments, courses, results, announcements) but no Admins page. The check uses the
verified Auth email, not the editable `profiles.email` column, so another admin cannot claim the
role by editing their profile row.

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
- Admin: `admin@portal.test` / `Password123!` (a normal admin; it does not see the Admins page)
- Super admin: sign in with `admin@studentportal.com` to create and manage other admins
- Lecturer: `lecturer@portal.test` / `Password123!` (Computer Science department, assigned to CSC 1201 and CSC 2223)
- Students: `student01@portal.test` ... `student20@portal.test` / `Password123!`
- Seeded students and lecturers have `must_change_password=true`.
- Seeded students are enrolled in either the Computer Science or Business Administration department and registered for two department courses in 2025/2026 First and Second semesters.
- Seeded results: published rows for every seeded course registration.

## Database & security notes

- RLS enabled on all tables: `profiles`, `students`, `faculties`, `departments`, `courses`, `enrollments`, `course_registrations`, `lecturer_courses`, `lecturer_profiles`, `results`, `announcements`.
- `is_admin()` is `SECURITY DEFINER` with fixed `search_path`.
- Super admin access is determined by the verified Supabase Auth email `admin@studentportal.com`, not the editable `profiles.email` column. The `/api/admins/*` endpoints re-check it server-side.
- `is_lecturer()`, `lecturer_teaches_course()`, and `lecturer_teaches_student()` are `SECURITY DEFINER` with fixed `search_path`.
- Students can only read their own profile/student/enrollment/course registrations; can read colleges/departments/courses; can read announcements for everyone or courses they registered for.
- Lecturers can read only their own assignments and only students registered for courses they teach; they have no write access to academic data.
- Results: admins have full access; lecturers can read/enter drafts for their assigned courses only; students can read only their own published results. A trigger forces lecturer saves to `published = false`, and published results are locked for lecturers.
- Announcement audiences: `everyone` (students + lecturers), `students` (optionally a course), `lecturers` (internal memos). Course targeting reaches students with a matching course registration.
- Course registration inserts are limited to the student's own student_id and courses in their enrolled department; a DB trigger also enforces the department match.
- Student contact edits and must-change-password clearing use security-definer RPCs (`update_my_contact`, `clear_my_must_change_password`).
- `must_change_password` is a UX gate, not a security boundary. Authorization is enforced by RLS/functions.
- Changing a student's department removes course registrations outside the new department.
- Course credits are stored on `courses.credits` (`>= 2`). There are no units.
- Delete rules: a college with departments, a department with courses, or a course with registrations/results cannot be deleted.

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

- Admin login, dashboard stats/chart/recent department enrollments.
- Create college -> department -> course (credits >= 2); verify hierarchy in tables.
- Block delete when dependent rows exist (college with departments, department with courses, course with registrations/results).
- Add student, optionally choose college/department, copy temp password once, student first-login forced password change.
- Add lecturer, choose college → department → courses, copy temp password once, lecturer first-login forced password change.
- Verify college/department/course selects cascade on Courses, Students, Student Details, Announcements, and Lecturers.
- Lecturer sees only students registered for assigned courses; cannot access admin or student routes.
- Student sees only own data; cannot access admin or lecturer routes.
- Admin enrolls a student in a department; student registers multiple courses in that department for a session/semester; duplicate registration blocked.
- Student cannot register a course outside their department.
- Changing department removes course registrations outside the new department after confirm.
- Announcements target everyone, students, or lecturers; student banner shows latest 3 relevant or nothing; lecturers see internal memos only.
- Lecturer enters draft results for an assigned course/session/semester; admin edits/publishes; student sees only published results with GPA/CGPA.
- Verify GPA math: quality points = grade point × course credits; GPA = quality points ÷ credits; CGPA aggregates all semesters.
- Fees page shows mock invoices, receipt modal, and a Pay Now button with no action.
- Security checks: student cannot read/update other students' data; lecturer cannot see unassigned students or unpublish results; direct profile column updates blocked by RLS.