import express from 'express';
import { z } from 'zod';
import { query } from '../../db.js';
import { requireRole } from '../../middleware/auth.js';
import { asyncHandler, HttpError } from '../../middleware/errorHandler.js';
import { parseIdParam, parseWithSchema } from '../../middleware/validate.js';
import { createNotification, notifyOrganizationMembers } from '../../services/notify.js';

const router = express.Router();

router.use(requireRole('admin'));

const orgReviewSchema = z.object({
  status: z.enum(['verified', 'rejected']),
  rejectionReason: z.string().trim().max(400).optional().default(''),
});

const volunteerReviewSchema = z.object({
  status: z.enum(['approved', 'rejected']),
});

const addPointSchema = z.object({
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(5).max(300),
  hours: z.string().trim().min(2).max(120).optional().default('Mon–Sat, 9:00 AM – 6:00 PM'),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});

router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [impactRes, orgsRes, volsRes, reportedRes] = await Promise.all([
      query(`SELECT * FROM v_impact_summary`),
      query(
        `SELECT o.id, o.name, o.organization_type, o.description, o.registration_number, o.contact_email, o.contact_phone,
                o.verification_status, o.rejection_reason, o.created_at,
                (SELECT COUNT(*)::integer FROM collection_points cp WHERE cp.organization_id = o.id AND cp.is_active = true) AS point_count
         FROM organizations o
         ORDER BY
           CASE o.verification_status WHEN 'pending' THEN 0 WHEN 'verified' THEN 1 ELSE 2 END,
           o.created_at DESC`
      ),
      query(
        `SELECT vp.id, vp.user_id, u.name, u.email, u.phone,
                vp.service_area, vp.vehicle_type, vp.availability_note, vp.approval_status, vp.created_at
         FROM volunteer_profiles vp
         JOIN users u ON u.id = vp.user_id
         ORDER BY
           CASE vp.approval_status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
           vp.created_at DESC`
      ),
      query(
        `SELECT d.id, d.title, d.status, d.report_reason, d.reported_at,
                u.name AS donor_name, o.name AS organization_name
         FROM donations d
         JOIN users u ON u.id = d.donor_id
         LEFT JOIN organizations o ON o.id = d.organization_id
         WHERE d.is_reported = true
         ORDER BY d.reported_at DESC`
      ),
    ]);

    return res.json({
      impact: impactRes.rows[0] || {},
      organizations: orgsRes.rows.map((r) => ({ ...r, id: Number(r.id) })),
      volunteers: volsRes.rows.map((r) => ({ ...r, id: Number(r.id), user_id: Number(r.user_id) })),
      reportedDonations: reportedRes.rows.map((r) => ({ ...r, id: Number(r.id) })),
    });
  })
);

router.patch(
  '/organizations/:id/review',
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'organization ID');
    const input = parseWithSchema(orgReviewSchema, req.body);

    const result = await query(
      `UPDATE organizations
       SET verification_status = $1,
           verified_at = CASE WHEN $1 = 'verified' THEN now() ELSE NULL END,
           verified_by = $2,
           rejection_reason = CASE WHEN $1 = 'rejected' THEN $3 ELSE NULL END
       WHERE id = $4
       RETURNING id, name, verification_status`,
      [input.status, req.user.id, input.rejectionReason || null, id]
    );
    if (result.rows.length === 0) {
      throw new HttpError(404, 'Organization not found.');
    }

    await notifyOrganizationMembers(null, id, {
      title: input.status === 'verified' ? 'Organization verified!' : 'Organization verification update',
      message:
        input.status === 'verified'
          ? 'You can now post clothing needs, add collection points, and receive donations.'
          : `Verification was rejected.${input.rejectionReason ? ` Reason: ${input.rejectionReason}` : ''}`,
      linkPath: '/org',
    });

    return res.json({ organization: { ...result.rows[0], id: Number(result.rows[0].id) } });
  })
);

// Admin can also add a collection point on behalf of a verified organization
router.post(
  '/organizations/:id/collection-points',
  asyncHandler(async (req, res) => {
    const orgId = parseIdParam(req.params.id, 'organization ID');
    const input = parseWithSchema(addPointSchema, req.body);

    const orgRes = await query(`SELECT id, verification_status FROM organizations WHERE id = $1`, [orgId]);
    if (orgRes.rows.length === 0) {
      throw new HttpError(404, 'Organization not found.');
    }

    const result = await query(
      `INSERT INTO collection_points (organization_id, name, address, hours, latitude, longitude)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, organization_id, name, address, hours, latitude, longitude`,
      [orgId, input.name, input.address, input.hours, input.latitude, input.longitude]
    );
    const p = result.rows[0];
    return res.status(201).json({
      point: {
        ...p,
        id: Number(p.id),
        organization_id: Number(p.organization_id),
        latitude: Number(p.latitude),
        longitude: Number(p.longitude),
      },
    });
  })
);

router.patch(
  '/volunteers/:id/review',
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'volunteer profile ID');
    const input = parseWithSchema(volunteerReviewSchema, req.body);

    const result = await query(
      `UPDATE volunteer_profiles
       SET approval_status = $1,
           approved_by = $2,
           approved_at = CASE WHEN $1 = 'approved' THEN now() ELSE NULL END
       WHERE id = $3
       RETURNING id, user_id, approval_status`,
      [input.status, req.user.id, id]
    );
    if (result.rows.length === 0) {
      throw new HttpError(404, 'Volunteer profile not found.');
    }

    await createNotification(null, {
      userId: result.rows[0].user_id,
      title: input.status === 'approved' ? 'Volunteer profile approved!' : 'Volunteer application update',
      message:
        input.status === 'approved'
          ? 'You can now view available pickups and help deliver donations.'
          : 'Your volunteer application was not approved at this time.',
      linkPath: '/volunteer',
    });

    return res.json({
      volunteer: {
        ...result.rows[0],
        id: Number(result.rows[0].id),
        user_id: Number(result.rows[0].user_id),
      },
    });
  })
);

router.patch(
  '/donations/:id/clear-report',
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'donation ID');
    const result = await query(
      `UPDATE donations SET is_reported = false, report_reason = NULL WHERE id = $1 RETURNING id`,
      [id]
    );
    if (result.rows.length === 0) throw new HttpError(404, 'Donation not found.');
    return res.json({ ok: true });
  })
);

export default router;
