import { z } from 'zod';
import { unprocessable, fail } from '../utils/response.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// HTP-ID format: HTP-YYYY-XXXX or HTP-YYYY-XXXXXX (4 or 6 char segment)
// Safe charset only — no O, 0, I, 1, L, U
const HTP_ID_RE = /^HTP-\d{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4,6}$/;

// Reusable Zod schema for HTP-ID fields — validates format, normalizes to uppercase
export const htpIdSchema = z
  .string()
  .min(12)
  .max(16)
  .transform((v) => v.toUpperCase().trim())
  .refine((v) => HTP_ID_RE.test(v), {
    message: 'Invalid HTP-ID format. Expected HTP-YYYY-XXXX using safe characters.',
  });

// Validate req.body against a Zod schema
export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.errors.map((e) => ({
        field: e.path.join('.'),
        message: e.message,
      }));
      return unprocessable(res, 'Validation failed', details);
    }
    req.body = result.data;
    next();
  };
}

// Validate req.query
export function validateQuery(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      const details = result.error.errors.map((e) => ({
        field: e.path.join('.'),
        message: e.message,
      }));
      return unprocessable(res, 'Invalid query parameters', details);
    }
    req.query = result.data;
    next();
  };
}

// Validate that named route params are valid UUIDs — prevents enumeration and injection
export function validateUuidParams(...paramNames) {
  return (req, res, next) => {
    for (const name of paramNames) {
      const val = req.params[name];
      if (val && !UUID_RE.test(val)) {
        return fail(res, 400, 'INVALID_PARAM', `Invalid identifier: ${name}`);
      }
    }
    next();
  };
}

// Prevent open redirects — only allow same-origin or allowlisted paths
export function safeRedirect(res, url) {
  const allowed = process.env.FRONTEND_URL;
  try {
    const parsed = new URL(url, allowed);
    if (parsed.origin !== new URL(allowed).origin) {
      return res.redirect(allowed);
    }
    return res.redirect(parsed.href);
  } catch {
    return res.redirect(allowed);
  }
}
