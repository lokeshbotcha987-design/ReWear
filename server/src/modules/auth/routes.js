import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { CONDITIONS } from '../../config.js';
import { query, withTransaction } from '../../db.js';
import {
  clearAuthCookie,
  requireAuth,
  setAuthCookie,
  signAuthToken,
} from '../../middleware/auth.js';
import { asyncHandler, HttpError } from '../../middleware/errorHandler.js';
import { parseIdParam, parseWithSchema } from '../../middleware/validate.js';
import { notifyAdmins } from '../../services/notify.js';

const router = express.Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(120),
  email: z.string().trim().email('Enter a valid email address.').transform((s) => s.toLowerCase()),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  phone: z.string().trim().max(30).optional().default(''),
  role: z.enum(['donor', 'organization', 'volunteer']),
  // Optional organization fields when role === 'organization'
  organizationName: z.string().trim().min(2).max(150).optional(),
  organizationType: z.enum(['orphanage', 'old_age_home', 'community_shelter']).optional().default('community_shelter'),
  registrationNumber: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(1000).optional(),
  acceptedConditions: z.array(z.enum(CONDITIONS)).min(1).optional(),
  // Optional volunteer fields when role === 'volunteer'
  serviceArea: z.string().trim().max(150).optional(),
  vehicleType: z.enum(['foot', 'bicycle', 'two_wheeler', 'car', 'van']).optional(),
  availabilityNote: z.string().trim().max(300).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email().transform((s) => s.toLowerCase()),
  password: z.string().min(1, 'Password is required.'),
});

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const input = parseWithSchema(registerSchema, req.body);

    if (input.role === 'organization') {
      if (!input.organizationName || !input.registrationNumber) {
        throw new HttpError(400, 'Organization name and registration number are required.');
      }
    }

    const existing = await query('SELECT id FROM users WHERE email = $1', [input.email]);
    if (existing.rows.length > 0) {
      throw new HttpError(409, 'An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);

    const created = await withTransaction(async (client) => {
      const userRes = await client.query(
        `INSERT INTO users (name, email, password_hash, role, phone)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, name, email, role, phone, created_at`,
        [input.name, input.email, passwordHash, input.role, input.phone || null]
      );
      const user = userRes.rows[0];
      let organization = null;
      let volunteerProfile = null;

      if (input.role === 'organization') {
        const orgRes = await client.query(
          `INSERT INTO organizations (name, organization_type, description, registration_number, contact_email, contact_phone, accepted_conditions)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id, name, organization_type, verification_status, accepted_conditions`,
          [
            input.organizationName,
            input.organizationType || 'community_shelter',
            input.description || '',
            input.registrationNumber,
            input.email,
            input.phone || null,
            input.acceptedConditions || ['new', 'like_new', 'good'],
          ]
        );
        organization = orgRes.rows[0];
        await client.query(
          `INSERT INTO organization_members (organization_id, user_id, member_role)
           VALUES ($1, $2, 'owner')`,
          [organization.id, user.id]
        );
        await notifyAdmins(client, {
          title: 'New organization awaiting verification',
          message: `${organization.name} (${input.registrationNumber}) registered and needs review.`,
          linkPath: '/admin',
        });
      }

      if (input.role === 'volunteer') {
        const volRes = await client.query(
          `INSERT INTO volunteer_profiles (user_id, service_area, vehicle_type, availability_note)
           VALUES ($1, $2, $3, $4)
           RETURNING id, approval_status, service_area, vehicle_type`,
          [
            user.id,
            input.serviceArea || '',
            input.vehicleType || 'two_wheeler',
            input.availabilityNote || '',
          ]
        );
        volunteerProfile = volRes.rows[0];
        await notifyAdmins(client, {
          title: 'New volunteer awaiting approval',
          message: `${user.name} applied to volunteer in ${input.serviceArea || 'the district'}.`,
          linkPath: '/admin',
        });
      }

      return { user, organization, volunteerProfile };
    });

    const token = signAuthToken(created.user);
    setAuthCookie(res, token);

    return res.status(201).json({
      user: {
        id: Number(created.user.id),
        name: created.user.name,
        email: created.user.email,
        role: created.user.role,
        phone: created.user.phone,
        ...(created.organization
          ? {
              organizationId: Number(created.organization.id),
              organizationName: created.organization.name,
              organizationStatus: created.organization.verification_status,
            }
          : {}),
        ...(created.volunteerProfile
          ? {
              volunteerProfileId: Number(created.volunteerProfile.id),
              volunteerStatus: created.volunteerProfile.approval_status,
            }
          : {}),
      },
    });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const input = parseWithSchema(loginSchema, req.body);

    const userRes = await query(
      `SELECT id, name, email, password_hash, role, phone FROM users WHERE email = $1`,
      [input.email]
    );
    if (userRes.rows.length === 0) {
      throw new HttpError(401, 'Invalid email or password.');
    }

    const user = userRes.rows[0];
    const ok = await bcrypt.compare(input.password, user.password_hash);
    if (!ok) {
      throw new HttpError(401, 'Invalid email or password.');
    }

    const responseUser = {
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
         ORDER BY om.id ASC LIMIT 1`,
        [user.id]
      );
      if (orgRes.rows.length > 0) {
        responseUser.organizationId = Number(orgRes.rows[0].id);
        responseUser.organizationName = orgRes.rows[0].name;
        responseUser.organizationStatus = orgRes.rows[0].verification_status;
      }
    }

    if (user.role === 'volunteer') {
      const volRes = await query(
        `SELECT id, approval_status FROM volunteer_profiles WHERE user_id = $1`,
        [user.id]
      );
      if (volRes.rows.length > 0) {
        responseUser.volunteerProfileId = Number(volRes.rows[0].id);
        responseUser.volunteerStatus = volRes.rows[0].approval_status;
      }
    }

    const token = signAuthToken(user);
    setAuthCookie(res, token);

    return res.json({ user: responseUser });
  })
);

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  return res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

router.get(
  '/notifications',
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT id, title, message, link_path, is_read, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 30`,
      [req.user.id]
    );
    return res.json({
      notifications: result.rows.map((r) => ({ ...r, id: Number(r.id) })),
    });
  })
);

router.patch(
  '/notifications/:id/read',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'notification ID');
    const result = await query(
      `UPDATE notifications
       SET is_read = true
       WHERE id = $1 AND user_id = $2
       RETURNING id, is_read`,
      [id, req.user.id]
    );
    if (result.rows.length === 0) {
      throw new HttpError(404, 'Notification not found.');
    }
    return res.json({ ok: true });
  })
);

export default router;
