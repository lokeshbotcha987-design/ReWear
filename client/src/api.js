export async function apiRequest(path, options = {}) {
  const { body, headers = {}, ...rest } = options;
  const isFormData = body instanceof FormData;

  const response = await fetch(path, {
    credentials: 'include',
    headers: {
      ...(isFormData ? {} : body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    ...rest,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const error = new Error(data?.error || `Request failed (${response.status})`);
    error.status = response.status;
    error.details = data?.details;
    throw error;
  }

  return data;
}

export const CATEGORY_OPTIONS = [
  { value: 'shirt', label: 'Shirt' },
  { value: 't_shirt', label: 'T-Shirt' },
  { value: 'trousers', label: 'Trousers' },
  { value: 'saree', label: 'Saree' },
  { value: 'churidar', label: 'Churidar' },
  { value: 'dress', label: 'Dress' },
  { value: 'jacket', label: 'Jacket' },
  { value: 'kids_wear', label: 'Kids Wear' },
  { value: 'uniform', label: 'Uniform' },
  { value: 'other', label: 'Other' },
];

export const SIZE_OPTIONS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'FREE'];
export const AGE_GROUP_OPTIONS = [
  { value: 'infant', label: 'Infant' },
  { value: 'kids', label: 'Kids' },
  { value: 'teen', label: 'Teen' },
  { value: 'adult', label: 'Adult' },
  { value: 'senior', label: 'Senior' },
];
export const GENDER_OPTIONS = [
  { value: 'unisex', label: 'Unisex' },
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
];
export const SEASON_OPTIONS = [
  { value: 'all', label: 'All Season' },
  { value: 'summer', label: 'Summer' },
  { value: 'monsoon', label: 'Monsoon' },
  { value: 'winter', label: 'Winter' },
];
export const CONDITION_OPTIONS = [
  { value: 'new', label: 'New' },
  { value: 'like_new', label: 'Like New' },
  { value: 'good', label: 'Good' },
  { value: 'gently_used', label: 'Gently Used' },
];

export function formatLabel(value) {
  if (!value) return '';
  return String(value)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatDateTime(value) {
  if (!value) return '';
  return new Date(value).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function dashboardPathForRole(role) {
  switch (role) {
    case 'donor':
      return '/donor';
    case 'organization':
      return '/org';
    case 'volunteer':
      return '/volunteer';
    case 'admin':
      return '/admin';
    default:
      return '/';
  }
}
