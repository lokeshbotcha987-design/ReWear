import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSizeScore,
  haversineDistanceKm,
  rankMatchesForItems,
  scoreMatch,
} from '../src/services/matching.js';

test('matches the exact worked example from the ReWear Connect development plan (score = 81)', () => {
  const item = {
    category: 'shirt',
    age_group: 'adult',
    size: 'M',
    condition: 'good',
    listed_qty: 15,
  };
  const need = {
    status: 'open',
    organization_verification_status: 'verified',
    category: 'shirt',
    age_group: 'adult',
    preferred_sizes: ['M', 'L'],
    accepted_conditions: ['new', 'like_new', 'good'],
    quantity_needed: 20,
    remaining_qty: 20,
  };

  const result = scoreMatch(item, need, 4, 15);
  assert.ok(result);
  assert.equal(result.breakdown.size, 30);
  assert.equal(result.breakdown.distance, 25.2);
  assert.equal(result.breakdown.quantity, 18.75);
  assert.equal(result.breakdown.waiting_time, 7.5);
  assert.equal(result.raw_score, 81.45);
  assert.equal(result.score, 81);
});

test('size scoring gives 30 exact, 15 adjacent, 0 distant', () => {
  assert.equal(computeSizeScore('M', ['M', 'L']), 30);
  assert.equal(computeSizeScore('S', ['M']), 15);
  assert.equal(computeSizeScore('XL', ['L']), 15);
  assert.equal(computeSizeScore('XS', ['L']), 0);
  assert.equal(computeSizeScore('FREE', ['FREE']), 30);
});

test('hard filters reject unverified org, closed need, wrong category/age, unaccepted condition, >25 km', () => {
  const baseItem = {
    category: 'shirt',
    age_group: 'adult',
    size: 'M',
    condition: 'good',
    listed_qty: 10,
  };
  const baseNeed = {
    status: 'open',
    organization_verification_status: 'verified',
    category: 'shirt',
    age_group: 'adult',
    preferred_sizes: ['M'],
    accepted_conditions: ['new', 'like_new', 'good'],
    remaining_qty: 10,
  };

  assert.equal(scoreMatch(baseItem, { ...baseNeed, status: 'closed' }, 2, 5), null);
  assert.equal(
    scoreMatch(baseItem, { ...baseNeed, organization_verification_status: 'pending' }, 2, 5),
    null
  );
  assert.equal(scoreMatch(baseItem, { ...baseNeed, category: 'saree' }, 2, 5), null);
  assert.equal(scoreMatch(baseItem, { ...baseNeed, age_group: 'kids' }, 2, 5), null);
  assert.equal(
    scoreMatch({ ...baseItem, condition: 'gently_used' }, baseNeed, 2, 5),
    null
  );
  assert.equal(scoreMatch(baseItem, baseNeed, 25.1, 5), null);
});

test('haversineDistanceKm calculates realistic distance accurately', () => {
  // Same point => 0 km
  assert.equal(haversineDistanceKm(13.0827, 80.2707, 13.0827, 80.2707), 0);
  // Roughly 4 km north-ish in Chennai
  const d = haversineDistanceKm(13.0827, 80.2707, 13.1187, 80.2707);
  assert.ok(d > 3.9 && d < 4.1, `Expected ~4.0 km, got ${d}`);
});

test('rankMatchesForItems returns at most top 3 matches scoring >= 50 sorted descending', () => {
  const now = new Date('2027-02-01T00:00:00Z');
  const needs = [1, 2, 3, 4].map((i) => ({
    id: i,
    organization_id: i,
    organization_name: `Org ${i}`,
    organization_verification_status: 'verified',
    point_id: i,
    point_name: `Point ${i}`,
    latitude: 13.0827 + i * 0.01,
    longitude: 80.2707,
    title: `Need ${i}`,
    category: 'shirt',
    age_group: 'adult',
    preferred_sizes: ['M'],
    accepted_conditions: ['new', 'like_new', 'good'],
    quantity_needed: 10,
    remaining_qty: 10,
    status: 'open',
    created_at: new Date(now.getTime() - i * 3 * 86400000).toISOString(),
  }));

  const matches = rankMatchesForItems({
    items: [{ category: 'shirt', age_group: 'adult', size: 'M', condition: 'good', listed_qty: 10 }],
    needs,
    donorLatitude: 13.0827,
    donorLongitude: 80.2707,
    now,
  });

  assert.equal(matches.length, 3);
  assert.ok(matches[0].raw_score >= matches[1].raw_score);
  assert.ok(matches[1].raw_score >= matches[2].raw_score);
  assert.ok(matches.every((m) => m.score >= 50));
});
