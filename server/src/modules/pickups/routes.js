import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../db.js';
import { requireApprovedVolunteer, requireRole } from '../../middleware/auth.js';
import { asyncHandler, HttpError } from '../../middleware/errorHandler.js';
import { parseIdParam, parseWithSchema } from '../../middleware/validate.js';
import { createNotification, notifyOrganizationMembers } from '../../services/notify.js';
import { assertTransitionAllowed } from '../../services/workflow.js';

const router = express.Router();

const noteSchema = z.object({
  note: z.string().trim().max(500).optional().default(''),
});

// Volunteer sees own profile (even while pending approval)
router.get(
  '/profile',
  requireRole('volunteer'),
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT id, service_area, vehicle_type, availability_note, approval_status, approved_at, created_at
       FROM volunteer_profiles WHERE user_id = $1`,
      [req.user.id]
    );
    if (result.rows.length === 0) {
      throw new HttpError(404, 'Volunteer profile not found.');
    }
    return res.json({ profile: { ...result.rows[0], id: Number(result.rows[0].id) } });
  })
);

// Unassigned pickup requests for approved volunteers.
// SECURITY: pickup_address, donor_phone, and donor coordinates are deliberately OMITTED until assigned.
router.get(
  '/available',
  requireApprovedVolunteer,
  asyncHandler(async (_req, res) => {
    const result = await query(
      `SELECT
         d.id, d.title, d.status, d.created_at,
         o.name AS organization_name,
         cp.name AS point_name,
         cp.address AS dropoff_address,
         COALESCE(SUM(di.listed_qty), 0)::integer AS total_items
       FROM donations d
       JOIN organizations o ON o.id = d.organization_id
       LEFT JOIN collection_points cp ON cp.id = d.point_id
       LEFT JOIN donation_items di ON di.donation_id = d.id
       WHERE d.delivery_method = 'pickup'
         AND d.status = 'accepted'
         AND d.volunteer_id IS NULL
       GROUP BY d.id, o.name, cp.name, cp.address
       ORDER BY d.created_at ASC`
    );
    return res.json({
      pickups: result.rows.map((r) => ({ ...r, id: Number(r.id) })),
    });
  })
);

// Assigned pickups for the current approved volunteer — includes pickup_address & donor phone.
router.get(
  '/mine',
  requireApprovedVolunteer,
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT
         d.id, d.title, d.status, d.pickup_address, d.created_at, d.updated_at,
         u.name AS donor_name, u.phone AS donor_phone,
         o.name AS organization_name,
         cp.name AS point_name, cp.address AS dropoff_address,
         COALESCE(SUM(di.listed_qty), 0)::integer AS total_items
       FROM donations d
       JOIN users u ON u.id = d.donor_id
       JOIN organizations o ON o.id = d.organization_id
       LEFT JOIN collection_points cp ON cp.id = d.point_id
       LEFT JOIN donation_items di ON di.donation_id = d.id
       WHERE d.volunteer_id = $1
       GROUP BY d.id, u.name, u.phone, o.name, cp.name, cp.address
       ORDER BY d.updated_at DESC`,
      [req.user.id]
    );
    return res.json({
      pickups: result.rows.map((r) => ({ ...r, id: Number(r.id) })),
    });
  })
);

// Approved volunteer claims an available pickup
router.post(
  '/:donationId/assign',
  requireApprovedVolunteer,
  asyncHandler(async (req, res) => {
    const donationId = parseIdParam(req.params.donationId, 'donation ID');

    const assigned = await withTransaction(async (client) => {
      const res = await client.query(
        `SELECT d.*, u.name AS donor_name, u.phone AS donor_phone
         FROM donations d
         JOIN users u ON u.id = d.donor_id
         WHERE d.id = $1
         FOR UPDATE`,
        [donationId]
      );
      if (res.rows.length === 0) throw new HttpError(404, 'Pickup request not found.');
      const donation = res.rows[0];

      if (donation.delivery_method !== 'pickup') {
        throw new HttpError(400, 'This donation is a drop-off, not a pickup request.');
      }
      if (donation.status !== 'accepted') {
        throw new HttpError(409, 'Only accepted donations can be assigned for pickup.');
      }
      if (donation.volunteer_id != null) {
        throw new HttpError(409, 'This pickup has already been assigned to another volunteer.');
      }

      await client.query(`UPDATE donations SET volunteer_id = $1 WHERE id = $2`, [req.user.id, donationId]);
      await client.query(
        `INSERT INTO donation_status_history (donation_id, from_status, to_status, changed_by, changed_by_role, note)
         VALUES ($1, 'accepted', 'accepted', $2, 'volunteer', $3)`,
        [donationId, req.user.id, `Volunteer ${req.user.name} assigned for pickup.`]
      );

      await createNotification(client, {
        userId: donation.donor_id,
        title: 'Volunteer assigned for pickup',
        message: `${req.user.name} will collect "${donation.title}".`,
        linkPath: `/donations/${donationId}`,
      });

      return {
        id: Number(donation.id),
        pickup_address: donation.pickup_address,
        donor_name: donation.donor_name,
        donor_phone: donation.donor_phone,
      };
    });

    return res.json({ pickup: assigned });
  })
);

// Assigned volunteer marks donation collected
router.post(
  '/:donationId/collect',
  requireApprovedVolunteer,
  asyncHandler(async (req, res) => {
    const donationId = parseIdParam(req.params.donationId, 'donation ID');
    const input = parseWithSchema(noteSchema, req.body || {});

    const outcome = await withTransaction(async (client) => {
      const res = await client.query(`SELECT * FROM donations WHERE id = $1 FOR UPDATE`, [donationId]);
      if (res.rows.length === 0) throw new HttpError(404, 'Donation not found.');
      const donation = res.rows[0];

      if (Number(donation.volunteer_id) !== req.user.id) {
        throw new HttpError(403, 'You are not assigned to this pickup.');
      }

      assertTransitionAllowed({
        fromStatus: donation.status,
        toStatus: 'collected',
        actorRole: req.user.role,
        deliveryMethod: donation.delivery_method,
      });

      await client.query(`UPDATE donations SET status = 'collected' WHERE id = $1`, [donationId]);
      await client.query(
        `INSERT INTO donation_status_history (donation_id, from_status, to_status, changed_by, changed_by_role, note)
         VALUES ($1, $2, 'collected', $3, 'volunteer', $4)`,
        [donationId, donation.status, req.user.id, input.note || 'Collected from donor by volunteer.']
      );

      await createNotification(client, {
        userId: donation.donor_id,
        title: 'Donation collected',
        message: `Volunteer ${req.user.name} collected "${donation.title}".`,
        linkPath: `/donations/${donationId}`,
      });
      if (donation.organization_id) {
        await notifyOrganizationMembers(client, donation.organization_id, {
          title: 'Donation on the way',
          message: `Volunteer ${req.user.name} collected "${donation.title}" and is delivering it.`,
          linkPath: `/donations/${donationId}`,
        });
      }

      return { fromStatus: donation.status, toStatus: 'collected' };
    });

    return res.json(outcome);
  })
);

export default router;
