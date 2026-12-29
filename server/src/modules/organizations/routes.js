import express from 'express';
import { z } from 'zod';
import { CONDITIONS } from '../../config.js';
import { query } from '../../db.js';
import { requireRole, requireVerifiedOrg } from '../../middleware/auth.js';
import { asyncHandler, HttpError } from '../../middleware/errorHandler.js';
import { parseIdParam, parseWithSchema } from '../../middleware/validate.js';

const router = express.Router();

const collectionPointSchema = z.object({
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(5).max(300),
  hours: z.string().trim().min(2).max(120).optional().default('Mon–Sat, 9:00 AM – 6:00 PM'),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});

const updateOrgSchema = z.object({
  description: z.string().trim().max(1000).optional(),
  contactPhone: z.string().trim().max(30).optional(),
  acceptedConditions: z.array(z.enum(CONDITIONS)).min(1).optional(),
});

// Public list of verified organizations and their active collection points (for map)
router.get(
  '/public/collection-points',
  asyncHandler(async (_req, res) => {
    const result = await query(
      `SELECT
         cp.id,
         cp.organization_id,
         o.name AS organization_name,
         o.organization_type,
         o.accepted_conditions,
         cp.name,
         cp.address,
         cp.hours,
         cp.latitude,
         cp.longitude
       FROM collection_points cp
       JOIN organizations o ON o.id = cp.organization_id
       WHERE cp.is_active = true
         AND o.verification_status = 'verified'
       ORDER BY o.organization_type ASC, o.name ASC, cp.name ASC`
    );
    return res.json({
      points: result.rows.map((r) => ({
        ...r,
        id: Number(r.id),
        organization_id: Number(r.organization_id),
        latitude: Number(r.latitude),
        longitude: Number(r.longitude),
      })),
    });
  })
);

// Public impact stats derived purely from item counts
router.get(
  '/public/impact',
  asyncHandler(async (_req, res) => {
    const result = await query(`SELECT * FROM v_impact_summary`);
    return res.json({ impact: result.rows[0] || {} });
  })
);

// Organization's own profile (accessible even while pending verification)
router.get(
  '/me',
  requireRole('organization'),
  asyncHandler(async (req, res) => {
    if (!req.user.organizationId) {
      throw new HttpError(404, 'Organization profile not found.');
    }
    const orgRes = await query(
      `SELECT id, name, organization_type, description, registration_number, contact_email, contact_phone,
              verification_status, verified_at, rejection_reason, accepted_conditions, created_at
       FROM organizations WHERE id = $1`,
      [req.user.organizationId]
    );
    const pointsRes = await query(
      `SELECT id, name, address, hours, latitude, longitude, is_active
       FROM collection_points WHERE organization_id = $1 ORDER BY id ASC`,
      [req.user.organizationId]
    );
    const docsRes = await query(
      `SELECT id, document_type, file_name, uploaded_at
       FROM organization_documents WHERE organization_id = $1 ORDER BY uploaded_at DESC`,
      [req.user.organizationId]
    );
    return res.json({
      organization: { ...orgRes.rows[0], id: Number(orgRes.rows[0].id) },
      collectionPoints: pointsRes.rows.map((p) => ({
        ...p,
        id: Number(p.id),
        latitude: Number(p.latitude),
        longitude: Number(p.longitude),
      })),
      documents: docsRes.rows.map((d) => ({ ...d, id: Number(d.id) })),
    });
  })
);

router.patch(
  '/me',
  requireRole('organization'),
  asyncHandler(async (req, res) => {
    const input = parseWithSchema(updateOrgSchema, req.body);
    const fields = [];
    const params = [];
    if (input.description !== undefined) {
      params.push(input.description);
      fields.push(`description = $${params.length}`);
    }
    if (input.contactPhone !== undefined) {
      params.push(input.contactPhone || null);
      fields.push(`contact_phone = $${params.length}`);
    }
    if (input.acceptedConditions !== undefined) {
      params.push(input.acceptedConditions);
      fields.push(`accepted_conditions = $${params.length}`);
    }
    if (fields.length === 0) {
      throw new HttpError(400, 'No fields to update.');
    }
    params.push(req.user.organizationId);
    const result = await query(
      `UPDATE organizations SET ${fields.join(', ')} WHERE id = $${params.length}
       RETURNING id, name, description, contact_phone, accepted_conditions, verification_status`,
      params
    );
    return res.json({ organization: { ...result.rows[0], id: Number(result.rows[0].id) } });
  })
);

// Collection points CRUD for verified organizations (or admins via admin module)
router.post(
  '/me/collection-points',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const input = parseWithSchema(collectionPointSchema, req.body);
    const result = await query(
      `INSERT INTO collection_points (organization_id, name, address, hours, latitude, longitude)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, organization_id, name, address, hours, latitude, longitude, is_active`,
      [req.user.organizationId, input.name, input.address, input.hours, input.latitude, input.longitude]
    );
    const row = result.rows[0];
    return res.status(201).json({
      point: {
        ...row,
        id: Number(row.id),
        organization_id: Number(row.organization_id),
        latitude: Number(row.latitude),
        longitude: Number(row.longitude),
      },
    });
  })
);

router.delete(
  '/me/collection-points/:pointId',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const pointId = parseIdParam(req.params.pointId, 'collection point ID');
    const result = await query(
      `UPDATE collection_points
       SET is_active = false
       WHERE id = $1 AND organization_id = $2
       RETURNING id`,
      [pointId, req.user.organizationId]
    );
    if (result.rows.length === 0) {
      throw new HttpError(404, 'Collection point not found.');
    }
    return res.json({ ok: true });
  })
);

// Verified organization views incoming donations linked to it
router.get(
  '/me/donations',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const donationsRes = await query(
      `SELECT
         d.id, d.title, d.notes, d.delivery_method, d.status, d.created_at, d.updated_at,
         d.need_id, n.title AS need_title,
         d.point_id, cp.name AS point_name,
         u.name AS donor_name,
         vu.name AS volunteer_name,
         COALESCE(SUM(di.listed_qty), 0)::integer AS total_listed,
         COALESCE(SUM(di.accepted_qty), 0)::integer AS total_accepted,
         COALESCE(SUM(di.rejected_qty), 0)::integer AS total_rejected,
         COALESCE(SUM(di.distributed_qty), 0)::integer AS total_distributed
       FROM donations d
       JOIN users u ON u.id = d.donor_id
       LEFT JOIN users vu ON vu.id = d.volunteer_id
       LEFT JOIN needs n ON n.id = d.need_id
       LEFT JOIN collection_points cp ON cp.id = d.point_id
       LEFT JOIN donation_items di ON di.donation_id = d.id
       WHERE d.organization_id = $1
       GROUP BY d.id, n.title, cp.name, u.name, vu.name
       ORDER BY d.updated_at DESC`,
      [req.user.organizationId]
    );
    return res.json({
      donations: donationsRes.rows.map((r) => ({
        ...r,
        id: Number(r.id),
        need_id: r.need_id ? Number(r.need_id) : null,
        point_id: r.point_id ? Number(r.point_id) : null,
      })),
    });
  })
);

// Verified organization views calculated inventory (from v_inventory_by_org)
router.get(
  '/me/inventory',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const invRes = await query(
      `SELECT category, size, age_group, gender, season, condition,
              total_accepted_qty, total_distributed_qty, available_qty
       FROM v_inventory_by_org
       WHERE organization_id = $1
       ORDER BY category, size, age_group`,
      [req.user.organizationId]
    );
    return res.json({ inventory: invRes.rows });
  })
);

// Verified organization views its distribution records (no recipient PII)
router.get(
  '/me/distributions',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const distRes = await query(
      `SELECT
         dist.id, dist.program_name, dist.distribution_date, dist.notes, dist.created_at,
         COALESCE(SUM(di.quantity), 0)::integer AS total_items
       FROM distributions dist
       LEFT JOIN distribution_items di ON di.distribution_id = dist.id
       WHERE dist.organization_id = $1
       GROUP BY dist.id
       ORDER BY dist.distribution_date DESC, dist.id DESC`,
      [req.user.organizationId]
    );
    return res.json({
      distributions: distRes.rows.map((r) => ({ ...r, id: Number(r.id) })),
    });
  })
);

export default router;
