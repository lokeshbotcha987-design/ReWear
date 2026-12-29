import dotenv from 'dotenv';

dotenv.config();

export const CATEGORIES = [
  'shirt',
  't_shirt',
  'trousers',
  'saree',
  'churidar',
  'dress',
  'jacket',
  'kids_wear',
  'uniform',
  'other',
];

export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'FREE'];
export const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
export const AGE_GROUPS = ['infant', 'kids', 'teen', 'adult', 'senior'];
export const GENDERS = ['male', 'female', 'unisex'];
export const SEASONS = ['summer', 'monsoon', 'winter', 'all'];
export const CONDITIONS = ['new', 'like_new', 'good', 'gently_used'];
export const ROLES = ['donor', 'organization', 'volunteer', 'admin'];
export const DELIVERY_METHODS = ['drop_off', 'pickup'];
export const DONATION_STATUSES = [
  'listed',
  'accepted',
  'collected',
  'received',
  'inspected',
  'sorted',
  'distributed',
  'declined',
  'cancelled',
  'unsuitable',
];

export const COOKIE_NAME = 'rewear_token';
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_UPLOAD_FILES = 5;
export const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp'];

export function getConfig() {
  const isProd = process.env.NODE_ENV === 'production';
  const jwtSecret = process.env.JWT_SECRET || (isProd ? '' : 'dev-only-insecure-secret-change-in-production-32bytes');

  if (isProd && jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be set to at least 32 characters in production.');
  }

  return {
    port: Number(process.env.PORT) || 5000,
    nodeEnv: process.env.NODE_ENV || 'development',
    isProd,
    databaseUrl: process.env.DATABASE_URL || '',
    dbSsl:
      process.env.DB_SSL === 'true' ||
      (process.env.DATABASE_URL || '').includes('supabase.co') ||
      (process.env.DATABASE_URL || '').includes('pooler.supabase.com'),
    jwtSecret,
    clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseSecretKey: process.env.SUPABASE_SECRET_KEY || '',
    supabasePhotoBucket: process.env.SUPABASE_PHOTO_BUCKET || 'donation-photos',
    mlServiceUrl: process.env.ML_SERVICE_URL || '',
    mlApiKey: process.env.ML_API_KEY || '',
  };
}
