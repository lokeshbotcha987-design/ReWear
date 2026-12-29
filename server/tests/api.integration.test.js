import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { PGlite } from '@electric-sql/pglite';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { setDbAdapter } from '../src/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_DIR = path.resolve(__dirname, '../../database');

async function createTestDatabase() {
  const pglite = new PGlite();
  const schemaSql = await fs.readFile(path.join(DB_DIR, '001_schema.sql'), 'utf8');
  const viewsSql = await fs.readFile(path.join(DB_DIR, '002_views_and_triggers.sql'), 'utf8');
  await pglite.exec(schemaSql);
  await pglite.exec(viewsSql);

  const adapter = {
    query: (text, params = []) => pglite.query(text, params),
    transaction: async (fn) => {
      await pglite.exec('BEGIN');
      try {
        const result = await fn({ query: (text, params = []) => pglite.query(text, params) });
        await pglite.exec('COMMIT');
        return result;
      } catch (err) {
        await pglite.exec('ROLLBACK');
        throw err;
      }
    },
  };

  setDbAdapter(adapter);
  return { pglite, adapter };
}

test('Full end-to-end API & security checklist verification against real PostgreSQL (PGlite)', async (t) => {
  const { pglite, adapter } = await createTestDatabase();
  t.after(async () => {
    setDbAdapter(null);
    await pglite.close();
  });

  // Seed an admin account directly
  const adminHash = await bcrypt.hash('AdminPass@123', 10);
  await adapter.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', 'admin@test.local', $1, 'admin')`,
    [adminHash]
  );

  const app = createApp();
  const adminAgent = request.agent(app);
  const donor1Agent = request.agent(app);
  const donor2Agent = request.agent(app);
  const orgAgent = request.agent(app);
  const volunteerAgent = request.agent(app);

  // 1. Log in as admin
  let res = await adminAgent.post('/api/auth/login').send({
    email: 'admin@test.local',
    password: 'AdminPass@123',
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.user.role, 'admin');

  // 2. Register two donors, one organization (starts pending), one volunteer (starts pending)
  res = await donor1Agent.post('/api/auth/register').send({
    name: 'Donor One',
    email: 'donor1@test.local',
    password: 'Password@123',
    phone: '9111111111',
    role: 'donor',
  });
  assert.equal(res.status, 201);

  res = await donor2Agent.post('/api/auth/register').send({
    name: 'Donor Two',
    email: 'donor2@test.local',
    password: 'Password@123',
    role: 'donor',
  });
  assert.equal(res.status, 201);

  res = await orgAgent.post('/api/auth/register').send({
    name: 'Org Owner',
    email: 'org@test.local',
    password: 'Password@123',
    role: 'organization',
    organizationName: 'Care Foundation',
    registrationNumber: 'NGO-2027-01',
    acceptedConditions: ['new', 'like_new', 'good'],
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.organizationStatus, 'pending');
  const orgId = res.body.user.organizationId;

  res = await volunteerAgent.post('/api/auth/register').send({
    name: 'Vol One',
    email: 'vol@test.local',
    password: 'Password@123',
    role: 'volunteer',
    serviceArea: 'North Zone',
    vehicleType: 'two_wheeler',
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.volunteerStatus, 'pending');
  const volunteerProfileId = res.body.user.volunteerProfileId;

  // CHECKLIST #3: An unverified organization cannot post needs or see donations
  res = await orgAgent.post('/api/needs').send({
    title: 'Shirts needed',
    category: 'shirt',
    ageGroup: 'adult',
    preferredSizes: ['M', 'L'],
    quantityNeeded: 20,
  });
  assert.equal(res.status, 403);

  res = await orgAgent.get('/api/organizations/me/donations');
  assert.equal(res.status, 403);

  // Admin verifies organization & adds a collection point
  res = await adminAgent.patch(`/api/admin/organizations/${orgId}/review`).send({
    status: 'verified',
  });
  assert.equal(res.status, 200);

  res = await adminAgent.post(`/api/admin/organizations/${orgId}/collection-points`).send({
    name: 'Main Drop-off',
    address: '10 Park Road, Central',
    latitude: 13.0827,
    longitude: 80.2707,
  });
  assert.equal(res.status, 201);
  const pointId = res.body.point.id;

  // Verified org posts an open need
  res = await orgAgent.post('/api/needs').send({
    title: 'Adult cotton shirts',
    pointId,
    category: 'shirt',
    ageGroup: 'adult',
    preferredSizes: ['M', 'L'],
    acceptedConditions: ['new', 'like_new', 'good'],
    quantityNeeded: 20,
  });
  assert.equal(res.status, 201);
  const needId = res.body.need.id;

  // Match preview returns the verified org's need
  res = await donor1Agent.post('/api/donations/match').send({
    latitude: 13.0927,
    longitude: 80.2707,
    items: [{ category: 'shirt', size: 'M', ageGroup: 'adult', condition: 'good', listedQty: 10 }],
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.matches.length, 1);
  assert.equal(res.body.matches[0].need_id, needId);

  // CHECKLIST #7: Reject non-image upload and oversized file (> 5 MB)
  res = await donor1Agent
    .post('/api/donations')
    .field('title', 'Bad upload')
    .field('needId', String(needId))
    .field('deliveryMethod', 'drop_off')
    .field('items', JSON.stringify([{ category: 'shirt', size: 'M', ageGroup: 'adult', condition: 'good', listedQty: 2 }]))
    .attach('photos', Buffer.from('not an image'), { filename: 'evil.txt', contentType: 'text/plain' });
  assert.equal(res.status, 400);

  const oversized = Buffer.alloc(5 * 1024 * 1024 + 100, 0xff);
  res = await donor1Agent
    .post('/api/donations')
    .field('title', 'Too big upload')
    .field('needId', String(needId))
    .field('deliveryMethod', 'drop_off')
    .field('items', JSON.stringify([{ category: 'shirt', size: 'M', ageGroup: 'adult', condition: 'good', listedQty: 2 }]))
    .attach('photos', oversized, { filename: 'huge.png', contentType: 'image/png' });
  assert.equal(res.status, 400);

  // CHECKLIST #1: Complete Listed -> Distributed lifecycle (drop-off skips Collected)
  res = await donor1Agent.post('/api/donations').send({
    title: 'Box of clean shirts',
    needId,
    deliveryMethod: 'drop_off',
    items: [{ category: 'shirt', size: 'M', ageGroup: 'adult', condition: 'good', listedQty: 10 }],
  });
  assert.equal(res.status, 201);
  const dropoffId = res.body.donation.id;

  // CHECKLIST #2: Donor 2 cannot open Donor 1's donation by changing ID
  res = await donor2Agent.get(`/api/donations/${dropoffId}`);
  assert.equal(res.status, 403);

  // Org accepts & receives (drop-off skips collected)
  res = await orgAgent.post(`/api/donations/${dropoffId}/accept`).send({ note: 'Ready to receive.' });
  assert.equal(res.status, 200);
  res = await orgAgent.post(`/api/donations/${dropoffId}/receive`).send({ note: 'Received at desk.' });
  assert.equal(res.status, 200);

  // Get item ID
  res = await orgAgent.get(`/api/donations/${dropoffId}`);
  assert.equal(res.status, 200);
  const itemId = res.body.items[0].id;

  // CHECKLIST #4: Accepted + rejected never exceed listed items
  res = await orgAgent.post(`/api/donations/${dropoffId}/inspect`).send({
    items: [{ itemId, acceptedQty: 8, rejectedQty: 5 }],
  });
  assert.equal(res.status, 400);

  // Valid inspection (8 accepted, 2 rejected == 10 listed)
  res = await orgAgent.post(`/api/donations/${dropoffId}/inspect`).send({
    items: [{ itemId, acceptedQty: 8, rejectedQty: 2 }],
  });
  assert.equal(res.status, 200);

  // Sort into inventory
  res = await orgAgent.post(`/api/donations/${dropoffId}/sort`).send({});
  assert.equal(res.status, 200);

  // CHECKLIST #5: Distributed items never exceed accepted items
  res = await orgAgent.post(`/api/donations/${dropoffId}/distribute`).send({
    programName: 'Winter Drive',
    items: [{ itemId, quantity: 9 }],
  });
  assert.equal(res.status, 400);

  // Partial distribution (5 of 8) keeps status sorted
  res = await orgAgent.post(`/api/donations/${dropoffId}/distribute`).send({
    programName: 'Community Drive Part 1',
    items: [{ itemId, quantity: 5 }],
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'sorted');
  assert.equal(res.body.remainingInInventory, 3);

  // Remaining distribution (3 of 8) completes status -> distributed
  res = await orgAgent.post(`/api/donations/${dropoffId}/distribute`).send({
    programName: 'Community Drive Part 2',
    items: [{ itemId, quantity: 3 }],
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'distributed');

  // Verify history contains every lifecycle step in order
  res = await donor1Agent.get(`/api/donations/${dropoffId}`);
  const statuses = res.body.history.map((h) => h.to_status);
  assert.deepEqual(statuses, ['listed', 'accepted', 'received', 'inspected', 'sorted', 'sorted', 'distributed']);

  // CHECKLIST #6: Volunteer sees pickup address ONLY after being assigned
  const secretAddress = '42 Secret Lane, Apt 5B';
  res = await donor1Agent.post('/api/donations').send({
    title: 'Pickup shirts bundle',
    needId,
    deliveryMethod: 'pickup',
    pickupAddress: secretAddress,
    items: [{ category: 'shirt', size: 'L', ageGroup: 'adult', condition: 'good', listedQty: 5 }],
  });
  assert.equal(res.status, 201);
  const pickupId = res.body.donation.id;

  res = await orgAgent.post(`/api/donations/${pickupId}/accept`).send({});
  assert.equal(res.status, 200);

  // Pending volunteer cannot see pickups yet
  res = await volunteerAgent.get('/api/pickups/available');
  assert.equal(res.status, 403);

  // Admin approves volunteer
  res = await adminAgent.patch(`/api/admin/volunteers/${volunteerProfileId}/review`).send({
    status: 'approved',
  });
  assert.equal(res.status, 200);

  // Before assignment: pickup address MUST NOT appear in /available
  res = await volunteerAgent.get('/api/pickups/available');
  assert.equal(res.status, 200);
  assert.equal(res.body.pickups.length, 1);
  assert.equal(res.body.pickups[0].pickup_address, undefined);
  assert.equal(JSON.stringify(res.body).includes(secretAddress), false);

  // After assignment: pickup address IS returned
  res = await volunteerAgent.post(`/api/pickups/${pickupId}/assign`).send({});
  assert.equal(res.status, 200);
  assert.equal(res.body.pickup.pickup_address, secretAddress);

  // Volunteer collects -> Org receives
  res = await volunteerAgent.post(`/api/pickups/${pickupId}/collect`).send({ note: 'Picked up.' });
  assert.equal(res.status, 200);
  res = await orgAgent.post(`/api/donations/${pickupId}/receive`).send({ note: 'Received from volunteer.' });
  assert.equal(res.status, 200);

  // Verify impact summary agrees with database item counts
  res = await adminAgent.get('/api/admin/overview');
  assert.equal(res.status, 200);
  assert.equal(res.body.impact.items_listed, 15);
  assert.equal(res.body.impact.items_accepted, 8);
  assert.equal(res.body.impact.items_rejected, 2);
  assert.equal(res.body.impact.items_distributed, 8);
  assert.equal(res.body.impact.distribution_events, 2);
});
