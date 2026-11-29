/**
 * Local-only seed script for Student Management System.
 * Run with: node scripts/seed.js
 *
 * Requires in .env.local (or environment):
 *   SUPABASE_URL=https://<project-ref>.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
 *
 * Run migrations 0001-0013 before seeding.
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
    { name: 'College of Computing and Information Sciences', description: 'Computing, software, cybersecurity, and information technology programmes.' },
    { name: 'College of Social and Management Sciences', description: 'Accounting, business, economics, and management programmes.' },
  ];

  const { data: faculties, error: facultiesError } = await supabase
    .from('faculties')
    .upsert(facultiesData, { onConflict: 'name' })
    .select();
  if (facultiesError) throw facultiesError;
  const facultyByName = Object.fromEntries(faculties.map((f) => [f.name, f]));

  const departmentsData = [
    { faculty: 'College of Computing and Information Sciences', code: 'CSC', name: 'Computer Science', description: 'Software, systems, and computing.' },
    { faculty: 'College of Computing and Information Sciences', code: 'CYB', name: 'Cyber Security', description: 'Security, networks, and digital forensics.' },
    { faculty: 'College of Social and Management Sciences', code: 'BUS', name: 'Business Administration', description: 'Management, finance, and entrepreneurship.' },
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
    { code: 'CSC 1201', name: 'Introduction to Computer Science', department: 'CSC', credits: 3, description: 'Foundations of computing and problem solving.' },
    { code: 'CSC 2223', name: 'Foundation of Sequential Programming', department: 'CSC', credits: 3, description: 'Variables, control flow, functions, and algorithms.' },
    { code: 'CSC 2314', name: 'Computer Hardware', department: 'CSC', credits: 3, description: 'Digital logic, processors, memory, and peripherals.' },
    { code: 'CSC 3312', name: 'Computer Architecture and Organization I', department: 'CSC', credits: 3, description: 'Instruction sets and processor organisation.' },
    { code: 'CYB 1201', name: 'Introduction to Cyber Security', department: 'CYB', credits: 3, description: 'Security principles, threats, and controls.' },
    { code: 'BUS 4312', name: 'Analysis for Business Decisions', department: 'BUS', credits: 3, description: 'Quantitative methods for management decisions.' },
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

  // Seed admin (convenience for dev; still document manual admin bootstrap).
  const adminId = await ensureUser({ email: 'admin@portal.test', fullName: 'Portal Admin', role: 'admin', mustChangePassword: false });

  // Seed a lecturer in the Computer Science department, teaching two courses.
  const lecturerId = await ensureUser({ email: 'lecturer@portal.test', fullName: 'Portal Lecturer', role: 'lecturer', mustChangePassword: true });
  const { error: lecturerProfileError } = await supabase.from('lecturer_profiles').upsert({
    lecturer_id: lecturerId,
    faculty_id: facultyByName['College of Computing and Information Sciences'].id,
    department_id: departmentByCode.CSC.id,
  }, { onConflict: 'lecturer_id' });
  if (lecturerProfileError) throw lecturerProfileError;

  const { error: lecturerCoursesError } = await supabase.from('lecturer_courses').upsert([
    { lecturer_id: lecturerId, course_id: byCode['CSC 1201'].id },
    { lecturer_id: lecturerId, course_id: byCode['CSC 2223'].id },
  ], { onConflict: 'lecturer_id,course_id' });
  if (lecturerCoursesError) throw lecturerCoursesError;

  const coursesByDepartment = courses.reduce((acc, course) => {
    (acc[course.department_id] ||= []).push(course);
    return acc;
  }, {});

  const seededStudents = [];

  for (let i = 0; i < 20; i++) {
    const fullName = `${firstNames[i]} ${lastNames[i]}`;
    const email = `student${String(i + 1).padStart(2, '0')}@portal.test`;
    const departmentCode = i % 2 === 0 ? 'CSC' : 'BUS';
    const department = departmentByCode[departmentCode];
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
      department_id: department.id,
      enrolled_by: adminId,
    }, { onConflict: 'student_id' });
    if (enrollError) throw enrollError;

    const departmentCourses = coursesByDepartment[department.id] || [];
    const pickedCourses = departmentCourses.slice(0, 2);
    seededStudents.push({ id: userId, email, fullName, departmentId: department.id, courses: pickedCourses });
  }

  const sessions = [
    { session: '2025/2026', semester: 'First' },
    { session: '2025/2026', semester: 'Second' },
  ];

  const registrationRows = seededStudents.flatMap((student) => (
    sessions.flatMap(({ session, semester }) => (
      student.courses.map((course) => ({
        student_id: student.id,
        course_id: course.id,
        session,
        semester,
        registered_by: adminId,
      }))
    ))
  ));

  const { error: registrationError } = await supabase
    .from('course_registrations')
    .upsert(registrationRows, { onConflict: 'student_id,course_id,session,semester' });
  if (registrationError) throw registrationError;

  // Sample published results across two semesters so the GPA/CGPA screens have data.
  const firstSemesterScores = [78, 65, 54, 47, 41, 88, 72, 61, 50, 44, 39, 83, 69, 58, 46, 91, 75, 63, 52, 40];
  const secondSemesterScores = [82, 70, 59, 52, 45, 90, 74, 66, 55, 48, 42, 86, 71, 62, 51, 93, 77, 68, 56, 43];

  const resultsData = seededStudents.flatMap((student, index) => (
    sessions.flatMap(({ session, semester }) => (
      student.courses.map((course, courseIndex) => ({
        student_id: student.id,
        course_id: course.id,
        session,
        semester,
        score: semester === 'First'
          ? firstSemesterScores[(index + courseIndex) % firstSemesterScores.length]
          : secondSemesterScores[(index + courseIndex) % secondSemesterScores.length],
        published: true,
        created_by: adminId,
      }))
    ))
  ));

  const { error: resultsError } = await supabase
    .from('results')
    .upsert(resultsData, { onConflict: 'student_id,course_id,session,semester' });
  if (resultsError) {
    console.warn(`Results seed skipped: ${resultsError.message}`);
  }

  // Announcements and lecturer internal memos
  const announcements = [
    { title: 'Welcome to the Student Management System', body: 'Please check your dashboard for department and course updates.', audience: 'everyone', course_id: null },
    { title: 'Library Hours', body: 'The library will be open 8am-8pm on weekdays this term.', audience: 'everyone', course_id: null },
    { title: 'Lecturer briefing: moderation window', body: 'Please submit draft results before the moderation window closes on Friday.', audience: 'lecturers', course_id: null },
    { title: 'CSC 1201 Assignment 1', body: 'Introduction to Computer Science assignment 1 is due next Friday.', audience: 'students', course_id: byCode['CSC 1201'].id },
    { title: 'CSC 2223 Lab Setup', body: 'Install your preferred editor before the first programming lab.', audience: 'students', course_id: byCode['CSC 2223'].id },
    { title: 'BUS 4312 Guest Lecture', body: 'A guest lecture on business analytics will be held on Tuesday.', audience: 'students', course_id: byCode['BUS 4312'].id },
  ];

  // Avoid duplicate announcement spam on repeated runs: delete seeded titles created by seed (simple heuristic).
  await supabase.from('announcements').delete().in('title', announcements.map((a) => a.title));
  const { error: annError } = await supabase.from('announcements').insert(announcements);
  if (annError) throw annError;

  console.log(`Seed complete. Admin: admin@portal.test / ${PASSWORD}`);
  console.log(`Seed lecturer: lecturer@portal.test / ${PASSWORD} (department: CSC, courses: CSC 1201 and CSC 2223)`);
  console.log(`Seeded ${seededStudents.length} students with password: ${PASSWORD}`);
  console.log(`Seeded ${registrationRows.length} course registrations and ${resultsData.length} published results.`);
  console.log('Note: seeded students and lecturers have must_change_password=true.');
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
