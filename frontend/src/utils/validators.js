export const isValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim());

export const isValidPhone = (v) => /^[6-9]\d{9}$/.test(String(v).replace(/\s/g, ''));

export const isValidHtpId = (v) => /^HTP-\d{4}-\d{4}$/.test(String(v).trim().toUpperCase());

export const isValidUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v));

export const isNonEmpty = (v) => typeof v === 'string' && v.trim().length > 0;

export const maxLength = (v, n) => typeof v === 'string' && v.trim().length <= n;
