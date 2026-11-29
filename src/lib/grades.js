export const SEMESTERS = ['First', 'Second'];

export const GRADE_SCALE = [
  { min: 70, grade: 'A', point: 5 },
  { min: 60, grade: 'B', point: 4 },
  { min: 50, grade: 'C', point: 3 },
  { min: 45, grade: 'D', point: 2 },
  { min: 40, grade: 'E', point: 1 },
  { min: 0, grade: 'F', point: 0 },
];

function toNumber(value) {
  if (value === '' || value === null || value === undefined) return NaN;
  return Number(value);
}

export function gradeForScore(score) {
  const value = toNumber(score);
  if (!Number.isFinite(value)) return { grade: '—', point: 0 };
  return GRADE_SCALE.find((band) => value >= band.min) || GRADE_SCALE[GRADE_SCALE.length - 1];
}

export function formatScore(score) {
  const value = toNumber(score);
  if (!Number.isFinite(value)) return '—';
  return value.toFixed(Number.isInteger(value) ? 0 : 1);
}

export function computeGpa(rows = []) {
  let qualityPoints = 0;
  let credits = 0;

  for (const row of rows) {
    const courseCredits = Number(row.credits ?? row.courses?.credits ?? 0);
    if (!courseCredits) continue;
    const point = Number(row.gradePoint ?? gradeForScore(row.score).point);
    credits += courseCredits;
    qualityPoints += point * courseCredits;
  }

  return {
    qualityPoints,
    credits,
    gpa: credits ? qualityPoints / credits : 0,
  };
}

export function formatGpa(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
}

export function currentSession(date = new Date()) {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  return month >= 8 ? `${year}/${year + 1}` : `${year - 1}/${year}`;
}

export function resultKey(session, semester) {
  return `${session}::${semester}`;
}

export function sortSemesters(a, b) {
  return SEMESTERS.indexOf(a) - SEMESTERS.indexOf(b);
}
