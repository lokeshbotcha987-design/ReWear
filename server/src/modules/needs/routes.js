import express from 'express';
import { z } from 'zod';
import { AGE_GROUPS, CATEGORIES, CONDITIONS, GENDERS, SEASONS, SIZES } from '../../config.js';
import { query } from '../../db.js';
import { requireVerifiedOrg } from '../../middleware/auth.js';
import { asyncHandler, HttpError } from '../../middleware/errorHandler.js';
import { parseIdParam, parseWithSchema } from '../../middleware/validate.js';

const router = express.Router();

const createNeedSchema = z.object({
  title: z.string().trim().min(3).max(160),
  pointId: z.coerce.number().int().positive().optional().nullable(),
  category: z.enum(CATEGORIES),
  ageGroup: z.enum(AGE_GROUPS),
  gender: z.enum(GENDERS).optional().default('unisex'),
  season: z.enum(SEASONS).optional().default('all'),
  preferredSizes: z.array(z.enum(SIZES)).min(1, 'Pick at least one preferred size.'),
  acceptedConditions: z.array(z.enum(CONDITIONS)).min(1).optional().default(['new', 'like_new', 'good']),
  quantityNeeded: z.coerce.number().int().min(1).max(10000),
  notes: z.string().trim().max(1000).optional().default(''),
});

const updateNeedStatusSchema = z.object({
  status: z.enum(['open', 'fulfilled', 'closed']),
});

// Public list of open needs from verified organizations only (with computed remaining totals)
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const params = [];
    const conditions = [`o.verification_status = 'verified'`];

    const statusFilter = req.query.status || 'open';
    if (statusFilter !== 'all') {
      params.push(statusFilter);
      conditions.push(`n.status = $${params.length}`);
    }
    if (req.query.category) {
      params.push(req.query.category);
      conditions.push(`n.category = $${params.length}`);
    }
    if (req.query.ageGroup) {
      params.push(req.query.ageGroup);
      conditions.push(`n.age_group = $${params.length}`);
    }
    if (req.query.organizationId) {
      params.push(parseIdParam(req.query.organizationId, 'organization ID'));
      conditions.push(`n.organization_id = $${params.length}`);
    }

    const result = await query(
      `SELECT
         n.id, n.organization_id, o.name AS organization_name, o.organization_type,
         n.point_id, cp.name AS point_name, cp.address AS point_address, cp.hours AS point_hours,
         cp.latitude, cp.longitude,
         n.title, n.category, n.age_group, n.gender, n.season,
         n.preferred_sizes, n.accepted_conditions,
         n.quantity_needed, n.notes, n.status, n.created_at,
         COALESCE(vt.pledged_qty, 0)::integer AS pledged_qty,
         COALESCE(vt.accepted_qty, 0)::integer AS accepted_qty,
         COALESCE(vt.distributed_qty, 0)::integer AS distributed_qty,
         COALESCE(vt.remaining_qty, n.quantity_needed)::integer AS remaining_qty
       FROM needs n
       JOIN organizations o ON o.id = n.organization_id
       LEFT JOIN collection_points cp ON cp.id = n.point_id
       LEFT JOIN v_need_totals vt ON vt.need_id = n.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY n.created_at ASC`,
      params
    );

    return res.json({
      needs: result.rows.map((r) => ({
        ...r,
        id: Number(r.id),
        organization_id: Number(r.organization_id),
        point_id: r.point_id ? Number(r.point_id) : null,
        latitude: r.latitude != null ? Number(r.latitude) : null,
        longitude: r.longitude != null ? Number(r.longitude) : null,
      })),
    });
  })
);

// Verified org lists its own needs
router.get(
  '/mine',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT
         n.id, n.point_id, cp.name AS point_name,
         n.title, n.category, n.age_group, n.gender, n.season,
         n.preferred_sizes, n.accepted_conditions, n.quantity_needed,
         n.notes, n.status, n.created_at,
         COALESCE(vt.pledged_qty, 0)::integer AS pledged_qty,
         COALESCE(vt.accepted_qty, 0)::integer AS accepted_qty,
         COALESCE(vt.distributed_qty, 0)::integer AS distributed_qty,
         COALESCE(vt.remaining_qty, n.quantity_needed)::integer AS remaining_qty
       FROM needs n
       LEFT JOIN collection_points cp ON cp.id = n.point_id
       LEFT JOIN v_need_totals vt ON vt.need_id = n.id
       WHERE n.organization_id = $1
       ORDER BY n.created_at DESC`,
      [req.user.organizationId]
    );
    return res.json({
      needs: result.rows.map((r) => ({
        ...r,
        id: Number(r.id),
        point_id: r.point_id ? Number(r.point_id) : null,
      })),
    });
  })
);

// Create a need — strictly requires a verified organization
router.post(
  '/',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const input = parseWithSchema(createNeedSchema, req.body);

    let pointId = input.pointId || null;
    if (pointId) {
      const pointCheck = await query(
        `SELECT id FROM collection_points WHERE id = $1 AND organization_id = $2 AND is_active = true`,
        [pointId, req.user.organizationId]
      );
      if (pointCheck.rows.length === 0) {
        throw new HttpError(400, 'Selected collection point does not belong to your organization.');
      }
    } else {
      const defaultPoint = await query(
        `SELECT id FROM collection_points WHERE organization_id = $1 AND is_active = true ORDER BY id ASC LIMIT 1`,
        [req.user.organizationId]
      );
      pointId = defaultPoint.rows[0]?.id || null;
    }

    const result = await query(
      `INSERT INTO needs (
         organization_id, point_id, title, category, age_group, gender, season,
         preferred_sizes, accepted_conditions, quantity_needed, notes
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        req.user.organizationId,
        pointId,
        input.title,
        input.category,
        input.ageGroup,
        input.gender,
        input.season,
        input.preferredSizes,
        input.acceptedConditions,
        input.quantityNeeded,
        input.notes,
      ]
    );
    return res.status(201).json({
      need: {
        ...result.rows[0],
        id: Number(result.rows[0].id),
        organization_id: Number(result.rows[0].organization_id),
        point_id: result.rows[0].point_id ? Number(result.rows[0].point_id) : null,
      },
    });
  })
);

router.patch(
  '/:id/status',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'need ID');
    const input = parseWithSchema(updateNeedStatusSchema, req.body);

    const result = await query(
      `UPDATE needs
       SET status = $1
       WHERE id = $2 AND organization_id = $3
       RETURNING id, status`,
      [input.status, id, req.user.organizationId]
    );
    if (result.rows.length === 0) {
      throw new HttpError(404, 'Need not found.');
    }
    return res.json({ need: { ...result.rows[0], id: Number(result.rows[0].id) } });
  })
);

export default router;
