import { supabase } from './supabaseClient.js';

export async function fetchRelevantAnnouncements({ courseId = null, courseIds = [], limit = null } = {}) {
  let query = supabase
    .from('announcements')
    .select('id, title, body, course_id, created_at, updated_at, courses(code,name)')
    .order('created_at', { ascending: false });

  if (limit) query = query.limit(limit);

  const { data, error } = await query;
  if (error) throw error;

  const allowed = new Set([...(courseIds || []), ...(courseId ? [courseId] : [])].filter(Boolean));
  const filtered = (data || []).filter((a) => a.course_id === null || allowed.has(a.course_id));
  return filtered;
}
