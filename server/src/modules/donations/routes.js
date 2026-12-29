import express from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  AGE_GROUPS,
  ALLOWED_IMAGE_MIME,
  CATEGORIES,
  CONDITIONS,
  DELIVERY_METHODS,
  GENDERS,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_FILES,
  SEASONS,
  SIZES,
} from '../../config.js';
import { query, withTransaction } from '../../db.js';
import { requireAuth, requireRole, requireVerifiedOrg } from '../../middleware/auth.js';
import { asyncHandler, HttpError } from '../../middleware/errorHandler.js';
import { parseIdParam, parseWithSchema } from '../../middleware/validate.js';
import { rankMatchesForItems } from '../../services/matching.js';
import { createNotification, notifyAdmins, notifyOrganizationMembers } from '../../services/notify.js';
import { getPhotoViewUrl, readLocalPhotoBuffer, saveDonationPhoto } from '../../services/storage.js';
import { assertTransitionAllowed, getNextAllowedStatuses } from '../../services/workflow.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: MAX_UPLOAD_FILES,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME.includes(file.mimetype)) {
      return cb(new HttpError(400, 'Only JPEG, PNG, and WebP images are allowed.'));
    }
    return cb(null, true);
  },
});

const itemSchema = z.object({
  category: z.enum(CATEGORIES),
  size: z.enum(SIZES),
  ageGroup: z.enum(AGE_GROUPS),
  gender: z.enum(GENDERS).optional().default('unisex'),
  season: z.enum(SEASONS).optional().default('all'),
  condition: z.enum(CONDITIONS),
  listedQty: z.coerce.number().int().min(1).max(500),
  suggestedCategory: z.string().trim().max(50).optional().nullable(),
  confirmedCategory: z.string().trim().max(50).optional().nullable(),
  notes: z.string().trim().max(300).optional().default(''),
});

const matchPreviewSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  items: z.array(itemSchema).min(1, 'Add at least one clothing item.'),
});

const createDonationSchema = z.object({
  title: z.string().trim().min(3, 'Enter a short title.').max(150),
  notes: z.string().trim().max(1000).optional().default(''),
  needId: z.coerce.number().int().positive(),
  deliveryMethod: z.enum(DELIVERY_METHODS).optional().default('drop_off'),
  pickupAddress: z.string().trim().max(350).optional().nullable(),
  donorLatitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  donorLongitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  items: z.array(itemSchema).min(1, 'Add at least one clothing item.'),
});

const noteSchema = z.object({
  note: z.string().trim().max(500).optional().default(''),
});

const inspectSchema = z.object({
  note: z.string().trim().max(500).optional().default(''),
  items: z
    .array(
      z.object({
        itemId: z.coerce.number().int().positive(),
        acceptedQty: z.coerce.number().int().min(0),
        rejectedQty: z.coerce.number().int().min(0),
      })
    )
    .min(1),
});

const distributeSchema = z.object({
  programName: z.string().trim().min(2, 'Enter a distribution program name.').max(160),
  distributionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.').optional(),
  notes: z.string().trim().max(500).optional().default(''),
  items: z
    .array(
      z.object({
        itemId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().min(1),
      })
    )
    .min(1),
});

const reportSchema = z.object({
  reason: z.string().trim().min(5, 'Describe why you are reporting this listing.').max(500),
});

function canAccessDonation(donation, user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'donor') return Number(donation.donor_id) === user.id;
  if (user.role === 'organization') {
    return (
      user.organizationStatus === 'verified' &&
      donation.organization_id != null &&
      Number(donation.organization_id) === user.organizationId
    );
  }
  if (user.role === 'volunteer') {
    return (
      user.volunteerStatus === 'approved' &&
      donation.volunteer_id != null &&
      Number(donation.volunteer_id) === user.id
    );
  }
  return false;
}

// Match preview: returns top 3 open needs from verified orgs scoring >= 50 within 25 km
router.post(
  '/match',
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = parseWithSchema(matchPreviewSchema, req.body);

    const needsRes = await query(
      `SELECT
         n.id, n.organization_id, o.name AS organization_name,
         o.verification_status AS organization_verification_status,
         n.point_id, cp.name AS point_name, cp.address AS point_address, cp.hours AS point_hours,
         cp.latitude, cp.longitude,
         n.title, n.category, n.age_group, n.preferred_sizes, n.accepted_conditions,
         n.quantity_needed, n.status, n.created_at,
         COALESCE(vt.remaining_qty, n.quantity_needed)::integer AS remaining_qty
       FROM needs n
       JOIN organizations o ON o.id = n.organization_id
       JOIN collection_points cp ON cp.id = n.point_id AND cp.is_active = true
       LEFT JOIN v_need_totals vt ON vt.need_id = n.id
       WHERE n.status = 'open'
         AND o.verification_status = 'verified'`
    );

    const normalizedItems = input.items.map((it) => ({
      category: it.category,
      size: it.size,
      age_group: it.ageGroup,
      condition: it.condition,
      listed_qty: it.listedQty,
    }));

    const matches = rankMatchesForItems({
      items: normalizedItems,
      needs: needsRes.rows,
      donorLatitude: input.latitude,
      donorLongitude: input.longitude,
    });

    return res.json({ matches });
  })
);

// Donor views own donations only
router.get(
  '/mine',
  requireRole('donor'),
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT
         d.id, d.title, d.status, d.delivery_method, d.created_at, d.updated_at,
         d.organization_id, o.name AS organization_name,
         d.need_id, n.title AS need_title,
         d.point_id, cp.name AS point_name, cp.address AS point_address,
         COALESCE(SUM(di.listed_qty), 0)::integer AS total_listed,
         COALESCE(SUM(di.accepted_qty), 0)::integer AS total_accepted,
         COALESCE(SUM(di.rejected_qty), 0)::integer AS total_rejected,
         COALESCE(SUM(di.distributed_qty), 0)::integer AS total_distributed
       FROM donations d
       LEFT JOIN organizations o ON o.id = d.organization_id
       LEFT JOIN needs n ON n.id = d.need_id
       LEFT JOIN collection_points cp ON cp.id = d.point_id
       LEFT JOIN donation_items di ON di.donation_id = d.id
       WHERE d.donor_id = $1
       GROUP BY d.id, o.name, n.title, cp.name, cp.address
       ORDER BY d.updated_at DESC`,
      [req.user.id]
    );
    return res.json({
      donations: result.rows.map((r) => ({
        ...r,
        id: Number(r.id),
        organization_id: r.organization_id ? Number(r.organization_id) : null,
        need_id: r.need_id ? Number(r.need_id) : null,
        point_id: r.point_id ? Number(r.point_id) : null,
      })),
    });
  })
);

// Securely serve locally stored donation photo with strict ownership check
router.get(
  '/photos/:photoId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const photoId = parseIdParam(req.params.photoId, 'photo ID');
    const photoRes = await query(
      `SELECT p.*, d.donor_id, d.organization_id, d.volunteer_id
       FROM donation_photos p
       JOIN donations d ON d.id = p.donation_id
       WHERE p.id = $1`,
      [photoId]
    );
    if (photoRes.rows.length === 0) {
      throw new HttpError(404, 'Photo not found.');
    }
    const photo = photoRes.rows[0];
    if (!canAccessDonation(photo, req.user)) {
      throw new HttpError(403, 'You do not have permission to view this photo.');
    }
    if (photo.storage_backend === 'supabase') {
      const signed = await getPhotoViewUrl(photo);
      return res.redirect(signed);
    }
    const buffer = await readLocalPhotoBuffer(photo.storage_path);
    res.setHeader('Content-Type', photo.mime_type);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return res.send(buffer);
  })
);

// Create a multi-item donation (supports multipart/form-data with photos OR JSON)
router.post(
  '/',
  requireRole('donor'),
  upload.array('photos', MAX_UPLOAD_FILES),
  asyncHandler(async (req, res) => {
    const rawBody = { ...req.body };
    if (typeof rawBody.items === 'string') {
      try {
        rawBody.items = JSON.parse(rawBody.items);
      } catch {
        throw new HttpError(400, 'Invalid items JSON payload.');
      }
    }
    const input = parseWithSchema(createDonationSchema, rawBody);

    if (input.deliveryMethod === 'pickup' && (!input.pickupAddress || input.pickupAddress.trim().length < 5)) {
      throw new HttpError(400, 'Please provide a pickup address for volunteer pickup.');
    }

    const needRes = await query(
      `SELECT n.id, n.organization_id, n.point_id, n.status, o.verification_status, o.name AS org_name
       FROM needs n
       JOIN organizations o ON o.id = n.organization_id
       WHERE n.id = $1`,
      [input.needId]
    );
    if (needRes.rows.length === 0) {
      throw new HttpError(404, 'Selected need not found.');
    }
    const need = needRes.rows[0];
    if (need.verification_status !== 'verified') {
      throw new HttpError(400, 'You can only donate to verified organizations.');
    }
    if (need.status !== 'open') {
      throw new HttpError(409, 'This need is no longer open for donations.');
    }

    const created = await withTransaction(async (client) => {
      const donationRes = await client.query(
        `INSERT INTO donations (
           donor_id, organization_id, need_id, point_id, title, notes,
           delivery_method, pickup_address, donor_latitude, donor_longitude, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'listed')
         RETURNING *`,
        [
          req.user.id,
          need.organization_id,
          need.id,
          need.point_id,
          input.title,
          input.notes,
          input.deliveryMethod,
          input.deliveryMethod === 'pickup' ? input.pickupAddress.trim() : null,
          input.donorLatitude ?? null,
          input.donorLongitude ?? null,
        ]
      );
      const donation = donationRes.rows[0];

      for (const item of input.items) {
        await client.query(
          `INSERT INTO donation_items (
             donation_id, category, size, age_group, gender, season, condition,
             listed_qty, suggested_category, confirmed_category, notes
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            donation.id,
            item.category,
            item.size,
            item.ageGroup,
            item.gender,
            item.season,
            item.condition,
            item.listedQty,
            item.suggestedCategory || null,
            item.confirmedCategory || item.category,
            item.notes,
          ]
        );
      }

      await client.query(
        `INSERT INTO donation_status_history (donation_id, from_status, to_status, changed_by, changed_by_role, note)
         VALUES ($1, NULL, 'listed', $2, 'donor', $3)`,
        [donation.id, req.user.id, 'Donation submitted by donor.']
      );

      await notifyOrganizationMembers(client, need.organization_id, {
        title: 'New donation offered',
        message: `${req.user.name} offered "${input.title}" (${input.items.reduce((s, i) => s + i.listedQty, 0)} items).`,
        linkPath: `/donations/${donation.id}`,
      });

      return donation;
    });

    // Save uploaded photos after transaction commits so donation_id exists
    const files = req.files || [];
    for (const file of files) {
      const stored = await saveDonationPhoto(file, created.id);
      await query(
        `INSERT INTO donation_photos (donation_id, file_name, mime_type, size_bytes, storage_backend, storage_path)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [created.id, file.originalname, file.mimetype, file.size, stored.storage_backend, stored.storage_path]
      );
    }

    return res.status(201).json({
      donation: {
        ...created,
        id: Number(created.id),
        donor_id: Number(created.donor_id),
        organization_id: Number(created.organization_id),
        need_id: Number(created.need_id),
        point_id: created.point_id ? Number(created.point_id) : null,
      },
    });
  })
);

// Donation detail — strictly enforced ownership/role check!
router.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'donation ID');
    const donationRes = await query(
      `SELECT
         d.*,
         u.name AS donor_name,
         u.phone AS donor_phone,
         o.name AS organization_name,
         n.title AS need_title,
         cp.name AS point_name,
         cp.address AS point_address,
         cp.hours AS point_hours,
         cp.latitude AS point_latitude,
         cp.longitude AS point_longitude,
         vu.name AS volunteer_name
       FROM donations d
       JOIN users u ON u.id = d.donor_id
       LEFT JOIN organizations o ON o.id = d.organization_id
       LEFT JOIN needs n ON n.id = d.need_id
       LEFT JOIN collection_points cp ON cp.id = d.point_id
       LEFT JOIN users vu ON vu.id = d.volunteer_id
       WHERE d.id = $1`,
      [id]
    );
    if (donationRes.rows.length === 0) {
      throw new HttpError(404, 'Donation not found.');
    }
    const donation = donationRes.rows[0];
    if (!canAccessDonation(donation, req.user)) {
      throw new HttpError(403, 'You do not have permission to view this donation.');
    }

    const [itemsRes, photosRes, historyRes] = await Promise.all([
      query(
        `SELECT * FROM donation_items WHERE donation_id = $1 ORDER BY id ASC`,
        [id]
      ),
      query(
        `SELECT id, file_name, mime_type, size_bytes, storage_backend, storage_path, created_at
         FROM donation_photos WHERE donation_id = $1 ORDER BY id ASC`,
        [id]
      ),
      query(
        `SELECT h.id, h.from_status, h.to_status, h.changed_by_role, h.note, h.changed_at,
                u.name AS changed_by_name
         FROM donation_status_history h
         LEFT JOIN users u ON u.id = h.changed_by
         WHERE h.donation_id = $1
         ORDER BY h.changed_at ASC, h.id ASC`,
        [id]
      ),
    ]);

    const photos = await Promise.all(
      photosRes.rows.map(async (p) => ({
        id: Number(p.id),
        file_name: p.file_name,
        mime_type: p.mime_type,
        size_bytes: p.size_bytes,
        url: await getPhotoViewUrl(p),
      }))
    );

    // Strip pickup address from organization if drop_off (safety), keep for assigned volunteer & donor
    const safeDonation = {
      ...donation,
      id: Number(donation.id),
      donor_id: Number(donation.donor_id),
      organization_id: donation.organization_id ? Number(donation.organization_id) : null,
      need_id: donation.need_id ? Number(donation.need_id) : null,
      point_id: donation.point_id ? Number(donation.point_id) : null,
      volunteer_id: donation.volunteer_id ? Number(donation.volunteer_id) : null,
      point_latitude: donation.point_latitude != null ? Number(donation.point_latitude) : null,
      point_longitude: donation.point_longitude != null ? Number(donation.point_longitude) : null,
    };
    if (req.user.role === 'organization' && safeDonation.delivery_method === 'pickup') {
      safeDonation.pickup_address = null;
      safeDonation.donor_phone = null;
    }

    return res.json({
      donation: safeDonation,
      items: itemsRes.rows.map((it) => ({ ...it, id: Number(it.id), donation_id: Number(it.donation_id) })),
      photos,
      history: historyRes.rows.map((h) => ({ ...h, id: Number(h.id) })),
      allowedNextStatuses: getNextAllowedStatuses(
        donation.status,
        req.user.role,
        donation.delivery_method
      ),
    });
  })
);

// Helper for simple status transitions
async function transitionDonationStatus({ donationId, toStatus, user, note }) {
  return withTransaction(async (client) => {
    const res = await client.query(`SELECT * FROM donations WHERE id = $1 FOR UPDATE`, [donationId]);
    if (res.rows.length === 0) {
      throw new HttpError(404, 'Donation not found.');
    }
    const donation = res.rows[0];
    if (!canAccessDonation(donation, user)) {
      throw new HttpError(403, 'You do not have permission to update this donation.');
    }

    assertTransitionAllowed({
      fromStatus: donation.status,
      toStatus,
      actorRole: user.role,
      deliveryMethod: donation.delivery_method,
    });

    await client.query(`UPDATE donations SET status = $1 WHERE id = $2`, [toStatus, donationId]);
    await client.query(
      `INSERT INTO donation_status_history (donation_id, from_status, to_status, changed_by, changed_by_role, note)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [donationId, donation.status, toStatus, user.id, user.role, note || '']
    );

    if (user.role === 'organization') {
      await createNotification(client, {
        userId: donation.donor_id,
        title: `Donation marked ${toStatus}`,
        message: `"${donation.title}" moved to ${toStatus}.${note ? ` Note: ${note}` : ''}`,
        linkPath: `/donations/${donationId}`,
      });
    } else if (user.role === 'donor' && donation.organization_id) {
      await notifyOrganizationMembers(client, donation.organization_id, {
        title: `Donation ${toStatus} by donor`,
        message: `"${donation.title}" was ${toStatus} by the donor.`,
        linkPath: `/donations/${donationId}`,
      });
    }

    return { fromStatus: donation.status, toStatus };
  });
}

router.post(
  '/:id/accept',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'donation ID');
    const input = parseWithSchema(noteSchema, req.body || {});
    const result = await transitionDonationStatus({
      donationId: id,
      toStatus: 'accepted',
      user: req.user,
      note: input.note || 'Accepted by organization.',
    });
    return res.json(result);
  })
);

router.post(
  '/:id/decline',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'donation ID');
    const input = parseWithSchema(noteSchema, req.body || {});
    const result = await transitionDonationStatus({
      donationId: id,
      toStatus: 'declined',
      user: req.user,
      note: input.note || 'Declined by organization.',
    });
    return res.json(result);
  })
);

router.post(
  '/:id/cancel',
  requireRole('donor'),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'donation ID');
    const input = parseWithSchema(noteSchema, req.body || {});
    const result = await transitionDonationStatus({
      donationId: id,
      toStatus: 'cancelled',
      user: req.user,
      note: input.note || 'Cancelled by donor.',
    });
    return res.json(result);
  })
);

router.post(
  '/:id/receive',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'donation ID');
    const input = parseWithSchema(noteSchema, req.body || {});
    const result = await transitionDonationStatus({
      donationId: id,
      toStatus: 'received',
      user: req.user,
      note: input.note || 'Received at collection point.',
    });
    return res.json(result);
  })
);

router.post(
  '/:id/inspect',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'donation ID');
    const input = parseWithSchema(inspectSchema, req.body);

    const outcome = await withTransaction(async (client) => {
      const donRes = await client.query(`SELECT * FROM donations WHERE id = $1 FOR UPDATE`, [id]);
      if (donRes.rows.length === 0) throw new HttpError(404, 'Donation not found.');
      const donation = donRes.rows[0];
      if (!canAccessDonation(donation, req.user)) {
        throw new HttpError(403, 'You do not have permission to inspect this donation.');
      }

      assertTransitionAllowed({
        fromStatus: donation.status,
        toStatus: 'inspected',
        actorRole: req.user.role,
        deliveryMethod: donation.delivery_method,
      });

      const itemsRes = await client.query(
        `SELECT id, listed_qty FROM donation_items WHERE donation_id = $1 FOR UPDATE`,
        [id]
      );
      const listedMap = new Map(itemsRes.rows.map((r) => [Number(r.id), Number(r.listed_qty)]));

      let totalAccepted = 0;
      let totalRejected = 0;
      for (const entry of input.items) {
        const listedQty = listedMap.get(entry.itemId);
        if (listedQty === undefined) {
          throw new HttpError(400, `Item ${entry.itemId} does not belong to this donation.`);
        }
        if (entry.acceptedQty + entry.rejectedQty > listedQty) {
          throw new HttpError(
            400,
            `Accepted (${entry.acceptedQty}) + rejected (${entry.rejectedQty}) cannot exceed listed quantity (${listedQty}).`
          );
        }
        totalAccepted += entry.acceptedQty;
        totalRejected += entry.rejectedQty;
        await client.query(
          `UPDATE donation_items
           SET accepted_qty = $1, rejected_qty = $2
           WHERE id = $3 AND donation_id = $4`,
          [entry.acceptedQty, entry.rejectedQty, entry.itemId, id]
        );
      }

      await client.query(`UPDATE donations SET status = 'inspected' WHERE id = $1`, [id]);
      await client.query(
        `INSERT INTO donation_status_history (donation_id, from_status, to_status, changed_by, changed_by_role, note)
         VALUES ($1, $2, 'inspected', $3, 'organization', $4)`,
        [
          id,
          donation.status,
          req.user.id,
          input.note || `Inspected: ${totalAccepted} accepted, ${totalRejected} rejected.`,
        ]
      );

      await createNotification(client, {
        userId: donation.donor_id,
        title: 'Donation inspected',
        message: `"${donation.title}" inspection complete: ${totalAccepted} accepted, ${totalRejected} rejected.`,
        linkPath: `/donations/${id}`,
      });

      return { status: 'inspected', totalAccepted, totalRejected };
    });

    return res.json(outcome);
  })
);

router.post(
  '/:id/sort',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'donation ID');
    const input = parseWithSchema(noteSchema, req.body || {});

    const outcome = await withTransaction(async (client) => {
      const donRes = await client.query(`SELECT * FROM donations WHERE id = $1 FOR UPDATE`, [id]);
      if (donRes.rows.length === 0) throw new HttpError(404, 'Donation not found.');
      const donation = donRes.rows[0];
      if (!canAccessDonation(donation, req.user)) {
        throw new HttpError(403, 'You do not have permission to update this donation.');
      }

      assertTransitionAllowed({
        fromStatus: donation.status,
        toStatus: 'sorted',
        actorRole: req.user.role,
        deliveryMethod: donation.delivery_method,
      });

      const sumRes = await client.query(
        `SELECT COALESCE(SUM(accepted_qty), 0)::integer AS total_accepted FROM donation_items WHERE donation_id = $1`,
        [id]
      );
      if (Number(sumRes.rows[0]?.total_accepted || 0) <= 0) {
        throw new HttpError(409, 'No accepted items to sort. Mark this donation as unsuitable instead.');
      }

      const sortNote = input.note || 'Sorted into organization inventory.';
      await client.query(`UPDATE donations SET status = 'sorted' WHERE id = $1`, [id]);
      await client.query(
        `INSERT INTO donation_status_history (donation_id, from_status, to_status, changed_by, changed_by_role, note)
         VALUES ($1, $2, 'sorted', $3, 'organization', $4)`,
        [id, donation.status, req.user.id, sortNote]
      );
      await createNotification(client, {
        userId: donation.donor_id,
        title: 'Donation marked sorted',
        message: `"${donation.title}" has been sorted into inventory.`,
        linkPath: `/donations/${id}`,
      });

      return { fromStatus: donation.status, toStatus: 'sorted' };
    });

    return res.json(outcome);
  })
);

router.post(
  '/:id/unsuitable',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'donation ID');
    const input = parseWithSchema(noteSchema, req.body || {});
    const result = await transitionDonationStatus({
      donationId: id,
      toStatus: 'unsuitable',
      user: req.user,
      note: input.note || 'Items were unsuitable for distribution.',
    });
    return res.json(result);
  })
);

router.post(
  '/:id/distribute',
  requireVerifiedOrg,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'donation ID');
    const input = parseWithSchema(distributeSchema, req.body);

    const outcome = await withTransaction(async (client) => {
      const donRes = await client.query(`SELECT * FROM donations WHERE id = $1 FOR UPDATE`, [id]);
      if (donRes.rows.length === 0) throw new HttpError(404, 'Donation not found.');
      const donation = donRes.rows[0];
      if (!canAccessDonation(donation, req.user)) {
        throw new HttpError(403, 'You do not have permission to distribute this donation.');
      }
      if (donation.status !== 'sorted') {
        throw new HttpError(409, 'Only sorted donations can be distributed.');
      }

      const itemsRes = await client.query(
        `SELECT id, accepted_qty, distributed_qty FROM donation_items WHERE donation_id = $1 FOR UPDATE`,
        [id]
      );
      const itemMap = new Map(
        itemsRes.rows.map((r) => [
          Number(r.id),
          { acceptedQty: Number(r.accepted_qty), distributedQty: Number(r.distributed_qty) },
        ])
      );

      let totalDistributedNow = 0;
      for (const entry of input.items) {
        const state = itemMap.get(entry.itemId);
        if (!state) {
          throw new HttpError(400, `Item ${entry.itemId} does not belong to this donation.`);
        }
        const nextTotal = state.distributedQty + entry.quantity;
        if (nextTotal > state.acceptedQty) {
          throw new HttpError(
            400,
            `Distributed total (${nextTotal}) cannot exceed accepted quantity (${state.acceptedQty}).`
          );
        }
        state.distributedQty = nextTotal;
        totalDistributedNow += entry.quantity;
      }

      const distDate = input.distributionDate || new Date().toISOString().slice(0, 10);
      const distRes = await client.query(
        `INSERT INTO distributions (organization_id, program_name, distribution_date, notes, recorded_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, program_name, distribution_date`,
        [donation.organization_id, input.programName, distDate, input.notes, req.user.id]
      );
      const dist = distRes.rows[0];

      for (const entry of input.items) {
        await client.query(
          `INSERT INTO distribution_items (distribution_id, donation_item_id, quantity)
           VALUES ($1, $2, $3)`,
          [dist.id, entry.itemId, entry.quantity]
        );
        await client.query(
          `UPDATE donation_items SET distributed_qty = distributed_qty + $1 WHERE id = $2`,
          [entry.quantity, entry.itemId]
        );
      }

      const remainingAfter = Array.from(itemMap.values()).reduce(
        (sum, s) => sum + Math.max(0, s.acceptedQty - s.distributedQty),
        0
      );
      const nextStatus = remainingAfter === 0 ? 'distributed' : 'sorted';

      if (nextStatus === 'distributed') {
        assertTransitionAllowed({
          fromStatus: donation.status,
          toStatus: 'distributed',
          actorRole: req.user.role,
          deliveryMethod: donation.delivery_method,
        });
        await client.query(`UPDATE donations SET status = 'distributed' WHERE id = $1`, [id]);
      }

      await client.query(
        `INSERT INTO donation_status_history (donation_id, from_status, to_status, changed_by, changed_by_role, note)
         VALUES ($1, 'sorted', $2, $3, 'organization', $4)`,
        [
          id,
          nextStatus,
          req.user.id,
          `Distributed ${totalDistributedNow} item(s) via "${input.programName}" (${distDate}).${
            remainingAfter > 0 ? ` ${remainingAfter} item(s) remain in inventory.` : ''
          }`,
        ]
      );

      await createNotification(client, {
        userId: donation.donor_id,
        title: remainingAfter === 0 ? 'Your donation was distributed!' : 'Partial distribution recorded',
        message: `${totalDistributedNow} item(s) from "${donation.title}" reached beneficiaries via "${input.programName}".`,
        linkPath: `/donations/${id}`,
      });

      return {
        distributionId: Number(dist.id),
        status: nextStatus,
        distributedNow: totalDistributedNow,
        remainingInInventory: remainingAfter,
      };
    });

    return res.json(outcome);
  })
);

// Report a suspicious/problematic listing for admin review
router.post(
  '/:id/report',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id, 'donation ID');
    const input = parseWithSchema(reportSchema, req.body);

    const donRes = await query(`SELECT * FROM donations WHERE id = $1`, [id]);
    if (donRes.rows.length === 0) throw new HttpError(404, 'Donation not found.');
    const donation = donRes.rows[0];
    if (!canAccessDonation(donation, req.user)) {
      throw new HttpError(403, 'You do not have permission to report this listing.');
    }

    await query(
      `UPDATE donations
       SET is_reported = true, report_reason = $1, reported_by = $2, reported_at = now()
       WHERE id = $3`,
      [input.reason, req.user.id, id]
    );
    await notifyAdmins(null, {
      title: 'Donation listing reported',
      message: `"${donation.title}" (#${id}) was reported: ${input.reason}`,
      linkPath: '/admin',
    });

    return res.json({ ok: true });
  })
);

export default router;
