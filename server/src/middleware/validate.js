import { HttpError } from './errorHandler.js';

export function parseWithSchema(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    throw new HttpError(400, details[0]?.message || 'Validation failed.', details);
  }
  return result.data;
}

export function parseIdParam(rawValue, label = 'ID') {
  const num = Number(rawValue);
  if (!Number.isInteger(num) || num <= 0) {
    throw new HttpError(400, `Invalid ${label}.`);
  }
  return num;
}
