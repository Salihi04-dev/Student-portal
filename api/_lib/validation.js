export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
}

export function cleanString(value) {
  const str = String(value ?? '').trim();
  return str || '';
}

export function optionalString(value) {
  const str = String(value ?? '').trim();
  return str || null;
}
