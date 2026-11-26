# Student Portal

A full-stack Student Portal built with **React + Vite + Tailwind CSS** and **Supabase** (Auth, Postgres, RLS) with **Vercel** serverless functions for privileged admin actions.

## Features

### Admin
- Dashboard: totals, recent enrollments, students-per-course chart
- Students: add (creates Supabase Auth account), search/filter/paginate, edit, delete
- Courses/Units: CRUD with delete-blocking rules
- Student detail: enroll/change course, register/remove units, course-change confirmation
- Announcements: create/edit/delete, target everyone or a course

### Student
- Login and forced password change on first login
- Dashboard with welcome, announcement banner (latest 3 relevant), course and registered units
- Profile: view details, edit only phone/address via RPC
- Units: register/drop units in enrolled course
- Announcements: everyone + own course, newest first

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

Privileged student account actions use Vercel functions:
- `POST /api/students/create` - admin-only, creates auth user + profile + student, returns temporary password once.
- `POST /api/students/delete` - admin-only, removes student app data and auth user.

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
- Students: `student01@portal.test` ... `student20@portal.test` / `Password123!`
- Seeded students have `must_change_password=true`.

## Database & security notes

- RLS enabled on all tables: `profiles`, `students`, `courses`, `units`, `enrollments`, `registrations`, `announcements`.
- `is_admin()` is `SECURITY DEFINER` with fixed `search_path`.
- Students can only read their own profile/student/enrollment/registrations; can read courses/units; can read announcements for everyone or own course.
- Student registration inserts are limited to own student_id and units in enrolled course; DB trigger also enforces course match.
- Student contact edits and must-change-password clearing use security-definer RPCs (`update_my_contact`, `clear_my_must_change_password`).
- `must_change_password` is a UX gate, not a security boundary. Authorization is enforced by RLS/functions.
- Enrollment deletion choice (Amendment A): deleting an enrollment row keeps registrations; student becomes unenrolled and cannot add registrations until re-enrolled. Re-enrollment/course change trigger removes registrations outside the new course.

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
- Create course/unit; block delete when dependent rows exist.
- Add student, copy temp password once, student first-login forced password change.
- Student sees only own data; cannot access admin routes.
- Student can register/drop only units in enrolled course; duplicate registration blocked.
- Change course removes old-course registrations after confirm.
- Announcements target everyone/course; banner shows latest 3 relevant or nothing.
- Security checks: student cannot read/update other students' data; direct profile column updates blocked by RLS.