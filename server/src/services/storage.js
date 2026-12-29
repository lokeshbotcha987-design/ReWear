import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { ALLOWED_IMAGE_MIME, getConfig, MAX_UPLOAD_BYTES } from '../config.js';
import { HttpError } from '../middleware/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const LOCAL_UPLOAD_ROOT = path.resolve(__dirname, '../../uploads');

const EXT_BY_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

let supabaseClient = null;

function isSupabaseStorageConfigured() {
  const cfg = getConfig();
  return Boolean(cfg.supabaseUrl && cfg.supabaseSecretKey);
}

function getSupabaseClient() {
  if (!supabaseClient) {
    const cfg = getConfig();
    supabaseClient = createClient(cfg.supabaseUrl, cfg.supabaseSecretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabaseClient;
}

export function validateImageFile(file) {
  if (!file) {
    throw new HttpError(400, 'Missing file.');
  }
  if (!ALLOWED_IMAGE_MIME.includes(file.mimetype)) {
    throw new HttpError(400, 'Only JPEG, PNG, and WebP images are allowed.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new HttpError(400, 'Each photo must be 5 MB or smaller.');
  }
  const ext = path.extname(file.originalname || '').toLowerCase();
  const allowedExts = ['.jpg', '.jpeg', '.png', '.webp'];
  if (ext && !allowedExts.includes(ext)) {
    throw new HttpError(400, 'Only .jpg, .jpeg, .png, and .webp image files are allowed.');
  }
}

export async function saveDonationPhoto(file, donationId) {
  validateImageFile(file);
  const ext = EXT_BY_MIME[file.mimetype] || '.jpg';
  const safeKey = `donations/${donationId}/${crypto.randomUUID()}${ext}`;

  if (isSupabaseStorageConfigured()) {
    const cfg = getConfig();
    const client = getSupabaseClient();
    const { error } = await client.storage
      .from(cfg.supabasePhotoBucket)
      .upload(safeKey, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });
    if (error) {
      throw new HttpError(502, `Photo upload failed: ${error.message}`);
    }
    return {
      storage_backend: 'supabase',
      storage_path: safeKey,
    };
  }

  // Local development fallback (ignored by Git)
  const fullPath = path.join(LOCAL_UPLOAD_ROOT, safeKey);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, file.buffer);
  return {
    storage_backend: 'local',
    storage_path: safeKey,
  };
}

export async function getPhotoViewUrl(photoRow) {
  if (photoRow.storage_backend === 'supabase' && isSupabaseStorageConfigured()) {
    const cfg = getConfig();
    const client = getSupabaseClient();
    const { data, error } = await client.storage
      .from(cfg.supabasePhotoBucket)
      .createSignedUrl(photoRow.storage_path, 3600);
    if (!error && data?.signedUrl) {
      return data.signedUrl;
    }
  }
  return `/api/donations/photos/${photoRow.id}`;
}

export async function readLocalPhotoBuffer(storagePath) {
  const normalized = path.normalize(storagePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.join(LOCAL_UPLOAD_ROOT, normalized);
  if (!fullPath.startsWith(LOCAL_UPLOAD_ROOT)) {
    throw new HttpError(400, 'Invalid photo path.');
  }
  return fs.readFile(fullPath);
}
