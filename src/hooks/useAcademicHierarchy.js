import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabaseClient.js';

/**
 * Loads the College -> Department -> Course tree once and exposes helpers for
 * cascading selects. Keeping this in one place makes every admin form filter
 * departments by college and courses by department consistently.
 */
export default function useAcademicHierarchy() {
  const [faculties, setFaculties] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [facultyRes, departmentRes, courseRes] = await Promise.all([
      supabase.from('faculties').select('id, name').order('name'),
      supabase.from('departments').select('id, faculty_id, code, name').order('name'),
      supabase.from('courses').select('id, department_id, code, name, credits').order('name'),
    ]);

    const error = facultyRes.error || departmentRes.error || courseRes.error;
    if (error) toast.error(error.message);

    setFaculties(facultyRes.data || []);
    setDepartments(departmentRes.data || []);
    setCourses(courseRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const departmentsFor = useCallback((facultyId) => (
    facultyId ? departments.filter((department) => department.faculty_id === facultyId) : departments
  ), [departments]);

  const coursesFor = useCallback(({ facultyId = '', departmentId = '' } = {}) => {
    if (departmentId) {
      return courses.filter((course) => course.department_id === departmentId);
    }
    if (facultyId) {
      const departmentIds = new Set(
        departments
          .filter((department) => department.faculty_id === facultyId)
          .map((department) => department.id),
      );
      return courses.filter((course) => departmentIds.has(course.department_id));
    }
    return courses;
  }, [courses, departments]);

  const facultyForDepartment = useCallback((departmentId) => (
    departments.find((department) => department.id === departmentId)?.faculty_id || ''
  ), [departments]);

  const departmentForCourse = useCallback((courseId) => (
    courses.find((course) => course.id === courseId)?.department_id || ''
  ), [courses]);

  return {
    faculties,
    departments,
    courses,
    loading,
    reload: load,
    departmentsFor,
    coursesFor,
    facultyForDepartment,
    departmentForCourse,
  };
}
