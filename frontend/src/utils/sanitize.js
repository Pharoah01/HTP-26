// Strip HTML tags and dangerous characters to prevent XSS
export function sanitizeText(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[<>]/g, '')           // strip angle brackets
    .replace(/javascript:/gi, '')   // strip js: URIs
    .replace(/on\w+=/gi, '')        // strip event handlers
    .trim();
}

// Safe display of user-supplied content in JSX (use as text content, never dangerouslySetInnerHTML)
export function sanitizeDisplay(value) {
  if (value === null || value === undefined) return '—';
  return String(value).replace(/[<>]/g, '').trim() || '—';
}

// Validate and sanitize email
export function sanitizeEmail(value) {
  if (typeof value !== 'string') return '';
  return value.toLowerCase().trim().replace(/[^a-z0-9@._+-]/g, '');
}
