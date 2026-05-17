import { logger } from '../utils/logger.js';

export function errorHandler(err, req, res, next) {
  // Handle known business errors thrown from transactions
  if (err.code === 'CAPACITY_EXCEEDED') {
    return res.status(409).json({
      success: false,
      error: { code: 'CAPACITY_EXCEEDED', message: 'Event is at capacity', remaining: err.remaining ?? 0 },
    });
  }

  const status = err.status || err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';
  const message = status < 500 ? err.message : 'Internal server error';

  logger.error('Unhandled error', {
    code,
    message: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    path: req.path,
    method: req.method,
    ip: req.ip,
    requestId: req.id,
  });

  res.status(status).json({ success: false, error: { code, message } });
}
