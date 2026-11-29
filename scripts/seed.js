/**
 * Local-only seed script for Student Management System.
 * Run with: node scripts/seed.js
 *
 * Requires in .env.local (or environment):
 *   SUPABASE_URL=https://<project-ref>.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
 *
 * Run migrations 0001-0011 before seeding.
 *
 * WARNING: This script creates auth users and data. Use on a development Supabase project.
 * It is idempotent-ish for seeded emails: existing seeded users are reused/skipped.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    let value = trimmed.slice(idx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile(path.resolve(process.cwd(), '.env.local'));
loadEnvFile(path.resolve(process.cwd(), '.env'));

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceRoleKey) {
  console.error('Missing SUPABASE_URL and/or SUPABASE_SERVICE_ROLE_KEY. Add them to .env.local.');
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const PASSWORD = 'Password123!';
const firstNames = ['Amina', 'Brian', 'Cynthia', 'David', 'Esther', 'Felix', 'Grace', 'Henry', 'Irene', 'James', 'Kevin', 'Lilian', 'Mary', 'Noah', 'Olivia', 'Peter', 'Queenie', 'Ryan', 'Sarah', 'Tom'];
const lastNames = ['Kamau', 'Otieno', 'Wanjiku', 'Mwangi', 'Njoroge', 'Achieng', 'Kimani', 'Mutua', 'Omondi', 'Kariuki', 'Chebet', 'Mugo', 'Wambui', 'Koech', 'Abdi', 'Nyaga', 'Maina', 'Ouma', 'Atieno', 'Wafula'];

async function ensureUser({ email, fullName, role, mustChangePassword }) {
  const { data: list, error: listError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listError) throw listError;
  const existing = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  let userId;
  if (existing) {
    userId = existing.id;
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: fullName, role },
    });
    if (error) throw error;
    userId = data.user.id;
  }

  const { error: profileError } = await supabase.from('profiles').upsert({
    id: userId,
    role,
    full_name: fullName,
    email: email.toLowerCase(),
    must_change_password: mustChangePassword,
  });
  if (profileError) throw profileError;
  return userId;
}

async function main() {
  console.log('Seeding Student Management System...');

  const facultiesData = [
    { name: 'Faculty of Science and Technology', description: 'Computing, mathematics, and applied sciences.' },
    { name: 'Faculty of Business and Administration', description: 'Business, management, and finance.' },
  ];

  const { data: faculties, error: facultiesError } = await supabase
    .from('faculties')
    .upsert(facultiesData, { onConflict: 'name' })
    .select();
  if (facultiesError) throw facultiesError;
  const facultyByName = Object.fromEntries(faculties.map((f) => [f.name, f]));

  const departmentsData = [
    { faculty: 'Faculty of Science and Technology', code: 'CS', name: 'Computer Science', description: 'Software, systems, and computing.' },
    { faculty: 'Faculty of Science and Technology', code: 'DS', name: 'Data Science', description: 'Statistics, analytics, and machine learning.' },
    { faculty: 'Faculty of Business and Administration', code: 'BUS', name: 'Business Administration', description: 'Management and entrepreneurship.' },
  ].map((d) => ({
    faculty_id: facultyByName[d.faculty].id,
    code: d.code,
    name: d.name,
    description: d.description,
  }));

  const { data: departments, error: departmentsError } = await supabase
    .from('departments')
    .upsert(departmentsData, { onConflict: 'faculty_id,code' })
    .select();
  if (departmentsError) throw departmentsError;
  const departmentByCode = Object.fromEntries(departments.map((d) => [d.code, d]));

  const coursesData = [
    { code: 'CS101', name: 'Computer Science', department: 'CS', credits: 4, description: 'Foundations of computing and software development.' },
    { code: 'BUS201', name: 'Business Administration', department: 'BUS', credits: 3, description: 'Management, finance, and entrepreneurship basics.' },
    { code: 'DS301', name: 'Data Science', department: 'DS', credits: 4, description: 'Statistics, data analysis, and machine learning fundamentals.' },
  ].map((c) => ({
    code: c.code,
    name: c.name,
    department_id: departmentByCode[c.department].id,
    credits: c.credits,
    description: c.description,
  }));

  const { data: courses, error: coursesError } = await supabase.from('courses').upsert(coursesData, { onConflict: 'code' }).select();
  if (coursesError) throw coursesError;
  const byCode = Object.fromEntries(courses.map((c) => [c.code, c]));

  const unitsData = [
    { course: 'CS101', code: 'CS101-1', name: 'Programming Fundamentals', description: 'Variables, control flow, and functions.' },
    { course: 'CS101', code: 'CS101-2', name: 'Web Development', description: 'HTML, CSS, JavaScript basics.' },
    { course: 'CS101', code: 'CS101-3', name: 'Databases', description: 'Relational databases and SQL.' },
    { course: 'BUS201', code: 'BUS201-1', name: 'Accounting Basics', description: 'Financial statements and bookkeeping.' },
    { course: 'BUS201', code: 'BUS201-2', name: 'Marketing', description: 'Markets, customers, and branding.' },
    { course: 'BUS201', code: 'BUS201-3', name: 'Operations Management', description: 'Processes and productivity.' },
    { course: 'DS301', code: 'DS301-1', name: 'Statistics', description: 'Probability and inference.' },
    { course: 'DS301', code: 'DS301-2', name: 'Data Visualization', description: 'Charts, dashboards, and storytelling.' },
    { course: 'DS301', code: 'DS301-3', name: 'Machine Learning Intro', description: 'Supervised learning basics.' },
  ].map((u) => ({ course_id: byCode[u.course].id, code: u.code, name: u.name, description: u.description }));

  const { data: units, error: unitsError } = await supabase.from('units').upsert(unitsData, { onConflict: 'course_id,code' }).select();
  if (unitsError) throw unitsError;

  // Seed admin (convenience for dev; still document manual admin bootstrap).
  const adminId = await ensureUser({ email: 'admin@portal.test', fullName: 'Portal Admin', role: 'admin', mustChangePassword: false });

  // Seed a lecturer in the Computer Science department, teaching CS101.
  const lecturerId = await ensureUser({ email: 'lecturer@portal.test', fullName: 'Portal Lecturer', role: 'lecturer', mustChangePassword: true });
  const { error: lecturerProfileError } = await supabase.from('lecturer_profiles').upsert({
    lecturer_id: lecturerId,
    faculty_id: facultyByName['Faculty of Science and Technology'].id,
    department_id: departmentByCode.CS.id,
  }, { onConflict: 'lecturer_id' });
  if (lecturerProfileError) throw lecturerProfileError;

  const { error: lecturerCoursesError } = await supabase.from('lecturer_courses').upsert([
    { lecturer_id: lecturerId, course_id: byCode.CS101.id },
  ], { onConflict: 'lecturer_id,course_id' });
  if (lecturerCoursesError) throw lecturerCoursesError;

  const courseIds = courses.map((c) => c.id);
  const unitsByCourse = units.reduce((acc, u) => { (acc[u.course_id] ||= []).push(u); return acc; }, {});
  const seededStudents = [];

  for (let i = 0; i < 20; i++) {
    const fullName = `${firstNames[i]} ${lastNames[i]}`;
    const email = `student${String(i + 1).padStart(2, '0')}@portal.test`;
    const courseId = courseIds[i % courseIds.length];
    const userId = await ensureUser({ email, fullName, role: 'student', mustChangePassword: true });

    const { error: studentError } = await supabase.from('students').upsert({
      id: userId,
      student_number: `STU-${String(1001 + i)}`,
      phone: `+254700000${String(i).padStart(2, '0')}`,
      address: `Nairobi, Block ${i + 1}`,
    });
    if (studentError) throw studentError;

    const { error: enrollError } = await supabase.from('enrollments').upsert({
      student_id: userId,
      course_id: courseId,
    }, { onConflict: 'student_id' });
    if (enrollError) throw enrollError;

    const courseUnits = unitsByCourse[courseId] || [];
    const pick = courseUnits.slice(0, 2);
    for (const unit of pick) {
      const { error: regError } = await supabase.from('registrations').upsert({
        student_id: userId,
        unit_id: unit.id,
      }, { onConflict: 'student_id,unit_id' });
      if (regError) throw regError;
    }

    seededStudents.push({ id: userId, email, fullName, courseId });
  }

  // Sample published results across two semesters so the GPA/CGPA screens have data.
  const firstSemesterScores = [78, 65, 54, 47, 41, 88, 72, 61, 50, 44, 39, 83, 69, 58, 46, 91, 75, 63, 52, 40];
  const secondSemesterScores = [82, 70, 59, 52, 45, 90, 74, 66, 55, 48, 42, 86, 71, 62, 51, 93, 77, 68, 56, 43];
  const resultsData = seededStudents.flatMap((student, index) => ([
    {
      student_id: student.id,
      course_id: student.courseId,
      session: '2025/2026',
      semester: 'First',
      score: firstSemesterScores[index % firstSemesterScores.length],
      published: true,
      created_by: adminId,
    },
    {
      student_id: student.id,
      course_id: student.courseId,
      session: '2025/2026',
      semester: 'Second',
      score: secondSemesterScores[index % secondSemesterScores.length],
      published: true,
      created_by: adminId,
    },
  ]));

  const { error: resultsError } = await supabase
    .from('results')
    .upsert(resultsData, { onConflict: 'student_id,course_id,session,semester' });
  if (resultsError) {
    console.warn(`Results seed skipped: ${resultsError.message}`);
  }

  // Announcements and lecturer internal memos
  const announcements = [
    { title: 'Welcome to the Student Management System', body: 'Please check your dashboard for course and unit updates.', audience: 'everyone', course_id: null },
    { title: 'Library Hours', body: 'The library will be open 8am-8pm on weekdays this term.', audience: 'everyone', course_id: null },
    { title: 'Lecturer briefing: moderation window', body: 'Please submit draft results before the moderation window closes on Friday.', audience: 'lecturers', course_id: null },
    { title: 'CS101 Assignment 1', body: 'Programming Fundamentals assignment 1 is due next Friday.', audience: 'students', course_id: byCode.CS101.id },
    { title: 'BUS201 Guest Lecture', body: 'A guest lecture on entrepreneurship will be held on Tuesday.', audience: 'students', course_id: byCode.BUS201.id },
    { title: 'DS301 Lab Setup', body: 'Install Python and Jupyter before the first lab session.', audience: 'students', course_id: byCode.DS301.id },
  ];

  // Avoid duplicate announcement spam on repeated runs: delete seeded titles created by seed (simple heuristic).
  await supabase.from('announcements').delete().in('title', announcements.map((a) => a.title));
  const { error: annError } = await supabase.from('announcements').insert(announcements);
  if (annError) throw annError;

  console.log(`Seed complete. Admin: admin@portal.test / ${PASSWORD}`);
  console.log(`Seed lecturer: lecturer@portal.test / ${PASSWORD} (department: CS, course: CS101)`);
  console.log(`Seeded ${seededStudents.length} students with password: ${PASSWORD}`);
  console.log(`Seeded ${resultsData.length} published results (2025/2026 First and Second semesters).`);
  console.log('Note: seeded students and lecturers have must_change_password=true.');
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
