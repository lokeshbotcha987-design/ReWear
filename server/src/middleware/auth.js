import jwt from 'jsonwebtoken';
import { COOKIE_NAME, getConfig } from '../config.js';
import { query } from '../db.js';

export function signAuthToken(user) {
  const cfg = getConfig();
  return jwt.sign(
    {
      sub: String(user.id),
      role: user.role,
      email: user.email,
      name: user.name,
    },
    cfg.jwtSecret,
    { expiresIn: '7d' }
  );
}

export function setAuthCookie(res, token) {
  const cfg = getConfig();
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cfg.isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res) {
  const cfg = getConfig();
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cfg.isProd,
    path: '/',
  });
}

export async function attachUserIfPresent(req, _res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) {
    return next();
  }
  try {
    const cfg = getConfig();
    const payload = jwt.verify(token, cfg.jwtSecret);
    const result = await query(
      `SELECT id, name, email, role, phone, created_at FROM users WHERE id = $1`,
      [payload.sub]
    );
    if (result.rows.length === 0) {
      return next();
    }
    const user = result.rows[0];
    req.user = {
      id: Number(user.id),
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
    };

    if (user.role === 'organization') {
      const orgRes = await query(
        `SELECT o.id, o.name, o.verification_status
         FROM organization_members om
         JOIN organizations o ON o.id = om.organization_id
         WHERE om.user_id = $1
         ORDER BY om.id ASC
         LIMIT 1`,
        [user.id]
      );
      if (orgRes.rows.length > 0) {
        req.user.organizationId = Number(orgRes.rows[0].id);
        req.user.organizationName = orgRes.rows[0].name;
        req.user.organizationStatus = orgRes.rows[0].verification_status;
      }
    }

    if (user.role === 'volunteer') {
      const volRes = await query(
        `SELECT id, approval_status, service_area, vehicle_type
         FROM volunteer_profiles
         WHERE user_id = $1`,
        [user.id]
      );
      if (volRes.rows.length > 0) {
        req.user.volunteerProfileId = Number(volRes.rows[0].id);
        req.user.volunteerStatus = volRes.rows[0].approval_status;
      }
    }
  } catch {
    // Invalid or expired cookie is treated as unauthenticated.
  }
  return next();
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  return next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    }
    return next();
  };
}

export function requireVerifiedOrg(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.user.role !== 'organization') {
    return res.status(403).json({ error: 'Organization account required.' });
  }
  if (!req.user.organizationId) {
    return res.status(403).json({ error: 'No organization profile linked to this account.' });
  }
  if (req.user.organizationStatus !== 'verified') {
    return res.status(403).json({
      error: 'Your organization must be verified by an admin before posting needs or viewing donations.',
    });
  }
  return next();
}

export function requireApprovedVolunteer(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.user.role !== 'volunteer') {
    return res.status(403).json({ error: 'Volunteer account required.' });
  }
  if (req.user.volunteerStatus !== 'approved') {
    return res.status(403).json({
      error: 'Your volunteer profile must be approved by an admin before accepting pickups.',
    });
  }
  return next();
}
