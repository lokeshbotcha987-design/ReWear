import bcrypt from 'bcryptjs';
import { closePool, query, withTransaction } from '../db.js';

const DEMO_PASSWORD = process.env.SEED_PASSWORD || 'ReWearDemo@2027';

async function upsertUser(client, { name, email, role, phone }) {
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const res = await client.query(
    `INSERT INTO users (name, email, password_hash, role, phone)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [name, email, hash, role, phone]
  );
  return Number(res.rows[0].id);
}

async function seed() {
  await withTransaction(async (client) => {
    console.log('Seeding ReWear Connect [SAMPLE] demo accounts and district data...');

    const adminId = await upsertUser(client, {
      name: 'District Admin (Sample)',
      email: 'admin@rewear.demo',
      role: 'admin',
      phone: '9000000001',
    });

    const donorId = await upsertUser(client, {
      name: 'Priya Donor (Sample)',
      email: 'donor@rewear.demo',
      role: 'donor',
      phone: '9000000002',
    });

    const orgUserId = await upsertUser(client, {
      name: 'Hope Care Coordinator (Sample)',
      email: 'org@rewear.demo',
      role: 'organization',
      phone: '9000000003',
    });

    const pendingOrgUserId = await upsertUser(client, {
      name: 'Sunrise Shelter (Sample)',
      email: 'pending-org@rewear.demo',
      role: 'organization',
      phone: '9000000004',
    });

    const volunteerId = await upsertUser(client, {
      name: 'Arun Volunteer (Sample)',
      email: 'volunteer@rewear.demo',
      role: 'volunteer',
      phone: '9000000005',
    });

    // Volunteer profile (approved)
    await client.query(
      `INSERT INTO volunteer_profiles (user_id, service_area, vehicle_type, availability_note, approval_status, approved_by, approved_at)
       VALUES ($1, 'Central District', 'two_wheeler', 'Weekends 9 AM – 5 PM', 'approved', $2, now())
       ON CONFLICT (user_id) DO NOTHING`,
      [volunteerId, adminId]
    );

    // Verified organization
    let orgId;
    const existingOrg = await client.query(
      `SELECT id FROM organizations WHERE registration_number = 'SAMPLE-TN-001'`
    );
    if (existingOrg.rows.length > 0) {
      orgId = Number(existingOrg.rows[0].id);
    } else {
      const orgRes = await client.query(
        `INSERT INTO organizations (
           name, description, registration_number, contact_email, contact_phone,
           verification_status, verified_at, verified_by, accepted_conditions
         )
         VALUES ($1, $2, $3, $4, $5, 'verified', now(), $6, ARRAY['new', 'like_new', 'good'])
         RETURNING id`,
        [
          '[SAMPLE] Hope Care Home',
          'Community shelter distributing clean everyday clothing to families and students.',
          'SAMPLE-TN-001',
          'org@rewear.demo',
          '9000000003',
          adminId,
        ]
      );
      orgId = Number(orgRes.rows[0].id);
      await client.query(
        `INSERT INTO organization_members (organization_id, user_id, member_role) VALUES ($1, $2, 'owner')
         ON CONFLICT DO NOTHING`,
        [orgId, orgUserId]
      );
    }

    // Pending organization (to demo admin verification queue)
    const existingPending = await client.query(
      `SELECT id FROM organizations WHERE registration_number = 'SAMPLE-TN-002'`
    );
    if (existingPending.rows.length === 0) {
      const pRes = await client.query(
        `INSERT INTO organizations (
           name, description, registration_number, contact_email, contact_phone,
           verification_status, accepted_conditions
         )
         VALUES ($1, $2, $3, $4, $5, 'pending', ARRAY['new', 'like_new', 'good'])
         RETURNING id`,
        [
          '[SAMPLE] Sunrise Community Shelter',
          'Newly registered shelter awaiting admin verification.',
          'SAMPLE-TN-002',
          'pending-org@rewear.demo',
          '9000000004',
        ]
      );
      await client.query(
        `INSERT INTO organization_members (organization_id, user_id, member_role) VALUES ($1, $2, 'owner')
         ON CONFLICT DO NOTHING`,
        [pRes.rows[0].id, pendingOrgUserId]
      );
    }

    // Collection points around Chennai central coordinates
    let pointId;
    const existingPoint = await client.query(
      `SELECT id FROM collection_points WHERE organization_id = $1 LIMIT 1`,
      [orgId]
    );
    if (existingPoint.rows.length > 0) {
      pointId = Number(existingPoint.rows[0].id);
    } else {
      const ptRes = await client.query(
        `INSERT INTO collection_points (organization_id, name, address, hours, latitude, longitude)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          orgId,
          'Hope Care Main Drop-off',
          '12 Anna Salai Cross Road (Sample Address)',
          'Mon–Sat, 9:30 AM – 6:00 PM',
          13.0827,
          80.2707,
        ]
      );
      pointId = Number(ptRes.rows[0].id);
    }

    // Sample open needs (15 days open to match the plan's example!)
    const existingNeeds = await client.query(
      `SELECT COUNT(*)::integer AS cnt FROM needs WHERE organization_id = $1`,
      [orgId]
    );
    if (Number(existingNeeds.rows[0].cnt) === 0) {
      await client.query(
        `INSERT INTO needs (
           organization_id, point_id, title, category, age_group, gender, season,
           preferred_sizes, accepted_conditions, quantity_needed, notes, status, created_at
         )
         VALUES
           ($1, $2, 'Adult everyday shirts (M/L)', 'shirt', 'adult', 'unisex', 'all',
            ARRAY['M', 'L'], ARRAY['new', 'like_new', 'good'], 20, 'Clean cotton shirts for job seekers.', 'open', now() - interval '15 days'),
           ($1, $2, 'Cotton sarees for women', 'saree', 'adult', 'female', 'all',
            ARRAY['FREE'], ARRAY['new', 'like_new', 'good'], 15, 'Lightweight sarees in wearable condition.', 'open', now() - interval '10 days'),
           ($1, $2, 'Kids school wear & uniforms', 'kids_wear', 'kids', 'unisex', 'all',
            ARRAY['S', 'M'], ARRAY['new', 'like_new', 'good'], 25, 'Ages 6–12 everyday wear.', 'open', now() - interval '7 days')`,
        [orgId, pointId]
      );
    }

    // Reference unused warning suppression
    void donorId;
  });

  console.log('Seed complete.');
  console.log(`Demo accounts password: ${DEMO_PASSWORD}`);
  console.log('  admin@rewear.demo | donor@rewear.demo | org@rewear.demo | pending-org@rewear.demo | volunteer@rewear.demo');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
