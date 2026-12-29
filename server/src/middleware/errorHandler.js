import multer from 'multer';

export class HttpError extends Error {
  constructor(status, message, details = undefined) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'Endpoint not found.' });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Each photo must be 5 MB or smaller.' });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ error: 'You can upload at most 5 photos per donation.' });
    }
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  // PostgreSQL integrity / constraint violations
  if (err?.code === '23505') {
    return res.status(409).json({ error: 'A record with this unique value already exists.' });
  }
  if (err?.code === '23514' || err?.code === '22P02') {
    return res.status(400).json({ error: 'Invalid input or constraint violation.' });
  }
  if (err?.code === '23503') {
    return res.status(400).json({ error: 'Referenced record does not exist.' });
  }

  console.error('[API Error]', err);
  return res.status(500).json({ error: 'Internal server error.' });
}
