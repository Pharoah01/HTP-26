export const ok = (res, data = {}, message = null, meta = null) =>
  res.status(200).json({ success: true, data, ...(message && { message }), ...(meta && { meta }) });

export const created = (res, data = {}, message = null) =>
  res.status(201).json({ success: true, data, ...(message && { message }) });

export const noContent = (res) => res.status(204).send();

export const fail = (res, status, code, message, details = null) =>
  res.status(status).json({
    success: false,
    error: { code, message, ...(details && { details }) },
  });


export const unauthorized = (res, msg = 'Unauthorized') => fail(res, 401, 'UNAUTHORIZED', msg);
export const badRequest = (res, msg = 'Bad request') => fail(res, 400, 'BAD_REQUEST', msg);
export const forbidden = (res, msg = 'Forbidden') => fail(res, 403, 'FORBIDDEN', msg);
export const notFound = (res, msg = 'Not found') => fail(res, 404, 'NOT_FOUND', msg);
export const conflict = (res, code, msg) => fail(res, 409, code, msg);
export const unprocessable = (res, msg, details) => fail(res, 422, 'VALIDATION_ERROR', msg, details);
export const locked = (res, msg) => fail(res, 423, 'EVENT_LOCKED', msg);
export const tooMany = (res, msg = 'Too many requests') => fail(res, 429, 'RATE_LIMITED', msg);
